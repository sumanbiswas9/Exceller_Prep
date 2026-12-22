import { questionFingerprint } from "../hash";
import { createRng } from "../prng";

export interface ShufflableMcq {
  id: string;
  topic: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

/**
 * Deterministic Fisher-Yates option shuffle that remaps correctIndex safely.
 * Returns a fresh object without mutating the input item.
 */
export function shuffleMcqOptions<T extends ShufflableMcq>(
  item: T,
  seed: number
): T {
  if (item.options.length !== 4 || item.correctIndex < 0 || item.correctIndex >= 4) {
    return item;
  }

  const rng = createRng(seed);
  const indexed = item.options.map((text, idx) => ({
    text,
    isCorrect: idx === item.correctIndex,
  }));
  const shuffled = rng.shuffle(indexed);
  const nextCorrectIndex = shuffled.findIndex((entry) => entry.isCorrect);

  return {
    ...item,
    options: shuffled.map((entry) => entry.text),
    correctIndex: nextCorrectIndex >= 0 ? nextCorrectIndex : item.correctIndex,
  };
}

/**
 * Balances correct answer indices across A/B/C/D (0..3) so no position is
 * disproportionately favored in a generated assessment set.
 */
export function balanceAnswerPositions<T extends ShufflableMcq>(
  items: readonly T[],
  seed: number
): T[] {
  const rng = createRng(seed);
  const targetOrder = rng.shuffle(
    items.map((_, idx) => idx % 4)
  );

  return items.map((item, idx) => {
    if (item.options.length !== 4 || item.correctIndex < 0 || item.correctIndex >= 4) {
      return item;
    }
    const desired = targetOrder[idx] ?? idx % 4;
    if (item.correctIndex === desired) return item;

    const nextOptions = [...item.options];
    const tmp = nextOptions[desired] as string;
    nextOptions[desired] = nextOptions[item.correctIndex] as string;
    nextOptions[item.correctIndex] = tmp;

    return {
      ...item,
      options: nextOptions,
      correctIndex: desired,
    };
  });
}

/**
 * Removes duplicate items using normalized topic+question fingerprints.
 */
export function deduplicateByFingerprint<
  T extends { id?: string; topic?: string; question?: string }
>(items: readonly T[], excludeFingerprints: readonly string[] = []): T[] {
  const seen = new Set<string>(excludeFingerprints);
  const out: T[] = [];

  for (const item of items) {
    const stem = item.question ?? item.id ?? "";
    const topic = item.topic ?? "general";
    const fp = questionFingerprint(stem, topic);
    if (seen.has(fp)) continue;
    seen.add(fp);
    out.push(item);
  }

  return out;
}
