import type { DifficultyTier } from "@/lib/constants";

export type MotionPhase =
  | "idle"
  | "highlight"
  | "tracking"
  | "select"
  | "round_feedback"
  | "complete";

export interface MotionObject {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  isTarget: boolean;
  /** Visual distinction factor; 1.0 = identical to targets, <1.0 = subtle luminance shift. */
  similarity: number;
  directionTimer: number;
}

export interface MotionWorldConfig {
  width: number;
  height: number;
  seed: number;
  tier: DifficultyTier;
  objectCount: number;
  targetCount: number;
  speedPxPerSec: number;
  directionChangeHz: number;
  distractorSimilarity: number;
  highlightDurationSec: number;
  trackingDurationSec: number;
  responseTimeLimitSec: number;
  radius?: number;
}

export interface MotionRoundOutcome {
  round: number;
  seed: number;
  tier: DifficultyTier;
  targetsTotal: number;
  hits: number;
  misses: number;
  falsePositives: number;
  selectedIds: number[];
  targetIds: number[];
  reactionTimesMs: number[];
  timeLimitMs: number;
  elapsedMs: number;
}
