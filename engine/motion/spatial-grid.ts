import type { MotionObject } from "./types";

export interface CollisionPair {
  a: number;
  b: number;
}

/**
 * Uniform spatial hash grid used when object count exceeds 30,
 * avoiding O(n^2) pairwise collision scans inside 60 FPS loops.
 */
export class UniformSpatialGrid {
  private readonly cellSize: number;
  private readonly buckets = new Map<string, number[]>();

  constructor(cellSize: number) {
    this.cellSize = Math.max(8, cellSize);
  }

  private key(cx: number, cy: number): string {
    return `${cx},${cy}`;
  }

  collectCandidatePairs(objects: readonly MotionObject[]): CollisionPair[] {
    this.buckets.clear();
    const pairs: CollisionPair[] = [];
    const seen = new Set<string>();

    for (let i = 0; i < objects.length; i++) {
      const obj = objects[i];
      if (!obj) continue;
      const cx = Math.floor(obj.x / this.cellSize);
      const cy = Math.floor(obj.y / this.cellSize);
      const k = this.key(cx, cy);
      let list = this.buckets.get(k);
      if (!list) {
        list = [];
        this.buckets.set(k, list);
      }
      list.push(i);
    }

    for (const [keyStr, indices] of this.buckets.entries()) {
      const [cxStr, cyStr] = keyStr.split(",");
      const cx = Number(cxStr);
      const cy = Number(cyStr);

      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          const neighbor = this.buckets.get(this.key(cx + dx, cy + dy));
          if (!neighbor) continue;

          for (const i of indices) {
            for (const j of neighbor) {
              if (i >= j) continue;
              const pairKey = `${i}:${j}`;
              if (seen.has(pairKey)) continue;
              seen.add(pairKey);
              pairs.push({ a: i, b: j });
            }
          }
        }
      }
    }

    return pairs;
  }
}

export function collectAllPairsBruteForce(count: number): CollisionPair[] {
  const pairs: CollisionPair[] = [];
  for (let i = 0; i < count; i++) {
    for (let j = i + 1; j < count; j++) {
      pairs.push({ a: i, b: j });
    }
  }
  return pairs;
}
