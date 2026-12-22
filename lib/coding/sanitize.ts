import type { SanitizedProblem, UnifiedProblem } from "./schema";

/**
 * Strips ALL server-only secrets before any problem object leaves the server:
 * removes tests.hidden, referenceSolution, referenceExplanation,
 * debug.bugs, debug.fixedCode, aiAssisted.*, javaUnitTests, and file paths.
 */
export function sanitizeForClient(
  problem: UnifiedProblem,
  options: { includeDebugBuggyCode?: boolean } = {}
): SanitizedProblem {
  const publicTests = (problem.tests?.public ?? []).map((t) => ({
    id: t.id,
    input: t.input ?? "",
    expectedOutput: t.expectedOutput ?? "",
    tag: t.tag,
    weight: t.weight,
    explanation: t.explanation,
  }));

  const hasHarness: Partial<Record<"java" | "c" | "cpp", boolean>> = {};
  if (problem.harness) {
    for (const lang of ["java", "c", "cpp"] as const) {
      if (problem.harness[lang]) hasHarness[lang] = true;
    }
  }

  const sanitized: SanitizedProblem = {
    id: problem.id,
    slug: problem.slug,
    title: problem.title,
    category: problem.category,
    company: problem.company,
    difficulty: problem.difficulty,
    marks: problem.marks,
    problemStatement: problem.problemStatement,
    inputFormat: problem.inputFormat,
    outputFormat: problem.outputFormat,
    constraints: problem.constraints,
    examples: problem.examples,
    notes: problem.notes,
    hints: problem.hints,
    signature: problem.signature,
    complexityTarget: problem.complexityTarget,
    starterCode: { ...(problem.starterCode ?? {}) },
    hasHarness,
    publicTests,
    hiddenTestCount: problem.tests?.hidden.length ?? 0,
    limits: problem.limits ?? { cpuTimeSec: 2, memoryMb: 256 },
    checker: problem.checker ?? { type: "tokens" },
    modes: problem.modes,
    executable: problem.executable,
    leetcodeUrl: problem.leetcodeUrl,
  };

  if (options.includeDebugBuggyCode && problem.debug) {
    sanitized.debugInfo = {
      language: problem.debug.language,
      buggyCode: problem.debug.buggyCode,
      followUp: problem.debug.followUp,
      bugCount: problem.debug.bugs.length,
      hasHintLadder: problem.debug.bugs.some((b) => b.hints.length === 3),
    };
  }

  return sanitized;
}
