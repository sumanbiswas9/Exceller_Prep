"use client";

/**
 * Dev-only performance instrumentation helper (call counters and timings).
 * Completely stripped to no-ops in production builds so zero overhead ships to students.
 */
const IS_DEV = process.env.NODE_ENV !== "production";

interface PerfEntry {
  calls: number;
  totalMs: number;
  maxMs: number;
}

const counters = new Map<string, PerfEntry>();

export function perfCount(label: string): void {
  if (!IS_DEV) return;
  const cur = counters.get(label) ?? { calls: 0, totalMs: 0, maxMs: 0 };
  cur.calls += 1;
  counters.set(label, cur);
}

export function perfMeasure<T>(label: string, fn: () => T): T {
  if (!IS_DEV) return fn();
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
  try {
    return fn();
  } finally {
    const dt = (typeof performance !== "undefined" ? performance.now() : Date.now()) - t0;
    const cur = counters.get(label) ?? { calls: 0, totalMs: 0, maxMs: 0 };
    cur.calls += 1;
    cur.totalMs += dt;
    if (dt > cur.maxMs) cur.maxMs = dt;
    counters.set(label, cur);
  }
}

export function perfReport(): Record<string, { calls: number; avgMs: number; maxMs: number }> {
  if (!IS_DEV) return {};
  const out: Record<string, { calls: number; avgMs: number; maxMs: number }> = {};
  for (const [k, v] of counters.entries()) {
    out[k] = {
      calls: v.calls,
      avgMs: v.calls > 0 ? Math.round((v.totalMs / v.calls) * 100) / 100 : 0,
      maxMs: Math.round(v.maxMs * 100) / 100,
    };
  }
  return out;
}

export function perfReset(): void {
  if (!IS_DEV) return;
  counters.clear();
}
