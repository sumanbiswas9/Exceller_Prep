import fs from "node:fs";
import path from "node:path";
import {
  normalizeLegacyProblem,
  type ProblemMetadata,
  type TestCase,
  type UnifiedProblem,
} from "./schema";

const PROBLEMS_DIR = path.join(process.cwd(), "data", "problems");
const LEGACY_CATALOG_PATH = path.join(
  process.cwd(),
  "campusmonk_200_coding_questions.json"
);

let cachedIndex: ProblemMetadata[] | null = null;
const cachedFullById = new Map<string, UnifiedProblem>();
const cachedFilePathById = new Map<string, string>();
let legacyCatalogMap: Map<string, Record<string, unknown>> | null = null;

function readLegacyCatalog(): Map<string, Record<string, unknown>> {
  if (legacyCatalogMap) return legacyCatalogMap;
  const map = new Map<string, Record<string, unknown>>();
  if (fs.existsSync(LEGACY_CATALOG_PATH)) {
    try {
      const raw = JSON.parse(fs.readFileSync(LEGACY_CATALOG_PATH, "utf8")) as {
        questions?: Array<Record<string, unknown>>;
      };
      for (const q of raw.questions ?? []) {
        const id = String(q.id ?? "");
        if (id) map.set(id, q);
      }
    } catch {
      // Ignore malformed catalog gracefully
    }
  }
  legacyCatalogMap = map;
  return map;
}

function toMetadata(p: UnifiedProblem): ProblemMetadata {
  const langs: Array<"java" | "c" | "cpp"> = [];
  if (p.starterCode?.java || p.javaBoilerplate) langs.push("java");
  if (p.starterCode?.c) langs.push("c");
  if (p.starterCode?.cpp) langs.push("cpp");

  return {
    id: p.id,
    slug: p.slug,
    title: p.title,
    category: p.category,
    company: p.company,
    difficulty: p.difficulty,
    modes: p.modes,
    marks: p.marks,
    executable: p.executable,
    languages: langs.length > 0 ? langs : ["java"],
    bugFamilies: p.debug ? Array.from(new Set(p.debug.bugs.map((b) => b.type))) : [],
    leetcodeUrl: p.leetcodeUrl,
  };
}

/**
 * Builds the server-only metadata index merging curated /data/problems/*.json
 * overrides on top of the 200-item CampusMonk reference catalog.
 */
export function getProblemIndex(): ProblemMetadata[] {
  if (cachedIndex) return cachedIndex;

  const byId = new Map<string, ProblemMetadata>();

  // 1. Load legacy 200-question catalog as metadata-only reference items
  const legacy = readLegacyCatalog();
  for (const [id, raw] of legacy.entries()) {
    try {
      const normalized = normalizeLegacyProblem({
        ...raw,
        executable: false, // Stub catalog never enters timed exams unless overridden in /data/problems/
        modes: ["problem-solving"],
      });
      byId.set(id, toMetadata(normalized));
    } catch {
      // Skip invalid catalog item
    }
  }

  // 2. Overlay verified executable problems from /data/problems/*.json
  if (fs.existsSync(PROBLEMS_DIR)) {
    const files = fs
      .readdirSync(PROBLEMS_DIR)
      .filter((f) => f.endsWith(".json"))
      .sort();

    for (const file of files) {
      const fullPath = path.join(PROBLEMS_DIR, file);
      const raw = JSON.parse(fs.readFileSync(fullPath, "utf8")) as unknown;
      const normalized = normalizeLegacyProblem(raw);
      cachedFullById.set(normalized.id, normalized);
      cachedFilePathById.set(normalized.id, fullPath);
      byId.set(normalized.id, toMetadata(normalized));
    }
  }

  cachedIndex = Array.from(byId.values());
  return cachedIndex;
}

/**
 * Lazily loads a single full server-only problem (including hidden tests & solutions).
 * Never send its return value directly to the client — always pass through sanitizeForClient().
 */
export function getFullProblemById(problemId: string): UnifiedProblem | null {
  getProblemIndex();
  const cached = cachedFullById.get(problemId);
  if (cached) return cached;

  const filePath = cachedFilePathById.get(problemId);
  if (filePath && fs.existsSync(filePath)) {
    const raw = JSON.parse(fs.readFileSync(filePath, "utf8")) as unknown;
    const normalized = normalizeLegacyProblem(raw);
    cachedFullById.set(problemId, normalized);
    return normalized;
  }

  const legacy = readLegacyCatalog().get(problemId);
  if (!legacy) return null;
  const normalized = normalizeLegacyProblem({ ...legacy, executable: false });
  cachedFullById.set(problemId, normalized);
  return normalized;
}

/**
 * Resolves inline or file-backed hidden/public test cases safely inside server root.
 */
export function resolveTestCaseIO(test: TestCase): {
  id: string;
  input: string;
  expectedOutput: string;
  tag: string;
  weight: number;
} {
  let input = test.input ?? "";
  let expectedOutput = test.expectedOutput ?? "";

  if (!input && test.inputFile) {
    const resolved = path.resolve(PROBLEMS_DIR, test.inputFile);
    if (!resolved.startsWith(PROBLEMS_DIR)) {
      throw new Error(`Invalid test inputFile path outside problems dir: ${test.inputFile}`);
    }
    input = fs.readFileSync(resolved, "utf8");
  }

  if (!expectedOutput && test.outputFile) {
    const resolved = path.resolve(PROBLEMS_DIR, test.outputFile);
    if (!resolved.startsWith(PROBLEMS_DIR)) {
      throw new Error(`Invalid test outputFile path outside problems dir: ${test.outputFile}`);
    }
    expectedOutput = fs.readFileSync(resolved, "utf8");
  }

  return {
    id: test.id,
    input,
    expectedOutput,
    tag: test.tag,
    weight: test.weight,
  };
}

export function clearProblemLoaderCache(): void {
  cachedIndex = null;
  cachedFullById.clear();
  cachedFilePathById.clear();
  legacyCatalogMap = null;
}
