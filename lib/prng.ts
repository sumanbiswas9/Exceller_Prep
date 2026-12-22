import { fnv1a32 } from "./hash";

export interface SeededRng {
  readonly seed: number;
  /** Uniform float in [0, 1). */
  next: () => number;
  /** Uniform float in [min, max). */
  range: (min: number, max: number) => number;
  /** Inclusive integer in [min, max]. */
  int: (min: number, max: number) => number;
  /** Returns a random element from a non-empty array. */
  pick: <T>(items: readonly T[]) => T;
  /** Returns a new shuffled copy using Fisher-Yates. */
  shuffle: <T>(items: readonly T[]) => T[];
  /** Returns true with probability p in [0, 1]. */
  chance: (probability: number) => boolean;
}

/**
 * Deterministic mulberry32 PRNG. Same 32-bit seed always produces
 * the identical numeric sequence across browsers and Node.
 */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function normalizeSeed(seed: number | string): number {
  if (typeof seed === "number" && Number.isFinite(seed)) {
    return (Math.floor(seed) >>> 0) || 1;
  }
  const hashed = fnv1a32(String(seed));
  return hashed === 0 ? 1 : hashed;
}

export function generateSeed(): number {
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return (buf[0] ?? 1) || 1;
  }
  return Math.floor(Math.random() * 0xffffffff) >>> 0 || 1;
}

export function createRng(seed: number | string): SeededRng {
  const normalized = normalizeSeed(seed);
  const raw = mulberry32(normalized);

  const range = (min: number, max: number): number => min + raw() * (max - min);

  const int = (min: number, max: number): number => {
    const lo = Math.ceil(min);
    const hi = Math.floor(max);
    if (hi < lo) {
      throw new RangeError(`Invalid integer range: [${min}, ${max}]`);
    }
    return lo + Math.floor(raw() * (hi - lo + 1));
  };

  const pick = <T>(items: readonly T[]): T => {
    if (items.length === 0) {
      throw new RangeError("Cannot pick from an empty array");
    }
    const value = items[Math.floor(raw() * items.length)];
    if (value === undefined) {
      throw new RangeError("PRNG pick index out of bounds");
    }
    return value;
  };

  const shuffle = <T>(items: readonly T[]): T[] => {
    const copy = items.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(raw() * (i + 1));
      const tmp = copy[i] as T;
      copy[i] = copy[j] as T;
      copy[j] = tmp;
    }
    return copy;
  };

  const chance = (probability: number): boolean => raw() < probability;

  return {
    seed: normalized,
    next: raw,
    range,
    int,
    pick,
    shuffle,
    chance,
  };
}
