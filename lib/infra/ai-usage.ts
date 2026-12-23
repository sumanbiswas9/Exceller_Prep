import { getRedis } from "./redis";

export const AI_USAGE_RING_KEY = "obs:ai:usage:ring";
const AI_USAGE_RING_CAP = 2000;

export interface AiUsageRecord {
  model: string;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  estimated?: boolean;
  ts: string;
}

export interface ModelUsageSummary {
  model: string;
  calls: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  sharePct: number;
  estimatedCostUsd: number;
}

export interface AiUsageAggregate {
  totalCalls: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalTokens: number;
  todayCalls: number;
  todayTokens: number;
  dailyBudgetTokens: number;
  dailyBudgetUsedPct: number;
  estimatedTotalCostUsd: number;
  byModel: ModelUsageSummary[];
}

/**
 * Reference per-1M-token pricing (USD) for rough cost visibility only.
 * Adjust when Google updates API pricing tiers.
 */
const MODEL_PRICE_PER_1M: Record<string, { in: number; out: number }> = {
  "gemini-3.5-flash": { in: 0.3, out: 2.5 },
  "gemini-3.1-flash-lite": { in: 0.1, out: 0.4 },
  "gemini-3.5-flash-lite": { in: 0.1, out: 0.4 },
  "gemini-flash-lite-latest": { in: 0.1, out: 0.4 },
  "gemini-2.5-flash": { in: 0.3, out: 2.5 },
  "gemini-2.5-pro": { in: 1.25, out: 10.0 },
};

const DEFAULT_PRICE = { in: 0.15, out: 0.6 };

export function estimateModelCostUsd(
  model: string,
  inputTokens: number,
  outputTokens: number
): number {
  const rate = MODEL_PRICE_PER_1M[model] ?? DEFAULT_PRICE;
  const cost = (inputTokens / 1_000_000) * rate.in + (outputTokens / 1_000_000) * rate.out;
  return Math.round(cost * 10000) / 10000;
}

/**
 * Non-blocking recorder saving real Gemini usageMetadata into a capped Redis ring buffer.
 */
export async function recordAiTokenUsage(params: {
  model: string;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  estimated?: boolean;
}): Promise<void> {
  const record: AiUsageRecord = {
    model: params.model,
    inputTokens: Math.max(0, Math.round(params.inputTokens)),
    outputTokens: Math.max(0, Math.round(params.outputTokens)),
    totalTokens: Math.max(0, Math.round(params.totalTokens)),
    estimated: params.estimated || undefined,
    ts: new Date().toISOString(),
  };

  try {
    const redis = getRedis();
    await redis.lpush(AI_USAGE_RING_KEY, JSON.stringify(record));
    await redis.ltrim(AI_USAGE_RING_KEY, 0, AI_USAGE_RING_CAP - 1);
  } catch {
    // Non-blocking: never fail student requests on telemetry write issues
  }
}

/**
 * Pure aggregator grouping AI token consumption strictly by model.
 */
export function summarizeAiUsage(
  records: readonly AiUsageRecord[],
  now = new Date(),
  dailyBudgetTokens = Number(process.env.GEMINI_DAILY_TOKEN_CAP ?? "250000") || 250_000
): AiUsageAggregate {
  const todayUtcKey = now.toISOString().slice(0, 10);
  const map = new Map<
    string,
    { calls: number; inputTokens: number; outputTokens: number; totalTokens: number }
  >();

  let totalCalls = 0;
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let totalTokens = 0;
  let todayCalls = 0;
  let todayTokens = 0;

  for (const r of records) {
    totalCalls += 1;
    totalInputTokens += r.inputTokens;
    totalOutputTokens += r.outputTokens;
    totalTokens += r.totalTokens;

    if (r.ts && r.ts.slice(0, 10) === todayUtcKey) {
      todayCalls += 1;
      todayTokens += r.totalTokens;
    }

    const cur = map.get(r.model) ?? {
      calls: 0,
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
    };
    cur.calls += 1;
    cur.inputTokens += r.inputTokens;
    cur.outputTokens += r.outputTokens;
    cur.totalTokens += r.totalTokens;
    map.set(r.model, cur);
  }

  let estimatedTotalCostUsd = 0;
  const byModel: ModelUsageSummary[] = Array.from(map.entries())
    .map(([model, d]) => {
      const estimatedCostUsd = estimateModelCostUsd(model, d.inputTokens, d.outputTokens);
      estimatedTotalCostUsd += estimatedCostUsd;
      return {
        model,
        calls: d.calls,
        inputTokens: d.inputTokens,
        outputTokens: d.outputTokens,
        totalTokens: d.totalTokens,
        sharePct:
          totalTokens > 0 ? Math.round((d.totalTokens / totalTokens) * 1000) / 10 : 0,
        estimatedCostUsd,
      };
    })
    .sort((a, b) => b.totalTokens - a.totalTokens);

  return {
    totalCalls,
    totalInputTokens,
    totalOutputTokens,
    totalTokens,
    todayCalls,
    todayTokens,
    dailyBudgetTokens,
    dailyBudgetUsedPct:
      dailyBudgetTokens > 0
        ? Math.min(100, Math.round((todayTokens / dailyBudgetTokens) * 1000) / 10)
        : 0,
    estimatedTotalCostUsd: Math.round(estimatedTotalCostUsd * 10000) / 10000,
    byModel,
  };
}
