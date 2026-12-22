import { NextResponse } from "next/server";
import { Type, type Schema } from "@google/genai";
import { z } from "zod";
import { getDebugSession } from "@/lib/coding/debug-store";
import { computeLineDiff, countChangedLines } from "@/lib/coding/diff";
import { generateStructuredJson } from "@/lib/gemini/client";

export const runtime = "nodejs";

const reqSchema = z.object({
  debugSessionId: z.string().min(1),
  userCode: z.string(),
  notes: z.string().max(1500).optional(),
  submitted: z.boolean().refine((v) => v === true),
});

const notesZod = z.object({
  matchedCount: z.number().int().min(0),
  summary: z.string().min(5).max(300),
  missedPoint: z.string().max(240),
});

const notesGeminiSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    matchedCount: { type: Type.INTEGER },
    summary: { type: Type.STRING },
    missedPoint: { type: Type.STRING },
  },
  required: ["matchedCount", "summary", "missedPoint"],
};

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }
  const parsed = reqSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Submit first to reveal bug analysis." }, { status: 403 });
  }

  const session = getDebugSession(parsed.data.debugSessionId);
  if (!session) {
    return NextResponse.json({ error: "Debug session expired." }, { status: 404 });
  }

  const linesChangedUser = countChangedLines(session.buggyCode, parsed.data.userCode);
  const linesChangedReference = countChangedLines(session.buggyCode, session.fixedCode);
  const diffUserVsFixed = computeLineDiff(parsed.data.userCode, session.fixedCode);

  let notesReview: z.infer<typeof notesZod> | null = null;
  const trimmedNotes = parsed.data.notes?.trim() ?? "";
  if (trimmedNotes.length >= 10) {
    try {
      const res = await generateStructuredJson({
        systemInstruction:
          "Compare a candidate's bug notes against the actual injected bugs. Be concise and fair. Return strict JSON.",
        prompt: `Actual bugs:\n${session.bugs.map((b, i) => `${i + 1}. [${b.type} L${b.line}] ${b.explanation}`).join("\n")}\n\nCandidate notes:\n<<<${trimmedNotes}>>>`,
        responseSchema: notesGeminiSchema,
        zodSchema: notesZod,
        temperature: 0.1,
        maxOutputTokens: 250,
      });
      notesReview = res.data;
    } catch {
      notesReview = null;
    }
  }

  return NextResponse.json({
    source: session.source,
    bugs: session.bugs,
    fixedCode: session.fixedCode,
    linesChangedUser,
    linesChangedReference,
    largeRewriteFlag: linesChangedUser > Math.max(6, linesChangedReference * 2.5),
    diffUserVsFixed,
    notesReview,
  });
}
