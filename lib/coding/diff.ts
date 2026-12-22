export interface DiffLine {
  type: "equal" | "removed" | "added";
  content: string;
  lineNumber?: number;
}

/**
 * Simple deterministic line diff (LCS-backed) for minimal-fix feedback
 * and post-submit user-vs-fixed code review.
 */
export function computeLineDiff(before: string, after: string): DiffLine[] {
  const a = before.replace(/\r\n/g, "\n").split("\n");
  const b = after.replace(/\r\n/g, "\n").split("\n");

  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    Array.from({ length: n + 1 }, () => 0)
  );

  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      const row = dp[i]!;
      if (a[i] === b[j]) {
        row[j] = (dp[i + 1]?.[j + 1] ?? 0) + 1;
      } else {
        row[j] = Math.max(dp[i + 1]?.[j] ?? 0, row[j + 1] ?? 0);
      }
    }
  }

  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      out.push({ type: "equal", content: a[i] ?? "", lineNumber: i + 1 });
      i++;
      j++;
    } else if ((dp[i + 1]?.[j] ?? 0) >= (dp[i]?.[j + 1] ?? 0)) {
      out.push({ type: "removed", content: a[i] ?? "", lineNumber: i + 1 });
      i++;
    } else {
      out.push({ type: "added", content: b[j] ?? "", lineNumber: j + 1 });
      j++;
    }
  }
  while (i < m) {
    out.push({ type: "removed", content: a[i] ?? "", lineNumber: i + 1 });
    i++;
  }
  while (j < n) {
    out.push({ type: "added", content: b[j] ?? "", lineNumber: j + 1 });
    j++;
  }
  return out;
}

export function countChangedLines(before: string, after: string): number {
  const diff = computeLineDiff(before, after);
  return diff.filter((line) => line.type !== "equal").length;
}
