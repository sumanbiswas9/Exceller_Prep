import {
  ADAPTIVE_BASE_RATING,
  ADAPTIVE_WINDOW_SIZE,
  type CognitiveModuleId,
  type DifficultyTier,
} from "./constants";
import { clamp } from "./utils";

export interface AdaptiveRoundObservation {
  moduleId: CognitiveModuleId;
  timestamp: string;
  tierAtRound: DifficultyTier;
  /** Normalized performance in [0, 1] combining accuracy and latency. */
  performanceScore: number;
  accuracyPct: number;
  meanReactionMs: number;
  falsePositiveRate: number;
}

export interface AdaptiveRatingPoint {
  index: number;
  rating: number;
  tier: DifficultyTier;
  moduleId: CognitiveModuleId;
  timestamp: string;
}

export interface AdaptiveState {
  rating: number;
  tier: DifficultyTier;
  perModuleRating: Record<CognitiveModuleId, number>;
  recentRounds: AdaptiveRoundObservation[];
  history: AdaptiveRatingPoint[];
}

export interface MotionTierParams {
  tier: DifficultyTier;
  objectCount: number;
  targetCount: number;
  speedPxPerSec: number;
  directionChangeHz: number;
  distractorSimilarity: number;
  trackingDurationSec: number;
  highlightDurationSec: number;
  responseTimeLimitSec: number;
}

export interface BubbleTierParams {
  tier: DifficultyTier;
  bubbleCount: number;
  baseSequenceLength: number;
  flashDurationMs: number;
  interFlashGapMs: number;
  responseTimeLimitSec: number;
}

export interface AdaptiveEngine {
  readonly baseRating: number;
  readonly windowSize: number;
  createInitialState: () => AdaptiveState;
  ratingToTier: (rating: number) => DifficultyTier;
  tierToExpectedRating: (tier: DifficultyTier) => number;
  recordRound: (state: AdaptiveState, observation: AdaptiveRoundObservation) => AdaptiveState;
  getRecommendedTier: (state: AdaptiveState, moduleId?: CognitiveModuleId) => DifficultyTier;
  getMotionParams: (tier: DifficultyTier) => MotionTierParams;
  getBubbleParams: (tier: DifficultyTier) => BubbleTierParams;
}

const MIN_RATING = 650;
const MAX_RATING = 1550;
const K_FACTOR = 56;
const HISTORY_LIMIT = 60;

export function tierToExpectedRating(tier: DifficultyTier): number {
  const map: Record<DifficultyTier, number> = {
    1: 820,
    2: 940,
    3: 1060,
    4: 1180,
    5: 1300,
  };
  return map[tier];
}

export function ratingToTier(rating: number): DifficultyTier {
  if (rating < 880) return 1;
  if (rating < 1000) return 2;
  if (rating < 1120) return 3;
  if (rating < 1240) return 4;
  return 5;
}

function expectedScore(playerRating: number, itemRating: number): number {
  return 1 / (1 + Math.pow(10, (itemRating - playerRating) / 400));
}

export function createInitialAdaptiveState(): AdaptiveState {
  return {
    rating: ADAPTIVE_BASE_RATING,
    tier: ratingToTier(ADAPTIVE_BASE_RATING),
    perModuleRating: {
      motion: ADAPTIVE_BASE_RATING,
      bubble: ADAPTIVE_BASE_RATING,
      deductive: ADAPTIVE_BASE_RATING,
    },
    recentRounds: [],
    history: [],
  };
}

/**
 * Updates global and per-module Elo ratings from a round observation,
 * factoring in the momentum of the last 5 rounds across cognitive modules.
 */
export function recordAdaptiveRound(
  state: AdaptiveState,
  observation: AdaptiveRoundObservation
): AdaptiveState {
  const actual = clamp(observation.performanceScore, 0, 1);
  const itemRating = tierToExpectedRating(observation.tierAtRound);

  const recentRounds = [...state.recentRounds, observation].slice(-ADAPTIVE_WINDOW_SIZE);
  const rollingAvg =
    recentRounds.reduce((sum, r) => sum + clamp(r.performanceScore, 0, 1), 0) /
    recentRounds.length;

  // Blend immediate round result (70%) with rolling 5-round stability (30%)
  const blendedActual = actual * 0.7 + rollingAvg * 0.3;

  const expectedGlobal = expectedScore(state.rating, itemRating);
  const nextGlobal = clamp(
    Math.round(state.rating + K_FACTOR * (blendedActual - expectedGlobal)),
    MIN_RATING,
    MAX_RATING
  );

  const currentModuleRating = state.perModuleRating[observation.moduleId];
  const expectedModule = expectedScore(currentModuleRating, itemRating);
  const nextModuleRating = clamp(
    Math.round(currentModuleRating + K_FACTOR * (actual - expectedModule)),
    MIN_RATING,
    MAX_RATING
  );

  const nextTier = ratingToTier(nextGlobal);
  const nextPoint: AdaptiveRatingPoint = {
    index: state.history.length + 1,
    rating: nextGlobal,
    tier: nextTier,
    moduleId: observation.moduleId,
    timestamp: observation.timestamp,
  };

  return {
    rating: nextGlobal,
    tier: nextTier,
    perModuleRating: {
      ...state.perModuleRating,
      [observation.moduleId]: nextModuleRating,
    },
    recentRounds,
    history: [...state.history, nextPoint].slice(-HISTORY_LIMIT),
  };
}

export function getRecommendedTier(
  state: AdaptiveState,
  moduleId?: CognitiveModuleId
): DifficultyTier {
  if (!moduleId) return state.tier;
  // Blend global cognitive baseline (35%) with module-specific rating (65%)
  const combined = state.perModuleRating[moduleId] * 0.65 + state.rating * 0.35;
  return ratingToTier(combined);
}

export function getMotionParamsForTier(tier: DifficultyTier): MotionTierParams {
  const table: Record<DifficultyTier, MotionTierParams> = {
    1: {
      tier: 1,
      objectCount: 8,
      targetCount: 3,
      speedPxPerSec: 95,
      directionChangeHz: 0.25,
      distractorSimilarity: 0.55,
      trackingDurationSec: 7,
      highlightDurationSec: 2.2,
      responseTimeLimitSec: 16,
    },
    2: {
      tier: 2,
      objectCount: 12,
      targetCount: 4,
      speedPxPerSec: 125,
      directionChangeHz: 0.4,
      distractorSimilarity: 0.7,
      trackingDurationSec: 8,
      highlightDurationSec: 2.0,
      responseTimeLimitSec: 16,
    },
    3: {
      tier: 3,
      objectCount: 16,
      targetCount: 5,
      speedPxPerSec: 155,
      directionChangeHz: 0.55,
      distractorSimilarity: 0.85,
      trackingDurationSec: 9,
      highlightDurationSec: 1.8,
      responseTimeLimitSec: 18,
    },
    4: {
      tier: 4,
      objectCount: 24,
      targetCount: 6,
      speedPxPerSec: 185,
      directionChangeHz: 0.75,
      distractorSimilarity: 0.94,
      trackingDurationSec: 10,
      highlightDurationSec: 1.6,
      responseTimeLimitSec: 18,
    },
    5: {
      tier: 5,
      objectCount: 34,
      targetCount: 7,
      speedPxPerSec: 215,
      directionChangeHz: 0.95,
      distractorSimilarity: 1.0,
      trackingDurationSec: 11,
      highlightDurationSec: 1.5,
      responseTimeLimitSec: 20,
    },
  };
  return table[tier];
}

export function getBubbleParamsForTier(tier: DifficultyTier): BubbleTierParams {
  const table: Record<DifficultyTier, BubbleTierParams> = {
    1: {
      tier: 1,
      bubbleCount: 7,
      baseSequenceLength: 3,
      flashDurationMs: 650,
      interFlashGapMs: 280,
      responseTimeLimitSec: 18,
    },
    2: {
      tier: 2,
      bubbleCount: 9,
      baseSequenceLength: 4,
      flashDurationMs: 560,
      interFlashGapMs: 240,
      responseTimeLimitSec: 20,
    },
    3: {
      tier: 3,
      bubbleCount: 11,
      baseSequenceLength: 5,
      flashDurationMs: 480,
      interFlashGapMs: 200,
      responseTimeLimitSec: 22,
    },
    4: {
      tier: 4,
      bubbleCount: 13,
      baseSequenceLength: 6,
      flashDurationMs: 410,
      interFlashGapMs: 170,
      responseTimeLimitSec: 24,
    },
    5: {
      tier: 5,
      bubbleCount: 16,
      baseSequenceLength: 7,
      flashDurationMs: 350,
      interFlashGapMs: 140,
      responseTimeLimitSec: 26,
    },
  };
  return table[tier];
}

export const adaptiveEngine: AdaptiveEngine = {
  baseRating: ADAPTIVE_BASE_RATING,
  windowSize: ADAPTIVE_WINDOW_SIZE,
  createInitialState: createInitialAdaptiveState,
  ratingToTier,
  tierToExpectedRating,
  recordRound: recordAdaptiveRound,
  getRecommendedTier,
  getMotionParams: getMotionParamsForTier,
  getBubbleParams: getBubbleParamsForTier,
};
