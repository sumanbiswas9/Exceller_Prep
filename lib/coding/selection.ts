import { createRng } from "@/lib/prng";
import type { CodingMode } from "./config";
import type { ProblemMetadata } from "./schema";

export interface SelectionOptions {
  mode: CodingMode;
  count: number;
  seed: number;
  category?: string;
  company?: string;
  difficulty?: "Easy" | "Medium" | "Hard";
  bugFamily?: string;
  excludeIds?: string[];
  preferEasyMediumMix?: boolean;
}

/**
 * Deterministic seeded problem selector restricted strictly to verified
 * executable problems. Avoids repeating categories inside one session when possible.
 */
export function selectProblems(
  index: readonly ProblemMetadata[],
  options: SelectionOptions
): ProblemMetadata[] {
  const rng = createRng(options.seed);
  const excluded = new Set(options.excludeIds ?? []);

  let pool = index.filter((p) => p.executable && p.modes.includes(options.mode));

  if (options.category) {
    const cat = options.category.toLowerCase();
    pool = pool.filter((p) => p.category.toLowerCase() === cat);
  }
  if (options.company) {
    const comp = options.company.toLowerCase();
    pool = pool.filter((p) => p.company.toLowerCase() === comp);
  }
  if (options.difficulty) {
    pool = pool.filter((p) => p.difficulty === options.difficulty);
  }
  if (options.bugFamily) {
    const bf = options.bugFamily.toLowerCase();
    pool = pool.filter((p) =>
      p.bugFamilies.some((f) => f.toLowerCase() === bf)
    );
  }

  const filteredUnseen = pool.filter((p) => !excluded.has(p.id));
  const candidates = filteredUnseen.length >= options.count ? filteredUnseen : pool;

  if (candidates.length === 0) return [];

  const chosen: ProblemMetadata[] = [];
  const usedIds = new Set<string>();
  const usedCategories = new Set<string>();

  const pickFrom = (list: readonly ProblemMetadata[]): ProblemMetadata | null => {
    const shuffled = rng.shuffle(list.filter((p) => !usedIds.has(p.id)));
    if (shuffled.length === 0) return null;
    const distinctCategory = shuffled.find((p) => !usedCategories.has(p.category));
    return distinctCategory ?? shuffled[0] ?? null;
  };

  // Default Problem Solving mix: 1 Easy + 1 Medium when no explicit difficulty filter is set
  if (
    options.mode === "problem-solving" &&
    options.preferEasyMediumMix !== false &&
    !options.difficulty &&
    options.count === 2
  ) {
    const easyPick = pickFrom(candidates.filter((p) => p.difficulty === "Easy"));
    if (easyPick) {
      chosen.push(easyPick);
      usedIds.add(easyPick.id);
      usedCategories.add(easyPick.category);
    }
    const medPick = pickFrom(candidates.filter((p) => p.difficulty === "Medium"));
    if (medPick) {
      chosen.push(medPick);
      usedIds.add(medPick.id);
      usedCategories.add(medPick.category);
    }
  }

  while (chosen.length < options.count) {
    const next = pickFrom(candidates);
    if (!next) break;
    chosen.push(next);
    usedIds.add(next.id);
    usedCategories.add(next.category);
  }

  return chosen;
}
