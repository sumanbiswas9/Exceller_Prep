"use client";

import { useMemo } from "react";
import { diffLocalDateKeys, todayDateKey } from "@/lib/utils";
import { useProgressStore } from "@/store/progress-store";

export interface StreakSummary {
  currentStreak: number;
  bestStreak: number;
  activeToday: boolean;
  lastActiveDate: string | null;
}

/**
 * Pure local-timezone streak calculator derived strictly from raw attempt timestamps.
 * Never drifts or shows stale counts if the user skips days.
 */
export function computeStreakFromTimestamps(
  timestamps: readonly string[],
  now = new Date()
): StreakSummary {
  if (timestamps.length === 0) {
    return { currentStreak: 0, bestStreak: 0, activeToday: false, lastActiveDate: null };
  }

  const uniqueKeys = Array.from(
    new Set(
      timestamps
        .map((ts) => {
          const d = new Date(ts);
          return Number.isNaN(d.getTime()) ? null : todayDateKey(d);
        })
        .filter((k): k is string => k !== null)
    )
  ).sort();

  if (uniqueKeys.length === 0) {
    return { currentStreak: 0, bestStreak: 0, activeToday: false, lastActiveDate: null };
  }

  // Compute best historical consecutive-day streak
  let bestStreak = 1;
  let run = 1;
  for (let i = 1; i < uniqueKeys.length; i++) {
    const gap = diffLocalDateKeys(uniqueKeys[i - 1]!, uniqueKeys[i]!);
    if (gap === 1) {
      run += 1;
      if (run > bestStreak) bestStreak = run;
    } else if (gap > 1) {
      run = 1;
    }
  }

  const today = todayDateKey(now);
  const lastActiveDate = uniqueKeys[uniqueKeys.length - 1]!;
  const daysSinceLast = diffLocalDateKeys(lastActiveDate, today);
  const activeToday = daysSinceLast === 0;

  // Streak breaks automatically if user missed yesterday and today
  if (daysSinceLast > 1 || Number.isNaN(daysSinceLast)) {
    return { currentStreak: 0, bestStreak, activeToday: false, lastActiveDate };
  }

  let currentStreak = 1;
  for (let i = uniqueKeys.length - 2; i >= 0; i--) {
    const gap = diffLocalDateKeys(uniqueKeys[i]!, uniqueKeys[i + 1]!);
    if (gap === 1) currentStreak += 1;
    else break;
  }

  return { currentStreak, bestStreak, activeToday, lastActiveDate };
}

/**
 * Single source of truth for current & best streak across sidebar, top bar, and dashboard.
 * Uses narrow Zustand selectors and memoizes by calendar date key.
 */
export function useStreak(): StreakSummary {
  const history = useProgressStore((s) => s.history);
  const codingEvents = useProgressStore((s) => s.codingEvents);
  const todayKey = todayDateKey();

  return useMemo(() => {
    const timestamps: string[] = [];
    for (const h of history) timestamps.push(h.timestamp);
    for (const c of codingEvents) timestamps.push(c.timestamp);
    return computeStreakFromTimestamps(timestamps);
    // Recompute when raw arrays change or the local calendar day rolls over
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [codingEvents, history, todayKey]);
}
