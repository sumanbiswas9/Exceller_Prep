import { getRedis } from "./redis";

export interface PooledQuestionSet<T = unknown> {
  setId: string;
  poolKey: string;
  items: T[];
  createdAt: string;
  source: "gemini" | "fallback";
}

const POOL_TTL_SECONDS = 60 * 60 * 24; // 24h hot Redis cache
const LOCK_TTL_SECONDS = 30;

export function buildPoolKey(moduleId: string, topic: string, difficulty: string | number): string {
  return `pool:${moduleId}:${topic}:${difficulty}`;
}

/**
 * Draws an unseen question set from the shared Redis pool, skipping any
 * recently seen setIds sent by the client.
 */
export async function drawFromPool<T>(
  poolKey: string,
  excludeSetIds: readonly string[] = []
): Promise<PooledQuestionSet<T> | null> {
  const redis = getRedis();
  const rawList = await redis.lrange(poolKey, 0, 19);
  if (rawList.length === 0) return null;

  const excluded = new Set(excludeSetIds);
  const candidates: PooledQuestionSet<T>[] = [];
  for (const raw of rawList) {
    try {
      const parsed = JSON.parse(raw) as PooledQuestionSet<T>;
      if (!excluded.has(parsed.setId)) {
        candidates.push(parsed);
      }
    } catch {
      // Skip malformed entry
    }
  }

  const pickPool = candidates.length > 0 ? candidates : [];
  if (pickPool.length === 0) return null;
  const idx = Math.floor(Math.random() * pickPool.length);
  return pickPool[idx] ?? null;
}

/**
 * Stores a validated question set into the shared Redis pool (capped at 20 sets).
 */
export async function pushToPool<T>(set: PooledQuestionSet<T>): Promise<void> {
  const redis = getRedis();
  await redis.lpush(set.poolKey, JSON.stringify(set));
  await redis.ltrim(set.poolKey, 0, 19);
  await redis.expire(set.poolKey, POOL_TTL_SECONDS);
}

/**
 * Single-flight lock so concurrent cache misses trigger at most ONE Gemini refill.
 */
export async function acquirePoolRefillLock(poolKey: string): Promise<boolean> {
  const redis = getRedis();
  return redis.set(`lock:${poolKey}`, "1", { ex: LOCK_TTL_SECONDS, nx: true });
}

export async function releasePoolRefillLock(poolKey: string): Promise<void> {
  const redis = getRedis();
  await redis.del(`lock:${poolKey}`);
}
