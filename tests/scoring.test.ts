import { describe, expect, it } from "vitest";
import {
  getReadinessBand,
  scoreCognitiveRound,
  scoreCognitiveSession,
  scoreMcqSet,
  scoreRubricDimensions,
} from "@/lib/scoring";

describe("Scoring Engine", () => {
  it("scores MCQ sets with per-topic strengths and weaknesses", () => {
    const items = [
      { id: "1", topic: "DSA", correctIndex: 0 },
      { id: "2", topic: "DSA", correctIndex: 1 },
      { id: "3", topic: "SQL", correctIndex: 2 },
      { id: "4", topic: "SQL", correctIndex: 3 },
    ];
    const result = scoreMcqSet(
      items,
      { "1": 0, "2": 1, "3": 0 },
      120
    );
    expect(result.correct).toBe(2);
    expect(result.wrong).toBe(1);
    expect(result.unanswered).toBe(1);
    expect(result.accuracyPct).toBe(50);
    expect(result.strengths).toContain("DSA");
    expect(result.weaknesses).toContain("SQL");
    expect(result.avgSecondsPerItem).toBe(30);
  });

  it("penalizes false positives in cognitive scoring", () => {
    const clean = scoreCognitiveRound({
      round: 1,
      tier: 3,
      targetsTotal: 4,
      hits: 4,
      misses: 0,
      falsePositives: 0,
      reactionTimesMs: [450, 480, 500, 520],
      timeLimitMs: 16000,
      elapsedMs: 4000,
    });
    const noisy = scoreCognitiveRound({
      round: 1,
      tier: 3,
      targetsTotal: 4,
      hits: 4,
      misses: 0,
      falsePositives: 3,
      reactionTimesMs: [450, 480, 500, 520],
      timeLimitMs: 16000,
      elapsedMs: 4000,
    });
    expect(clean).toBeGreaterThan(noisy);
  });

  it("computes psychometric consistency and fatigue drop-off", () => {
    const report = scoreCognitiveSession([
      {
        round: 1,
        tier: 2,
        targetsTotal: 4,
        hits: 4,
        misses: 0,
        falsePositives: 0,
        reactionTimesMs: [400, 420, 440, 460],
        timeLimitMs: 16000,
        elapsedMs: 4000,
      },
      {
        round: 2,
        tier: 3,
        targetsTotal: 4,
        hits: 2,
        misses: 2,
        falsePositives: 1,
        reactionTimesMs: [700, 750],
        timeLimitMs: 16000,
        elapsedMs: 8000,
      },
    ]);
    expect(report.accuracyPct).toBe(75);
    expect(report.fatigueDropOffPct).toBe(50);
    expect(report.meanReactionMs).toBeGreaterThan(400);
    expect(report.sdReactionMs).toBeGreaterThan(0);
    expect(report.levelReached).toBe(3);
  });

  it("averages rubric dimensions and maps readiness bands", () => {
    const out = scoreRubricDimensions({
      clarity: 80,
      tone: 90,
      grammar: 85,
      structure: 80,
      professionalism: 85,
    });
    expect(out.averageScore).toBe(84);
    expect(out.readinessBand).toBe("Exceeds Benchmark");
    expect(getReadinessBand(40)).toBe("Needs Practice");
  });
});
