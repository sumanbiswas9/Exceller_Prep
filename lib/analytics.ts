import { SECTIONS, type DifficultyTier, type SectionId } from "./constants";

export const MIN_ATTEMPTS_FOR_TOPIC_STATS = 5;
export const ANTICIPATION_THRESHOLD_MS = 150;

export interface RawQuestionEvent {
  questionId: string;
  sectionId: SectionId;
  topic: string;
  subtopic?: string;
  difficulty: DifficultyTier;
  selectedIndex: number | null;
  correctIndex: number;
  correct: boolean;
  skipped: boolean;
  timeMs: number;
  timestamp: string;
}

export interface AccuracyScoreSplit {
  total: number;
  attempted: number;
  correct: number;
  wrong: number;
  unattempted: number;
  /** Correct / Attempted (null if zero attempted). Never inflated or faked. */
  accuracyPct: number | null;
  /** Correct / Total (0 if zero total). */
  scorePct: number;
}

export interface SpeedAccuracyMatrix {
  thresholdMs: number;
  fastCorrect: number;
  fastWrong: number;
  slowCorrect: number;
  slowWrong: number;
}

export interface TopicStat {
  topic: string;
  subtopic?: string;
  total: number;
  attempted: number;
  correct: number;
  accuracyPct: number | null;
  medianTimeMs: number | null;
  insufficientData: boolean;
  suggestedHref: string;
}

export interface CognitiveTrendPoint {
  index: number;
  timestamp: string;
  score: number;
  accuracyPct: number | null;
  medianReactionMs: number | null;
  avgReactionMs: number | null;
  levelReached: number;
  falsePositives: number;
}

export interface CognitiveAnalyticsSummary {
  attempts: number;
  personalBest: number | null;
  bestStreak: number;
  avgReactionMs: number | null;
  medianReactionMs: number | null;
  totalFalsePositives: number;
  levelReached: number;
  trend: CognitiveTrendPoint[];
}

function roundTo(value: number, decimals = 1): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

/**
 * Pure median helper (resistant to outlier pauses unlike mean).
 */
export function computeMedian(values: readonly number[]): number | null {
  const valid = values
    .filter((v) => Number.isFinite(v))
    .sort((a, b) => a - b);
  if (valid.length === 0) return null;
  const mid = Math.floor(valid.length / 2);
  if (valid.length % 2 === 1) {
    return roundTo(valid[mid] ?? 0, 1);
  }
  const lo = valid[mid - 1] ?? 0;
  const hi = valid[mid] ?? 0;
  return roundTo((lo + hi) / 2, 1);
}

/**
 * Trims accidental anticipatory clicks below minMs (default 150ms).
 */
export function trimAnticipationReactions(
  timesMs: readonly number[],
  minMs = ANTICIPATION_THRESHOLD_MS
): number[] {
  return timesMs.filter((ms) => Number.isFinite(ms) && ms >= minMs);
}

/**
 * Computes Accuracy (correct/attempted) and Score (correct/total) separately
 * so unattempted questions are always explicitly visible.
 */
export function computeAccuracyVsScore(
  events: readonly RawQuestionEvent[]
): AccuracyScoreSplit {
  const total = events.length;
  let correct = 0;
  let wrong = 0;
  let unattempted = 0;

  for (const ev of events) {
    if (ev.skipped || ev.selectedIndex === null || ev.selectedIndex < 0) {
      unattempted += 1;
    } else if (ev.correct) {
      correct += 1;
    } else {
      wrong += 1;
    }
  }

  const attempted = correct + wrong;
  return {
    total,
    attempted,
    correct,
    wrong,
    unattempted,
    accuracyPct: attempted > 0 ? roundTo((correct / attempted) * 100) : null,
    scorePct: total > 0 ? roundTo((correct / total) * 100) : 0,
  };
}

/**
 * Classifies attempted items into speed-vs-accuracy quadrants using the
 * cohort's median latency (or an explicit threshold).
 */
export function computeSpeedAccuracyMatrix(
  events: readonly RawQuestionEvent[],
  explicitThresholdMs?: number
): SpeedAccuracyMatrix {
  const attempted = events.filter(
    (ev) => !ev.skipped && ev.selectedIndex !== null && ev.timeMs > 0
  );
  const median = computeMedian(attempted.map((e) => e.timeMs)) ?? 15_000;
  const thresholdMs = Math.round(explicitThresholdMs ?? median);

  let fastCorrect = 0;
  let fastWrong = 0;
  let slowCorrect = 0;
  let slowWrong = 0;

  for (const ev of attempted) {
    const isFast = ev.timeMs <= thresholdMs;
    if (isFast && ev.correct) fastCorrect += 1;
    else if (isFast && !ev.correct) fastWrong += 1;
    else if (!isFast && ev.correct) slowCorrect += 1;
    else slowWrong += 1;
  }

  return {
    thresholdMs,
    fastCorrect,
    fastWrong,
    slowCorrect,
    slowWrong,
  };
}

/**
 * Aggregates raw events by topic (or topic + subtopic), surfacing
 * insufficientData=true below 5 attempts instead of a misleading percentage.
 */
export function computeTopicAnalytics(
  events: readonly RawQuestionEvent[]
): TopicStat[] {
  const grouped = new Map<
    string,
    { topic: string; subtopic?: string; sectionId: SectionId; items: RawQuestionEvent[] }
  >();

  for (const ev of events) {
    const key = ev.subtopic ? `${ev.topic}::${ev.subtopic}` : ev.topic;
    const existing = grouped.get(key);
    if (existing) {
      existing.items.push(ev);
    } else {
      grouped.set(key, {
        topic: ev.topic,
        subtopic: ev.subtopic,
        sectionId: ev.sectionId,
        items: [ev],
      });
    }
  }

  return Array.from(grouped.values()).map(({ topic, subtopic, sectionId, items }) => {
    const attemptedItems = items.filter((e) => !e.skipped && e.selectedIndex !== null);
    const correctCount = attemptedItems.filter((e) => e.correct).length;
    const insufficientData = attemptedItems.length < MIN_ATTEMPTS_FOR_TOPIC_STATS;

    return {
      topic,
      subtopic,
      total: items.length,
      attempted: attemptedItems.length,
      correct: correctCount,
      accuracyPct: insufficientData
        ? null
        : roundTo((correctCount / attemptedItems.length) * 100),
      medianTimeMs: computeMedian(attemptedItems.map((e) => e.timeMs)),
      insufficientData,
      suggestedHref: SECTIONS[sectionId]?.href ?? "/",
    };
  });
}

/**
 * Returns ranked weak topics (lowest accuracy first, only topics with >= 5 attempts).
 */
export function computeWeakTopicsRanked(
  events: readonly RawQuestionEvent[],
  limit = 5
): TopicStat[] {
  return computeTopicAnalytics(events)
    .filter((stat) => !stat.insufficientData && stat.accuracyPct !== null)
    .sort((a, b) => (a.accuracyPct ?? 100) - (b.accuracyPct ?? 100))
    .slice(0, limit);
}

/**
 * Summarizes cognitive attempts (last 10 trend, anticipation-trimmed latencies,
 * personal best, false positives, and best consecutive pass streak >= 65).
 */
export function computeCognitiveSummary(
  attempts: ReadonlyArray<{
    timestamp: string;
    score: number;
    accuracyPct?: number;
    metadata?: Record<string, string | number | boolean>;
  }>
): CognitiveAnalyticsSummary {
  if (attempts.length === 0) {
    return {
      attempts: 0,
      personalBest: null,
      bestStreak: 0,
      avgReactionMs: null,
      medianReactionMs: null,
      totalFalsePositives: 0,
      levelReached: 1,
      trend: [],
    };
  }

  const chronological = [...attempts].sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  );

  let personalBest = -Infinity;
  let currentStreak = 0;
  let bestStreak = 0;
  let totalFalsePositives = 0;
  let levelReached = 1;
  const trimmedReactions: number[] = [];

  for (const att of chronological) {
    if (att.score > personalBest) personalBest = att.score;
    if (att.score >= 65) {
      currentStreak += 1;
      if (currentStreak > bestStreak) bestStreak = currentStreak;
    } else {
      currentStreak = 0;
    }

    const fp = Number(att.metadata?.falsePositives ?? 0);
    if (Number.isFinite(fp) && fp > 0) totalFalsePositives += fp;

    const lvl = Number(att.metadata?.levelReached ?? 1);
    if (Number.isFinite(lvl) && lvl > levelReached) levelReached = lvl;

    const rt = Number(att.metadata?.meanReactionMs ?? 0);
    if (Number.isFinite(rt) && rt >= ANTICIPATION_THRESHOLD_MS) {
      trimmedReactions.push(rt);
    }
  }

  const last10 = chronological.slice(-10);
  const trend: CognitiveTrendPoint[] = last10.map((att, idx) => {
    const rt = Number(att.metadata?.meanReactionMs ?? 0);
    const med = Number(att.metadata?.medianReactionMs ?? rt);
    const validAvg = Number.isFinite(rt) && rt >= ANTICIPATION_THRESHOLD_MS ? Math.round(rt) : null;
    const validMed = Number.isFinite(med) && med >= ANTICIPATION_THRESHOLD_MS ? Math.round(med) : null;

    return {
      index: idx + 1,
      timestamp: att.timestamp,
      score: att.score,
      accuracyPct: typeof att.accuracyPct === "number" ? att.accuracyPct : null,
      medianReactionMs: validMed,
      avgReactionMs: validAvg,
      levelReached: Number(att.metadata?.levelReached ?? 1) || 1,
      falsePositives: Number(att.metadata?.falsePositives ?? 0) || 0,
    };
  });

  const avgReactionMs =
    trimmedReactions.length > 0
      ? Math.round(
          trimmedReactions.reduce((sum, v) => sum + v, 0) / trimmedReactions.length
        )
      : null;

  return {
    attempts: chronological.length,
    personalBest: Number.isFinite(personalBest) ? personalBest : null,
    bestStreak,
    avgReactionMs,
    medianReactionMs: computeMedian(trimmedReactions),
    totalFalsePositives,
    levelReached,
    trend,
  };
}
