import type { ReadinessBand } from "./constants";
import { clamp } from "./utils";

export interface McqScorableItem {
  id: string;
  topic: string;
  correctIndex: number;
}

export interface TopicBreakdown {
  topic: string;
  total: number;
  correct: number;
  accuracyPct: number;
}

export interface McqScoreResult {
  total: number;
  correct: number;
  wrong: number;
  unanswered: number;
  score: number;
  accuracyPct: number;
  elapsedSeconds: number;
  avgSecondsPerItem: number;
  perTopic: TopicBreakdown[];
  strengths: string[];
  weaknesses: string[];
  readinessBand: ReadinessBand;
}

export interface CognitiveRoundMetric {
  round: number;
  tier: number;
  targetsTotal: number;
  hits: number;
  misses: number;
  falsePositives: number;
  reactionTimesMs: number[];
  timeLimitMs: number;
  elapsedMs: number;
}

export interface CognitiveSessionReport {
  roundsCompleted: number;
  totalTargets: number;
  totalHits: number;
  totalMisses: number;
  totalFalsePositives: number;
  accuracyPct: number;
  missRatePct: number;
  falsePositiveRatePct: number;
  meanReactionMs: number;
  sdReactionMs: number;
  consistencyIndex: number;
  fatigueDropOffPct: number;
  compositeScore: number;
  levelReached: number;
  readinessBand: ReadinessBand;
  perRound: Array<{
    round: number;
    tier: number;
    accuracyPct: number;
    avgReactionMs: number;
    falsePositives: number;
    misses: number;
    roundScore: number;
  }>;
}

export function getReadinessBand(score: number): ReadinessBand {
  if (score >= 82) return "Exceeds Benchmark";
  if (score >= 65) return "Meets Benchmark";
  if (score >= 48) return "Developing";
  return "Needs Practice";
}

function roundTo(value: number, decimals = 1): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((acc, v) => acc + v, 0) / values.length;
}

function stdDev(values: number[]): number {
  if (values.length <= 1) return 0;
  const avg = mean(values);
  const variance =
    values.reduce((acc, v) => acc + Math.pow(v - avg, 2), 0) / values.length;
  return Math.sqrt(variance);
}

/**
 * Standard no-negative-marking MCQ scoring with per-topic diagnostics.
 */
export function scoreMcqSet(
  items: readonly McqScorableItem[],
  answers: Record<string, number | undefined>,
  elapsedSeconds: number
): McqScoreResult {
  const total = items.length;
  let correct = 0;
  let wrong = 0;
  let unanswered = 0;

  const topicMap = new Map<string, { total: number; correct: number }>();

  for (const item of items) {
    const entry = topicMap.get(item.topic) ?? { total: 0, correct: 0 };
    entry.total += 1;

    const chosen = answers[item.id];
    if (chosen === undefined || chosen < 0) {
      unanswered += 1;
    } else if (chosen === item.correctIndex) {
      correct += 1;
      entry.correct += 1;
    } else {
      wrong += 1;
    }

    topicMap.set(item.topic, entry);
  }

  const accuracyPct = total > 0 ? roundTo((correct / total) * 100) : 0;
  const perTopic: TopicBreakdown[] = Array.from(topicMap.entries()).map(
    ([topic, data]) => ({
      topic,
      total: data.total,
      correct: data.correct,
      accuracyPct: data.total > 0 ? roundTo((data.correct / data.total) * 100) : 0,
    })
  );

  const sortedTopics = [...perTopic].sort((a, b) => b.accuracyPct - a.accuracyPct);
  const strengths = sortedTopics
    .filter((t) => t.accuracyPct >= 70)
    .map((t) => t.topic);
  const weaknesses = sortedTopics
    .filter((t) => t.accuracyPct < 60)
    .map((t) => t.topic);

  const safeElapsed = Math.max(0, elapsedSeconds);
  const avgSecondsPerItem = total > 0 ? roundTo(safeElapsed / total) : 0;

  return {
    total,
    correct,
    wrong,
    unanswered,
    score: Math.round(accuracyPct),
    accuracyPct,
    elapsedSeconds: Math.round(safeElapsed),
    avgSecondsPerItem,
    perTopic,
    strengths,
    weaknesses,
    readinessBand: getReadinessBand(accuracyPct),
  };
}

/**
 * Psychometric single-round score: 70% accuracy + 30% speed - false-positive penalty.
 */
export function scoreCognitiveRound(metric: CognitiveRoundMetric): number {
  const denom = Math.max(1, metric.targetsTotal);
  const accuracy = clamp(metric.hits / denom, 0, 1);
  const speedRatio =
    metric.timeLimitMs > 0
      ? clamp(1 - metric.elapsedMs / metric.timeLimitMs, 0, 1)
      : 0.5;
  const fpPenalty = Math.min(0.35, (metric.falsePositives / denom) * 0.15);

  const normalized = clamp(accuracy * 0.7 + speedRatio * 0.3 - fpPenalty, 0, 1);
  return roundTo(normalized * 100);
}

/**
 * Hiring-grade psychometric session summary across cognitive rounds.
 * Reports latency mean/SD, consistency index, false-positive rate, and fatigue drop-off.
 */
export function scoreCognitiveSession(
  rounds: readonly CognitiveRoundMetric[]
): CognitiveSessionReport {
  if (rounds.length === 0) {
    return {
      roundsCompleted: 0,
      totalTargets: 0,
      totalHits: 0,
      totalMisses: 0,
      totalFalsePositives: 0,
      accuracyPct: 0,
      missRatePct: 0,
      falsePositiveRatePct: 0,
      meanReactionMs: 0,
      sdReactionMs: 0,
      consistencyIndex: 0,
      fatigueDropOffPct: 0,
      compositeScore: 0,
      levelReached: 1,
      readinessBand: "Needs Practice",
      perRound: [],
    };
  }

  let totalTargets = 0;
  let totalHits = 0;
  let totalMisses = 0;
  let totalFalsePositives = 0;
  let levelReached = 1;
  const allReactions: number[] = [];

  const perRound = rounds.map((r) => {
    totalTargets += r.targetsTotal;
    totalHits += r.hits;
    totalMisses += r.misses;
    totalFalsePositives += r.falsePositives;
    levelReached = Math.max(levelReached, r.tier);
    allReactions.push(...r.reactionTimesMs.filter((ms) => ms > 0));

    const roundAcc = r.targetsTotal > 0 ? (r.hits / r.targetsTotal) * 100 : 0;
    return {
      round: r.round,
      tier: r.tier,
      accuracyPct: roundTo(roundAcc),
      avgReactionMs: Math.round(mean(r.reactionTimesMs)),
      falsePositives: r.falsePositives,
      misses: r.misses,
      roundScore: scoreCognitiveRound(r),
    };
  });

  const denom = Math.max(1, totalTargets);
  const accuracyPct = roundTo((totalHits / denom) * 100);
  const missRatePct = roundTo((totalMisses / denom) * 100);
  const totalSelections = Math.max(1, totalHits + totalFalsePositives);
  const falsePositiveRatePct = roundTo((totalFalsePositives / totalSelections) * 100);

  const meanReactionMs = Math.round(mean(allReactions));
  const sdReactionMs = Math.round(stdDev(allReactions));

  const roundScores = perRound.map((r) => r.roundScore);
  const scoreSd = stdDev(roundScores);
  const consistencyIndex = Math.round(clamp(100 - scoreSd * 1.6, 0, 100));

  // Fatigue drop-off: positive means second-half accuracy dropped below first-half
  let fatigueDropOffPct = 0;
  if (perRound.length >= 2) {
    const mid = Math.floor(perRound.length / 2);
    const firstHalf = mean(perRound.slice(0, mid).map((r) => r.accuracyPct));
    const secondHalf = mean(perRound.slice(mid).map((r) => r.accuracyPct));
    fatigueDropOffPct = roundTo(firstHalf - secondHalf);
  }

  const compositeScore = Math.round(clamp(mean(roundScores), 0, 100));

  return {
    roundsCompleted: rounds.length,
    totalTargets,
    totalHits,
    totalMisses,
    totalFalsePositives,
    accuracyPct,
    missRatePct,
    falsePositiveRatePct,
    meanReactionMs,
    sdReactionMs,
    consistencyIndex,
    fatigueDropOffPct,
    compositeScore,
    levelReached,
    readinessBand: getReadinessBand(compositeScore),
    perRound,
  };
}

export function scoreRubricDimensions(dimensions: Record<string, number>): {
  averageScore: number;
  readinessBand: ReadinessBand;
} {
  const values = Object.values(dimensions).filter((v) => Number.isFinite(v));
  const averageScore =
    values.length > 0 ? Math.round(clamp(mean(values), 0, 100)) : 0;
  return {
    averageScore,
    readinessBand: getReadinessBand(averageScore),
  };
}
