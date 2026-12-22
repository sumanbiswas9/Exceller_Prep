import { describe, expect, it } from "vitest";
import { generateNonOverlappingBubbles } from "@/engine/bubble/placement";
import {
  generateBubbleSequence,
  getExpectedSequence,
} from "@/engine/bubble/sequence";

describe("Bubble Memory Placement & Sequence", () => {
  it("places bubbles with strictly zero overlap", () => {
    const fieldWidth = 680;
    const fieldHeight = 380;
    const bubbles = generateNonOverlappingBubbles({
      count: 14,
      seed: 777,
      fieldWidth,
      fieldHeight,
      minGapPx: 10,
      colorblindSafe: true,
    });

    expect(bubbles).toHaveLength(14);
    for (let i = 0; i < bubbles.length; i++) {
      const a = bubbles[i]!;
      const ax = (a.xPct / 100) * fieldWidth;
      const ay = (a.yPct / 100) * fieldHeight;
      for (let j = i + 1; j < bubbles.length; j++) {
        const b = bubbles[j]!;
        const bx = (b.xPct / 100) * fieldWidth;
        const by = (b.yPct / 100) * fieldHeight;
        const dist = Math.hypot(ax - bx, ay - by);
        expect(dist).toBeGreaterThanOrEqual(a.radiusPx + b.radiusPx);
      }
    }
  });

  it("produces deterministic layouts and sequences for identical seeds", () => {
    const b1 = generateNonOverlappingBubbles({
      count: 9,
      seed: 1234,
      fieldWidth: 640,
      fieldHeight: 360,
    });
    const b2 = generateNonOverlappingBubbles({
      count: 9,
      seed: 1234,
      fieldWidth: 640,
      fieldHeight: 360,
    });
    expect(b1).toEqual(b2);

    const s1 = generateBubbleSequence({ bubbleCount: 9, length: 5, seed: 555 });
    const s2 = generateBubbleSequence({ bubbleCount: 9, length: 5, seed: 555 });
    expect(s1).toEqual(s2);
  });

  it("avoids immediate consecutive duplicates and reverses sequence accurately", () => {
    const seq = generateBubbleSequence({ bubbleCount: 6, length: 8, seed: 88 });
    for (let i = 1; i < seq.length; i++) {
      expect(seq[i]).not.toBe(seq[i - 1]);
    }
    const rev = getExpectedSequence(seq, "reverse");
    expect(rev).toEqual([...seq].reverse());
  });
});
