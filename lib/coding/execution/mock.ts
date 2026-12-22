import type {
  ExecutionBatchRequest,
  ExecutionProvider,
  RawTestRunResult,
} from "./types";

/**
 * Deterministic MockExecutionProvider used in local dev (when JUDGE0_BASE_URL is unset)
 * and automated Vitest/Playwright tests. Never executes arbitrary user code on Node.
 *
 * Behavior:
 * - Code containing "__FORCE_COMPILE_ERROR__" yields compile_error
 * - Code containing "__FORCE_RUNTIME_ERROR__" yields runtime_error
 * - Code containing "__FORCE_TLE__" yields time_limit
 * - Code containing "__PASS_ALL__" (or reference markers) returns each test's expected output
 * - Code containing "__BUGGY__" returns a deterministic wrong answer
 * - Otherwise returns a realistic stub output so learners get clear feedback when Judge0 is off
 */
export class MockExecutionProvider implements ExecutionProvider {
  readonly name = "mock-sandbox";

  async executeBatch(request: ExecutionBatchRequest): Promise<RawTestRunResult[]> {
    const code = request.sourceCode;

    if (code.includes("__FORCE_COMPILE_ERROR__") || /SYNTAX_ERROR/.test(code)) {
      return request.tests.map((test) => ({
        id: test.id,
        stdout: "",
        stderr: "",
        compileOutput: "Main.java:3: error: ';' expected\n        return 0\n                ^",
        timeMs: 0,
        memoryKb: 0,
        status: "compile_error",
      }));
    }

    if (code.includes("__FORCE_RUNTIME_ERROR__")) {
      return request.tests.map((test) => ({
        id: test.id,
        stdout: "",
        stderr: "Exception in thread \"main\" java.lang.ArrayIndexOutOfBoundsException: Index 5 out of bounds",
        compileOutput: "",
        timeMs: 18,
        memoryKb: 14200,
        status: "runtime_error",
      }));
    }

    if (code.includes("__FORCE_TLE__")) {
      return request.tests.map((test) => ({
        id: test.id,
        stdout: "",
        stderr: "",
        compileOutput: "",
        timeMs: request.cpuLimitSec * 1000,
        memoryKb: 18000,
        status: "time_limit",
      }));
    }

    const passAll =
      code.includes("__PASS_ALL__") || code.includes("/* VERIFIED_REFERENCE */");
    const isBuggy = code.includes("/* BUGGY_SAMPLE */");

    return request.tests.map((test) => {
      if (passAll) {
        return {
          id: test.id,
          stdout: test.expectedOutput,
          stderr: "",
          compileOutput: "",
          timeMs: 24,
          memoryKb: 16400,
          status: "accepted",
        };
      }

      if (isBuggy) {
        return {
          id: test.id,
          stdout: `${test.expectedOutput.trim()}_wrong`,
          stderr: "",
          compileOutput: "",
          timeMs: 26,
          memoryKb: 16800,
          status: "accepted",
        };
      }

      return {
        id: test.id,
        stdout: "MOCK_SANDBOX_OUTPUT (configure JUDGE0_BASE_URL for live compilation)",
        stderr: "",
        compileOutput: "",
        timeMs: 15,
        memoryKb: 12000,
        status: "accepted",
      };
    });
  }
}
