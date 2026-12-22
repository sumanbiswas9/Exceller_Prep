import type { SeededRng } from "@/lib/prng";
import {
  collectAllPairsBruteForce,
  UniformSpatialGrid,
} from "./spatial-grid";
import type { MotionObject } from "./types";

const GRID_THRESHOLD = 30;
let sharedGrid: UniformSpatialGrid | null = null;

function resolvePairCollision(a: MotionObject, b: MotionObject): void {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const minDist = a.radius + b.radius;
  const distSq = dx * dx + dy * dy;

  if (distSq >= minDist * minDist || distSq === 0) return;

  const dist = Math.sqrt(distSq);
  const nx = dx / dist;
  const ny = dy / dist;

  // Separate overlapping objects evenly
  const overlap = minDist - dist;
  const pushX = nx * (overlap * 0.5);
  const pushY = ny * (overlap * 0.5);
  a.x -= pushX;
  a.y -= pushY;
  b.x += pushX;
  b.y += pushY;

  // Elastic impulse exchange along collision normal (equal mass)
  const dvx = a.vx - b.vx;
  const dvy = a.vy - b.vy;
  const relVelNormal = dvx * nx + dvy * ny;
  if (relVelNormal <= 0) return;

  a.vx -= relVelNormal * nx;
  a.vy -= relVelNormal * ny;
  b.vx += relVelNormal * nx;
  b.vy += relVelNormal * ny;
}

function clampToBounds(
  obj: MotionObject,
  width: number,
  height: number
): void {
  if (obj.x - obj.radius < 0) {
    obj.x = obj.radius;
    obj.vx = Math.abs(obj.vx);
  } else if (obj.x + obj.radius > width) {
    obj.x = width - obj.radius;
    obj.vx = -Math.abs(obj.vx);
  }

  if (obj.y - obj.radius < 0) {
    obj.y = obj.radius;
    obj.vy = Math.abs(obj.vy);
  } else if (obj.y + obj.radius > height) {
    obj.y = height - obj.radius;
    obj.vy = -Math.abs(obj.vy);
  }
}

export interface PhysicsStepOptions {
  width: number;
  height: number;
  dtSec: number;
  speedPxPerSec: number;
  directionChangeHz: number;
  rng: SeededRng;
}

/**
 * Advances all objects by dtSec with wall reflections, smooth deterministic
 * direction perturbations, and circle-circle collisions (uniform grid > 30).
 */
export function stepMotionPhysics(
  objects: MotionObject[],
  options: PhysicsStepOptions
): { usedUniformGrid: boolean } {
  const { width, height, dtSec, speedPxPerSec, directionChangeHz, rng } =
    options;
  const clampedDt = Math.min(0.05, Math.max(0, dtSec));

  for (const obj of objects) {
    obj.directionTimer -= clampedDt;
    if (directionChangeHz > 0 && obj.directionTimer <= 0) {
      const turn = rng.range(-0.65, 0.65);
      const angle = Math.atan2(obj.vy, obj.vx) + turn;
      const mag = Math.hypot(obj.vx, obj.vy) || speedPxPerSec;
      obj.vx = Math.cos(angle) * mag;
      obj.vy = Math.sin(angle) * mag;
      obj.directionTimer = (1 / directionChangeHz) * rng.range(0.6, 1.4);
    }

    obj.x += obj.vx * clampedDt;
    obj.y += obj.vy * clampedDt;
    clampToBounds(obj, width, height);
  }

  const useGrid = objects.length > GRID_THRESHOLD;
  let pairs;
  if (useGrid) {
    const maxRadius = objects.reduce((m, o) => Math.max(m, o.radius), 12);
    const cellSize = maxRadius * 2.5;
    if (!sharedGrid) {
      sharedGrid = new UniformSpatialGrid(cellSize);
    }
    pairs = sharedGrid.collectCandidatePairs(objects);
  } else {
    pairs = collectAllPairsBruteForce(objects.length);
  }

  for (const pair of pairs) {
    const a = objects[pair.a];
    const b = objects[pair.b];
    if (a && b) {
      resolvePairCollision(a, b);
    }
  }

  // Keep constant energy per object after numerical jitter
  for (const obj of objects) {
    const mag = Math.hypot(obj.vx, obj.vy);
    if (mag > 0.001) {
      const scale = speedPxPerSec / mag;
      obj.vx *= scale;
      obj.vy *= scale;
    }
    clampToBounds(obj, width, height);
  }

  return { usedUniformGrid: useGrid };
}
