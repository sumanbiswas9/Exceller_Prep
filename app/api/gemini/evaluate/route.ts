import { NextResponse } from "next/server";
import {
  generateStructuredJson,
  GeminiUnavailableError,
} from "@/lib/gemini/client";
import {
  buildSpeakingEvalPrompt,
  buildWritingEvalPrompt,
  SYSTEM_EVALUATOR,
} from "@/lib/gemini/prompts";
import {
  speakingEvalGeminiSchema,
  writingEvalGeminiSchema,
} from "@/lib/gemini/response-schemas";
import {
  buildFallbackSpeakingEvaluation,
  buildFallbackWritingEvaluation,
} from "@/lib/generators/fallback-bank";
import { checkRateLimit, extractClientKey } from "@/lib/rate-limit";
import {
  evaluateRequestSchema,
  speakingEvaluationSchema,
  writingEvaluationSchema,
} from "@/lib/schemas";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  const parsed = evaluateRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid evaluation payload." },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const clientKey = extractClientKey(request);
  const limit = checkRateLimit(clientKey);

  if (!limit.allowed) {
    const notice =
      limit.reason === "daily_cap"
        ? "Daily AI quota reached; showing offline heuristic evaluation."
        : "Rate limit reached; showing offline heuristic evaluation.";
    return NextResponse.json(
      {
        source: "fallback",
        notice,
        evaluation:
          input.mode === "speaking"
            ? buildFallbackSpeakingEvaluation(input.transcript)
            : buildFallbackWritingEvaluation(input.responseText),
      },
      { headers: { "Retry-After": String(limit.retryAfterSeconds) } }
    );
  }

  try {
    if (input.mode === "speaking") {
      const result = await generateStructuredJson({
        systemInstruction: SYSTEM_EVALUATOR,
        prompt: buildSpeakingEvalPrompt(input),
        responseSchema: speakingEvalGeminiSchema,
        zodSchema: speakingEvaluationSchema,
        temperature: 0.2,
        maxOutputTokens: 1200,
      });

      return NextResponse.json({
        source: "gemini",
        model: result.model,
        evaluation: result.data,
      });
    }

    const result = await generateStructuredJson({
      systemInstruction: SYSTEM_EVALUATOR,
      prompt: buildWritingEvalPrompt(input),
      responseSchema: writingEvalGeminiSchema,
      zodSchema: writingEvaluationSchema,
      temperature: 0.2,
      maxOutputTokens: 1400,
    });

    return NextResponse.json({
      source: "gemini",
      model: result.model,
      evaluation: result.data,
    });
  } catch (error) {
    if (!(error instanceof GeminiUnavailableError)) {
      console.error("[api/gemini/evaluate]", error instanceof Error ? error.message : "unknown error");
    }
    const notice =
      error instanceof GeminiUnavailableError
        ? "Offline mode active; showing heuristic evaluation."
        : "Evaluation unavailable; showing heuristic evaluation.";

    if (input.mode === "speaking") {
      return NextResponse.json({
        source: "fallback",
        notice,
        evaluation: buildFallbackSpeakingEvaluation(input.transcript),
      });
    }

    return NextResponse.json({
      source: "fallback",
      notice,
      evaluation: buildFallbackWritingEvaluation(input.responseText),
    });
  }
}
