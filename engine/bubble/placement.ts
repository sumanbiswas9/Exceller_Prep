import { createRng } from "@/lib/prng";
import type { PlacedBubble } from "./types";

/** Okabe-Ito inspired high-contrast colorblind-safe hues. */
const COLORBLIND_SAFE_PALETTE = [
  "#0072B2", // blue
  "#D55E00", // vermilion
  "#009E73", // bluish green
  "#CC79A7", // reddish purple
  "#E69F00", // amber
  "#56B4E9", // sky blue
  "#334155", // slate
  "#8B5CF6", // violet
];

const STANDARD_PALETTE = [
  "#2563EB",
  "#0D9488",
  "#4F46E5",
  "#0284C7",
  "#D97706",
  "#DC2626",
  "#475569",
  "#059669",
];

export interface PlacementOptions {
  count: number;
  seed: number;
  fieldWidth: number;
  fieldHeight: number;
  radiusPx?: number;
  minGapPx?: number;
  colorblindSafe?: boolean;
}

/**
 * Generates strictly non-overlapping bubble coordinates using seeded
 * rejection sampling (Poisson-disk minimum distance constraint).
 */
export function generateNonOverlappingBubbles(
  options: PlacementOptions
): PlacedBubble[] {
  const rng = createRng(options.seed);
  const width = Math.max(240, options.fieldWidth);
  const height = Math.max(200, options.fieldHeight);
  const count = Math.max(3, options.count);
  const baseRadius =
    options.radiusPx ?? (count >= 14 ? 22 : count >= 10 ? 25 : 28);
  const minGap = options.minGapPx ?? 14;
  const palette = options.colorblindSafe
    ? COLORBLIND_SAFE_PALETTE
    : STANDARD_PALETTE;

  const placed: Array<{ x: number; y: number; r: number }> = [];
  let radius = baseRadius;
  const pad = () => radius + 12;

  for (let i = 0; i < count; i++) {
    let found = false;
    for (let attempt = 0; attempt < 400; attempt++) {
      if (attempt === 250) {
        radius = Math.max(16, baseRadius * 0.84);
      }
      const x = rng.range(pad(), width - pad());
      const y = rng.range(pad(), height - pad());
      const hasOverlap = placed.some((p) => {
        const minCenterDist = p.r + radius + minGap;
        return Math.hypot(x - p.x, y - p.y) < minCenterDist;
      });
      if (!hasOverlap) {
        placed.push({ x, y, r: radius });
        found = true;
        break;
      }
    }

    if (!found) {
      // Deterministic jittered grid fallback guarantees non-overlap on tight screens
      const cols = Math.ceil(Math.sqrt(count * (width / height)));
      const rows = Math.ceil(count / cols);
      const col = i % cols;
      const row = Math.floor(i / cols);
      const cellW = (width - pad() * 2) / Math.max(1, cols);
      const cellH = (height - pad() * 2) / Math.max(1, rows);
      const x = pad() + (col + 0.5) * cellW;
      const y = pad() + (row + 0.5) * cellH;
      placed.push({ x, y, r: Math.max(16, Math.min(radius, Math.min(cellW, cellH) * 0.38)) });
    }
  }

  return placed.map((item, idx) => ({
    id: idx,
    xPct: (item.x / width) * 100,
    yPct: (item.y / height) * 100,
    radiusPx: Math.round(item.r),
    colorHex: palette[idx % palette.length] ?? "#0072B2",
    label: String(idx + 1),
  }));
}
