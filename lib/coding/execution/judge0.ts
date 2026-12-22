import { CODING_CONFIG, type CodingLanguage } from "../config";
import type {
  ExecutionBatchRequest,
  ExecutionProvider,
  RawTestRunResult,
} from "./types";

interface Judge0Language {
  id: number;
  name: string;
}

interface Judge0SubmissionResult {
  token: string;
  stdout: string | null;
  stderr: string | null;
  compile_output: string | null;
  time: string | null;
  memory: number | null;
  status: { id: number; description: string };
}

let cachedLanguageIds: Partial<Record<CodingLanguage, number>> | null = null;
let activeBatches = 0;

function getHeaders(): HeadersInit {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  const apiKey = process.env.JUDGE0_API_KEY?.trim();
  const rapidHost = process.env.JUDGE0_RAPIDAPI_HOST?.trim();
  if (apiKey && rapidHost) {
    headers["x-rapidapi-key"] = apiKey;
    headers["x-rapidapi-host"] = rapidHost;
  } else if (apiKey) {
    headers["X-Auth-Token"] = apiKey;
  }
  return headers;
}

function getBaseUrl(): string {
  return (process.env.JUDGE0_BASE_URL ?? "").replace(/\/+$/, "");
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    globalThis.setTimeout(resolve, ms);
  });
}

async function resolveLanguageIds(): Promise<Partial<Record<CodingLanguage, number>>> {
  if (cachedLanguageIds) return cachedLanguageIds;

  const baseUrl = getBaseUrl();
  const controller = new AbortController();
  const timeout = globalThis.setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`${baseUrl}/languages`, {
      headers: getHeaders(),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Judge0 /languages returned ${res.status}`);
    }
    const list = (await res.json()) as Judge0Language[];
    const map: Partial<Record<CodingLanguage, number>> = {};

    for (const lang of list) {
      const name = lang.name.toLowerCase();
      if (!map.java && name.startsWith("java (")) map.java = lang.id;
      if (!map.cpp && name.startsWith("c++ (")) map.cpp = lang.id;
      if (!map.c && name.startsWith("c (")) map.c = lang.id;
    }

    cachedLanguageIds = map;
    return map;
  } finally {
    globalThis.clearTimeout(timeout);
  }
}

function mapJudge0Status(statusId: number): RawTestRunResult["status"] {
  if (statusId === 3) return "accepted";
  if (statusId === 5) return "time_limit";
  if (statusId === 6) return "compile_error";
  if (statusId >= 7 && statusId <= 12) return "runtime_error";
  if (statusId === 13 || statusId === 14) return "internal_error";
  return "runtime_error";
}

function truncateOutput(text: string | null | undefined): string {
  if (!text) return "";
  const cap = CODING_CONFIG.execution.maxOutputBytes;
  return text.length > cap ? `${text.slice(0, cap)}\n...[truncated]` : text;
}

export class Judge0Provider implements ExecutionProvider {
  readonly name = "judge0-ce";

  async executeBatch(request: ExecutionBatchRequest): Promise<RawTestRunResult[]> {
    if (activeBatches >= CODING_CONFIG.execution.maxConcurrentBatches) {
      throw new Error("JUDGE_BUSY");
    }

    activeBatches += 1;
    const baseUrl = getBaseUrl();
    const deadline = Date.now() + CODING_CONFIG.execution.hardTimeoutMs;

    try {
      const langIds = await resolveLanguageIds();
      const languageId = langIds[request.language];
      if (!languageId) {
        throw new Error(`Language '${request.language}' not available on Judge0 instance.`);
      }

      const submissions = request.tests.map((test) => ({
        language_id: languageId,
        source_code: request.sourceCode,
        stdin: test.stdin,
        cpu_time_limit: request.cpuLimitSec,
        memory_limit: request.memoryLimitMb * 1024,
        enable_network: false,
      }));

      const createRes = await fetch(
        `${baseUrl}/submissions/batch?base64_encoded=false`,
        {
          method: "POST",
          headers: getHeaders(),
          body: JSON.stringify({ submissions }),
        }
      );

      if (!createRes.ok) {
        throw new Error(`Judge0 batch create failed (${createRes.status})`);
      }

      const created = (await createRes.json()) as Array<{ token: string }>;
      const tokens = created.map((c) => c.token);
      if (tokens.length !== request.tests.length) {
        throw new Error("Judge0 batch token count mismatch.");
      }

      let delayMs: number = CODING_CONFIG.execution.pollInitialMs;
      while (Date.now() < deadline) {
        await sleep(delayMs);
        delayMs = Math.min(CODING_CONFIG.execution.pollMaxMs, Math.round(delayMs * 1.5));

        const pollRes = await fetch(
          `${baseUrl}/submissions/batch?tokens=${tokens.join(",")}&base64_encoded=false&fields=token,stdout,stderr,compile_output,time,memory,status`,
          { headers: getHeaders() }
        );
        if (!pollRes.ok) continue;

        const payload = (await pollRes.json()) as {
          submissions?: Judge0SubmissionResult[];
        };
        const rows = payload.submissions ?? [];
        const allFinished =
          rows.length === tokens.length &&
          rows.every((r) => r.status && r.status.id >= 3);

        if (allFinished) {
          return rows.map((row, idx) => ({
            id: request.tests[idx]?.id ?? String(idx),
            stdout: truncateOutput(row.stdout),
            stderr: truncateOutput(row.stderr),
            compileOutput: truncateOutput(row.compile_output),
            timeMs: Math.round((Number(row.time ?? 0) || 0) * 1000),
            memoryKb: Math.round(Number(row.memory ?? 0) || 0),
            status: mapJudge0Status(row.status.id),
          }));
        }
      }

      throw new Error("JUDGE_TIMEOUT");
    } finally {
      activeBatches = Math.max(0, activeBatches - 1);
    }
  }
}

export function isJudge0Configured(): boolean {
  const url = process.env.JUDGE0_BASE_URL?.trim();
  return Boolean(url && url.startsWith("http"));
}
