import { describe, expect, it } from "vitest";
import { generateMotionObjects } from "@/engine/motion/generator";
import { stepMotionPhysics } from "@/engine/motion/physics";
import { evaluateMotionRound } from "@/engine/motion/simulation";
import { createRng } from "@/lib/prng";

describe("Motion Challenge Physics & Simulation", () => {
  it("generates exact object/target counts deterministically from seed", () => {
    const cfg = {
      width: 720,
      height: 400,
      seed: 2026,
      tier: 3 as const,
      objectCount: 16,
      targetCount: 5,
      speedPxPerSec: 150,
      directionChangeHz: 0.4,
      distractorSimilarity: 0.85,
      highlightDurationSec: 1.8,
      trackingDurationSec: 9,
      responseTimeLimitSec: 18,
    };

    const a = generateMotionObjects(cfg);
    const b = generateMotionObjects(cfg);
    expect(a).toEqual(b);
    expect(a.filter((o) => o.isTarget)).toHaveLength(5);
  });

  it("keeps objects inside arena bounds and enables uniform grid above 30 objects", () => {
    const objects = generateMotionObjects({
      width: 800,
      height: 450,
      seed: 99,
      tier: 5,
      objectCount: 34,
      targetCount: 7,
      speedPxPerSec: 210,
      directionChangeHz: 0.8,
      distractorSimilarity: 1,
      highlightDurationSec: 1.5,
      trackingDurationSec: 10,
      responseTimeLimitSec: 20,
    });
    const rng = createRng(404);
    const res = stepMotionPhysics(objects, {
      width: 800,
      height: 450,
      dtSec: 0.016,
      speedPxPerSec: 210,
      directionChangeHz: 0.8,
      rng,
    });

    expect(res.usedUniformGrid).toBe(true);
    for (const obj of objects) {
      expect(obj.x - obj.radius).toBeGreaterThanOrEqual(0);
      expect(obj.x + obj.radius).toBeLessThanOrEqual(800);
      expect(obj.y - obj.radius).toBeGreaterThanOrEqual(0);
      expect(obj.y + obj.radius).toBeLessThanOrEqual(450);
    }
  });

  it("computes hits, misses, and false positives accurately", () => {
    const cfg = {
      width: 600,
      height: 360,
      seed: 12,
      tier: 2 as const,
      objectCount: 8,
      targetCount: 3,
      speedPxPerSec: 120,
      directionChangeHz: 0.3,
      distractorSimilarity: 0.7,
      highlightDurationSec: 2,
      trackingDurationSec: 8,
      responseTimeLimitSec: 16,
    };
    const objects = generateMotionObjects(cfg);
    const targets = objects.filter((o) => o.isTarget).map((o) => o.id);
    const distractor = objects.find((o) => !o.isTarget)!.id;

    const outcome = evaluateMotionRound({
      round: 1,
      config: cfg,
      objects,
      selectedIds: [targets[0]!, targets[1]!, distractor],
      reactionTimesMs: [420, 580, 740],
      elapsedMs: 3200,
    });

    expect(outcome.hits).toBe(2);
    expect(outcome.misses).toBe(1);
    expect(outcome.falsePositives).toBe(1);
  });
});
