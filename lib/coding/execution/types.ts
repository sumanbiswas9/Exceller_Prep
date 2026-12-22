import type { CodingLanguage } from "../config";

export type ExecutionVerdict =
  | "Passed"
  | "Wrong Answer"
  | "Runtime Error"
  | "Time Limit"
  | "Memory Limit"
  | "Compile Error"
  | "Judge Error";

export interface ExecutionTestInput {
  id: string;
  stdin: string;
  expectedOutput: string;
  tag: string;
  weight: number;
  isHidden: boolean;
}

export interface ExecutionBatchRequest {
  language: CodingLanguage;
  sourceCode: string;
  cpuLimitSec: number;
  memoryLimitMb: number;
  tests: ExecutionTestInput[];
}

export interface RawTestRunResult {
  id: string;
  stdout: string;
  stderr: string;
  compileOutput: string;
  timeMs: number;
  memoryKb: number;
  status:
    | "accepted"
    | "runtime_error"
    | "time_limit"
    | "memory_limit"
    | "compile_error"
    | "internal_error";
}

export interface ExecutionProvider {
  readonly name: string;
  executeBatch: (request: ExecutionBatchRequest) => Promise<RawTestRunResult[]>;
}
