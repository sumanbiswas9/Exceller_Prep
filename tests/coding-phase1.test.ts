import { describe, expect, it } from "vitest";
import { checkOutput } from "@/lib/coding/checkers";
import { MockExecutionProvider } from "@/lib/coding/execution/mock";
import { assembleSource, remapDiagnosticsToUserLines } from "@/lib/coding/harness";
import { getFullProblemById, getProblemIndex } from "@/lib/coding/loader";
import {
  checkCodingRateLimit,
  getCachedExecution,
  resetCodingRateLimitAndCache,
  setCachedExecution,
} from "@/lib/coding/rate-limit-coding";
import { sanitizeForClient } from "@/lib/coding/sanitize";
import { selectProblems } from "@/lib/coding/selection";

describe("Coding Checkers", () => {
  it("normalizes whitespace in tokens mode", () => {
    expect(checkOutput("0   1\n", "0 1", { type: "tokens" }).passed).toBe(true);
    expect(checkOutput("1 0", "0 1", { type: "tokens" }).passed).toBe(false);
  });

  it("supports exact, float epsilon, and unordered-lines checkers", () => {
    expect(checkOutput("a  b\n", "a  b", { type: "exact" }).passed).toBe(true);
    expect(checkOutput("a b", "a  b", { type: "exact" }).passed).toBe(false);
    expect(checkOutput("3.14159", "3.1416", { type: "float", epsilon: 1e-4 }).passed).toBe(true);
    expect(checkOutput("3.14", "3.15", { type: "float", epsilon: 1e-4 }).passed).toBe(false);
    expect(checkOutput("b\na\n", "a\nb", { type: "unordered-lines" }).passed).toBe(true);
  });
});

describe("Harness Assembly & Error Line Remapping", () => {
  it("assembles prefix + user + suffix and remaps javac line numbers back to editor", () => {
    const assembled = assembleSource("int x = 1;\nreturn x;", {
      prefix: "import java.util.*;\npublic class Main {\n",
      suffix: "\n}",
    });
    expect(assembled.usedHarness).toBe(true);
    expect(assembled.prefixLineCount).toBe(2);

    const remapped = remapDiagnosticsToUserLines(
      "Main.java:4: error: ';' expected\n__HARNESS_INTERNAL__ wrapper frame",
      assembled.prefixLineCount,
      2
    );
    expect(remapped).toBe("Main.java:2: error: ';' expected");
  });
});

describe("Loader, Sanitizer & Zero-Leak Security", () => {
  it("indexes 200 catalog items and excludes stub items from timed exams", () => {
    const index = getProblemIndex();
    expect(index.length).toBeGreaterThanOrEqual(200);
    const executable = index.filter((p) => p.executable);
    expect(executable.length).toBeGreaterThanOrEqual(6);
    expect(executable.every((p) => !p.title.startsWith("Solve the classic"))).toBe(true);
  });

  it("strips hidden tests, reference solutions, debug answers, and aiAssisted secrets", () => {
    const full = getFullProblemById("1")!;
    expect(full).toBeTruthy();
    const clean = sanitizeForClient(full, { includeDebugBuggyCode: true });
    const serialized = JSON.stringify(clean);

    expect(serialized).not.toContain("VERIFIED_REFERENCE");
    expect(serialized).not.toContain("500000000 1 2 500000000"); // hidden input
    expect(serialized).not.toContain("Single-pass HashMap"); // aiAssisted.expectedApproach
    expect(serialized).not.toContain("Loop condition i <= n"); // debug.bugs explanation
    expect(clean.hiddenTestCount).toBe(3);
    expect(clean.debugInfo?.buggyCode).toContain("BUGGY_SAMPLE");
  });
});

describe("Seeded Problem Selection", () => {
  it("picks 1 Easy + 1 Medium deterministically with no category repeat when possible", () => {
    const index = getProblemIndex();
    const a = selectProblems(index, {
      mode: "problem-solving",
      count: 2,
      seed: 12345,
    });
    const b = selectProblems(index, {
      mode: "problem-solving",
      count: 2,
      seed: 12345,
    });
    expect(a).toEqual(b);
    expect(a).toHaveLength(2);
    expect(a[0]?.difficulty).toBe("Easy");
    expect(a[1]?.difficulty).toBe("Medium");
    expect(a[0]?.category).not.toBe(a[1]?.category);
  });
});

describe("Coding Rate Limiter, Idempotency & Mock Provider", () => {
  it("enforces Run/Submit limits and caches execution results for 60s", async () => {
    resetCodingRateLimitAndCache();
    const t0 = 1_700_000_000_000;
    for (let i = 0; i < 5; i++) {
      expect(checkCodingRateLimit("submit", "stu-1", t0).allowed).toBe(true);
    }
    expect(checkCodingRateLimit("submit", "stu-1", t0 + 100).allowed).toBe(false);

    setCachedExecution("k1", { ok: true }, 60_000, t0);
    expect(getCachedExecution("k1", t0 + 30_000)).toEqual({ ok: true });
    expect(getCachedExecution("k1", t0 + 61_000)).toBeNull();

    const mock = new MockExecutionProvider();
    const out = await mock.executeBatch({
      language: "java",
      sourceCode: "/* VERIFIED_REFERENCE */",
      cpuLimitSec: 2,
      memoryLimitMb: 256,
      tests: [{ id: "t1", stdin: "1", expectedOutput: "42", tag: "sample", weight: 1, isHidden: false }],
    });
    expect(out[0]?.stdout).toBe("42");
  });
});
