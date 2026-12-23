import { GoogleGenAI, type Schema } from "@google/genai";
import type { z } from "zod";
import { recordAiTokenUsage } from "@/lib/infra/ai-usage";

export interface StructuredCallOptions<T> {
  systemInstruction: string;
  prompt: string;
  responseSchema: Schema;
  zodSchema: z.ZodType<T>;
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
  /** Optional primary model override prepended ahead of the default failover chain. */
  preferredModel?: string;
}

export interface StructuredCallResult<T> {
  data: T;
  model: string;
  retried: boolean;
  attempts: number;
}

export class GeminiUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GeminiUnavailableError";
  }
}

const DEFAULT_FALLBACK_MODELS = [
  "gemini-3.1-flash-lite",
  "gemini-3.5-flash",
  "gemini-flash-lite-latest",
  "gemini-3.5-flash-lite",
] as const;

export function getGeminiModel(): string {
  const configured = process.env.GEMINI_MODEL?.trim();
  return configured && configured.length > 0
    ? configured
    : "gemini-3.1-flash-lite";
}

export function getGeminiModelChain(): string[] {
  const primary = getGeminiModel();
  const extraRaw = process.env.GEMINI_FALLBACK_MODELS?.trim();
  const extras = extraRaw
    ? extraRaw
        .split(",")
        .map((m) => m.trim())
        .filter(Boolean)
    : DEFAULT_FALLBACK_MODELS;
  return Array.from(new Set([primary, ...extras]));
}

export function getGeminiKeyStatus(): {
  configured: boolean;
  model: string;
  reason?: string;
} {
  const model = getGeminiModel();
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return { configured: false, model, reason: "GEMINI_API_KEY is missing." };
  }
  if (apiKey === "your_gemini_api_key_here") {
    return {
      configured: false,
      model,
      reason: "GEMINI_API_KEY is still set to the example placeholder.",
    };
  }
  return { configured: true, model };
}

function getClient(): GoogleGenAI {
  const status = getGeminiKeyStatus();
  if (!status.configured) {
    throw new GeminiUnavailableError(
      status.reason ?? "GEMINI_API_KEY is not configured on the server."
    );
  }
  return new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY!.trim() });
}

function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("```")) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();
  }
  return trimmed;
}

function isRetryableStatus(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  return /\b(429|503|RESOURCE_EXHAUSTED|UNAVAILABLE|deadline|timeout|aborted)\b/i.test(msg);
}

function shouldFailoverModel(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  return /\b(404|429|503|NOT_FOUND|RESOURCE_EXHAUSTED|UNAVAILABLE|high demand|timeout|aborted)\b/i.test(
    msg
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    globalThis.setTimeout(resolve, ms);
  });
}

let devGeminiCallCount = 0;

/**
 * Calls Gemini with strict JSON responseSchema, Zod validation, request timeout,
 * exponential backoff on 429/503, automatic fallback model failover, and
 * 1 schema-repair retry.
 */
export async function generateStructuredJson<T>(
  options: StructuredCallOptions<T>
): Promise<StructuredCallResult<T>> {
  const client = getClient();
  const baseChain = getGeminiModelChain();
  const modelChain = options.preferredModel
    ? Array.from(new Set([options.preferredModel.trim(), ...baseChain]))
    : baseChain;
  const timeoutMs = options.timeoutMs ?? 25_000;
  let lastError: unknown;
  let totalCalls = 0;

  for (const model of modelChain) {
    for (let schemaAttempt = 0; schemaAttempt < 2; schemaAttempt++) {
      const prompt =
        schemaAttempt === 0
          ? options.prompt
          : `${options.prompt}\n\nIMPORTANT: Your previous response failed schema validation. Return ONLY valid JSON matching every required property and constraint.`;

      for (let backoffAttempt = 0; backoffAttempt < 2; backoffAttempt++) {
        totalCalls += 1;
        if (process.env.NODE_ENV !== "production") {
          devGeminiCallCount += 1;
          console.info(
            `[gemini] call #${devGeminiCallCount} model=${model} schemaAttempt=${schemaAttempt + 1} try=${backoffAttempt + 1}`
          );
        }

        const controller = new AbortController();
        const timeoutId = globalThis.setTimeout(() => controller.abort(), timeoutMs);

        try {
          const response = await client.models.generateContent({
            model,
            contents: prompt,
            config: {
              systemInstruction: options.systemInstruction,
              temperature: options.temperature ?? 0.25,
              maxOutputTokens: options.maxOutputTokens ?? 4096,
              responseMimeType: "application/json",
              responseSchema: options.responseSchema,
              abortSignal: controller.signal,
            },
          });

          const text = response.text;
          const usageMeta = response.usageMetadata;
          const inTok =
            usageMeta?.promptTokenCount ?? Math.ceil((options.systemInstruction.length + prompt.length) / 4);
          const outTok =
            usageMeta?.candidatesTokenCount ?? Math.ceil((text?.length ?? 0) / 4);
          const totalTok = usageMeta?.totalTokenCount ?? inTok + outTok;

          // Fire-and-forget token consumption log grouped by model
          void recordAiTokenUsage({
            model,
            inputTokens: inTok,
            outputTokens: outTok,
            totalTokens: totalTok,
            estimated: !usageMeta?.totalTokenCount,
          });

          if (!text) {
            lastError = new Error("Empty response returned from Gemini.");
            // Fail over immediately to next model (e.g. if current model exhausted MAX_TOKENS on hidden thinking)
            schemaAttempt = 2;
            break;
          }

          const parsed: unknown = JSON.parse(extractJsonText(text));
          const validated = options.zodSchema.safeParse(parsed);
          if (validated.success) {
            return {
              data: validated.data,
              model,
              retried: totalCalls > 1,
              attempts: totalCalls,
            };
          }
          lastError = validated.error;
          break;
        } catch (error) {
          lastError = error;
          if (isRetryableStatus(error) && backoffAttempt === 0) {
            await sleep(450);
            continue;
          }
          if (error instanceof SyntaxError) {
            break;
          }
          if (shouldFailoverModel(error)) {
            // Break out to try the next healthy model in the chain
            schemaAttempt = 2;
            break;
          }
          throw error;
        } finally {
          globalThis.clearTimeout(timeoutId);
        }
      }
    }
  }

  throw new Error(
    `Gemini structured output failed across models (${modelChain.join(", ")}): ${
      lastError instanceof Error ? lastError.message : String(lastError)
    }`
  );
}
