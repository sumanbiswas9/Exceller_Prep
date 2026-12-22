import { describe, expect, it } from "vitest";
import { createRng, mulberry32, normalizeSeed } from "@/lib/prng";

describe("PRNG (mulberry32)", () => {
  it("produces identical sequences for the same seed", () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    for (let i = 0; i < 20; i++) {
      expect(a()).toBe(b());
    }
  });

  it("produces distinct sequences for different seeds", () => {
    const a = createRng(101);
    const b = createRng(202);
    const seqA = Array.from({ length: 5 }, () => a.next());
    const seqB = Array.from({ length: 5 }, () => b.next());
    expect(seqA).not.toEqual(seqB);
  });

  it("keeps values strictly inside [0, 1) and int ranges inclusive", () => {
    const rng = createRng("exceller-seed-test");
    for (let i = 0; i < 200; i++) {
      const val = rng.next();
      expect(val).toBeGreaterThanOrEqual(0);
      expect(val).toBeLessThan(1);

      const n = rng.int(3, 7);
      expect(n).toBeGreaterThanOrEqual(3);
      expect(n).toBeLessThanOrEqual(7);
      expect(Number.isInteger(n)).toBe(true);
    }
  });

  it("shuffles deterministically without mutating original input", () => {
    const input = [1, 2, 3, 4, 5, 6];
    const r1 = createRng(999).shuffle(input);
    const r2 = createRng(999).shuffle(input);
    expect(r1).toEqual(r2);
    expect(input).toEqual([1, 2, 3, 4, 5, 6]);
    expect([...r1].sort((a, b) => a - b)).toEqual(input);
  });

  it("normalizes string seeds deterministically to non-zero uint32", () => {
    expect(normalizeSeed("session-A")).toBe(normalizeSeed("session-A"));
    expect(normalizeSeed(0)).toBe(1);
  });
});
