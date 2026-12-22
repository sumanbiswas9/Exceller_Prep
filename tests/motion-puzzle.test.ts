import { describe, expect, it } from "vitest";
import {
  findBallPath,
  generateMotionPuzzle,
  getBlockSlideBounds,
  getVerifiedFallbackPuzzle,
  scoreMotionPuzzleRound,
  solveMotionPuzzleBfs,
} from "@/engine/motion/puzzle";
import { rankEnglishVoices, splitIntoSentences } from "@/lib/speech";
import type { DifficultyTier } from "@/lib/constants";

describe("Motion Challenge Ball-to-Hole Puzzle Engine", () => {
  it("verifies all 5 tier templates start blocked and are BFS-solvable", () => {
    const tiers: DifficultyTier[] = [1, 2, 3, 4, 5];
    for (const tier of tiers) {
      const puzzle = getVerifiedFallbackPuzzle(tier, 100 + tier);
      expect(findBallPath(puzzle, puzzle.blocks), `tier ${tier} must start blocked`).toBeNull();
      const solved = solveMotionPuzzleBfs(puzzle, 12000);
      expect(solved.solvable, `tier ${tier} must be solvable`).toBe(true);
      expect(solved.optimalMoves, `tier ${tier} optimal moves`).toBeGreaterThanOrEqual(1);
    }
  });

  it("generates deterministic, solvable puzzles for identical seeds", () => {
    const a = generateMotionPuzzle(2, 4242);
    const b = generateMotionPuzzle(2, 4242);
    expect(a).toEqual(b);
    expect(findBallPath(a, a.blocks)).toBeNull();
    expect(a.optimalMoves).toBeGreaterThanOrEqual(1);
  });

  it("prevents sliding blocks through walls, ball, or hole", () => {
    const puzzle = getVerifiedFallbackPuzzle(1, 55);
    const first = puzzle.blocks[0]!;
    const bounds = getBlockSlideBounds(puzzle, puzzle.blocks, first.id);
    expect(bounds.minRow).toBeGreaterThanOrEqual(0);
    expect(bounds.maxRow + first.length).toBeLessThanOrEqual(puzzle.rows);
    expect(bounds.minCol).toBe(first.col);
    expect(bounds.maxCol).toBe(first.col);
  });

  it("scores optimal move efficiency strictly higher than inefficient solves", () => {
    const optimal = scoreMotionPuzzleRound({
      solved: true,
      optimalMoves: 3,
      movesUsed: 3,
      elapsedMs: 10_000,
      timeLimitMs: 60_000,
      resetCount: 0,
    });
    const extraMoves = scoreMotionPuzzleRound({
      solved: true,
      optimalMoves: 3,
      movesUsed: 7,
      elapsedMs: 30_000,
      timeLimitMs: 60_000,
      resetCount: 1,
    });
    expect(optimal).toBeGreaterThan(extraMoves);
    expect(
      scoreMotionPuzzleRound({
        solved: false,
        optimalMoves: 3,
        movesUsed: 5,
        elapsedMs: 60_000,
        timeLimitMs: 60_000,
        resetCount: 0,
      })
    ).toBe(0);
  });
});

describe("Listening Speech Clarity Helpers", () => {
  it("filters novelty voices and ranks natural English voices first", () => {
    const ranked = rankEnglishVoices([
      { name: "Zarvox", lang: "en-US" },
      { name: "Fred", lang: "en-US" },
      { name: "Google US English", lang: "en-US" },
      { name: "Samantha (Enhanced)", lang: "en-US", localService: true },
      { name: "Amélie", lang: "fr-FR" },
    ]);
    expect(ranked.map((v) => v.name)).toEqual([
      "Samantha (Enhanced)",
      "Google US English",
    ]);
  });

  it("splits transcripts into clean sentences without breaking abbreviations", () => {
    const sentences = splitIntoSentences(
      "Good morning Ms. Rao. Load testing passed yesterday! Are we ready?"
    );
    expect(sentences).toEqual([
      "Good morning Ms. Rao.",
      "Load testing passed yesterday!",
      "Are we ready?",
    ]);
  });
});
