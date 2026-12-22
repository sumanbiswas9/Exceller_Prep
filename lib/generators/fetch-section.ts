"use client";

import { buildCacheKey, getCachedSet, setCachedSet } from "@/lib/cache";
import type { DifficultyTier } from "@/lib/constants";
import { questionFingerprint } from "@/lib/hash";
import type { GeneratableSectionId } from "@/lib/schemas";
import { deduplicateByFingerprint } from "./question-utils";

export interface FetchedSectionResult<T> {
  items: T[];
  source: "gemini" | "fallback" | "cache";
  cachedOrigin?: "gemini" | "fallback";
  notice?: string;
}

const inflight = new Map<string, Promise<FetchedSectionResult<unknown>>>();
let devActionCount = 0;

interface RawGenerateResponse {
  source: "gemini" | "fallback";
  notice?: string;
  items: unknown[];
}

function getClientSessionId(): string {
  if (typeof window === "undefined") return "ssr";
  const key = "exceller_session_id";
  try {
    let existing = window.sessionStorage.getItem(key);
    if (!existing) {
      existing =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `s_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
      window.sessionStorage.setItem(key, existing);
    }
    return existing;
  } catch {
    return "anon";
  }
}

export async function fetchSectionSet<
  T extends { id?: string; topic?: string; question?: string }
>(options: {
  sectionId: GeneratableSectionId;
  difficulty: DifficultyTier;
  topicFocus?: string;
  excludeIds?: string[];
  forceRefresh?: boolean;
  signal?: AbortSignal;
}): Promise<FetchedSectionResult<T>> {
  const key = buildCacheKey(
    options.sectionId,
    options.topicFocus ?? "default",
    options.difficulty
  );

  if (!options.forceRefresh) {
    const cached = await getCachedSet<T[]>(key);
    if (cached && Array.isArray(cached.data) && cached.data.length > 0) {
      if (process.env.NODE_ENV !== "production") {
        console.info(`[fetch-section] cache hit for ${key} (0 API calls)`);
      }
      return {
        items: cached.data,
        source: "cache",
        cachedOrigin: cached.source,
      };
    }
  }

  let promise = inflight.get(key) as Promise<FetchedSectionResult<T>> | undefined;
  if (!promise) {
    promise = (async (): Promise<FetchedSectionResult<T>> => {
      try {
        if (process.env.NODE_ENV !== "production") {
          devActionCount += 1;
          console.info(`[fetch-section] API request #${devActionCount} -> ${key}`);
        }

        const controller = new AbortController();
        const timeoutId = globalThis.setTimeout(() => controller.abort(), 30_000);

        let response: Response;
        try {
          response = await fetch("/api/gemini/generate", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-session-id": getClientSessionId(),
            },
            body: JSON.stringify({
              sectionId: options.sectionId,
              difficulty: options.difficulty,
              topicFocus: options.topicFocus,
              excludeIds: options.excludeIds?.slice(-30),
            }),
            signal: controller.signal,
          });
        } finally {
          globalThis.clearTimeout(timeoutId);
        }

        if (!response.ok) {
          throw new Error("Unable to load questions right now. Please retry.");
        }

        const data = (await response.json()) as RawGenerateResponse;
        const rawItems = Array.isArray(data.items) ? (data.items as T[]) : [];

        const normalized = rawItems.map((item, idx) => {
          const stem = item.question ?? item.id ?? `item-${idx}`;
          const topic = item.topic ?? options.sectionId;
          const id =
            item.id && item.id.trim().length > 0
              ? item.id
              : questionFingerprint(stem, topic);
          return { ...item, id };
        });

        const deduped = deduplicateByFingerprint(normalized, options.excludeIds);
        const finalItems =
          deduped.length >= Math.min(3, normalized.length) ? deduped : normalized;

        await setCachedSet(key, finalItems, data.source);

        return {
          items: finalItems,
          source: data.source,
          notice: data.notice,
        };
      } finally {
        inflight.delete(key);
      }
    })();

    inflight.set(key, promise as Promise<FetchedSectionResult<unknown>>);
  }

  // Respect caller AbortSignal without aborting shared in-flight fetch for siblings
  if (!options.signal) {
    return promise;
  }

  if (options.signal.aborted) {
    throw new DOMException("Aborted", "AbortError");
  }

  return new Promise<FetchedSectionResult<T>>((resolve, reject) => {
    const onAbort = () => reject(new DOMException("Aborted", "AbortError"));
    options.signal?.addEventListener("abort", onAbort, { once: true });
    promise
      .then(resolve, reject)
      .finally(() => {
        options.signal?.removeEventListener("abort", onAbort);
      });
  });
}

export function getClientSessionHeader(): Record<string, string> {
  return { "x-session-id": getClientSessionId() };
}
