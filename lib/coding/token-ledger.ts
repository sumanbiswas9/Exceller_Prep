import { CODING_CONFIG } from "./config";

interface LedgerEntry {
  budget: number;
  used: number;
  reserved: number;
  updatedAt: number;
}

export interface ReserveResult {
  allowed: boolean;
  reservationId?: string;
  reservedTokens?: number;
  used: number;
  reserved: number;
  remaining: number;
  budget: number;
  warn75: boolean;
}

const ledgers = new Map<string, LedgerEntry>();
const activeReservations = new Map<string, { attemptId: string; tokens: number }>();

/**
 * Rough client/server estimate (~4 chars per token). Used only for UI preview
 * and worst-case pre-call reservation; Gemini usageMetadata is authoritative.
 */
export function estimateTokens(text: string): number {
  const cleaned = text.trim();
  if (!cleaned) return 0;
  return Math.max(1, Math.ceil(cleaned.length / 4));
}

function getOrCreateLedger(attemptId: string): LedgerEntry {
  let entry = ledgers.get(attemptId);
  if (!entry) {
    entry = {
      budget: CODING_CONFIG.aiAssisted.sharedTokenBudget,
      used: 0,
      reserved: 0,
      updatedAt: Date.now(),
    };
    ledgers.set(attemptId, entry);
  }
  return entry;
}

/**
 * Atomically reserves worst-case tokens (learner message + reply reserve)
 * before calling Gemini so parallel requests can never overspend the budget.
 */
export function reserveTokens(
  attemptId: string,
  inputTokensEstimate: number,
  maxReplyTokens: number = CODING_CONFIG.aiAssisted.maxOutputTokensCap
): ReserveResult {
  const entry = getOrCreateLedger(attemptId);
  const available = entry.budget - entry.used - entry.reserved;
  const minRequired =
    inputTokensEstimate + CODING_CONFIG.aiAssisted.minReplyReserveTokens;

  if (available < minRequired) {
    return {
      allowed: false,
      used: entry.used,
      reserved: entry.reserved,
      remaining: Math.max(0, available),
      budget: entry.budget,
      warn75: entry.used / entry.budget >= CODING_CONFIG.aiAssisted.warnThresholdRatio,
    };
  }

  const reserveAmount = Math.min(available, inputTokensEstimate + maxReplyTokens);
  const reservationId = `res_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  entry.reserved += reserveAmount;
  entry.updatedAt = Date.now();
  activeReservations.set(reservationId, { attemptId, tokens: reserveAmount });

  const remaining = Math.max(0, entry.budget - entry.used - entry.reserved);
  return {
    allowed: true,
    reservationId,
    reservedTokens: reserveAmount,
    used: entry.used,
    reserved: entry.reserved,
    remaining,
    budget: entry.budget,
    warn75: (entry.used + entry.reserved) / entry.budget >= CODING_CONFIG.aiAssisted.warnThresholdRatio,
  };
}

/**
 * Commits real visible tokens consumed (learner message + assistant visible output).
 * Releases any unused portion of the reservation.
 */
export function settleTokens(
  reservationId: string,
  actualVisibleTokens: number
): { used: number; remaining: number; budget: number; warn75: boolean } | null {
  const res = activeReservations.get(reservationId);
  if (!res) return null;
  activeReservations.delete(reservationId);

  const entry = getOrCreateLedger(res.attemptId);
  entry.reserved = Math.max(0, entry.reserved - res.tokens);
  entry.used = Math.min(entry.budget, entry.used + Math.max(0, Math.round(actualVisibleTokens)));
  entry.updatedAt = Date.now();

  const remaining = Math.max(0, entry.budget - entry.used - entry.reserved);
  return {
    used: entry.used,
    remaining,
    budget: entry.budget,
    warn75: entry.used / entry.budget >= CODING_CONFIG.aiAssisted.warnThresholdRatio,
  };
}

/**
 * Refunds 100% of reserved tokens when a model call fails or returns invalid JSON.
 */
export function releaseReservation(reservationId: string): {
  used: number;
  remaining: number;
  budget: number;
} | null {
  const res = activeReservations.get(reservationId);
  if (!res) return null;
  activeReservations.delete(reservationId);

  const entry = getOrCreateLedger(res.attemptId);
  entry.reserved = Math.max(0, entry.reserved - res.tokens);
  entry.updatedAt = Date.now();

  return {
    used: entry.used,
    remaining: Math.max(0, entry.budget - entry.used - entry.reserved),
    budget: entry.budget,
  };
}

export function getLedgerSnapshot(attemptId: string): {
  used: number;
  reserved: number;
  remaining: number;
  budget: number;
  warn75: boolean;
} {
  const entry = getOrCreateLedger(attemptId);
  return {
    used: entry.used,
    reserved: entry.reserved,
    remaining: Math.max(0, entry.budget - entry.used - entry.reserved),
    budget: entry.budget,
    warn75: entry.used / entry.budget >= CODING_CONFIG.aiAssisted.warnThresholdRatio,
  };
}

export function resetTokenLedgers(): void {
  ledgers.clear();
  activeReservations.clear();
}
