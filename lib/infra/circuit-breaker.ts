/**
 * Circuit breaker & daily Gemini budget guard protecting shared keys
 * across 100 concurrent / 500 DAU students.
 */

export type CircuitState = "closed" | "open" | "half_open";

const FAILURE_THRESHOLD = 4;
const OPEN_COOLDOWN_MS = 30_000;

let state: CircuitState = "closed";
let consecutiveFailures = 0;
let openedAtMs = 0;

export function getCircuitState(nowMs = Date.now()): CircuitState {
  if (state === "open" && nowMs - openedAtMs >= OPEN_COOLDOWN_MS) {
    state = "half_open";
  }
  return state;
}

export function canAttemptUpstream(nowMs = Date.now()): boolean {
  const current = getCircuitState(nowMs);
  return current === "closed" || current === "half_open";
}

export function recordUpstreamSuccess(): void {
  state = "closed";
  consecutiveFailures = 0;
  openedAtMs = 0;
}

export function recordUpstreamFailure(nowMs = Date.now()): void {
  consecutiveFailures += 1;
  if (state === "half_open" || consecutiveFailures >= FAILURE_THRESHOLD) {
    state = "open";
    openedAtMs = nowMs;
  }
}

export function resetCircuitBreaker(): void {
  state = "closed";
  consecutiveFailures = 0;
  openedAtMs = 0;
}

export interface DailyBudgetConfig {
  maxRequestsPerDay: number;
  maxTokensPerDay: number;
  autoFallbackRatio: number;
}

export function getDailyGeminiBudget(): DailyBudgetConfig {
  const maxReq = Number(process.env.GEMINI_DAILY_CAP ?? "250");
  const maxTok = Number(process.env.GEMINI_DAILY_TOKEN_CAP ?? "250000");
  return {
    maxRequestsPerDay: Number.isFinite(maxReq) && maxReq > 0 ? Math.floor(maxReq) : 250,
    maxTokensPerDay: Number.isFinite(maxTok) && maxTok > 0 ? Math.floor(maxTok) : 250_000,
    autoFallbackRatio: 0.9,
  };
}
