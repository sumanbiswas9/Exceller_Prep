import { describe, expect, it } from "vitest";
import {
  adaptiveEngine,
  createInitialAdaptiveState,
  getRecommendedTier,
  ratingToTier,
  recordAdaptiveRound,
} from "@/lib/adaptive";

describe("Adaptive Elo Engine", () => {
  it("starts at baseline rating 1000 and tier 3", () => {
    const state = createInitialAdaptiveState();
    expect(state.rating).toBe(1000);
    expect(state.tier).toBe(3);
  });

  it("raises rating and difficulty tier after strong rounds", () => {
    let state = createInitialAdaptiveState();
    for (let i = 0; i < 6; i++) {
      state = recordAdaptiveRound(state, {
        moduleId: "motion",
        timestamp: `2026-01-01T00:0${i}:00Z`,
        tierAtRound: state.tier,
        performanceScore: 0.95,
        accuracyPct: 100,
        meanReactionMs: 420,
        falsePositiveRate: 0,
      });
    }
    expect(state.rating).toBeGreaterThan(1100);
    expect(state.tier).toBeGreaterThanOrEqual(3);
    expect(state.recentRounds.length).toBe(5);
  });

  it("lowers rating and tier after weak rounds", () => {
    let state = createInitialAdaptiveState();
    for (let i = 0; i < 6; i++) {
      state = recordAdaptiveRound(state, {
        moduleId: "bubble",
        timestamp: `2026-01-01T00:0${i}:00Z`,
        tierAtRound: state.tier,
        performanceScore: 0.15,
        accuracyPct: 20,
        meanReactionMs: 1800,
        falsePositiveRate: 50,
      });
    }
    expect(state.rating).toBeLessThan(900);
    expect(state.tier).toBeLessThanOrEqual(2);
    expect(getRecommendedTier(state, "bubble")).toBeLessThanOrEqual(2);
  });

  it("maps rating bands cleanly into tiers 1..5", () => {
    expect(ratingToTier(700)).toBe(1);
    expect(ratingToTier(920)).toBe(2);
    expect(ratingToTier(1050)).toBe(3);
    expect(ratingToTier(1180)).toBe(4);
    expect(ratingToTier(1320)).toBe(5);
  });

  it("scales Motion Challenge parameters monotonically with tier", () => {
    const t1 = adaptiveEngine.getMotionParams(1);
    const t5 = adaptiveEngine.getMotionParams(5);
    expect(t5.objectCount).toBeGreaterThan(t1.objectCount);
    expect(t5.targetCount).toBeGreaterThan(t1.targetCount);
    expect(t5.speedPxPerSec).toBeGreaterThan(t1.speedPxPerSec);
    expect(t5.objectCount).toBeGreaterThan(30); // Triggers uniform grid optimization
  });
});
