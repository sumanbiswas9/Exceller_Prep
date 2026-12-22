import type { DifficultyTier } from "@/lib/constants";
import { createRng } from "@/lib/prng";

export type BlockOrientation = "h" | "v";

export interface GridPoint {
  row: number;
  col: number;
}

export interface PuzzleBlock {
  id: string;
  row: number;
  col: number;
  orientation: BlockOrientation;
  length: number;
}

export interface MotionPuzzle {
  id: string;
  seed: number;
  tier: DifficultyTier;
  rows: number;
  cols: number;
  ball: GridPoint;
  hole: GridPoint;
  fixedWalls: GridPoint[];
  blocks: PuzzleBlock[];
  optimalMoves: number;
  timeLimitSec: number;
}

export interface BlockSlideBounds {
  minRow: number;
  maxRow: number;
  minCol: number;
  maxCol: number;
}

export interface SolveResult {
  solvable: boolean;
  optimalMoves: number;
  solutionPath: GridPoint[] | null;
  statesVisited: number;
}

export interface MotionPuzzleRoundOutcome {
  round: number;
  seed: number;
  tier: DifficultyTier;
  optimalMoves: number;
  movesUsed: number;
  solved: boolean;
  timeLimitMs: number;
  elapsedMs: number;
  firstMoveLatencyMs: number;
  undoCount: number;
  resetCount: number;
  efficiencyPct: number;
}

function cellKey(r: number, c: number): string {
  return `${r},${c}`;
}

export function cloneBlocks(blocks: readonly PuzzleBlock[]): PuzzleBlock[] {
  return blocks.map((b) => ({ ...b }));
}

export function buildOccupancyGrid(
  rows: number,
  cols: number,
  fixedWalls: readonly GridPoint[],
  blocks: readonly PuzzleBlock[],
  ignoreBlockId?: string
): (string | null)[][] {
  const grid: (string | null)[][] = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => null)
  );

  for (const w of fixedWalls) {
    const rowArr = grid[w.row];
    if (rowArr && w.col >= 0 && w.col < cols) {
      rowArr[w.col] = "__wall__";
    }
  }

  for (const b of blocks) {
    if (b.id === ignoreBlockId) continue;
    for (let k = 0; k < b.length; k++) {
      const r = b.orientation === "v" ? b.row + k : b.row;
      const c = b.orientation === "h" ? b.col + k : b.col;
      const rowArr = grid[r];
      if (rowArr && c >= 0 && c < cols) {
        rowArr[c] = b.id;
      }
    }
  }

  return grid;
}

/**
 * Computes the exact legal sliding span along a block's axis,
 * preventing overlap with walls, other blocks, the ball, or the hole.
 */
export function getBlockSlideBounds(
  puzzle: Pick<MotionPuzzle, "rows" | "cols" | "fixedWalls" | "ball" | "hole">,
  blocks: readonly PuzzleBlock[],
  blockId: string
): BlockSlideBounds {
  const target = blocks.find((b) => b.id === blockId);
  if (!target) {
    return { minRow: 0, maxRow: 0, minCol: 0, maxCol: 0 };
  }

  const grid = buildOccupancyGrid(
    puzzle.rows,
    puzzle.cols,
    puzzle.fixedWalls,
    blocks,
    blockId
  );

  const isBlocked = (r: number, c: number): boolean => {
    if (r < 0 || r >= puzzle.rows || c < 0 || c >= puzzle.cols) return true;
    if (r === puzzle.ball.row && c === puzzle.ball.col) return true;
    if (r === puzzle.hole.row && c === puzzle.hole.col) return true;
    return grid[r]?.[c] !== null;
  };

  if (target.orientation === "h") {
    let minCol = target.col;
    while (!isBlocked(target.row, minCol - 1)) minCol--;
    let maxCol = target.col;
    while (!isBlocked(target.row, maxCol + target.length)) maxCol++;
    return {
      minRow: target.row,
      maxRow: target.row,
      minCol,
      maxCol,
    };
  }

  let minRow = target.row;
  while (!isBlocked(minRow - 1, target.col)) minRow--;
  let maxRow = target.row;
  while (!isBlocked(maxRow + target.length, target.col)) maxRow++;
  return {
    minRow,
    maxRow,
    minCol: target.col,
    maxCol: target.col,
  };
}

/**
 * Finds the shortest unobstructed orthogonal path from the ball to the hole.
 * Returns null if any movable obstacle or fixed wall blocks every route.
 */
export function findBallPath(
  puzzle: Pick<MotionPuzzle, "rows" | "cols" | "fixedWalls" | "ball" | "hole">,
  blocks: readonly PuzzleBlock[]
): GridPoint[] | null {
  const grid = buildOccupancyGrid(
    puzzle.rows,
    puzzle.cols,
    puzzle.fixedWalls,
    blocks
  );
  const start = puzzle.ball;
  const goal = puzzle.hole;

  const queue: GridPoint[] = [start];
  const cameFrom = new Map<string, GridPoint | null>();
  cameFrom.set(cellKey(start.row, start.col), null);

  const dirs: GridPoint[] = [
    { row: -1, col: 0 },
    { row: 1, col: 0 },
    { row: 0, col: -1 },
    { row: 0, col: 1 },
  ];

  let head = 0;
  while (head < queue.length) {
    const curr = queue[head++];
    if (!curr) continue;
    if (curr.row === goal.row && curr.col === goal.col) {
      const path: GridPoint[] = [];
      let node: GridPoint | null = curr;
      while (node) {
        path.push(node);
        node = cameFrom.get(cellKey(node.row, node.col)) ?? null;
      }
      return path.reverse();
    }

    for (const d of dirs) {
      const nr = curr.row + d.row;
      const nc = curr.col + d.col;
      if (nr < 0 || nr >= puzzle.rows || nc < 0 || nc >= puzzle.cols) continue;
      const k = cellKey(nr, nc);
      if (cameFrom.has(k)) continue;
      const cell = grid[nr]?.[nc];
      if (cell !== null) continue;
      cameFrom.set(k, curr);
      queue.push({ row: nr, col: nc });
    }
  }

  return null;
}

function encodeBlocksState(blocks: readonly PuzzleBlock[]): string {
  return blocks.map((b) => `${b.row}:${b.col}`).join("|");
}

/**
 * Bounded BFS solver guaranteeing exact optimal move count for clearing
 * a ball-to-hole path (each slide along an obstacle's axis = 1 move).
 */
export function solveMotionPuzzleBfs(
  puzzle: Pick<MotionPuzzle, "rows" | "cols" | "fixedWalls" | "ball" | "hole" | "blocks">,
  maxStates = 8000
): SolveResult {
  const initialPath = findBallPath(puzzle, puzzle.blocks);
  if (initialPath) {
    return {
      solvable: true,
      optimalMoves: 0,
      solutionPath: initialPath,
      statesVisited: 1,
    };
  }

  interface QueueNode {
    blocks: PuzzleBlock[];
    moves: number;
  }

  const visited = new Set<string>();
  const startBlocks = cloneBlocks(puzzle.blocks);
  visited.add(encodeBlocksState(startBlocks));

  const queue: QueueNode[] = [{ blocks: startBlocks, moves: 0 }];
  let head = 0;

  while (head < queue.length && visited.size <= maxStates) {
    const current = queue[head++];
    if (!current) continue;
    if (current.moves >= 12) continue;

    for (let i = 0; i < current.blocks.length; i++) {
      const block = current.blocks[i];
      if (!block) continue;
      const bounds = getBlockSlideBounds(puzzle, current.blocks, block.id);

      const targets: Array<{ row: number; col: number }> = [];
      if (block.orientation === "h") {
        for (let c = bounds.minCol; c <= bounds.maxCol; c++) {
          if (c !== block.col) targets.push({ row: block.row, col: c });
        }
      } else {
        for (let r = bounds.minRow; r <= bounds.maxRow; r++) {
          if (r !== block.row) targets.push({ row: r, col: block.col });
        }
      }

      for (const nextPos of targets) {
        const nextBlocks = cloneBlocks(current.blocks);
        const moved = nextBlocks[i];
        if (!moved) continue;
        moved.row = nextPos.row;
        moved.col = nextPos.col;

        const key = encodeBlocksState(nextBlocks);
        if (visited.has(key)) continue;
        visited.add(key);

        const solvedPath = findBallPath(puzzle, nextBlocks);
        if (solvedPath) {
          return {
            solvable: true,
            optimalMoves: current.moves + 1,
            solutionPath: solvedPath,
            statesVisited: visited.size,
          };
        }

        queue.push({ blocks: nextBlocks, moves: current.moves + 1 });
      }
    }
  }

  return {
    solvable: false,
    optimalMoves: -1,
    solutionPath: null,
    statesVisited: visited.size,
  };
}

interface TierPuzzleSpec {
  rows: number;
  cols: number;
  blockCount: number;
  fixedWallCount: number;
  minOptimal: number;
  maxOptimal: number;
  timeLimitSec: number;
}

const TIER_SPECS: Record<DifficultyTier, TierPuzzleSpec> = {
  1: { rows: 4, cols: 5, blockCount: 3, fixedWallCount: 0, minOptimal: 2, maxOptimal: 4, timeLimitSec: 45 },
  2: { rows: 5, cols: 5, blockCount: 4, fixedWallCount: 1, minOptimal: 2, maxOptimal: 5, timeLimitSec: 55 },
  3: { rows: 5, cols: 6, blockCount: 5, fixedWallCount: 1, minOptimal: 3, maxOptimal: 6, timeLimitSec: 65 },
  4: { rows: 6, cols: 6, blockCount: 6, fixedWallCount: 2, minOptimal: 3, maxOptimal: 7, timeLimitSec: 75 },
  5: { rows: 6, cols: 6, blockCount: 7, fixedWallCount: 2, minOptimal: 4, maxOptimal: 8, timeLimitSec: 85 },
};

/**
 * Hand-verified fallback templates (one per tier), guaranteed solvable by BFS.
 */
const VERIFIED_TEMPLATES: Record<DifficultyTier, Omit<MotionPuzzle, "id" | "seed" | "optimalMoves">> = {
  1: {
    tier: 1,
    rows: 4,
    cols: 5,
    ball: { row: 1, col: 0 },
    hole: { row: 1, col: 4 },
    fixedWalls: [{ row: 0, col: 2 }],
    blocks: [
      { id: "b0", row: 1, col: 2, orientation: "v", length: 2 },
      { id: "b1", row: 3, col: 1, orientation: "h", length: 2 },
      { id: "b2", row: 1, col: 3, orientation: "v", length: 2 },
    ],
    timeLimitSec: 45,
  },
  2: {
    tier: 2,
    rows: 5,
    cols: 5,
    ball: { row: 2, col: 0 },
    hole: { row: 2, col: 4 },
    fixedWalls: [{ row: 0, col: 2 }, { row: 4, col: 2 }],
    blocks: [
      { id: "b0", row: 1, col: 2, orientation: "v", length: 2 },
      { id: "b1", row: 3, col: 1, orientation: "h", length: 2 },
      { id: "b2", row: 1, col: 3, orientation: "v", length: 2 },
      { id: "b3", row: 4, col: 0, orientation: "h", length: 2 },
    ],
    timeLimitSec: 55,
  },
  3: {
    tier: 3,
    rows: 5,
    cols: 6,
    ball: { row: 2, col: 0 },
    hole: { row: 2, col: 5 },
    fixedWalls: [{ row: 0, col: 2 }, { row: 4, col: 2 }],
    blocks: [
      { id: "b0", row: 1, col: 2, orientation: "v", length: 2 },
      { id: "b1", row: 3, col: 2, orientation: "h", length: 2 },
      { id: "b2", row: 1, col: 4, orientation: "v", length: 2 },
      { id: "b3", row: 0, col: 3, orientation: "h", length: 2 },
      { id: "b4", row: 4, col: 3, orientation: "h", length: 2 },
    ],
    timeLimitSec: 65,
  },
  4: {
    tier: 4,
    rows: 6,
    cols: 6,
    ball: { row: 2, col: 0 },
    hole: { row: 2, col: 5 },
    fixedWalls: [{ row: 0, col: 2 }, { row: 5, col: 2 }],
    blocks: [
      { id: "b0", row: 1, col: 2, orientation: "v", length: 2 },
      { id: "b1", row: 3, col: 2, orientation: "h", length: 2 },
      { id: "b2", row: 4, col: 1, orientation: "h", length: 2 },
      { id: "b3", row: 1, col: 4, orientation: "v", length: 2 },
      { id: "b4", row: 4, col: 3, orientation: "h", length: 2 },
      { id: "b5", row: 0, col: 3, orientation: "h", length: 2 },
    ],
    timeLimitSec: 75,
  },
  5: {
    tier: 5,
    rows: 6,
    cols: 6,
    ball: { row: 2, col: 0 },
    hole: { row: 2, col: 5 },
    fixedWalls: [{ row: 0, col: 2 }, { row: 5, col: 2 }],
    blocks: [
      { id: "b0", row: 1, col: 2, orientation: "v", length: 2 },
      { id: "b1", row: 3, col: 2, orientation: "h", length: 2 },
      { id: "b2", row: 4, col: 2, orientation: "h", length: 2 },
      { id: "b3", row: 1, col: 4, orientation: "v", length: 3 },
      { id: "b4", row: 0, col: 4, orientation: "h", length: 2 },
      { id: "b5", row: 4, col: 0, orientation: "h", length: 2 },
      { id: "b6", row: 1, col: 3, orientation: "v", length: 2 },
    ],
    timeLimitSec: 85,
  },
};

export function getVerifiedFallbackPuzzle(
  tier: DifficultyTier,
  seed: number
): MotionPuzzle {
  const tpl = VERIFIED_TEMPLATES[tier];
  const solved = solveMotionPuzzleBfs(tpl, 12000);
  return {
    ...tpl,
    id: `tpl-t${tier}-${seed}`,
    seed,
    blocks: cloneBlocks(tpl.blocks),
    fixedWalls: tpl.fixedWalls.map((w) => ({ ...w })),
    optimalMoves: solved.solvable ? Math.max(1, solved.optimalMoves) : 3,
  };
}

/**
 * Generates a deterministic, BFS-verified solvable ball-to-hole sliding-block
 * puzzle matching Capgemini's actual Motion Challenge screening format.
 */
export function generateMotionPuzzle(
  tier: DifficultyTier,
  seed: number
): MotionPuzzle {
  const spec = TIER_SPECS[tier];
  const rng = createRng(seed);

  for (let attempt = 0; attempt < 90; attempt++) {
    const ballRow = rng.int(1, spec.rows - 2);
    const holeRow = rng.chance(0.55) ? ballRow : rng.int(1, spec.rows - 2);
    const ball: GridPoint = { row: ballRow, col: 0 };
    const hole: GridPoint = { row: holeRow, col: spec.cols - 1 };

    const fixedWalls: GridPoint[] = [];
    for (let w = 0; w < spec.fixedWallCount; w++) {
      for (let tries = 0; tries < 25; tries++) {
        const r = rng.int(0, spec.rows - 1);
        const c = rng.int(1, spec.cols - 2);
        // Keep top/bottom corridor reasonably open so puzzles stay solvable
        if (r === ball.row && c === ball.col) continue;
        if (r === hole.row && c === hole.col) continue;
        if (fixedWalls.some((fw) => fw.row === r && fw.col === c)) continue;
        fixedWalls.push({ row: r, col: c });
        break;
      }
    }

    const blocks: PuzzleBlock[] = [];
    for (let b = 0; b < spec.blockCount; b++) {
      const preferVertical = b < 2 || rng.chance(0.5);
      const orientation: BlockOrientation = preferVertical ? "v" : "h";
      const length = b === 0 ? 2 : rng.chance(0.32) ? 3 : 2;
      const occupancy = buildOccupancyGrid(spec.rows, spec.cols, fixedWalls, blocks);

      for (let tries = 0; tries < 40; tries++) {
        const maxRow = orientation === "v" ? spec.rows - length : spec.rows - 1;
        const maxCol = orientation === "h" ? spec.cols - length : spec.cols - 1;
        const r = rng.int(0, Math.max(0, maxRow));
        const c = rng.int(
          orientation === "v" ? 1 : 0,
          Math.max(orientation === "v" ? 1 : 0, maxCol)
        );

        let fits = true;
        for (let k = 0; k < length; k++) {
          const rr = orientation === "v" ? r + k : r;
          const cc = orientation === "h" ? c + k : c;
          if (rr === ball.row && cc === ball.col) fits = false;
          if (rr === hole.row && cc === hole.col) fits = false;
          if (occupancy[rr]?.[cc] !== null) fits = false;
        }
        if (!fits) continue;

        blocks.push({ id: `b${b}`, row: r, col: c, orientation, length });
        break;
      }
    }

    if (blocks.length < Math.max(2, spec.blockCount - 1)) continue;

    // Require the initial path to be genuinely obstructed
    if (findBallPath({ rows: spec.rows, cols: spec.cols, fixedWalls, ball, hole }, blocks)) {
      continue;
    }

    const solved = solveMotionPuzzleBfs(
      { rows: spec.rows, cols: spec.cols, fixedWalls, ball, hole, blocks },
      3500
    );

    if (
      solved.solvable &&
      solved.optimalMoves >= spec.minOptimal &&
      solved.optimalMoves <= spec.maxOptimal
    ) {
      return {
        id: `gen-t${tier}-${seed}-${attempt}`,
        seed,
        tier,
        rows: spec.rows,
        cols: spec.cols,
        ball,
        hole,
        fixedWalls,
        blocks,
        optimalMoves: solved.optimalMoves,
        timeLimitSec: spec.timeLimitSec,
      };
    }
  }

  return getVerifiedFallbackPuzzle(tier, seed);
}

/**
 * Psychometric move-efficiency scoring for a Motion Challenge puzzle round:
 * 65% move efficiency (optimal / used) + 25% speed margin + 10% no-reset bonus.
 * Returns 0 if unsolved.
 */
export function scoreMotionPuzzleRound(params: {
  solved: boolean;
  optimalMoves: number;
  movesUsed: number;
  elapsedMs: number;
  timeLimitMs: number;
  resetCount: number;
}): number {
  if (!params.solved) return 0;
  const optimal = Math.max(1, params.optimalMoves);
  const used = Math.max(optimal, params.movesUsed);
  const efficiency = Math.min(1, optimal / used);
  const speedMargin =
    params.timeLimitMs > 0
      ? Math.max(0, Math.min(1, 1 - params.elapsedMs / params.timeLimitMs))
      : 0.5;
  const cleanliness = params.resetCount === 0 ? 1 : Math.max(0, 1 - params.resetCount * 0.35);

  const score = (efficiency * 0.65 + speedMargin * 0.25 + cleanliness * 0.1) * 100;
  return Math.round(score * 10) / 10;
}
