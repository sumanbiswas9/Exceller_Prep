import { isJudge0Configured, Judge0Provider } from "./judge0";
import { MockExecutionProvider } from "./mock";
import type { ExecutionProvider } from "./types";

let singleton: ExecutionProvider | null = null;

export function getExecutionProvider(): ExecutionProvider {
  if (singleton) return singleton;
  singleton = isJudge0Configured()
    ? new Judge0Provider()
    : new MockExecutionProvider();
  return singleton;
}
