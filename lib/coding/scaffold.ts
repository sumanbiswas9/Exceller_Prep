import { CODING_CONFIG } from "./config";

export const DATA_STRUCTURE_TAGS = [
  "array",
  "hash map",
  "stack",
  "queue",
  "heap",
  "tree",
  "graph",
  "DP table",
  "other",
] as const;

export type DataStructureTag = (typeof DATA_STRUCTURE_TAGS)[number];

export function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function buildShingles(text: string, k = 3): Set<string> {
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  const set = new Set<string>();
  if (tokens.length < k) {
    if (tokens.length > 0) set.add(tokens.join(" "));
    return set;
  }
  for (let i = 0; i <= tokens.length - k; i++) {
    set.add(tokens.slice(i, i + k).join(" "));
  }
  return set;
}

/**
 * 3-word shingle Jaccard similarity in [0, 1].
 * Used to detect copy-pasted problem statements in Step 1.
 */
export function shingleJaccardSimilarity(a: string, b: string, k = 3): number {
  const sa = buildShingles(a, k);
  const sb = buildShingles(b, k);
  if (sa.size === 0 || sb.size === 0) return 0;

  let intersection = 0;
  for (const item of sa) {
    if (sb.has(item)) intersection += 1;
  }
  const union = sa.size + sb.size - intersection;
  return union > 0 ? Math.round((intersection / union) * 1000) / 1000 : 0;
}

export interface GateCheckResult {
  passed: boolean;
  message: string;
}

export function validateDescribeStep(
  text: string,
  problemStatement: string
): GateCheckResult & { words: number; similarity: number } {
  const words = countWords(text);
  const similarity = shingleJaccardSimilarity(text, problemStatement);
  const minWords = CODING_CONFIG.aiAssisted.gates.minDescribeWords;
  const maxSim = CODING_CONFIG.aiAssisted.gates.maxStatementJaccard;

  if (words < minWords) {
    return {
      passed: false,
      words,
      similarity,
      message: `Write at least ${minWords} words (${minWords - words} more needed).`,
    };
  }
  if (similarity >= maxSim) {
    return {
      passed: false,
      words,
      similarity,
      message: "Too close to the original prompt. Restate in your own words.",
    };
  }
  return { passed: true, words, similarity, message: "Step 1 complete." };
}

export function validateDataStructuresStep(
  tags: readonly string[],
  justification: string
): GateCheckResult {
  const minWords = CODING_CONFIG.aiAssisted.gates.minDsJustificationWords;
  if (tags.length === 0) {
    return { passed: false, message: "Select at least one data structure tag." };
  }
  const words = countWords(justification);
  if (words < minWords) {
    return {
      passed: false,
      message: `Explain why these structures fit (${words}/${minWords} words).`,
    };
  }
  return { passed: true, message: "Step 2 complete." };
}

export function validateApproachStep(
  approach: string,
  timeComplexity: string,
  spaceComplexity: string
): GateCheckResult {
  const minWords = CODING_CONFIG.aiAssisted.gates.minApproachWords;
  const words = countWords(approach);
  if (words < minWords) {
    return {
      passed: false,
      message: `Describe numbered approach steps (${words}/${minWords} words).`,
    };
  }
  if (timeComplexity.trim().length < 2 || spaceComplexity.trim().length < 2) {
    return {
      passed: false,
      message: "Specify intended time and space complexity (e.g. O(n)).",
    };
  }
  return { passed: true, message: "Step 3 complete. Assistant unlocked." };
}

export function validateReviewStep(params: {
  sampleTrace: string;
  edgeCases: string;
  complexityConfirmed: boolean;
  verificationNote: string;
}): GateCheckResult {
  if (countWords(params.sampleTrace) < 8) {
    return { passed: false, message: "Write a short trace of a sample input (8+ words)." };
  }
  const edgeLines = params.edgeCases
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 3);
  if (edgeLines.length < CODING_CONFIG.aiAssisted.gates.minEdgeCases) {
    return {
      passed: false,
      message: `List at least ${CODING_CONFIG.aiAssisted.gates.minEdgeCases} edge cases checked (comma or newline separated).`,
    };
  }
  if (!params.complexityConfirmed) {
    return { passed: false, message: "Confirm time and space complexity before submitting." };
  }
  if (countWords(params.verificationNote) < 6) {
    return { passed: false, message: "State what you verified or changed in the AI code (6+ words)." };
  }
  return { passed: true, message: "Validation complete. Ready to submit." };
}

export interface PromptQualityHeuristic {
  score: number;
  strengths: string[];
  warnings: string[];
}

const VAGUE_PATTERNS = [
  /^\s*(write|give|send|show|solve)\s+(me\s+)?(the\s+)?(full\s+)?(code|solution|answer)/i,
  /\bjust\s+solve\s+it\b/i,
  /\bdo\s+it\s+for\s+me\b/i,
];

/**
 * Pure client-side live prompt-quality meter (zero API calls).
 */
export function scorePromptQualityClient(
  prompt: string,
  isRefinement = false
): PromptQualityHeuristic {
  const lower = prompt.toLowerCase();
  const words = countWords(prompt);
  let score = 30;
  const strengths: string[] = [];
  const warnings: string[] = [];

  if (words < 8) {
    score -= 20;
    warnings.push("Too brief — specify goal, data structure, and steps.");
  } else if (words >= 20) {
    score += 15;
    strengths.push("Clear context length");
  }

  if (VAGUE_PATTERNS.some((p) => p.test(prompt))) {
    score -= 30;
    warnings.push("Avoid vague requests like 'write the code' or 'solve it'.");
  }

  if (/\b(input|output|return|constraint|edge|empty|negative|null|overflow)\b/.test(lower)) {
    score += 15;
    strengths.push("Mentions I/O or constraints");
  }

  if (/\b(array|map|hashmap|hash|set|stack|queue|heap|tree|graph|dp|pointer|window|bfs|dfs)\b/.test(lower)) {
    score += 20;
    strengths.push("Names data structure / algorithm");
  }

  if (/\b(step|first|then|loop|iterate|check|update|sort|return)\b/.test(lower)) {
    score += 15;
    strengths.push("Outlines actionable steps");
  }

  if (isRefinement && /\b(expected|actual|fail|wrong|line|change|fix|instead)\b/.test(lower)) {
    score += 15;
    strengths.push("Specific refinement with failure evidence");
  }

  return {
    score: Math.max(0, Math.min(100, Math.round(score))),
    strengths,
    warnings,
  };
}
