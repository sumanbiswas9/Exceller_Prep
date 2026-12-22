import type { MotionObject, MotionRoundOutcome, MotionWorldConfig } from "./types";

export function evaluateMotionRound(params: {
  round: number;
  config: MotionWorldConfig;
  objects: readonly MotionObject[];
  selectedIds: readonly number[];
  reactionTimesMs: readonly number[];
  elapsedMs: number;
}): MotionRoundOutcome {
  const targetIds = params.objects
    .filter((o) => o.isTarget)
    .map((o) => o.id);
  const targetSet = new Set(targetIds);
  const uniqueSelected = Array.from(new Set(params.selectedIds));

  let hits = 0;
  let falsePositives = 0;
  for (const id of uniqueSelected) {
    if (targetSet.has(id)) hits += 1;
    else falsePositives += 1;
  }
  const misses = Math.max(0, targetIds.length - hits);

  return {
    round: params.round,
    seed: params.config.seed,
    tier: params.config.tier,
    targetsTotal: targetIds.length,
    hits,
    misses,
    falsePositives,
    selectedIds: uniqueSelected,
    targetIds,
    reactionTimesMs: [...params.reactionTimesMs],
    timeLimitMs: params.config.responseTimeLimitSec * 1000,
    elapsedMs: Math.max(0, Math.round(params.elapsedMs)),
  };
}
