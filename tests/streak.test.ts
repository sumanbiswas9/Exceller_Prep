import { describe, expect, it } from "vitest";
import { computeStreakFromTimestamps } from "@/hooks/use-streak";
import { isFocusRoute } from "@/lib/app-meta";

describe("computeStreakFromTimestamps", () => {
  it("returns zero for empty history", () => {
    expect(computeStreakFromTimestamps([], new Date("2026-12-22T12:00:00"))).toEqual({
      currentStreak: 0,
      bestStreak: 0,
      activeToday: false,
      lastActiveDate: null,
    });
  });

  it("counts consecutive days ending today and deduplicates same-day entries", () => {
    const res = computeStreakFromTimestamps(
      [
        "2026-12-20T09:00:00",
        "2026-12-21T10:00:00",
        "2026-12-21T18:00:00",
        "2026-12-22T08:00:00",
      ],
      new Date("2026-12-22T12:00:00")
    );
    expect(res.currentStreak).toBe(3);
    expect(res.bestStreak).toBe(3);
    expect(res.activeToday).toBe(true);
  });

  it("keeps current streak alive if last activity was yesterday", () => {
    const res = computeStreakFromTimestamps(
      ["2026-12-20T09:00:00", "2026-12-21T10:00:00"],
      new Date("2026-12-22T12:00:00")
    );
    expect(res.currentStreak).toBe(2);
    expect(res.activeToday).toBe(false);
  });

  it("resets stale current streak to 0 when user missed 2+ days while preserving bestStreak", () => {
    const res = computeStreakFromTimestamps(
      [
        "2026-12-10T09:00:00",
        "2026-12-11T09:00:00",
        "2026-12-12T09:00:00",
        "2026-12-13T09:00:00",
        "2026-12-19T09:00:00",
      ],
      new Date("2026-12-22T12:00:00")
    );
    expect(res.currentStreak).toBe(0);
    expect(res.bestStreak).toBe(4);
    expect(res.activeToday).toBe(false);
  });
});

describe("isFocusRoute", () => {
  it("collapses sidebar and hides bottom tab bar on active tests, games, and coding IDE", () => {
    expect(isFocusRoute("/coding/ai-assisted")).toBe(true);
    expect(isFocusRoute("/coding/debugging")).toBe(true);
    expect(isFocusRoute("/cognitive/motion")).toBe(true);
    expect(isFocusRoute("/english/grammar")).toBe(true);
    expect(isFocusRoute("/technical")).toBe(true);
    expect(isFocusRoute("/")).toBe(false);
    expect(isFocusRoute("/coding")).toBe(false);
    expect(isFocusRoute("/history")).toBe(false);
  });
});
