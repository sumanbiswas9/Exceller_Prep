/**
 * Single source of truth for all coding round durations, marks, token budgets,
 * execution limits, and rate limits. Based on recent candidate reports;
 * adjust here to tune any round without touching UI or route logic.
 */
export const CODING_CONFIG = {
  problemSolving: {
    durationMinutes: 45,
    problemCount: 2,
    defaultMix: { Easy: 1, Medium: 1, Hard: 0 },
    marks: 10,
    maxHintsPerProblem: 3,
  },
  debugging: {
    durationMinutes: 20,
    problemCount: 1,
    marks: 5,
    maxCoachMessages: 10,
    hintLevels: 3,
    minimalFixWarnRatio: 2.5,
  },
  aiAssisted: {
    durationMinutes: 45,
    defaultProblemCount: 1,
    maxProblemCount: 2,
    marks: 10,
    sharedTokenBudget: 2000,
    warnThresholdRatio: 0.75,
    minReplyReserveTokens: 160,
    maxMessageChars: 1500,
    maxOutputTokensCap: 600,
    maxHistoryTurns: 4,
    weights: {
      tests: 40,
      aiLiteracy: 15,
      promptQuality: 15,
      problemSolving: 15,
      reviewAndAdapt: 15,
    },
    gates: {
      minDescribeWords: 25,
      maxStatementJaccard: 0.6,
      minDsJustificationWords: 15,
      minApproachWords: 30,
      minEdgeCases: 2,
    },
  },
  execution: {
    maxCodeBytes: 64 * 1024,
    maxOutputBytes: 10 * 1024,
    defaultCpuLimitSec: 2,
    defaultMemoryLimitMb: 256,
    hardTimeoutMs: 25_000,
    idempotencyTtlMs: 60_000,
    maxConcurrentBatches: 6,
    pollInitialMs: 300,
    pollMaxMs: 2000,
  },
  rateLimits: {
    runPerMin: 10,
    submitPerMin: 5,
    assistantPerMin: 6,
    debugGeneratePerMin: 4,
  },
  timerWarningSeconds: 5 * 60,
  autosaveDebounceMs: 500,
  pasteIntegrityThresholdChars: 200,
  defaultLanguage: "java" as const,
} as const;

export const BUG_FAMILIES = [
  "syntax",
  "arithmetic",
  "off-by-one",
  "condition/initialization",
  "logic",
  "edge/input",
] as const;

export type BugFamily = (typeof BUG_FAMILIES)[number];

export const CODING_MODES = [
  "problem-solving",
  "debugging",
  "ai-assisted",
] as const;

export type CodingMode = (typeof CODING_MODES)[number];

export const SUPPORTED_LANGUAGES = ["java", "c", "cpp"] as const;
export type CodingLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export const LANGUAGE_LABELS: Record<CodingLanguage, string> = {
  java: "Java",
  c: "C",
  cpp: "C++",
};
