import { NextResponse } from "next/server";
import { Type, type Schema } from "@google/genai";
import { z } from "zod";
import { CODING_CONFIG } from "@/lib/coding/config";
import { getFullProblemById } from "@/lib/coding/loader";
import { checkCodingRateLimit } from "@/lib/coding/rate-limit-coding";
import { getTrustedClientIp, hashIp, isSameOrigin } from "@/lib/infra/ip";
import { generateStructuredJson } from "@/lib/gemini/client";

export const runtime = "nodejs";

const reqSchema = z.object({
  problemId: z.string().min(1),
  testScorePct: z.number().min(0).max(100),
  planSummary: z.string().max(3000),
  prompts: z
    .array(
      z.object({
        text: z.string().max(500),
        flags: z.array(z.string()).default([]),
      })
    )
    .max(30),
  tokensUsed: z.number().min(0),
  editedAfterAiInsert: z.boolean(),
  validationNotes: z.string().max(2000),
  runCount: z.number().int().min(0),
});

const criterionZod = z.object({
  score: z.number().min(0).max(10),
  evidence: z.string().min(3).max(160),
  feedback: z.string().min(3).max(260),
});

const scoreZod = z.object({
  aiLiteracy: criterionZod,
  promptQuality: criterionZod,
  problemSolving: criterionZod,
  reviewAndAdapt: criterionZod,
  strongerPromptExample: z.string().min(5).max(400),
});

const criterionSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    score: { type: Type.NUMBER },
    evidence: { type: Type.STRING },
    feedback: { type: Type.STRING },
  },
  required: ["score", "evidence", "feedback"],
};

const scoreGeminiSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    aiLiteracy: criterionSchema,
    promptQuality: criterionSchema,
    problemSolving: criterionSchema,
    reviewAndAdapt: criterionSchema,
    strongerPromptExample: { type: Type.STRING },
  },
  required: [
    "aiLiteracy",
    "promptQuality",
    "problemSolving",
    "reviewAndAdapt",
    "strongerPromptExample",
  ],
};

function computeWeightedTotal(
  testScorePct: number,
  criteria: z.infer<typeof scoreZod>
): number {
  const w = CODING_CONFIG.aiAssisted.weights;
  const testsPart = (testScorePct / 100) * w.tests;
  const criteriaPart =
    (criteria.aiLiteracy.score / 10) * w.aiLiteracy +
    (criteria.promptQuality.score / 10) * w.promptQuality +
    (criteria.problemSolving.score / 10) * w.problemSolving +
    (criteria.reviewAndAdapt.score / 10) * w.reviewAndAdapt;
  return Math.round((testsPart + criteriaPart) * 10) / 10;
}

/**
 * Single batched end-of-attempt scoring call (NOT deducted from learner's token budget).
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden origin." }, { status: 403 });
  }
  const clientKey = hashIp(getTrustedClientIp(request));
  const rate = checkCodingRateLimit("submit", clientKey);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `Rate limit reached. Wait ${rate.retryAfterSeconds}s.` },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }
  const parsed = reqSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid scoring payload." }, { status: 400 });
  }

  const input = parsed.data;
  const problem = getFullProblemById(input.problemId);
  const expectedApproach = problem?.aiAssisted?.expectedApproach ?? "Optimal DSA solution.";

  try {
    const result = await generateStructuredJson({
      systemInstruction:
        "You are a hiring assessor scoring Round 4 AI-Assisted Coding. Score each of 4 criteria from 0 to 10 using concrete evidence quotes (max 12 words). Penalize vague prompts, copy-paste, and missing verification. Return strict JSON.",
      prompt: `Problem: ${problem?.title ?? input.problemId}
Expected approach (server reference): ${expectedApproach}
Plan (Steps 1-3): ${input.planSummary}
Prompts (${input.prompts.length}, tokens used ${input.tokensUsed}):
${input.prompts.map((p, i) => `${i + 1}. "${p.text}" [flags: ${p.flags.join(",") || "none"}]`).join("\n")}
Runs: ${input.runCount}
Edited after AI insert: ${input.editedAfterAiInsert}
Validation notes: ${input.validationNotes}
Test pass rate: ${input.testScorePct}%`,
      responseSchema: scoreGeminiSchema,
      zodSchema: scoreZod,
      temperature: 0.2,
      maxOutputTokens: 900,
    });

    const totalScore100 = computeWeightedTotal(input.testScorePct, result.data);
    return NextResponse.json({
      source: "gemini",
      totalScore100,
      marksOutOf10: Math.round((totalScore100 / 10) * 100) / 100,
      criteria: result.data,
    });
  } catch {
    // Deterministic offline heuristic fallback if AI unavailable
    const vagueCount = input.prompts.filter((p) =>
      p.flags.includes("vague_prompt")
    ).length;
    const base = input.prompts.length > 0 ? Math.max(4, 7 - vagueCount) : 4;
    const fallbackCriteria: z.infer<typeof scoreZod> = {
      aiLiteracy: {
        score: base,
        evidence: `${input.tokensUsed} tokens across ${input.prompts.length} prompts`,
        feedback: "Configure GEMINI_API_KEY for full rubric scoring.",
      },
      promptQuality: {
        score: Math.max(3, base - vagueCount),
        evidence: `${vagueCount} vague flag(s)`,
        feedback: "Include data structure, steps, and edge cases in every prompt.",
      },
      problemSolving: {
        score: input.planSummary.length > 80 ? 7 : 5,
        evidence: "Scaffold plan completed",
        feedback: "State exact complexity targets before requesting code.",
      },
      reviewAndAdapt: {
        score: input.editedAfterAiInsert || input.validationNotes.length > 30 ? 7 : 5,
        evidence: input.editedAfterAiInsert ? "Code modified post-insert" : "Trace recorded",
        feedback: "Always trace boundary inputs before submitting.",
      },
      strongerPromptExample:
        "Implement solve() using a HashMap storing seen values to indices. Check target - nums[i] before inserting so duplicates work, and use long to prevent overflow.",
    };
    const totalScore100 = computeWeightedTotal(input.testScorePct, fallbackCriteria);
    return NextResponse.json({
      source: "fallback",
      totalScore100,
      marksOutOf10: Math.round((totalScore100 / 10) * 100) / 100,
      criteria: fallbackCriteria,
    });
  }
}
