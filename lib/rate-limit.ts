interface Bucket {
  tokens: number;
  lastRefillMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
  reason?: "minute_limit" | "daily_cap";
}

const buckets = new Map<string, Bucket>();
let dailyCounter = {
  dateKey: "",
  count: 0,
};

function getUtcDayKey(nowMs: number): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

function getLimitPerMinute(): number {
  const raw = Number(process.env.GEMINI_RATE_LIMIT_PER_MIN ?? "10");
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 10;
}

function getDailyCap(): number {
  const raw = Number(process.env.GEMINI_DAILY_CAP ?? "250");
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 250;
}

/**
 * In-memory per-IP/session token bucket plus global daily cap to protect
 * a shared Gemini API key across 50+ concurrent students.
 */
export function checkRateLimit(
  identifier: string,
  nowMs = Date.now()
): RateLimitResult {
  const dayKey = getUtcDayKey(nowMs);
  if (dailyCounter.dateKey !== dayKey) {
    dailyCounter = { dateKey: dayKey, count: 0 };
  }

  const dailyCap = getDailyCap();
  if (dailyCounter.count >= dailyCap) {
    const nextMidnight = new Date(`${dayKey}T00:00:00Z`).getTime() + 86_400_000;
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(60, Math.ceil((nextMidnight - nowMs) / 1000)),
      reason: "daily_cap",
    };
  }

  const limit = getLimitPerMinute();
  const refillPerMs = limit / 60_000;

  const existing = buckets.get(identifier);
  if (!existing) {
    buckets.set(identifier, { tokens: Math.max(0, limit - 1), lastRefillMs: nowMs });
    dailyCounter.count += 1;
    return { allowed: true, remaining: Math.max(0, limit - 1), retryAfterSeconds: 0 };
  }

  const elapsed = Math.max(0, nowMs - existing.lastRefillMs);
  const refilled = Math.min(limit, existing.tokens + elapsed * refillPerMs);

  if (refilled < 1) {
    const neededMs = (1 - refilled) / refillPerMs;
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil(neededMs / 1000)),
      reason: "minute_limit",
    };
  }

  existing.tokens = refilled - 1;
  existing.lastRefillMs = nowMs;
  buckets.set(identifier, existing);
  dailyCounter.count += 1;

  if (buckets.size > 500) {
    const cutoff = nowMs - 10 * 60_000;
    for (const [key, bucket] of buckets.entries()) {
      if (bucket.lastRefillMs < cutoff) {
        buckets.delete(key);
      }
    }
  }

  return {
    allowed: true,
    remaining: Math.floor(existing.tokens),
    retryAfterSeconds: 0,
  };
}

export function extractClientKey(request: Request): string {
  const sessionId = request.headers.get("x-session-id")?.trim();
  const forwarded = request.headers.get("x-forwarded-for");
  const ip =
    (forwarded ? forwarded.split(",")[0]?.trim() : undefined) ||
    request.headers.get("x-real-ip")?.trim() ||
    "local-client";
  return sessionId ? `${ip}:${sessionId.slice(0, 32)}` : ip;
}

export function resetRateLimitState(): void {
  buckets.clear();
  dailyCounter = { dateKey: "", count: 0 };
}
