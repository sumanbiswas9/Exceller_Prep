import { z } from "zod";
import { BUG_FAMILIES, CODING_MODES, SUPPORTED_LANGUAGES } from "./config";

export const codingLanguageSchema = z.enum(SUPPORTED_LANGUAGES);
export const codingModeSchema = z.enum(CODING_MODES);
export const bugFamilySchema = z.enum(BUG_FAMILIES);
export const difficultyLabelSchema = z.enum(["Easy", "Medium", "Hard"]);

export const checkerConfigSchema = z.object({
  type: z.enum(["tokens", "exact", "float", "unordered-lines"]).default("tokens"),
  epsilon: z.number().positive().optional(),
});

export const limitsSchema = z.object({
  cpuTimeSec: z.number().positive().max(15).default(2),
  memoryMb: z.number().int().positive().max(1024).default(256),
});

export const exampleSchema = z.object({
  input: z.string(),
  output: z.string(),
  explanation: z.string().optional(),
});

export const testCaseSchema = z.object({
  id: z.string().min(1),
  input: z.string().optional(),
  expectedOutput: z.string().optional(),
  inputFile: z.string().optional(),
  outputFile: z.string().optional(),
  tag: z.string().default("sample"),
  weight: z.number().positive().default(1),
  explanation: z.string().optional(),
});

export const harnessPartSchema = z.object({
  prefix: z.string(),
  suffix: z.string(),
});

export const debugBugSchema = z.object({
  type: bugFamilySchema,
  line: z.number().int().positive(),
  explanation: z.string().min(3),
  hints: z.tuple([z.string().min(3), z.string().min(3), z.string().min(3)]),
});

export const debugBlockSchema = z.object({
  language: codingLanguageSchema.default("java"),
  buggyCode: z.string().min(1),
  fixedCode: z.string().min(1),
  bugs: z.array(debugBugSchema).min(1),
  followUp: z.string().optional(),
  minimalFixLines: z.number().int().positive().optional(),
});

export const aiAssistedBlockSchema = z.object({
  expectedApproach: z.string().min(10),
  recommendedStructures: z.array(z.string()).default([]),
  targetTimeComplexity: z.string().optional(),
  targetSpaceComplexity: z.string().optional(),
  sampleTraceNote: z.string().optional(),
});

export const unifiedProblemSchema = z.object({
  id: z.union([z.string().min(1), z.number().int().positive()]).transform(String),
  slug: z.string().min(1),
  title: z.string().min(1),
  category: z.string().min(1),
  company: z.string().min(1),
  difficulty: difficultyLabelSchema,
  marks: z.number().positive().default(10),
  problemStatement: z.string().min(10),
  inputFormat: z.string().default("Standard input"),
  outputFormat: z.string().default("Standard output"),
  constraints: z.array(z.string()).default([]),
  examples: z.array(exampleSchema).default([]),
  notes: z.array(z.string()).default([]),
  hints: z.array(z.string()).default([]),
  leetcodeUrl: z.string().url().optional(),
  signature: z.string().optional(),
  complexityTarget: z.string().optional(),

  // Legacy compatibility fields from campusmonk_200_coding_questions.json
  javaBoilerplate: z.string().optional(),
  javaUnitTests: z.string().optional(),

  // Modern structured fields
  starterCode: z
    .object({
      java: z.string().optional(),
      c: z.string().optional(),
      cpp: z.string().optional(),
    })
    .optional(),
  harness: z
    .object({
      java: harnessPartSchema.optional(),
      c: harnessPartSchema.optional(),
      cpp: harnessPartSchema.optional(),
    })
    .optional(),
  tests: z
    .object({
      public: z.array(testCaseSchema).default([]),
      hidden: z.array(testCaseSchema).default([]),
    })
    .optional(),
  limits: limitsSchema.optional(),
  checker: checkerConfigSchema.optional(),
  referenceSolution: z
    .object({
      java: z.string().optional(),
      c: z.string().optional(),
      cpp: z.string().optional(),
    })
    .optional(),
  referenceExplanation: z.string().optional(),
  debug: debugBlockSchema.optional(),
  aiAssisted: aiAssistedBlockSchema.optional(),
  modes: z.array(codingModeSchema).default(["problem-solving"]),
  executable: z.boolean().default(true),
});

export type UnifiedProblem = z.infer<typeof unifiedProblemSchema>;
export type TestCase = z.infer<typeof testCaseSchema>;
export type HarnessPart = z.infer<typeof harnessPartSchema>;
export type CheckerConfig = z.infer<typeof checkerConfigSchema>;
export type DebugBug = z.infer<typeof debugBugSchema>;
export type DebugBlock = z.infer<typeof debugBlockSchema>;

export interface ProblemMetadata {
  id: string;
  slug: string;
  title: string;
  category: string;
  company: string;
  difficulty: "Easy" | "Medium" | "Hard";
  modes: Array<"problem-solving" | "debugging" | "ai-assisted">;
  marks: number;
  executable: boolean;
  languages: Array<"java" | "c" | "cpp">;
  bugFamilies: string[];
  leetcodeUrl?: string;
}

export interface SanitizedProblem {
  id: string;
  slug: string;
  title: string;
  category: string;
  company: string;
  difficulty: "Easy" | "Medium" | "Hard";
  marks: number;
  problemStatement: string;
  inputFormat: string;
  outputFormat: string;
  constraints: string[];
  examples: Array<{ input: string; output: string; explanation?: string }>;
  notes: string[];
  hints: string[];
  signature?: string;
  complexityTarget?: string;
  starterCode: Partial<Record<"java" | "c" | "cpp", string>>;
  hasHarness: Partial<Record<"java" | "c" | "cpp", boolean>>;
  publicTests: Array<{
    id: string;
    input: string;
    expectedOutput: string;
    tag: string;
    weight: number;
    explanation?: string;
  }>;
  hiddenTestCount: number;
  limits: { cpuTimeSec: number; memoryMb: number };
  checker: { type: "tokens" | "exact" | "float" | "unordered-lines"; epsilon?: number };
  modes: Array<"problem-solving" | "debugging" | "ai-assisted">;
  executable: boolean;
  leetcodeUrl?: string;
  /** Present ONLY when mode === "debugging": strips bugs[] and fixedCode completely. */
  debugInfo?: {
    language: "java" | "c" | "cpp";
    buggyCode: string;
    followUp?: string;
    bugCount: number;
    hasHintLadder: boolean;
  };
}

/**
 * Normalizes legacy fields (`javaBoilerplate`, `examples`) into canonical shape
 * while keeping `javaUnitTests` untouched as an optional author reference.
 */
export function normalizeLegacyProblem(raw: unknown): UnifiedProblem {
  const parsed = unifiedProblemSchema.parse(raw);

  const starterCode = { ...(parsed.starterCode ?? {}) };
  if (!starterCode.java && parsed.javaBoilerplate) {
    starterCode.java = parsed.javaBoilerplate;
  }

  let tests = parsed.tests;
  if (!tests && parsed.examples.length > 0) {
    const validPublic = parsed.examples
      .filter(
        (ex) =>
          ex.output.trim().length > 0 &&
          !ex.output.toLowerCase().includes("see problem link")
      )
      .map((ex, idx) => ({
        id: `ex-${idx + 1}`,
        input: ex.input,
        expectedOutput: ex.output,
        tag: "sample",
        weight: 1,
        explanation: ex.explanation,
      }));
    tests = { public: validPublic, hidden: [] };
  }

  const isStub = parsed.problemStatement.startsWith("Solve the classic '");
  const hasRealTests = Boolean(tests && tests.public.length > 0);
  const executable = parsed.executable && !isStub && hasRealTests;

  return {
    ...parsed,
    starterCode,
    tests: tests ?? { public: [], hidden: [] },
    limits: parsed.limits ?? { cpuTimeSec: 2, memoryMb: 256 },
    checker: parsed.checker ?? { type: "tokens" },
    executable,
  };
}

export const executeRequestSchema = z.object({
  action: z.enum(["run", "submit"]),
  attemptId: z.string().min(1).max(120),
  problemId: z.string().min(1).max(80),
  language: codingLanguageSchema,
  code: z.string().min(1).max(64 * 1024),
  customInput: z.string().max(16 * 1024).optional(),
  overrideDebugSessionId: z.string().optional(),
});

export type ExecuteRequest = z.infer<typeof executeRequestSchema>;
