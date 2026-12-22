import type { DifficultyTier } from "@/lib/constants";

export type BubbleMode = "forward" | "reverse" | "position-only";

export interface PlacedBubble {
  id: number;
  /** Normalized coordinates [0, 1] for responsive scaling without re-layout. */
  xPct: number;
  yPct: number;
  /** Normalized radius relative to container min-dimension. */
  radiusPx: number;
  colorHex: string;
  label: string;
}

export interface BubbleRoundConfig {
  round: number;
  seed: number;
  tier: DifficultyTier;
  mode: BubbleMode;
  bubbleCount: number;
  sequenceLength: number;
  flashDurationMs: number;
  interFlashGapMs: number;
  responseTimeLimitSec: number;
  colorblindSafe: boolean;
}

export interface BubbleRoundOutcome {
  round: number;
  seed: number;
  tier: DifficultyTier;
  sequenceLength: number;
  hits: number;
  misses: number;
  falsePositives: number;
  mistakesInRound: number;
  reactionTimesMs: number[];
  timeLimitMs: number;
  elapsedMs: number;
  completedPerfectly: boolean;
}
