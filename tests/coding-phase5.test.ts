import { describe, expect, it } from "vitest";
import {
  computeAverageRunsPerSolved,
  computeAverageSeconds,
  computeBugFamilyStats,
  computeCodingCategoryStats,
  computeCodingImprovement,
  computeCodingModeStats,
  computeCompileErrorRatePct,
  computeFirstSubmissionPassRate,
  computeMedianSeconds,
  computeTokensPerSolved,
  computeUniqueSolvedCount,
  computeVerdictCounts,
  type RawCodingEvent,
} from "@/lib/coding/analytics";

function makeEvent(overrides: Partial<RawCodingEvent>): RawCodingEvent {
  return {
    id: `ev-${Math.random().toString(36).slice(2)}`,
    attemptId: "att-1",
    problemId: "1",
    title: "Two Sum",
    mode: "problem-solving",
    category: "Arrays",
    difficulty: "Easy",
    language: "java",
    timestamp: new Date().toISOString(),
    runs: 2,
    submissions: 1,
    verdicts: ["Accepted"],
    publicPassed: 2,
    publicTotal: 2,
    hiddenPassed: 3,
    hiddenTotal: 3,
    finalVerdict: "Accepted",
    scorePct: 100,
    timeToFirstRunSec: 120,
    timeToAcceptedSec: 300,
    totalTimeSec: 2700,
    compileErrorCount: 0,
    hintsUsed: 0,
    solvedIndependently: true,
    integrityEvents: [],
    ...overrides,
  };
}

describe("Coding Analytics (pure raw-event computations)", () => {
  it("guards category and bug-family accuracy with insufficientData below 5 attempts", () => {
    const events = [
      makeEvent({ category: "Arrays", finalVerdict: "Accepted", bugFamilies: ["off-by-one"] }),
      makeEvent({ category: "Arrays", finalVerdict: "Failed", bugFamilies: ["off-by-one"] }),
      makeEvent({ category: "Graphs", finalVerdict: "Accepted" }),
    ];

    const cats = computeCodingCategoryStats(events, 5);
    const arrays = cats.find((c) => c.category === "Arrays")!;
    expect(arrays.insufficientData).toBe(true);
    expect(arrays.accuracyPct).toBeNull();

    const enough = [
      ...events,
      makeEvent({ category: "Arrays", finalVerdict: "Accepted" }),
      makeEvent({ category: "Arrays", finalVerdict: "Accepted" }),
      makeEvent({ category: "Arrays", finalVerdict: "Failed" }),
    ];
    const arrays5 = computeCodingCategoryStats(enough, 5).find((c) => c.category === "Arrays")!;
    expect(arrays5.insufficientData).toBe(false);
    expect(arrays5.accuracyPct).toBe(60);

    const bugs = computeBugFamilyStats(events, 5);
    expect(bugs[0]?.insufficientData).toBe(true);
    expect(bugs[0]?.accuracyPct).toBeNull();
  });

  it("computes median time, first-submission pass rate, tokens/solved, and verdict counts", () => {
    const events = [
      makeEvent({ timeToAcceptedSec: 100, submissions: 1, finalVerdict: "Accepted", verdicts: ["Accepted"] }),
      makeEvent({ timeToAcceptedSec: 200, submissions: 2, finalVerdict: "Accepted", verdicts: ["Wrong Answer", "Accepted"] }),
      makeEvent({ timeToAcceptedSec: 900, submissions: 1, finalVerdict: "Failed", verdicts: ["Compile Error"] }),
      makeEvent({
        mode: "ai-assisted",
        timeToAcceptedSec: 400,
        submissions: 1,
        finalVerdict: "Accepted",
        tokensUsed: 620,
        verdicts: ["Accepted"],
      }),
    ];

    expect(computeMedianSeconds(events.map((e) => e.timeToAcceptedSec))).toBe(300);
    expect(computeFirstSubmissionPassRate(events)).toBe(50);
    expect(computeTokensPerSolved(events)).toBe(620);

    const verdicts = computeVerdictCounts(events);
    expect(verdicts["Accepted"]).toBe(3);
    expect(verdicts["Wrong Answer"]).toBe(1);
    expect(verdicts["Compile Error"]).toBe(1);
  });

  it("computes unique solved count, avg times, runs per solve, compile error rate, and improvement deltas", () => {
    const baseTime = new Date("2026-12-01T10:00:00Z").getTime();
    const events = [
      makeEvent({
        problemId: "p1",
        timestamp: new Date(baseTime).toISOString(),
        scorePct: 40,
        finalVerdict: "Partial",
        timeToFirstRunSec: 200,
        timeToAcceptedSec: null,
        runs: 3,
        submissions: 1,
        compileErrorCount: 1,
      }),
      makeEvent({
        problemId: "p1",
        timestamp: new Date(baseTime + 60_000).toISOString(),
        scorePct: 100,
        finalVerdict: "Accepted",
        timeToFirstRunSec: 120,
        timeToAcceptedSec: 400,
        runs: 2,
        submissions: 1,
        compileErrorCount: 0,
      }),
      makeEvent({
        problemId: "p2",
        mode: "debugging",
        timestamp: new Date(baseTime + 120_000).toISOString(),
        scorePct: 100,
        finalVerdict: "Accepted",
        timeToFirstRunSec: 80,
        timeToAcceptedSec: 300,
        runs: 1,
        submissions: 1,
        compileErrorCount: 0,
      }),
      makeEvent({
        problemId: "p2",
        mode: "debugging",
        timestamp: new Date(baseTime + 180_000).toISOString(),
        scorePct: 100,
        finalVerdict: "Accepted",
        timeToFirstRunSec: 60,
        timeToAcceptedSec: 200,
        runs: 1,
        submissions: 1,
        compileErrorCount: 0,
      }),
    ];

    expect(computeUniqueSolvedCount(events)).toBe(2);
    expect(computeAverageSeconds(events.map((e) => e.timeToFirstRunSec))).toBe(115);
    expect(computeAverageSeconds(events.map((e) => e.timeToAcceptedSec))).toBe(300);
    expect(computeAverageRunsPerSolved(events)).toBe(1.3);
    expect(computeCompileErrorRatePct(events)).toBe(9.1);

    const imp = computeCodingImprovement(events);
    expect(imp.hasEnoughData).toBe(true);
    expect(imp.scoreDeltaPct).toBe(30);
    expect(imp.firstRunSpeedDeltaSec).toBe(-90);
    expect(imp.acceptRateDeltaPct).toBe(50);

    const modeStats = computeCodingModeStats(events);
    expect(modeStats.length).toBe(2);
  });
});
