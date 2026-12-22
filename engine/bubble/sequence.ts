import { createRng } from "@/lib/prng";
import type { BubbleMode } from "./types";

/**
 * Generates a seeded sequence of bubble IDs avoiding immediate back-to-back
 * repeats when bubbleCount >= 2 for cleaner visual separability.
 */
export function generateBubbleSequence(params: {
  bubbleCount: number;
  length: number;
  seed: number;
}): number[] {
  const rng = createRng(params.seed);
  const count = Math.max(2, params.bubbleCount);
  const length = Math.max(2, params.length);
  const seq: number[] = [];

  for (let i = 0; i < length; i++) {
    let next = rng.int(0, count - 1);
    const prev = seq[i - 1];
    if (prev !== undefined && next === prev) {
      next = (next + rng.int(1, count - 1)) % count;
    }
    seq.push(next);
  }

  return seq;
}

export function getExpectedSequence(
  displayedSequence: readonly number[],
  mode: BubbleMode
): number[] {
  if (mode === "reverse") {
    return [...displayedSequence].reverse();
  }
  return [...displayedSequence];
}

export function checkBubbleStep(
  expectedSequence: readonly number[],
  stepIndex: number,
  chosenBubbleId: number
): boolean {
  return expectedSequence[stepIndex] === chosenBubbleId;
}
