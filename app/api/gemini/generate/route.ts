import { NextResponse } from "next/server";
import type { Schema } from "@google/genai";
import type { z } from "zod";
import {
  generateStructuredJson,
  GeminiUnavailableError,
} from "@/lib/gemini/client";
import {
  buildGenerationPrompt,
  SYSTEM_ENGLISH_GENERATOR,
  SYSTEM_GENERATOR,
} from "@/lib/gemini/prompts";
import {
  listeningSetGeminiSchema,
  mcqSetGeminiSchema,
  readingSetGeminiSchema,
  situationalSetGeminiSchema,
  spokenSetGeminiSchema,
  writingSetGeminiSchema,
} from "@/lib/gemini/response-schemas";
import { getFallbackSectionData } from "@/lib/generators/fallback-bank";
import {
  balanceAnswerPositions,
  deduplicateByFingerprint,
  shuffleMcqOptions,
  type ShufflableMcq,
} from "@/lib/generators/question-utils";
import { generateSeed } from "@/lib/prng";
import { checkRateLimit, extractClientKey } from "@/lib/rate-limit";
import {
  generateRequestSchema,
  listeningSetResponseSchema,
  mcqSetResponseSchema,
  readingSetResponseSchema,
  situationalSetResponseSchema,
  spokenSetResponseSchema,
  writingSetResponseSchema,
  type GeneratableSectionId,
} from "@/lib/schemas";

export const runtime = "nodejs";
export const maxDuration = 60;

interface SectionGenerationConfig {
  geminiSchema: Schema;
  zodSchema: z.ZodType<{ items: unknown[] }>;
  maxOutputTokens: number;
  temperature: number;
  hasMcqOptions: boolean;
  preferredModel?: string;
}

/**
 * Only override primary model when explicitly configured via env var.
 * Default stays on gemini-3.1-flash-lite (fast, avoids hidden thinking MAX_TOKENS drain).
 */
const QUESTION_GEN_MODEL = process.env.GEMINI_QUESTION_GEN_MODEL?.trim() || undefined;

const SECTION_CONFIG: Record<GeneratableSectionId, SectionGenerationConfig> = {
  "english-grammar": {
    geminiSchema: mcqSetGeminiSchema,
    zodSchema: mcqSetResponseSchema,
    maxOutputTokens: 3800,
    temperature: 0.2,
    hasMcqOptions: true,
  },
  "english-situational": {
    geminiSchema: situationalSetGeminiSchema,
    zodSchema: situationalSetResponseSchema,
    maxOutputTokens: 4600,
    temperature: 0.25,
    hasMcqOptions: true,
  },
  "english-reading": {
    geminiSchema: readingSetGeminiSchema,
    zodSchema: readingSetResponseSchema,
    maxOutputTokens: 3800,
    temperature: 0.25,
    hasMcqOptions: true,
  },
  "english-listening": {
    geminiSchema: listeningSetGeminiSchema,
    zodSchema: listeningSetResponseSchema,
    maxOutputTokens: 3600,
    temperature: 0.3,
    hasMcqOptions: true,
  },
  "english-spoken": {
    geminiSchema: spokenSetGeminiSchema,
    zodSchema: spokenSetResponseSchema,
    maxOutputTokens: 2400,
    temperature: 0.35,
    hasMcqOptions: false,
  },
  "english-writing": {
    geminiSchema: writingSetGeminiSchema,
    zodSchema: writingSetResponseSchema,
    maxOutputTokens: 3400,
    temperature: 0.3,
    hasMcqOptions: false,
  },
  "cognitive-deductive": {
    geminiSchema: mcqSetGeminiSchema,
    zodSchema: mcqSetResponseSchema,
    maxOutputTokens: 3200,
    temperature: 0.15,
    hasMcqOptions: true,
  },
  "ai-literacy-mcq": {
    geminiSchema: mcqSetGeminiSchema,
    zodSchema: mcqSetResponseSchema,
    maxOutputTokens: 8192,
    temperature: 0.25,
    hasMcqOptions: true,
    preferredModel: QUESTION_GEN_MODEL,
  },
  "technical-mcq": {
    geminiSchema: mcqSetGeminiSchema,
    zodSchema: mcqSetResponseSchema,
    maxOutputTokens: 6800,
    temperature: 0.15,
    hasMcqOptions: true,
    preferredModel: QUESTION_GEN_MODEL,
  },
};

function postProcessItems(
  rawItems: unknown[],
  hasMcqOptions: boolean,
  excludeIds: string[] = []
): unknown[] {
  const deduped = deduplicateByFingerprint(
    rawItems as Array<{ id?: string; topic?: string; question?: string }>,
    excludeIds
  );
  const itemsToUse = deduped.length > 0 ? deduped : rawItems;

  if (!hasMcqOptions) {
    return itemsToUse;
  }

  const seed = generateSeed();
  const shuffled = (itemsToUse as ShufflableMcq[]).map((item, idx) =>
    shuffleMcqOptions(item, seed + idx * 31)
  );
  return balanceAnswerPositions(shuffled, seed + 97);
}

let aiLiteracySetCursor = 0;

export async function POST(request: Request) {
  const clientKey = extractClientKey(request);
  const limit = checkRateLimit(clientKey);
  if (!limit.allowed) {
    let sectionIdFallback: GeneratableSectionId | null = null;
    try {
      const body = (await request.json()) as { sectionId?: string };
      const check = generateRequestSchema.safeParse(body);
      if (check.success) sectionIdFallback = check.data.sectionId;
    } catch {
      // Ignore parse failure on rate-limited path
    }

    if (sectionIdFallback) {
      const fallback = getFallbackSectionData(sectionIdFallback);
      const processed = postProcessItems(
        fallback.items,
        SECTION_CONFIG[sectionIdFallback].hasMcqOptions
      );
      return NextResponse.json(
        {
          source: "fallback",
          notice:
            limit.reason === "daily_cap"
              ? "Daily AI quota reached; serving offline question bank."
              : "Too many requests right now; serving offline question bank.",
          items: processed,
        },
        {
          status: 200,
          headers: { "Retry-After": String(limit.retryAfterSeconds) },
        }
      );
    }

    return NextResponse.json(
      { error: "Rate limit reached. Please try again shortly." },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSeconds) },
      }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  const parsed = generateRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid generation request." },
      { status: 400 }
    );
  }

  const { sectionId, difficulty, topicFocus, excludeIds } = parsed.data;
  const config = SECTION_CONFIG[sectionId];
  const setIndex =
    sectionId === "ai-literacy-mcq"
      ? ((aiLiteracySetCursor++ % 15) + 1)
      : 1;

  const systemInstruction = sectionId.startsWith("english-")
    ? SYSTEM_ENGLISH_GENERATOR
    : SYSTEM_GENERATOR;

  try {
    const result = await generateStructuredJson({
      systemInstruction,
      prompt: buildGenerationPrompt(
        sectionId,
        difficulty,
        topicFocus,
        setIndex,
        excludeIds
      ),
      responseSchema: config.geminiSchema,
      zodSchema: config.zodSchema,
      temperature: config.temperature,
      maxOutputTokens: config.maxOutputTokens,
      timeoutMs: 22_000,
      preferredModel: config.preferredModel,
    });

    const processed = postProcessItems(
      result.data.items,
      config.hasMcqOptions,
      excludeIds
    );

    return NextResponse.json({
      source: "gemini",
      model: result.model,
      retried: result.retried,
      items: processed,
    });
  } catch (error) {
    if (!(error instanceof GeminiUnavailableError)) {
      console.error("[api/gemini/generate]", error instanceof Error ? error.message : "unknown error");
    }
    const fallback = getFallbackSectionData(sectionId);
    const processed = postProcessItems(fallback.items, config.hasMcqOptions);
    const reason =
      error instanceof GeminiUnavailableError
        ? "Offline mode active; serving verified question bank."
        : "Could not reach AI generator; serving verified offline bank.";

    return NextResponse.json({
      source: "fallback",
      notice: reason,
      items: processed,
    });
  }
}
