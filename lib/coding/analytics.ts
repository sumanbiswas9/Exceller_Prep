import type { BugFamily, CodingLanguage, CodingMode } from "./config";

export interface IntegrityLogEvent {
  type: "tab_blur" | "external_paste" | "fullscreen_exit";
  timestamp: string;
  chars?: number;
}

export interface RawCodingEvent {
  id: string;
  attemptId: string;
  problemId: string;
  title: string;
  mode: CodingMode;
  category: string;
  difficulty: "Easy" | "Medium" | "Hard";
  language: CodingLanguage;
  timestamp: string;
  runs: number;
  submissions: number;
  verdicts: string[];
  publicPassed: number;
  publicTotal: number;
  hiddenPassed: number;
  hiddenTotal: number;
  finalVerdict: "Accepted" | "Partial" | "Failed" | "Unsubmitted";
  scorePct: number;
  timeToFirstRunSec: number | null;
  timeToAcceptedSec: number | null;
  totalTimeSec: number;
  compileErrorCount: number;
  hintsUsed: number;
  solvedIndependently: boolean;
  bugFamilies?: BugFamily[];
  linesChanged?: number;
  assistantMessages?: number;
  tokensUsed?: number;
  promptFlags?: string[];
  editsAfterAiInsert?: boolean;
  aiCriteriaScores?: {
    aiLiteracy: number;
    promptQuality: number;
    problemSolving: number;
    reviewAndAdapt: number;
  };
  integrityEvents: IntegrityLogEvent[];
}

export interface CategoryCodingStat {
  category: string;
  attempts: number;
  accepted: number;
  accuracyPct: number | null;
  insufficientData: boolean;
}

export function computeCodingCategoryStats(
  events: readonly RawCodingEvent[],
  minAttempts = 5
): CategoryCodingStat[] {
  const map = new Map<string, { attempts: number; accepted: number }>();
  for (const ev of events) {
    const cur = map.get(ev.category) ?? { attempts: 0, accepted: 0 };
    cur.attempts += 1;
    if (ev.finalVerdict === "Accepted") cur.accepted += 1;
    map.set(ev.category, cur);
  }
  return Array.from(map.entries()).map(([category, d]) => ({
    category,
    attempts: d.attempts,
    accepted: d.accepted,
    accuracyPct:
      d.attempts >= minAttempts
        ? Math.round((d.accepted / d.attempts) * 1000) / 10
        : null,
    insufficientData: d.attempts < minAttempts,
  }));
}

export function computeBugFamilyStats(
  events: readonly RawCodingEvent[],
  minAttempts = 5
): Array<{ family: string; attempts: number; accepted: number; accuracyPct: number | null; insufficientData: boolean }> {
  const map = new Map<string, { attempts: number; accepted: number }>();
  for (const ev of events) {
    for (const fam of ev.bugFamilies ?? []) {
      const cur = map.get(fam) ?? { attempts: 0, accepted: 0 };
      cur.attempts += 1;
      if (ev.finalVerdict === "Accepted") cur.accepted += 1;
      map.set(fam, cur);
    }
  }
  return Array.from(map.entries()).map(([family, d]) => ({
    family,
    attempts: d.attempts,
    accepted: d.accepted,
    accuracyPct:
      d.attempts >= minAttempts
        ? Math.round((d.accepted / d.attempts) * 1000) / 10
        : null,
    insufficientData: d.attempts < minAttempts,
  }));
}

export function computeMedianSeconds(values: readonly (number | null)[]): number | null {
  const valid = values
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0)
    .sort((a, b) => a - b);
  if (valid.length === 0) return null;
  const mid = Math.floor(valid.length / 2);
  if (valid.length % 2 === 1) return Math.round((valid[mid] ?? 0) * 10) / 10;
  return Math.round((((valid[mid - 1] ?? 0) + (valid[mid] ?? 0)) / 2) * 10) / 10;
}

export function computeFirstSubmissionPassRate(events: readonly RawCodingEvent[]): number | null {
  const submitted = events.filter((e) => e.submissions > 0);
  if (submitted.length === 0) return null;
  const firstPass = submitted.filter(
    (e) => e.submissions === 1 && e.finalVerdict === "Accepted"
  ).length;
  return Math.round((firstPass / submitted.length) * 1000) / 10;
}

export function computeTokensPerSolved(events: readonly RawCodingEvent[]): number | null {
  const aiSolved = events.filter(
    (e) => e.mode === "ai-assisted" && e.finalVerdict === "Accepted" && typeof e.tokensUsed === "number"
  );
  if (aiSolved.length === 0) return null;
  const total = aiSolved.reduce((sum, e) => sum + (e.tokensUsed ?? 0), 0);
  return Math.round(total / aiSolved.length);
}

export function computeVerdictCounts(events: readonly RawCodingEvent[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const ev of events) {
    for (const v of ev.verdicts) {
      counts[v] = (counts[v] ?? 0) + 1;
    }
  }
  return counts;
}

export function computeAverageSeconds(values: readonly (number | null)[]): number | null {
  const valid = values.filter(
    (v): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0
  );
  if (valid.length === 0) return null;
  const total = valid.reduce((sum, v) => sum + v, 0);
  return Math.round((total / valid.length) * 10) / 10;
}

export function computeUniqueSolvedCount(events: readonly RawCodingEvent[]): number {
  const solved = new Set<string>();
  for (const ev of events) {
    if (ev.finalVerdict === "Accepted") solved.add(ev.problemId);
  }
  return solved.size;
}

export function computeAverageRunsPerSolved(events: readonly RawCodingEvent[]): number | null {
  const accepted = events.filter((e) => e.finalVerdict === "Accepted");
  if (accepted.length === 0) return null;
  const totalRuns = accepted.reduce((sum, e) => sum + e.runs, 0);
  return Math.round((totalRuns / accepted.length) * 10) / 10;
}

export function computeCompileErrorRatePct(events: readonly RawCodingEvent[]): number | null {
  const totalRuns = events.reduce((sum, e) => sum + e.runs + e.submissions, 0);
  if (totalRuns === 0) return null;
  const compileErrors = events.reduce((sum, e) => sum + e.compileErrorCount, 0);
  return Math.round((compileErrors / totalRuns) * 1000) / 10;
}

export interface CodingImprovementSummary {
  hasEnoughData: boolean;
  earlierAvgScorePct: number | null;
  recentAvgScorePct: number | null;
  scoreDeltaPct: number | null;
  earlierAvgFirstRunSec: number | null;
  recentAvgFirstRunSec: number | null;
  firstRunSpeedDeltaSec: number | null;
  earlierAcceptRatePct: number | null;
  recentAcceptRatePct: number | null;
  acceptRateDeltaPct: number | null;
  recentScoreSeries: Array<{ id: string; title: string; scorePct: number; verdict: string }>;
}

/**
 * Compares the older half vs newer half of raw coding events (chronological order)
 * to compute objective improvement factors across score, speed, and acceptance rate.
 */
export function computeCodingImprovement(
  events: readonly RawCodingEvent[]
): CodingImprovementSummary {
  const chronological = [...events].sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  );

  const recentScoreSeries = chronological.slice(-10).map((e) => ({
    id: e.id,
    title: e.title,
    scorePct: e.scorePct,
    verdict: e.finalVerdict,
  }));

  if (chronological.length < 2) {
    return {
      hasEnoughData: false,
      earlierAvgScorePct: null,
      recentAvgScorePct: null,
      scoreDeltaPct: null,
      earlierAvgFirstRunSec: null,
      recentAvgFirstRunSec: null,
      firstRunSpeedDeltaSec: null,
      earlierAcceptRatePct: null,
      recentAcceptRatePct: null,
      acceptRateDeltaPct: null,
      recentScoreSeries,
    };
  }

  const mid = Math.floor(chronological.length / 2);
  const earlier = chronological.slice(0, mid);
  const recent = chronological.slice(mid);

  const avgScore = (list: readonly RawCodingEvent[]) =>
    Math.round((list.reduce((s, e) => s + e.scorePct, 0) / list.length) * 10) / 10;
  const acceptRate = (list: readonly RawCodingEvent[]) =>
    Math.round(
      (list.filter((e) => e.finalVerdict === "Accepted").length / list.length) * 1000
    ) / 10;

  const earlierAvgScorePct = avgScore(earlier);
  const recentAvgScorePct = avgScore(recent);
  const earlierAvgFirstRunSec = computeAverageSeconds(
    earlier.map((e) => e.timeToFirstRunSec)
  );
  const recentAvgFirstRunSec = computeAverageSeconds(
    recent.map((e) => e.timeToFirstRunSec)
  );
  const earlierAcceptRatePct = acceptRate(earlier);
  const recentAcceptRatePct = acceptRate(recent);

  return {
    hasEnoughData: true,
    earlierAvgScorePct,
    recentAvgScorePct,
    scoreDeltaPct: Math.round((recentAvgScorePct - earlierAvgScorePct) * 10) / 10,
    earlierAvgFirstRunSec,
    recentAvgFirstRunSec,
    firstRunSpeedDeltaSec:
      earlierAvgFirstRunSec !== null && recentAvgFirstRunSec !== null
        ? Math.round((recentAvgFirstRunSec - earlierAvgFirstRunSec) * 10) / 10
        : null,
    earlierAcceptRatePct,
    recentAcceptRatePct,
    acceptRateDeltaPct: Math.round((recentAcceptRatePct - earlierAcceptRatePct) * 10) / 10,
    recentScoreSeries,
  };
}

export interface ModeCodingStat {
  mode: CodingMode;
  attempts: number;
  accepted: number;
  avgScorePct: number;
  avgFirstRunSec: number | null;
}

export function computeCodingModeStats(
  events: readonly RawCodingEvent[]
): ModeCodingStat[] {
  const modes: CodingMode[] = ["problem-solving", "debugging", "ai-assisted"];
  return modes
    .map((mode) => {
      const list = events.filter((e) => e.mode === mode);
      if (list.length === 0) return null;
      return {
        mode,
        attempts: list.length,
        accepted: list.filter((e) => e.finalVerdict === "Accepted").length,
        avgScorePct:
          Math.round((list.reduce((s, e) => s + e.scorePct, 0) / list.length) * 10) / 10,
        avgFirstRunSec: computeAverageSeconds(list.map((e) => e.timeToFirstRunSec)),
      };
    })
    .filter((item): item is ModeCodingStat => item !== null);
}
