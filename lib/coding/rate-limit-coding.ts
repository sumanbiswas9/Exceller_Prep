import { CODING_CONFIG } from "./config";

interface Bucket {
  tokens: number;
  lastRefillMs: number;
}

export interface CodingRateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
  remaining: number;
}

export type CodingRateLimitAction = "run" | "submit" | "assistant" | "debug-generate";

const ACTION_LIMIT_PER_MIN: Record<CodingRateLimitAction, number> = {
  run: CODING_CONFIG.rateLimits.runPerMin,
  submit: CODING_CONFIG.rateLimits.submitPerMin,
  assistant: CODING_CONFIG.rateLimits.assistantPerMin,
  "debug-generate": CODING_CONFIG.rateLimits.debugGeneratePerMin,
};

const buckets = new Map<string, Bucket>();

export function checkCodingRateLimit(
  action: CodingRateLimitAction,
  clientKey: string,
  nowMs = Date.now()
): CodingRateLimitResult {
  const limit = ACTION_LIMIT_PER_MIN[action];
  const key = `${action}:${clientKey}`;
  const refillPerMs = limit / 60_000;

  const existing = buckets.get(key);
  if (!existing) {
    buckets.set(key, { tokens: Math.max(0, limit - 1), lastRefillMs: nowMs });
    return { allowed: true, retryAfterSeconds: 0, remaining: Math.max(0, limit - 1) };
  }

  const elapsed = Math.max(0, nowMs - existing.lastRefillMs);
  const refilled = Math.min(limit, existing.tokens + elapsed * refillPerMs);

  if (refilled < 1) {
    const waitMs = (1 - refilled) / refillPerMs;
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil(waitMs / 1000)),
      remaining: 0,
    };
  }

  existing.tokens = refilled - 1;
  existing.lastRefillMs = nowMs;
  buckets.set(key, existing);

  if (buckets.size > 1000) {
    const cutoff = nowMs - 10 * 60_000;
    for (const [k, b] of buckets.entries()) {
      if (b.lastRefillMs < cutoff) buckets.delete(k);
    }
  }

  return { allowed: true, retryAfterSeconds: 0, remaining: Math.floor(existing.tokens) };
}

interface CachedExecution<T> {
  value: T;
  expiresAt: number;
}

const idempotencyCache = new Map<string, CachedExecution<unknown>>();

export function getCachedExecution<T>(key: string, nowMs = Date.now()): T | null {
  const entry = idempotencyCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= nowMs) {
    idempotencyCache.delete(key);
    return null;
  }
  return entry.value as T;
}

export function setCachedExecution<T>(
  key: string,
  value: T,
  ttlMs = CODING_CONFIG.execution.idempotencyTtlMs,
  nowMs = Date.now()
): void {
  idempotencyCache.set(key, { value, expiresAt: nowMs + ttlMs });
  if (idempotencyCache.size > 300) {
    for (const [k, v] of idempotencyCache.entries()) {
      if (v.expiresAt <= nowMs) idempotencyCache.delete(k);
    }
  }
}

export function resetCodingRateLimitAndCache(): void {
  buckets.clear();
  idempotencyCache.clear();
}
