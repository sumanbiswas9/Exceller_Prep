import { getRedis } from "./redis";

export type FeatureFlagName =
  | "ai_generation"
  | "assistant"
  | "run"
  | "submit"
  | "speech_eval"
  | "writing_eval"
  | "maintenance";

export type FeatureFlagMap = Record<FeatureFlagName, boolean>;

const DEFAULT_FLAGS: FeatureFlagMap = {
  ai_generation: true,
  assistant: true,
  run: true,
  submit: true,
  speech_eval: true,
  writing_eval: true,
  maintenance: false,
};

const FLAGS_KEY = "config:feature_flags";
let cached: { data: FeatureFlagMap; expiresAt: number } | null = null;

export async function getFeatureFlags(): Promise<FeatureFlagMap> {
  const now = Date.now();
  if (cached && cached.expiresAt > now) return cached.data;

  try {
    const raw = await getRedis().get(FLAGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<FeatureFlagMap>;
      const merged: FeatureFlagMap = { ...DEFAULT_FLAGS, ...parsed };
      cached = { data: merged, expiresAt: now + 15_000 };
      return merged;
    }
  } catch {
    // Graceful degradation to defaults if Redis unavailable
  }

  cached = { data: { ...DEFAULT_FLAGS }, expiresAt: now + 15_000 };
  return cached.data;
}

export async function setFeatureFlags(
  updates: Partial<FeatureFlagMap>
): Promise<FeatureFlagMap> {
  const current = await getFeatureFlags();
  const next: FeatureFlagMap = { ...current, ...updates };
  await getRedis().set(FLAGS_KEY, JSON.stringify(next));
  cached = { data: next, expiresAt: Date.now() + 15_000 };
  return next;
}

export function clearFeatureFlagsCache(): void {
  cached = null;
}
