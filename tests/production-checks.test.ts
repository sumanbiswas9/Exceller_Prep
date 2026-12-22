import { describe, expect, it } from "vitest";
import { computeRemainingSeconds } from "@/hooks/use-countdown";
import {
  computeAccuracyVsScore,
  computeCognitiveSummary,
  computeMedian,
  computeSpeedAccuracyMatrix,
  computeTopicAnalytics,
  computeWeakTopicsRanked,
  trimAnticipationReactions,
  type RawQuestionEvent,
} from "@/lib/analytics";
import {
  balanceAnswerPositions,
  deduplicateByFingerprint,
  shuffleMcqOptions,
} from "@/lib/generators/question-utils";
import { checkRateLimit, resetRateLimitState } from "@/lib/rate-limit";
import { diffLocalDateKeys, todayDateKey } from "@/lib/utils";
import { migrateProgressState } from "@/store/progress-store";

describe("Deadline Timer Math", () => {
  it("computes remaining seconds accurately without drift and clamps at 0", () => {
    expect(computeRemainingSeconds(60_000, 50_000)).toBe(10);
    expect(computeRemainingSeconds(60_000, 59_100)).toBe(1);
    expect(computeRemainingSeconds(60_000, 75_000)).toBe(0);
  });
});

describe("Question Shuffle, Balance & Deduplication", () => {
  const sampleItem = {
    id: "q1",
    topic: "DSA",
    question: "Time complexity of binary search?",
    options: ["O(n)", "O(log n)", "O(n^2)", "O(1)"],
    correctIndex: 1,
    explanation: "Halves search space each step.",
  };

  it("remaps correctIndex strictly to the same answer text after shuffle", () => {
    const shuffled = shuffleMcqOptions(sampleItem, 9876);
    expect(shuffled.options).toHaveLength(4);
    expect(shuffled.options[shuffled.correctIndex]).toBe("O(log n)");
  });

  it("balances correct answer positions evenly across A/B/C/D", () => {
    const set = Array.from({ length: 20 }, (_, i) => ({
      ...sampleItem,
      id: `q-${i}`,
      question: `Question ${i}`,
    }));
    const balanced = balanceAnswerPositions(set, 4242);
    const counts = [0, 0, 0, 0];
    for (const item of balanced) {
      counts[item.correctIndex] = (counts[item.correctIndex] ?? 0) + 1;
      expect(item.options[item.correctIndex]).toBe("O(log n)");
    }
    expect(counts).toEqual([5, 5, 5, 5]);
  });

  it("removes duplicate stems case-insensitively", () => {
    const list = [
      { id: "1", topic: "SQL", question: "What is HAVING?" },
      { id: "2", topic: "SQL", question: "  what is   having? " },
      { id: "3", topic: "SQL", question: "What is JOIN?" },
    ];
    expect(deduplicateByFingerprint(list)).toHaveLength(2);
  });
});

describe("Raw-Event Analytics Engine", () => {
  const events: RawQuestionEvent[] = [
    { questionId: "1", sectionId: "technical-mcq", topic: "DSA", difficulty: 3, selectedIndex: 1, correctIndex: 1, correct: true, skipped: false, timeMs: 4000, timestamp: "2026-12-01T10:00:00Z" },
    { questionId: "2", sectionId: "technical-mcq", topic: "DSA", difficulty: 3, selectedIndex: 0, correctIndex: 1, correct: false, skipped: false, timeMs: 3000, timestamp: "2026-12-01T10:01:00Z" },
    { questionId: "3", sectionId: "technical-mcq", topic: "DSA", difficulty: 3, selectedIndex: 1, correctIndex: 1, correct: true, skipped: false, timeMs: 9000, timestamp: "2026-12-01T10:02:00Z" },
    { questionId: "4", sectionId: "technical-mcq", topic: "DSA", difficulty: 3, selectedIndex: 0, correctIndex: 2, correct: false, skipped: false, timeMs: 12000, timestamp: "2026-12-01T10:03:00Z" },
    { questionId: "5", sectionId: "technical-mcq", topic: "DSA", difficulty: 3, selectedIndex: 2, correctIndex: 2, correct: true, skipped: false, timeMs: 5000, timestamp: "2026-12-01T10:04:00Z" },
    { questionId: "6", sectionId: "technical-mcq", topic: "SQL", difficulty: 3, selectedIndex: null, correctIndex: 1, correct: false, skipped: true, timeMs: 2000, timestamp: "2026-12-01T10:05:00Z" },
    { questionId: "7", sectionId: "technical-mcq", topic: "SQL", difficulty: 3, selectedIndex: 0, correctIndex: 1, correct: false, skipped: false, timeMs: 8000, timestamp: "2026-12-01T10:06:00Z" },
  ];

  it("separates accuracy (correct/attempted) from score (correct/total)", () => {
    const split = computeAccuracyVsScore(events);
    expect(split.total).toBe(7);
    expect(split.attempted).toBe(6);
    expect(split.unattempted).toBe(1);
    expect(split.accuracyPct).toBe(50);
    expect(split.scorePct).toBe(42.9);
  });

  it("computes median and marks topics under 5 attempts as insufficientData", () => {
    expect(computeMedian([100, 900, 200])).toBe(200);
    expect(computeMedian([100, 200, 300, 400])).toBe(250);
    const topics = computeTopicAnalytics(events);
    const dsa = topics.find((t) => t.topic === "DSA")!;
    const sql = topics.find((t) => t.topic === "SQL")!;
    expect(dsa.insufficientData).toBe(false);
    expect(dsa.accuracyPct).toBe(60);
    expect(sql.insufficientData).toBe(true);
    expect(sql.accuracyPct).toBeNull();
    expect(computeWeakTopicsRanked(events).map((t) => t.topic)).toEqual(["DSA"]);
  });

  it("classifies speed-vs-accuracy quadrants accurately", () => {
    const m = computeSpeedAccuracyMatrix(events, 6000);
    expect(m.fastCorrect).toBe(2);
    expect(m.fastWrong).toBe(1);
    expect(m.slowCorrect).toBe(1);
    expect(m.slowWrong).toBe(2);
  });

  it("trims anticipatory reactions < 150ms and computes trend summary", () => {
    expect(trimAnticipationReactions([50, 120, 150, 420])).toEqual([150, 420]);
    const summary = computeCognitiveSummary([
      { timestamp: "2026-12-01T10:00:00Z", score: 70, metadata: { meanReactionMs: 420, falsePositives: 1, levelReached: 3 } },
      { timestamp: "2026-12-02T10:00:00Z", score: 80, metadata: { meanReactionMs: 100, falsePositives: 0, levelReached: 4 } },
    ]);
    expect(summary.personalBest).toBe(80);
    expect(summary.bestStreak).toBe(2);
    expect(summary.avgReactionMs).toBe(420); // 100ms trimmed!
    expect(summary.totalFalsePositives).toBe(1);
    expect(summary.levelReached).toBe(4);
  });
});

describe("Schema Migration & Local Timezone Dates", () => {
  it("migrates v1 progress state to v2 preserving existing user data", () => {
    const v1 = {
      schemaVersion: 1,
      sections: { "english-grammar": { status: "completed", bestScore: 80, latestScore: 80, attemptsCount: 1, lastAttemptAt: "2026-12-01T00:00:00Z" } },
      history: [{ id: "h1", sectionId: "english-grammar", timestamp: "2026-12-01T00:00:00Z", score: 80, durationSeconds: 200, readinessBand: "Meets Benchmark", source: "fallback" }],
      seenQuestionIds: ["q_123"],
      streakDays: 3,
      lastActiveDate: "2026-12-01",
    };
    const v2 = migrateProgressState(v1, 1);
    expect(v2.schemaVersion).toBe(3);
    expect(v2.sections["english-grammar"]?.bestScore).toBe(80);
    expect(v2.history).toHaveLength(1);
    expect(v2.rawEvents).toEqual([]);
    expect(v2.codingEvents).toEqual([]);
    expect(v2.streakDays).toBe(3);
  });

  it("computes local YYYY-MM-DD keys and whole day differences accurately", () => {
    const key = todayDateKey(new Date(2026, 11, 22, 0, 15));
    expect(key).toBe("2026-12-22");
    expect(diffLocalDateKeys("2026-12-21", "2026-12-22")).toBe(1);
    expect(diffLocalDateKeys("2026-12-20", "2026-12-22")).toBe(2);
  });
});

describe("Rate Limiter (Per-IP Token Bucket + Daily Cap)", () => {
  it("enforces per-minute token limit and daily cap", () => {
    process.env.GEMINI_RATE_LIMIT_PER_MIN = "2";
    process.env.GEMINI_DAILY_CAP = "3";
    resetRateLimitState();

    const t0 = new Date("2026-12-22T12:00:00Z").getTime();
    expect(checkRateLimit("ip-1", t0).allowed).toBe(true);
    expect(checkRateLimit("ip-1", t0 + 100).allowed).toBe(true);
    const blockedMinute = checkRateLimit("ip-1", t0 + 200);
    expect(blockedMinute.allowed).toBe(false);
    expect(blockedMinute.reason).toBe("minute_limit");

    expect(checkRateLimit("ip-2", t0 + 250).allowed).toBe(true);
    const blockedDaily = checkRateLimit("ip-3", t0 + 300);
    expect(blockedDaily.allowed).toBe(false);
    expect(blockedDaily.reason).toBe("daily_cap");

    delete process.env.GEMINI_RATE_LIMIT_PER_MIN;
    delete process.env.GEMINI_DAILY_CAP;
    resetRateLimitState();
  });
});
