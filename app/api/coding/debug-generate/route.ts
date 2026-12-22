import { NextResponse } from "next/server";
import { Type, type Schema } from "@google/genai";
import { z } from "zod";
import { checkOutput } from "@/lib/coding/checkers";
import { BUG_FAMILIES, type BugFamily } from "@/lib/coding/config";
import { saveDebugSession } from "@/lib/coding/debug-store";
import { getExecutionProvider } from "@/lib/coding/execution";
import { formatCLikeCode } from "@/lib/coding/format";
import { assembleSource } from "@/lib/coding/harness";
import { getFullProblemById, getProblemIndex, resolveTestCaseIO } from "@/lib/coding/loader";
import { checkCodingRateLimit } from "@/lib/coding/rate-limit-coding";
import { bugFamilySchema, codingLanguageSchema } from "@/lib/coding/schema";
import { sanitizeForClient } from "@/lib/coding/sanitize";
import { selectProblems } from "@/lib/coding/selection";
import { generateStructuredJson, GeminiUnavailableError } from "@/lib/gemini/client";
import { generateSeed } from "@/lib/prng";
import { extractClientKey } from "@/lib/rate-limit";

export const runtime = "nodejs";

const reqSchema = z.object({
  problemId: z.string().optional(),
  language: codingLanguageSchema.default("java"),
  bugFamily: bugFamilySchema.optional(),
  useAiGenerator: z.boolean().default(true),
  seed: z.number().int().positive().optional(),
});

const aiBugResponseZod = z.object({
  buggyCode: z.string().min(10),
  followUp: z.string().optional(),
  bugs: z
    .array(
      z.object({
        type: bugFamilySchema,
        line: z.number().int().positive(),
        explanation: z.string().min(5),
        hints: z.tuple([z.string().min(3), z.string().min(3), z.string().min(3)]),
      })
    )
    .min(1)
    .max(3),
});

const aiBugGeminiSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    buggyCode: { type: Type.STRING },
    followUp: { type: Type.STRING },
    bugs: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          type: { type: Type.STRING, enum: [...BUG_FAMILIES] },
          line: { type: Type.INTEGER },
          explanation: { type: Type.STRING },
          hints: { type: Type.ARRAY, items: { type: Type.STRING }, minItems: "3", maxItems: "3" },
        },
        required: ["type", "line", "explanation", "hints"],
      },
    },
  },
  required: ["buggyCode", "bugs"],
};

function cleanInjectedCode(raw: string): string {
  let code = raw.trim();
  // Strip accidental markdown code fences
  code = code.replace(/^```[a-zA-Z0-9+#-]*\s*\n?/, "").replace(/\n?```$/, "").trim();
  // Strip accidental outer Java class Main/Solution wrapper when using harness
  const wrappedMatch = code.match(
    /^(?:import\s+[\w.*]+;\s*)*(?:public\s+)?class\s+(?:Main|Solution)\s*\{([\s\S]*)\}\s*$/
  );
  if (wrappedMatch?.[1]) {
    code = wrappedMatch[1].trim();
  }
  // Strip any stray leading import lines since harness already includes imports
  code = code.replace(/^(?:import\s+[\w.*]+;\s*)+/g, "").trim();
  return formatCLikeCode(code);
}

async function verifyBuggyCode(params: {
  problem: NonNullable<ReturnType<typeof getFullProblemById>>;
  language: "java" | "c" | "cpp";
  buggyCode: string;
  bugFamily?: BugFamily;
  injectedBugTypes?: BugFamily[];
}): Promise<{ ok: boolean; reason?: string }> {
  const pubTests = (params.problem.tests?.public ?? []).map((t) => ({
    ...resolveTestCaseIO(t),
    isHidden: false,
  }));
  const hidTests = (params.problem.tests?.hidden ?? []).map((t) => ({
    ...resolveTestCaseIO(t),
    isHidden: true,
  }));
  const all = [...pubTests, ...hidTests].map((t) => ({
    id: t.id,
    stdin: t.input,
    expectedOutput: t.expectedOutput,
    tag: t.tag,
    weight: t.weight,
    isHidden: t.isHidden,
  }));
  if (all.length === 0) return { ok: false, reason: "no_tests" };

  const provider = getExecutionProvider();
  const assembled = assembleSource(
    buggyCodeWithMockMarker(params.buggyCode, provider.name),
    params.problem.harness?.[params.language]
  );
  const runs = await provider.executeBatch({
    language: params.language,
    sourceCode: assembled.source,
    cpuLimitSec: params.problem.limits?.cpuTimeSec ?? 2,
    memoryLimitMb: params.problem.limits?.memoryMb ?? 256,
    tests: all,
  });

  const compileErr = runs.find((r) => r.status === "compile_error");
  if (compileErr) {
    const allowsSyntax =
      params.bugFamily === "syntax" ||
      Boolean(params.injectedBugTypes?.includes("syntax"));
    if (allowsSyntax) return { ok: true };
    const snippet = (compileErr.compileOutput || "compile error").slice(0, 180);
    return { ok: false, reason: `compile_error: ${snippet}` };
  }

  const failedAny = runs.some(
    (r, i) =>
      r.status !== "accepted" ||
      !checkOutput(r.stdout, all[i]!.expectedOutput, params.problem.checker).passed
  );
  if (!failedAny) {
    return { ok: false, reason: "passed_all_tests" };
  }
  return { ok: true };
}

function buggyCodeWithMockMarker(code: string, providerName: string): string {
  if (providerName === "mock-sandbox" && !code.includes("/* BUGGY_SAMPLE */")) {
    return `/* BUGGY_SAMPLE */\n${code}`;
  }
  return code;
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }
  const parsed = reqSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid debug generation parameters." }, { status: 400 });
  }

  const { language, bugFamily, useAiGenerator } = parsed.data;
  const seed = parsed.data.seed ?? generateSeed();
  const index = getProblemIndex();

  const chosenId =
    parsed.data.problemId ??
    selectProblems(index, {
      mode: "debugging",
      count: 1,
      seed,
      bugFamily,
    })[0]?.id ??
    selectProblems(index, { mode: "problem-solving", count: 1, seed })[0]?.id;

  const problem = chosenId ? getFullProblemById(chosenId) : null;
  if (!problem || !problem.executable) {
    return NextResponse.json({ error: "No executable debugging problem found." }, { status: 404 });
  }

  const refCode =
    problem.referenceSolution?.[language] ??
    problem.debug?.fixedCode ??
    problem.referenceSolution?.java ??
    "";

  const clientKey = extractClientKey(request);
  const rate = checkCodingRateLimit("debug-generate", clientKey);
  const canCallAi = useAiGenerator && rate.allowed && refCode.length > 0;

  let chosenBuggy: {
    buggyCode: string;
    bugs: NonNullable<typeof problem.debug>["bugs"];
    followUp?: string;
    source: "gemini" | "authored";
  } | null = null;
  let notice: string | undefined;

  if (canCallAi) {
    const familyTarget = bugFamily ?? "off-by-one or logic";
    const cleanRef = refCode.replace(/\/\*\s*VERIFIED_REFERENCE\s*\*\/\s*/g, "");
    const samplePreview = (problem.tests?.public ?? [])
      .slice(0, 2)
      .map((t, idx) => `Sample ${idx + 1} input:\n${t.input ?? ""}\nExpected: ${t.expectedOutput ?? ""}`)
      .join("\n\n");
    const basePrompt = `Problem: ${problem.title}
Statement: ${problem.problemStatement}
Target bug family: ${familyTarget}

${samplePreview}

Working ${language} function:
${cleanRef}

Rules for injecting 1-2 REAL bugs:
- The buggy code MUST produce a WRONG answer or runtime error on at least one of the sample inputs above (trace it mentally before returning!).
- Do NOT make inert changes (for example, changing '<' to '<=' on a loop that returns early before reaching n, removing an unnecessary sort check, or swapping long to int when values are under 2e9).
- Examples of bugs that genuinely fail: wrong operator (+ vs -, < vs >), starting loop at index 1 instead of 0, skipping the last element (i < n - 1), putting into a map/set BEFORE checking containsKey, returning wrong index/count (e.g. missing +1 or -1), or dropping a key edge-case guard.`;

    try {
      let lastRejectReason: string | undefined;
      for (let attempt = 0; attempt < 2; attempt++) {
        const prompt =
          attempt === 0
            ? basePrompt
            : `${basePrompt}\n\nIMPORTANT RETRY: Your previous draft was rejected (${lastRejectReason ?? "verification failed"}). Fix the wrapper/syntax if it failed to compile, or inject a clearly broken condition/index/logic bug that definitely fails at least one test.`;

        const result = await generateStructuredJson({
          systemInstruction:
            "You are a senior coding-assessment author creating Round 3 Debugging tasks. Inject 1 or 2 realistic bugs into the working function body. Output ONLY the function/method body (no class Main wrapper, no imports, no main(), no markdown fences). Preserve normal multi-line formatting and indentation (do NOT put the whole method on one line). Keep the exact method signature so it compiles inside the test harness (unless target bug family is syntax). Return strict JSON matching the schema. Hints must NOT reveal fixed code (L1: where to look, L2: bug type, L3: exact line).",
          prompt,
          responseSchema: aiBugGeminiSchema,
          zodSchema: aiBugResponseZod,
          temperature: attempt === 0 ? 0.25 : 0.4,
          maxOutputTokens: 1600,
          timeoutMs: 20_000,
        });

        const cleanedBuggyCode = problem.harness?.[language]
          ? cleanInjectedCode(result.data.buggyCode)
          : result.data.buggyCode.trim();

        const verification = await verifyBuggyCode({
          problem,
          language,
          buggyCode: cleanedBuggyCode,
          bugFamily,
          injectedBugTypes: result.data.bugs.map((b) => b.type),
        });

        if (verification.ok) {
          chosenBuggy = {
            buggyCode: cleanedBuggyCode,
            bugs: result.data.bugs,
            followUp: result.data.followUp,
            source: "gemini",
          };
          break;
        }
        lastRejectReason = verification.reason;
      }

      if (!chosenBuggy) {
        notice =
          process.env.NODE_ENV !== "production" && lastRejectReason
            ? `AI-generated defect did not pass verification gate (${lastRejectReason}); serving verified authored task.`
            : "AI-generated defect did not pass verification gate; serving verified authored task.";
      }
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      if (process.env.NODE_ENV !== "production") {
        console.warn("[debug-generate] AI generation/verification threw:", detail);
      }
      notice =
        err instanceof GeminiUnavailableError
          ? "Offline mode active; serving verified authored debugging task."
          : process.env.NODE_ENV !== "production"
            ? `AI bug generator unavailable (${detail.slice(0, 120)}); serving verified authored debugging task.`
            : "AI bug generator unavailable; serving verified authored debugging task.";
    }
  }

  if (!chosenBuggy) {
    if (!problem.debug) {
      return NextResponse.json(
        { error: "No verified debugging variant available for this problem." },
        { status: 404 }
      );
    }
    chosenBuggy = {
      buggyCode: problem.debug.buggyCode,
      bugs: problem.debug.bugs,
      followUp: problem.debug.followUp,
      source: "authored",
    };
  }

  const debugSessionId = `dbg_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  saveDebugSession({
    sessionId: debugSessionId,
    problemId: problem.id,
    language,
    buggyCode: chosenBuggy.buggyCode,
    fixedCode: refCode || problem.debug?.fixedCode || "",
    bugs: chosenBuggy.bugs,
    followUp: chosenBuggy.followUp,
    source: chosenBuggy.source,
    createdAt: Date.now(),
  });

  const sanitized = sanitizeForClient(problem, { includeDebugBuggyCode: false });
  sanitized.debugInfo = {
    language,
    buggyCode: chosenBuggy.buggyCode,
    followUp: chosenBuggy.followUp,
    bugCount: chosenBuggy.bugs.length,
    hasHintLadder: true,
  };

  return NextResponse.json({
    debugSessionId,
    source: chosenBuggy.source,
    notice,
    seed,
    problem: sanitized,
  });
}
