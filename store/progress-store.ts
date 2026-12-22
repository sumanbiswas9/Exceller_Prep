"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import {
  createInitialAdaptiveState,
  recordAdaptiveRound,
  type AdaptiveRoundObservation,
  type AdaptiveState,
} from "@/lib/adaptive";
import type { RawQuestionEvent } from "@/lib/analytics";
import type { RawCodingEvent } from "@/lib/coding/analytics";
import {
  STORE_SCHEMA_VERSION,
  type ReadinessBand,
  type SectionId,
} from "@/lib/constants";
import { diffLocalDateKeys, todayDateKey } from "@/lib/utils";

export type SectionStatus = "pending" | "in_progress" | "completed";

export interface AttemptRecord {
  id: string;
  sectionId: SectionId;
  timestamp: string;
  score: number;
  accuracyPct?: number;
  durationSeconds: number;
  readinessBand: ReadinessBand;
  source: "gemini" | "fallback" | "engine";
  seed?: number;
  metadata?: Record<string, string | number | boolean>;
  /** Saved response payload enabling View Solutions side-by-side review. */
  reviewData?: unknown;
}

export interface SectionProgress {
  status: SectionStatus;
  bestScore: number | null;
  latestScore: number | null;
  attemptsCount: number;
  lastAttemptAt: string | null;
  lastReviewData?: unknown;
}

export interface PersistedProgressData {
  schemaVersion: number;
  sections: Partial<Record<SectionId, SectionProgress>>;
  history: AttemptRecord[];
  rawEvents: RawQuestionEvent[];
  codingEvents: RawCodingEvent[];
  seenQuestionIds: string[];
  solvedProblemIds: string[];
  streakDays: number;
  lastActiveDate: string | null;
  adaptive: AdaptiveState;
}

interface ProgressState extends PersistedProgressData {
  markInProgress: (sectionId: SectionId) => void;
  recordAttempt: (
    attempt: Omit<AttemptRecord, "id" | "timestamp">,
    events?: RawQuestionEvent[]
  ) => AttemptRecord;
  recordCodingEvent: (event: Omit<RawCodingEvent, "id" | "timestamp">) => RawCodingEvent;
  recordCognitiveRound: (observation: Omit<AdaptiveRoundObservation, "timestamp">) => void;
  addSeenQuestionIds: (ids: string[]) => void;
  getSectionProgress: (sectionId: SectionId) => SectionProgress;
  exportSnapshot: () => string;
  resetAll: () => void;
}

const DEFAULT_SECTION_PROGRESS: SectionProgress = {
  status: "pending",
  bestScore: null,
  latestScore: null,
  attemptsCount: 0,
  lastAttemptAt: null,
};

function computeNextStreak(
  lastActiveDate: string | null,
  currentStreak: number
): { streakDays: number; lastActiveDate: string } {
  const today = todayDateKey();
  if (!lastActiveDate) {
    return { streakDays: 1, lastActiveDate: today };
  }
  if (lastActiveDate === today) {
    return { streakDays: Math.max(1, currentStreak), lastActiveDate: today };
  }
  const diffDays = diffLocalDateKeys(lastActiveDate, today);
  if (diffDays === 1) {
    return { streakDays: currentStreak + 1, lastActiveDate: today };
  }
  return { streakDays: 1, lastActiveDate: today };
}

function makeAttemptId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `att_${Date.now()}_${Math.floor(Math.random() * 10_000)}`;
}

const INITIAL_DATA: PersistedProgressData = {
  schemaVersion: STORE_SCHEMA_VERSION,
  sections: {},
  history: [],
  rawEvents: [],
  codingEvents: [],
  seenQuestionIds: [],
  solvedProblemIds: [],
  streakDays: 0,
  lastActiveDate: null,
  adaptive: createInitialAdaptiveState(),
};

/**
 * Pure, unit-testable migration function preserving all existing student data
 * across schema upgrades (v1 -> v2 adds rawEvents, v2 -> v3 adds codingEvents).
 */
export function migrateProgressState(
  persistedState: unknown,
  fromVersion: number
): PersistedProgressData {
  if (!persistedState || typeof persistedState !== "object") {
    return {
      ...INITIAL_DATA,
      adaptive: createInitialAdaptiveState(),
    };
  }

  const record = persistedState as Partial<PersistedProgressData>;
  const safeSections =
    record.sections && typeof record.sections === "object" ? record.sections : {};
  const safeHistory = Array.isArray(record.history) ? record.history : [];
  const safeSeen = Array.isArray(record.seenQuestionIds) ? record.seenQuestionIds : [];
  const safeSolved = Array.isArray(record.solvedProblemIds)
    ? record.solvedProblemIds
    : [];
  const safeAdaptive =
    record.adaptive && typeof record.adaptive.rating === "number"
      ? record.adaptive
      : createInitialAdaptiveState();

  return {
    schemaVersion: STORE_SCHEMA_VERSION,
    sections: safeSections,
    history: safeHistory,
    rawEvents: fromVersion < 2 ? [] : Array.isArray(record.rawEvents) ? record.rawEvents : [],
    codingEvents:
      fromVersion < 3 ? [] : Array.isArray(record.codingEvents) ? record.codingEvents : [],
    seenQuestionIds: safeSeen,
    solvedProblemIds: safeSolved,
    streakDays: typeof record.streakDays === "number" ? record.streakDays : 0,
    lastActiveDate:
      typeof record.lastActiveDate === "string" ? record.lastActiveDate : null,
    adaptive: safeAdaptive,
  };
}

export const useProgressStore = create<ProgressState>()(
  persist(
    (set, get) => ({
      ...INITIAL_DATA,

      markInProgress: (sectionId) => {
        set((state) => {
          const existing = state.sections[sectionId] ?? DEFAULT_SECTION_PROGRESS;
          if (existing.status === "completed") return state;
          return {
            sections: {
              ...state.sections,
              [sectionId]: {
                ...existing,
                status: "in_progress",
              },
            },
          };
        });
      },

      recordAttempt: (attemptInput, events = []) => {
        const record: AttemptRecord = {
          ...attemptInput,
          id: makeAttemptId(),
          timestamp: new Date().toISOString(),
        };

        set((state) => {
          const existing =
            state.sections[record.sectionId] ?? DEFAULT_SECTION_PROGRESS;
          const bestScore =
            existing.bestScore === null
              ? record.score
              : Math.max(existing.bestScore, record.score);
          const streak = computeNextStreak(state.lastActiveDate, state.streakDays);

          return {
            sections: {
              ...state.sections,
              [record.sectionId]: {
                status: "completed",
                bestScore,
                latestScore: record.score,
                attemptsCount: existing.attemptsCount + 1,
                lastAttemptAt: record.timestamp,
                lastReviewData: record.reviewData ?? existing.lastReviewData,
              },
            },
            history: [record, ...state.history].slice(0, 120),
            rawEvents:
              events.length > 0
                ? [...state.rawEvents, ...events].slice(-1000)
                : state.rawEvents,
            streakDays: streak.streakDays,
            lastActiveDate: streak.lastActiveDate,
          };
        });

        return record;
      },

      recordCodingEvent: (eventInput) => {
        const record: RawCodingEvent = {
          ...eventInput,
          id: makeAttemptId(),
          timestamp: new Date().toISOString(),
        };
        set((state) => {
          const streak = computeNextStreak(state.lastActiveDate, state.streakDays);
          const solved =
            record.finalVerdict === "Accepted"
              ? Array.from(new Set([...state.solvedProblemIds, record.problemId]))
              : state.solvedProblemIds;
          return {
            codingEvents: [record, ...state.codingEvents].slice(0, 500),
            solvedProblemIds: solved,
            streakDays: streak.streakDays,
            lastActiveDate: streak.lastActiveDate,
          };
        });
        return record;
      },

      recordCognitiveRound: (observation) => {
        set((state) => ({
          adaptive: recordAdaptiveRound(state.adaptive, {
            ...observation,
            timestamp: new Date().toISOString(),
          }),
        }));
      },

      addSeenQuestionIds: (ids) => {
        if (ids.length === 0) return;
        set((state) => {
          const merged = new Set([...state.seenQuestionIds, ...ids]);
          return {
            seenQuestionIds: Array.from(merged).slice(-500),
          };
        });
      },

      getSectionProgress: (sectionId) => {
        return get().sections[sectionId] ?? DEFAULT_SECTION_PROGRESS;
      },

      exportSnapshot: () => {
        const state = get();
        return JSON.stringify(
          {
            schemaVersion: state.schemaVersion,
            sections: state.sections,
            history: state.history,
            rawEvents: state.rawEvents,
            streakDays: state.streakDays,
            lastActiveDate: state.lastActiveDate,
            adaptive: state.adaptive,
            exportedAt: new Date().toISOString(),
          },
          null,
          2
        );
      },

      resetAll: () => {
        set({
          ...INITIAL_DATA,
          adaptive: createInitialAdaptiveState(),
        });
      },
    }),
    {
      name: "capgemini-exceller-progress",
      version: STORE_SCHEMA_VERSION,
      storage: createJSONStorage(() => localStorage),
      migrate: (persistedState: unknown, version: number) =>
        migrateProgressState(persistedState, version) as ProgressState,
    }
  )
);
