import type { CheckerConfig } from "./schema";

export interface CheckResult {
  passed: boolean;
  normalizedActual: string;
  normalizedExpected: string;
}

function normalizeWhitespaceTokens(value: string): string[] {
  return value.trim().split(/\s+/).filter(Boolean);
}

function normalizeExact(value: string): string {
  return value.replace(/\r\n/g, "\n").replace(/\s+$/gm, "").trimEnd();
}

function normalizeLines(value: string): string[] {
  return value
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

/**
 * Deterministic server-side output checker supporting:
 * - tokens (default whitespace-normalized comparison)
 * - exact (line-ending normalized, preserves internal spacing)
 * - float (numeric token comparison within epsilon)
 * - unordered-lines (order-independent line multiset)
 */
export function checkOutput(
  actual: string,
  expected: string,
  config: CheckerConfig = { type: "tokens" }
): CheckResult {
  switch (config.type) {
    case "exact": {
      const a = normalizeExact(actual);
      const e = normalizeExact(expected);
      return { passed: a === e, normalizedActual: a, normalizedExpected: e };
    }

    case "float": {
      const eps = config.epsilon ?? 1e-6;
      const aTokens = normalizeWhitespaceTokens(actual);
      const eTokens = normalizeWhitespaceTokens(expected);
      if (aTokens.length !== eTokens.length) {
        return {
          passed: false,
          normalizedActual: aTokens.join(" "),
          normalizedExpected: eTokens.join(" "),
        };
      }
      const passed = eTokens.every((expTok, idx) => {
        const actTok = aTokens[idx] ?? "";
        const expNum = Number(expTok);
        const actNum = Number(actTok);
        if (Number.isFinite(expNum) && Number.isFinite(actNum)) {
          return Math.abs(actNum - expNum) <= eps;
        }
        return actTok === expTok;
      });
      return {
        passed,
        normalizedActual: aTokens.join(" "),
        normalizedExpected: eTokens.join(" "),
      };
    }

    case "unordered-lines": {
      const aLines = normalizeLines(actual).sort();
      const eLines = normalizeLines(expected).sort();
      const passed =
        aLines.length === eLines.length &&
        aLines.every((line, idx) => line === eLines[idx]);
      return {
        passed,
        normalizedActual: aLines.join("\n"),
        normalizedExpected: eLines.join("\n"),
      };
    }

    case "tokens":
    default: {
      const aTokens = normalizeWhitespaceTokens(actual);
      const eTokens = normalizeWhitespaceTokens(expected);
      const passed =
        aTokens.length === eTokens.length &&
        aTokens.every((tok, idx) => tok === eTokens[idx]);
      return {
        passed,
        normalizedActual: aTokens.join(" "),
        normalizedExpected: eTokens.join(" "),
      };
    }
  }
}
