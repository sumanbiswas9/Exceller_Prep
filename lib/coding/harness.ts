import type { HarnessPart } from "./schema";

export interface AssembledSource {
  source: string;
  prefixLineCount: number;
  usedHarness: boolean;
}

function countLines(text: string): number {
  if (!text) return 0;
  const matches = text.match(/\n/g);
  return matches ? matches.length : 0;
}

/**
 * Assembles executable code from optional server-side harness parts.
 * The editor shows only `userCode`; `prefix` + `userCode` + `suffix` runs in sandbox.
 */
export function assembleSource(
  userCode: string,
  harness?: HarnessPart
): AssembledSource {
  if (!harness) {
    return {
      source: userCode,
      prefixLineCount: 0,
      usedHarness: false,
    };
  }

  const normalizedPrefix =
    harness.prefix.length === 0 || harness.prefix.endsWith("\n")
      ? harness.prefix
      : `${harness.prefix}\n`;
  const normalizedSuffix =
    harness.suffix.length === 0 || harness.suffix.startsWith("\n")
      ? harness.suffix
      : `\n${harness.suffix}`;

  return {
    source: `${normalizedPrefix}${userCode}${normalizedSuffix}`,
    prefixLineCount: countLines(normalizedPrefix),
    usedHarness: true,
  };
}

/**
 * Remaps compile error and stack-trace line numbers back to the user's editor
 * coordinates and strips internal harness file/wrapper details.
 */
export function remapDiagnosticsToUserLines(
  rawMessage: string | null | undefined,
  prefixLineCount: number,
  userLineCount: number
): string {
  if (!rawMessage) return "";
  if (prefixLineCount <= 0) return rawMessage;

  const mapLine = (lineNum: number): number => {
    const adjusted = lineNum - prefixLineCount;
    if (adjusted < 1) return 1;
    if (userLineCount > 0 && adjusted > userLineCount) return userLineCount;
    return adjusted;
  };

  return rawMessage
    .split("\n")
    .filter((line) => !line.includes("__HARNESS_INTERNAL__"))
    .map((line) =>
      line
        // javac: Main.java:14: error: ...
        .replace(/(\b(?:Main|Solution)\.java:)(\d+)/g, (_, p: string, n: string) => {
          return `${p}${mapLine(Number(n))}`;
        })
        // gcc/g++: solution.cpp:14:5: error: ...
        .replace(/(\b(?:main|solution)\.(?:c|cpp):)(\d+)/g, (_, p: string, n: string) => {
          return `${p}${mapLine(Number(n))}`;
        })
        // generic "line 14"
        .replace(/\b(line\s+)(\d+)\b/gi, (_, p: string, n: string) => {
          return `${p}${mapLine(Number(n))}`;
        })
    )
    .join("\n");
}
