import { createRng } from "@/lib/prng";
import type { MotionObject, MotionWorldConfig } from "./types";

/**
 * Generates non-overlapping moving objects deterministically from a seed.
 * Uses rejection sampling with graceful radius tightening for dense tiers.
 */
export function generateMotionObjects(
  config: MotionWorldConfig
): MotionObject[] {
  const rng = createRng(config.seed);
  const count = Math.max(2, config.objectCount);
  const targetCount = Math.min(count - 1, Math.max(1, config.targetCount));
  const baseRadius =
    config.radius ?? (count > 26 ? 13 : count > 18 ? 15 : 18);

  const objects: MotionObject[] = [];
  const margin = baseRadius + 8;
  const maxWidth = Math.max(margin * 2 + 10, config.width);
  const maxHeight = Math.max(margin * 2 + 10, config.height);

  for (let i = 0; i < count; i++) {
    let radius = baseRadius;
    let placed = false;
    let x = maxWidth / 2;
    let y = maxHeight / 2;

    for (let attempt = 0; attempt < 250; attempt++) {
      if (attempt === 160) {
        radius = Math.max(10, baseRadius * 0.85);
      }
      const cx = rng.range(margin, maxWidth - margin);
      const cy = rng.range(margin, maxHeight - margin);
      const overlaps = objects.some((other) => {
        const minDist = other.radius + radius + 6;
        return Math.hypot(cx - other.x, cy - other.y) < minDist;
      });
      if (!overlaps) {
        x = cx;
        y = cy;
        placed = true;
        break;
      }
    }

    if (!placed) {
      // Deterministic grid fallback ensures zero crashes on very small viewports
      const cols = Math.max(2, Math.ceil(Math.sqrt(count)));
      const rows = Math.max(2, Math.ceil(count / cols));
      const col = i % cols;
      const row = Math.floor(i / cols);
      x = margin + ((col + 0.5) / cols) * (maxWidth - margin * 2);
      y = margin + ((row + 0.5) / rows) * (maxHeight - margin * 2);
    }

    const angle = rng.range(0, Math.PI * 2);
    const interval =
      config.directionChangeHz > 0
        ? (1 / config.directionChangeHz) * rng.range(0.5, 1.5)
        : 999;

    objects.push({
      id: i,
      x,
      y,
      vx: Math.cos(angle) * config.speedPxPerSec,
      vy: Math.sin(angle) * config.speedPxPerSec,
      radius,
      isTarget: false,
      similarity: config.distractorSimilarity,
      directionTimer: interval,
    });
  }

  const targetIndices = rng
    .shuffle(objects.map((_, idx) => idx))
    .slice(0, targetCount);

  for (const idx of targetIndices) {
    const obj = objects[idx];
    if (obj) {
      obj.isTarget = true;
      obj.similarity = 1;
    }
  }

  return objects;
}
