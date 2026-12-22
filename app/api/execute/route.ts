import { NextResponse } from "next/server";
import { checkOutput } from "@/lib/coding/checkers";
import { getExecutionProvider } from "@/lib/coding/execution";
import type { ExecutionTestInput, ExecutionVerdict } from "@/lib/coding/execution/types";
import { assembleSource, remapDiagnosticsToUserLines } from "@/lib/coding/harness";
import { getFullProblemById, resolveTestCaseIO } from "@/lib/coding/loader";
import {
  checkCodingRateLimit,
  getCachedExecution,
  setCachedExecution,
} from "@/lib/coding/rate-limit-coding";
import { executeRequestSchema } from "@/lib/coding/schema";
import { hashToHex } from "@/lib/hash";
import { extractClientKey } from "@/lib/rate-limit";

export const runtime = "nodejs";

export interface TestCaseVerdictResult {
  id: string;
  tag: string;
  isHidden: boolean;
  verdict: ExecutionVerdict;
  timeMs: number;
  memoryKb: number;
  /** Only populated for public tests or custom input. Never leaked for hidden tests. */
  input?: string;
  expectedOutput?: string;
  actualOutput?: string;
  stderr?: string;
}

export interface ExecuteResponsePayload {
  action: "run" | "submit";
  provider: string;
  cached: boolean;
  compileError?: string;
  passedCount: number;
  totalCount: number;
  weightedScorePct: number;
  totalTimeMs: number;
  maxMemoryKb: number;
  results: TestCaseVerdictResult[];
  customOutput?: {
    verdict: ExecutionVerdict;
    stdout: string;
    stderr: string;
    timeMs: number;
    memoryKb: number;
  };
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  const parsed = executeRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid execution request." },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const clientKey = extractClientKey(request);
  const rate = checkCodingRateLimit(input.action, clientKey);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: `Too many ${input.action} requests. Please wait ${rate.retryAfterSeconds}s and try again.`,
      },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      }
    );
  }

  const problem = getFullProblemById(input.problemId);
  if (!problem || !problem.executable) {
    return NextResponse.json(
      { error: "Executable problem not found." },
      { status: 404 }
    );
  }

  // Idempotency key prevents duplicate sandbox execution within 60s
  const idempotencyKey = hashToHex(
    `${input.action}|${input.problemId}|${input.language}|${input.code}|${input.customInput ?? ""}`
  );
  const cached = getCachedExecution<ExecuteResponsePayload>(idempotencyKey);
  if (cached) {
    return NextResponse.json({ ...cached, cached: true });
  }

  const publicTestsRaw = problem.tests?.public ?? [];
  const hiddenTestsRaw = problem.tests?.hidden ?? [];
  const selectedRaw =
    input.action === "submit"
      ? [
          ...publicTestsRaw.map((t) => ({ ...t, isHidden: false })),
          ...hiddenTestsRaw.map((t) => ({ ...t, isHidden: true })),
        ]
      : publicTestsRaw.map((t) => ({ ...t, isHidden: false }));

  let testInputs: ExecutionTestInput[] = [];
  try {
    testInputs = selectedRaw.map((t) => {
      const resolved = resolveTestCaseIO(t);
      return {
        id: resolved.id,
        stdin: resolved.input,
        expectedOutput: resolved.expectedOutput,
        tag: resolved.tag,
        weight: resolved.weight,
        isHidden: t.isHidden,
      };
    });
  } catch {
    return NextResponse.json(
      { error: "Problem test configuration error." },
      { status: 500 }
    );
  }

  const hasCustomInput =
    input.action === "run" &&
    typeof input.customInput === "string" &&
    input.customInput.trim().length > 0;
  if (hasCustomInput) {
    testInputs.push({
      id: "__custom__",
      stdin: input.customInput ?? "",
      expectedOutput: "",
      tag: "custom",
      weight: 0,
      isHidden: false,
    });
  }

  if (testInputs.length === 0) {
    return NextResponse.json(
      { error: "No executable tests defined for this problem." },
      { status: 400 }
    );
  }

  const harness = problem.harness?.[input.language];
  const assembled = assembleSource(input.code, harness);
  const userLineCount = input.code.split("\n").length;
  const provider = getExecutionProvider();

  try {
    const rawResults = await provider.executeBatch({
      language: input.language,
      sourceCode: assembled.source,
      cpuLimitSec: problem.limits?.cpuTimeSec ?? 2,
      memoryLimitMb: problem.limits?.memoryMb ?? 256,
      tests: testInputs,
    });

    const firstCompileErr = rawResults.find((r) => r.status === "compile_error");
    if (firstCompileErr) {
      const remapped = remapDiagnosticsToUserLines(
        firstCompileErr.compileOutput || firstCompileErr.stderr,
        assembled.prefixLineCount,
        userLineCount
      );
      const payload: ExecuteResponsePayload = {
        action: input.action,
        provider: provider.name,
        cached: false,
        compileError: remapped,
        passedCount: 0,
        totalCount: testInputs.filter((t) => t.id !== "__custom__").length,
        weightedScorePct: 0,
        totalTimeMs: 0,
        maxMemoryKb: 0,
        results: testInputs
          .filter((t) => t.id !== "__custom__")
          .map((t) => ({
            id: t.id,
            tag: t.tag,
            isHidden: t.isHidden,
            verdict: "Compile Error",
            timeMs: 0,
            memoryKb: 0,
          })),
      };
      setCachedExecution(idempotencyKey, payload);
      return NextResponse.json(payload);
    }

    let passedCount = 0;
    let totalWeight = 0;
    let earnedWeight = 0;
    let totalTimeMs = 0;
    let maxMemoryKb = 0;
    let customOutput: ExecuteResponsePayload["customOutput"];
    const results: TestCaseVerdictResult[] = [];

    for (let i = 0; i < testInputs.length; i++) {
      const spec = testInputs[i]!;
      const raw = rawResults[i];
      if (!raw) continue;

      if (spec.id === "__custom__") {
        const verdict: ExecutionVerdict =
          raw.status === "time_limit"
            ? "Time Limit"
            : raw.status === "memory_limit"
              ? "Memory Limit"
              : raw.status === "runtime_error"
                ? "Runtime Error"
                : raw.status === "internal_error"
                  ? "Judge Error"
                  : "Passed";
        customOutput = {
          verdict,
          stdout: raw.stdout,
          stderr: remapDiagnosticsToUserLines(
            raw.stderr,
            assembled.prefixLineCount,
            userLineCount
          ),
          timeMs: raw.timeMs,
          memoryKb: raw.memoryKb,
        };
        continue;
      }

      totalWeight += spec.weight;
      totalTimeMs += raw.timeMs;
      if (raw.memoryKb > maxMemoryKb) maxMemoryKb = raw.memoryKb;

      let verdict: ExecutionVerdict = "Judge Error";
      let actualClean = raw.stdout;
      let expectedClean = spec.expectedOutput;

      if (raw.status === "time_limit") verdict = "Time Limit";
      else if (raw.status === "memory_limit") verdict = "Memory Limit";
      else if (raw.status === "runtime_error") verdict = "Runtime Error";
      else if (raw.status === "internal_error") verdict = "Judge Error";
      else {
        const checked = checkOutput(raw.stdout, spec.expectedOutput, problem.checker);
        verdict = checked.passed ? "Passed" : "Wrong Answer";
        actualClean = checked.normalizedActual;
        expectedClean = checked.normalizedExpected;
      }

      if (verdict === "Passed") {
        passedCount += 1;
        earnedWeight += spec.weight;
      }

      // STRICT LEAK PREVENTION: hidden tests emit ONLY verdict + tag + timing
      if (spec.isHidden) {
        results.push({
          id: spec.id,
          tag: spec.tag,
          isHidden: true,
          verdict,
          timeMs: raw.timeMs,
          memoryKb: raw.memoryKb,
        });
      } else {
        results.push({
          id: spec.id,
          tag: spec.tag,
          isHidden: false,
          verdict,
          timeMs: raw.timeMs,
          memoryKb: raw.memoryKb,
          input: spec.stdin,
          expectedOutput: expectedClean,
          actualOutput: actualClean,
          stderr: remapDiagnosticsToUserLines(
            raw.stderr,
            assembled.prefixLineCount,
            userLineCount
          ),
        });
      }
    }

    const totalCount = results.length;
    const weightedScorePct =
      totalWeight > 0 ? Math.round((earnedWeight / totalWeight) * 1000) / 10 : 0;

    const payload: ExecuteResponsePayload = {
      action: input.action,
      provider: provider.name,
      cached: false,
      passedCount,
      totalCount,
      weightedScorePct,
      totalTimeMs,
      maxMemoryKb,
      results,
      customOutput,
    };

    setCachedExecution(idempotencyKey, payload);
    return NextResponse.json(payload);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "UNKNOWN";
    if (msg === "JUDGE_BUSY") {
      return NextResponse.json(
        { error: "Judge is busy, please retry in a few seconds.", retryable: true },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { error: "Code execution service timed out or failed. Your code was not scored as wrong.", retryable: true },
      { status: 502 }
    );
  }
}
