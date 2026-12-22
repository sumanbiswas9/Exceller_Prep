"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  HelpCircle,
  Pause,
  Play,
  RotateCcw,
  Undo2,
} from "lucide-react";
import {
  cloneBlocks,
  findBallPath,
  generateMotionPuzzle,
  getBlockSlideBounds,
  scoreMotionPuzzleRound,
  type GridPoint,
  type MotionPuzzle,
  type PuzzleBlock,
} from "@/engine/motion/puzzle";
import { useVisibilityPause } from "@/hooks/use-visibility-pause";
import { getRecommendedTier } from "@/lib/adaptive";
import type { DifficultyTier } from "@/lib/constants";
import { generateSeed } from "@/lib/prng";
import {
  scoreCognitiveSession,
  type CognitiveRoundMetric,
  type CognitiveSessionReport,
} from "@/lib/scoring";
import { useProgressStore } from "@/store/progress-store";
import { useSettingsStore } from "@/store/settings-store";
import { InstructionScreen } from "@/components/assessment/instruction-screen";
import { CognitiveResultsPanel } from "@/components/assessment/results-panel";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { disposeAudioContext, playNeutralTone } from "./audio-cues";
import { MotionMiniDemo } from "./mini-demos";

const TOTAL_SCORED_ROUNDS = 5;

type ChallengePhase =
  | "idle"
  | "playing"
  | "rolling"
  | "round_feedback"
  | "complete";

interface DragState {
  blockId: string;
  startPointerX: number;
  startPointerY: number;
  originRow: number;
  originCol: number;
  currentRow: number;
  currentCol: number;
  minRow: number;
  maxRow: number;
  minCol: number;
  maxCol: number;
}

interface RoundSummary {
  round: number;
  solved: boolean;
  optimalMoves: number;
  movesUsed: number;
  efficiencyPct: number;
  firstMoveLatencyMs: number;
  elapsedSec: number;
  roundScore: number;
}

interface HudSnapshot {
  phase: ChallengePhase;
  round: number;
  isPractice: boolean;
  tier: DifficultyTier;
  rows: number;
  cols: number;
  optimalMoves: number;
  movesUsed: number;
  canUndo: boolean;
  timeLeftSec: number;
  paused: boolean;
  selectedBlockId: string | null;
  lastSummary: RoundSummary | null;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export function MotionChallenge() {
  const adaptive = useProgressStore((s) => s.adaptive);
  const previousBest = useProgressStore(
    (s) => s.sections["cognitive-motion"]?.bestScore ?? null
  );
  const markInProgress = useProgressStore((s) => s.markInProgress);
  const recordAttempt = useProgressStore((s) => s.recordAttempt);
  const recordCognitiveRound = useProgressStore((s) => s.recordCognitiveRound);
  const audioCuesEnabled = useSettingsStore((s) => s.audioCuesEnabled);
  const colorPalette = useSettingsStore((s) => s.colorPalette);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // All interactive & animation state stays in refs for zero-jank 60 FPS rendering
  const layoutRef = useRef({
    width: 640,
    height: 440,
    boardX: 24,
    boardY: 24,
    cellSize: 72,
  });
  const puzzleRef = useRef<MotionPuzzle | null>(null);
  const blocksRef = useRef<PuzzleBlock[]>([]);
  const historyStackRef = useRef<PuzzleBlock[][]>([]);
  const dragRef = useRef<DragState | null>(null);
  const selectedBlockIdRef = useRef<string | null>(null);
  const ballPathRef = useRef<GridPoint[] | null>(null);
  const ballProgressRef = useRef<number>(0);
  const phaseRef = useRef<ChallengePhase>("idle");
  const pausedRef = useRef(false);
  const isPracticeRef = useRef(false);
  const roundRef = useRef(1);
  const sessionSeedRef = useRef<number>(generateSeed());
  const movesUsedRef = useRef(0);
  const resetCountRef = useRef(0);
  const roundStartMsRef = useRef(0);
  const roundElapsedSecRef = useRef(0);
  const firstMoveLatencyMsRef = useRef<number | null>(null);
  const metricsRef = useRef<CognitiveRoundMetric[]>([]);
  const lastFrameMsRef = useRef(0);
  const lastHudSyncMsRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const blockedPulseRef = useRef(0);

  const [sessionSeed, setSessionSeed] = useState(sessionSeedRef.current);
  const [report, setReport] = useState<CognitiveSessionReport | null>(null);
  const [initialBest] = useState<number | null>(previousBest);
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => () => disposeAudioContext(), []);
  const [hud, setHud] = useState<HudSnapshot>({
    phase: "idle",
    round: 1,
    isPractice: false,
    tier: getRecommendedTier(adaptive, "motion"),
    rows: 5,
    cols: 6,
    optimalMoves: 3,
    movesUsed: 0,
    canUndo: false,
    timeLeftSec: 60,
    paused: false,
    selectedBlockId: null,
    lastSummary: null,
  });

  const activeTrial = hud.phase === "playing" || hud.phase === "rolling";

  const pauseNow = useCallback(() => {
    if (phaseRef.current === "playing" || phaseRef.current === "rolling") {
      pausedRef.current = true;
      dragRef.current = null;
      setHud((prev) => ({ ...prev, paused: true }));
    }
  }, []);

  const { blurCount, resetBlurCount } = useVisibilityPause(activeTrial, pauseNow);

  const recomputeBoardLayout = useCallback(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    const puzzle = puzzleRef.current;
    if (!container || !canvas || !puzzle) return;

    const rect = container.getBoundingClientRect();
    if (rect.width < 100) return;

    const width = Math.max(280, Math.min(860, Math.floor(rect.width)));
    const rows = puzzle.rows;
    const cols = puzzle.cols;
    const pad = 20;
    const cellSize = Math.max(
      40,
      Math.min(82, Math.floor(Math.min((width - pad * 2) / cols, 440 / rows)))
    );
    const boardW = cellSize * cols;
    const boardH = cellSize * rows;
    const height = boardH + pad * 2;
    const boardX = Math.floor((width - boardW) / 2);
    const boardY = pad;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    layoutRef.current = { width, height, boardX, boardY, cellSize };
  }, []);

  const drawBoard = useCallback(() => {
    const canvas = canvasRef.current;
    const puzzle = puzzleRef.current;
    if (!canvas || !puzzle) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const { width, height, boardX, boardY, cellSize } = layoutRef.current;
    const isDark = document.documentElement.classList.contains("dark");
    const colorblind = colorPalette === "colorblind-safe";
    const boardW = puzzle.cols * cellSize;
    const boardH = puzzle.rows * cellSize;

    ctx.clearRect(0, 0, width, height);

    // Subtle canvas backdrop
    ctx.fillStyle = isDark ? "#0b1120" : "#f1f5f9";
    ctx.fillRect(0, 0, width, height);

    // Outer recessed board frame
    drawRoundedRect(ctx, boardX - 8, boardY - 8, boardW + 16, boardH + 16, 14);
    ctx.fillStyle = isDark ? "#1e293b" : "#cbd5e1";
    ctx.fill();

    // Inner grid cells
    for (let r = 0; r < puzzle.rows; r++) {
      for (let c = 0; c < puzzle.cols; c++) {
        const cx = boardX + c * cellSize;
        const cy = boardY + r * cellSize;
        drawRoundedRect(ctx, cx + 2, cy + 2, cellSize - 4, cellSize - 4, 8);
        ctx.fillStyle = isDark ? "#0f172a" : "#ffffff";
        ctx.fill();
        ctx.strokeStyle = isDark
          ? "rgba(148,163,184,0.12)"
          : "rgba(15,23,42,0.06)";
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    // Active drag slide-rail highlight so player sees legal range
    const drag = dragRef.current;
    const activeId = drag?.blockId ?? selectedBlockIdRef.current;
    if (activeId && phaseRef.current === "playing") {
      const target = blocksRef.current.find((b) => b.id === activeId);
      if (target) {
        const bounds = getBlockSlideBounds(puzzle, blocksRef.current, target.id);
        const railX = boardX + bounds.minCol * cellSize + 4;
        const railY = boardY + bounds.minRow * cellSize + 4;
        const railW =
          (target.orientation === "h"
            ? bounds.maxCol - bounds.minCol + target.length
            : 1) *
            cellSize -
          8;
        const railH =
          (target.orientation === "v"
            ? bounds.maxRow - bounds.minRow + target.length
            : 1) *
            cellSize -
          8;
        drawRoundedRect(ctx, railX, railY, railW, railH, 8);
        ctx.fillStyle = isDark
          ? "rgba(56,189,248,0.12)"
          : "rgba(2,132,199,0.09)";
        ctx.fill();
        ctx.strokeStyle = isDark
          ? "rgba(56,189,248,0.35)"
          : "rgba(2,132,199,0.3)";
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // Draw open path guide when ball is rolling into the hole
    const path = ballPathRef.current;
    if (path && path.length > 1) {
      ctx.beginPath();
      path.forEach((pt, idx) => {
        const px = boardX + (pt.col + 0.5) * cellSize;
        const py = boardY + (pt.row + 0.5) * cellSize;
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.strokeStyle = isDark ? "#34d399" : "#059669";
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.setLineDash([7, 7]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Destination hole socket
    const holeCx = boardX + (puzzle.hole.col + 0.5) * cellSize;
    const holeCy = boardY + (puzzle.hole.row + 0.5) * cellSize;
    const holeR = cellSize * 0.34;
    ctx.beginPath();
    ctx.arc(holeCx, holeCy, holeR + 5, 0, Math.PI * 2);
    ctx.fillStyle =
      phaseRef.current === "rolling" || phaseRef.current === "round_feedback"
        ? "rgba(16,185,129,0.28)"
        : isDark
          ? "rgba(16,185,129,0.18)"
          : "rgba(5,150,105,0.14)";
    ctx.fill();

    ctx.beginPath();
    ctx.arc(holeCx, holeCy, holeR, 0, Math.PI * 2);
    const holeGrad = ctx.createRadialGradient(
      holeCx,
      holeCy + 2,
      2,
      holeCx,
      holeCy,
      holeR
    );
    holeGrad.addColorStop(0, "#020617");
    holeGrad.addColorStop(1, isDark ? "#1e293b" : "#334155");
    ctx.fillStyle = holeGrad;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = isDark ? "#34d399" : "#059669";
    ctx.stroke();

    // Crosshair indicator inside hole for clarity
    ctx.fillStyle = isDark ? "#6ee7b7" : "#d1fae5";
    ctx.font = `700 ${Math.max(9, Math.floor(cellSize * 0.16))}px Inter, system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("GOAL", holeCx, holeCy);

    // Fixed immovable walls (hatched steel blocks)
    for (const wall of puzzle.fixedWalls) {
      const wx = boardX + wall.col * cellSize + 5;
      const wy = boardY + wall.row * cellSize + 5;
      const ws = cellSize - 10;
      drawRoundedRect(ctx, wx, wy, ws, ws, 8);
      ctx.fillStyle = isDark ? "#334155" : "#475569";
      ctx.fill();

      ctx.save();
      ctx.clip();
      ctx.strokeStyle = isDark
        ? "rgba(255,255,255,0.10)"
        : "rgba(255,255,255,0.16)";
      ctx.lineWidth = 2;
      for (let d = -ws; d < ws * 2; d += 10) {
        ctx.beginPath();
        ctx.moveTo(wx + d, wy);
        ctx.lineTo(wx + d - ws, wy + ws);
        ctx.stroke();
      }
      ctx.restore();

      drawRoundedRect(ctx, wx, wy, ws, ws, 8);
      ctx.strokeStyle = isDark ? "#475569" : "#334155";
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Movable obstacle bars with unmistakable axis chevrons
    for (const block of blocksRef.current) {
      const isDragged = drag?.blockId === block.id;
      const isSelected = selectedBlockIdRef.current === block.id;
      const drawRow = isDragged ? drag.currentRow : block.row;
      const drawCol = isDragged ? drag.currentCol : block.col;

      const x = boardX + drawCol * cellSize + 5;
      const y = boardY + drawRow * cellSize + 5;
      const w =
        (block.orientation === "h" ? block.length : 1) * cellSize - 10;
      const h =
        (block.orientation === "v" ? block.length : 1) * cellSize - 10;

      // Subtle elevation shadow when grabbed
      if (isDragged) {
        ctx.save();
        ctx.shadowColor = "rgba(15,23,42,0.35)";
        ctx.shadowBlur = 12;
        ctx.shadowOffsetY = 4;
      }

      drawRoundedRect(ctx, x, y, w, h, 10);
      const isHoriz = block.orientation === "h";
      if (colorblind) {
        ctx.fillStyle = isHoriz
          ? isSelected || isDragged
            ? "#d97706"
            : "#b45309"
          : isSelected || isDragged
            ? "#0284c7"
            : "#0369a1";
      } else {
        ctx.fillStyle = isHoriz
          ? isSelected || isDragged
            ? "#f59e0b"
            : "#d97706"
          : isSelected || isDragged
            ? "#3b82f6"
            : "#2563eb";
      }
      ctx.fill();

      if (isDragged) {
        ctx.restore();
      }

      drawRoundedRect(ctx, x, y, w, h, 10);
      ctx.strokeStyle =
        isSelected || isDragged
          ? "#ffffff"
          : isDark
            ? "rgba(255,255,255,0.28)"
            : "rgba(15,23,42,0.22)";
      ctx.lineWidth = isSelected || isDragged ? 3 : 1.5;
      ctx.stroke();

      // Axis grip arrows so users immediately know horizontal vs vertical
      ctx.fillStyle = "rgba(255,255,255,0.92)";
      ctx.strokeStyle = "rgba(255,255,255,0.92)";
      ctx.lineWidth = 2;
      const mx = x + w / 2;
      const my = y + h / 2;
      const gap = Math.min(w, h) * 0.22;

      if (isHoriz) {
        // Horizontal groove line + left/right triangles
        ctx.beginPath();
        ctx.moveTo(x + 18, my);
        ctx.lineTo(x + w - 18, my);
        ctx.strokeStyle = "rgba(255,255,255,0.45)";
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(x + 11, my);
        ctx.lineTo(x + 20, my - 6);
        ctx.lineTo(x + 20, my + 6);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(x + w - 11, my);
        ctx.lineTo(x + w - 20, my - 6);
        ctx.lineTo(x + w - 20, my + 6);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(mx, y + 18);
        ctx.lineTo(mx, y + h - 18);
        ctx.strokeStyle = "rgba(255,255,255,0.45)";
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(mx, y + 11);
        ctx.lineTo(mx - 6, y + 20);
        ctx.lineTo(mx + 6, y + 20);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(mx, y + h - 11);
        ctx.lineTo(mx - 6, y + h - 20);
        ctx.lineTo(mx + 6, y + h - 20);
        ctx.closePath();
        ctx.fill();
      }

      // Subtle center grip dots
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      for (const offset of [-gap * 0.35, 0, gap * 0.35]) {
        ctx.beginPath();
        ctx.arc(
          mx + (isHoriz ? offset : 0),
          my + (isHoriz ? 0 : offset),
          2,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
    }

    // Ball position (static at start or animated smoothly along solved path)
    let ballX = boardX + (puzzle.ball.col + 0.5) * cellSize;
    let ballY = boardY + (puzzle.ball.row + 0.5) * cellSize;
    let ballScale = 1;

    if (path && path.length > 1 && phaseRef.current !== "playing") {
      const totalSegs = path.length - 1;
      const t = Math.min(1, Math.max(0, ballProgressRef.current));
      const segFloat = t * totalSegs;
      const segIdx = Math.min(totalSegs - 1, Math.floor(segFloat));
      const localT = segFloat - segIdx;
      const a = path[segIdx]!;
      const b = path[segIdx + 1]!;
      ballX = boardX + (a.col + (b.col - a.col) * localT + 0.5) * cellSize;
      ballY = boardY + (a.row + (b.row - a.row) * localT + 0.5) * cellSize;
      if (t > 0.85) {
        ballScale = 1 - ((t - 0.85) / 0.15) * 0.38;
      }
    }

    const ballR = cellSize * 0.29 * ballScale;

    if (blockedPulseRef.current > 0) {
      ctx.beginPath();
      ctx.arc(
        ballX,
        ballY,
        ballR + 6 + (1 - blockedPulseRef.current) * 8,
        0,
        Math.PI * 2
      );
      ctx.strokeStyle = `rgba(220,38,38,${blockedPulseRef.current})`;
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // Ground contact shadow
    ctx.beginPath();
    ctx.ellipse(ballX, ballY + ballR * 0.28, ballR * 0.95, ballR * 0.72, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(15,23,42,0.28)";
    ctx.fill();

    // Glossy sphere
    const ballGrad = ctx.createRadialGradient(
      ballX - ballR * 0.35,
      ballY - ballR * 0.35,
      ballR * 0.1,
      ballX,
      ballY,
      ballR
    );
    ballGrad.addColorStop(0, "#e2e8f0");
    ballGrad.addColorStop(0.28, colorblind ? "#0f766e" : "#dc2626");
    ballGrad.addColorStop(1, colorblind ? "#115e59" : "#991b1b");
    ctx.beginPath();
    ctx.arc(ballX, ballY, ballR, 0, Math.PI * 2);
    ctx.fillStyle = ballGrad;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#ffffff";
    ctx.stroke();

    // Paused veil
    if (pausedRef.current) {
      ctx.fillStyle = isDark ? "rgba(11,17,32,0.86)" : "rgba(241,245,249,0.9)";
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = isDark ? "#f8fafc" : "#0f172a";
      ctx.font = "600 18px Inter, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Assessment Paused", width / 2, height / 2 - 10);
      ctx.fillStyle = isDark ? "#94a3b8" : "#475569";
      ctx.font = "400 13px Inter, system-ui, sans-serif";
      ctx.fillText(
        "Click Resume or press P to continue this puzzle.",
        width / 2,
        height / 2 + 16
      );
    }
  }, [colorPalette]);

  const finishRound = useCallback(
    (solved: boolean) => {
      const puzzle = puzzleRef.current;
      if (!puzzle) return;

      const elapsedMs = Math.max(
        300,
        Math.round(roundElapsedSecRef.current * 1000)
      );
      const timeLimitMs = puzzle.timeLimitSec * 1000;
      const movesUsed = movesUsedRef.current;
      const optimalMoves = Math.max(1, puzzle.optimalMoves);
      const roundScore = scoreMotionPuzzleRound({
        solved,
        optimalMoves,
        movesUsed,
        elapsedMs,
        timeLimitMs,
        resetCount: resetCountRef.current,
      });

      const efficiencyPct = solved
        ? Math.min(100, Math.round((optimalMoves / Math.max(optimalMoves, movesUsed)) * 100))
        : 0;
      const firstMoveMs = firstMoveLatencyMsRef.current ?? elapsedMs;

      const metric: CognitiveRoundMetric = {
        round: roundRef.current,
        tier: puzzle.tier,
        targetsTotal: optimalMoves,
        hits: solved ? optimalMoves : 0,
        misses: solved ? 0 : optimalMoves,
        falsePositives: solved ? Math.max(0, movesUsed - optimalMoves) : movesUsed,
        reactionTimesMs: [firstMoveMs],
        timeLimitMs,
        elapsedMs,
      };

      if (!isPracticeRef.current) {
        metricsRef.current = [...metricsRef.current, metric];
        recordCognitiveRound({
          moduleId: "motion",
          tierAtRound: puzzle.tier,
          performanceScore: roundScore / 100,
          accuracyPct: efficiencyPct,
          meanReactionMs: firstMoveMs,
          falsePositiveRate:
            movesUsed > 0
              ? Math.round((Math.max(0, movesUsed - optimalMoves) / movesUsed) * 100)
              : 0,
        });
      }

      if (solved) {
        playNeutralTone(4, audioCuesEnabled);
      }

      phaseRef.current = "round_feedback";
      pausedRef.current = false;
      setHud((prev) => ({
        ...prev,
        phase: "round_feedback",
        paused: false,
        canUndo: false,
        lastSummary: {
          round: roundRef.current,
          solved,
          optimalMoves,
          movesUsed,
          efficiencyPct,
          firstMoveLatencyMs: firstMoveMs,
          elapsedSec: Math.round(roundElapsedSecRef.current * 10) / 10,
          roundScore,
        },
      }));
      drawBoard();
    },
    [audioCuesEnabled, drawBoard, recordCognitiveRound]
  );

  const commitMoveAndCheck = useCallback(
    (blockId: string, nextRow: number, nextCol: number, prevSnapshot: PuzzleBlock[]) => {
      const puzzle = puzzleRef.current;
      if (!puzzle) return;

      const block = blocksRef.current.find((b) => b.id === blockId);
      if (!block) return;

      const moved = block.row !== nextRow || block.col !== nextCol;
      if (!moved) {
        drawBoard();
        return;
      }

      block.row = nextRow;
      block.col = nextCol;
      historyStackRef.current.push(prevSnapshot);
      movesUsedRef.current += 1;
      if (firstMoveLatencyMsRef.current === null) {
        firstMoveLatencyMsRef.current = Math.round(
          performance.now() - roundStartMsRef.current
        );
      }
      playNeutralTone(1, audioCuesEnabled);

      const solvedPath = findBallPath(puzzle, blocksRef.current);
      if (solvedPath) {
        ballPathRef.current = solvedPath;
        ballProgressRef.current = 0;
        phaseRef.current = "rolling";
        selectedBlockIdRef.current = null;
        setHud((prev) => ({
          ...prev,
          phase: "rolling",
          movesUsed: movesUsedRef.current,
          canUndo: false,
          selectedBlockId: null,
        }));
        drawBoard();
        return;
      }

      setHud((prev) => ({
        ...prev,
        movesUsed: movesUsedRef.current,
        canUndo: historyStackRef.current.length > 0,
      }));
      drawBoard();
    },
    [audioCuesEnabled, drawBoard]
  );

  const startRound = useCallback(
    (roundNumber: number, practice: boolean) => {
      const storeAdaptive = useProgressStore.getState().adaptive;
      const tier: DifficultyTier = practice
        ? 1
        : getRecommendedTier(storeAdaptive, "motion");
      const roundSeed = practice
        ? sessionSeedRef.current + 997
        : sessionSeedRef.current + roundNumber * 173;

      const puzzle = generateMotionPuzzle(tier, roundSeed);
      puzzleRef.current = puzzle;
      blocksRef.current = cloneBlocks(puzzle.blocks);
      historyStackRef.current = [];
      dragRef.current = null;
      selectedBlockIdRef.current = puzzle.blocks[0]?.id ?? null;
      ballPathRef.current = null;
      ballProgressRef.current = 0;
      movesUsedRef.current = 0;
      resetCountRef.current = 0;
      roundElapsedSecRef.current = 0;
      roundStartMsRef.current = performance.now();
      firstMoveLatencyMsRef.current = null;
      isPracticeRef.current = practice;
      roundRef.current = roundNumber;
      pausedRef.current = false;
      phaseRef.current = "playing";

      setHud({
        phase: "playing",
        round: roundNumber,
        isPractice: practice,
        tier,
        rows: puzzle.rows,
        cols: puzzle.cols,
        optimalMoves: puzzle.optimalMoves,
        movesUsed: 0,
        canUndo: false,
        timeLeftSec: puzzle.timeLimitSec,
        paused: false,
        selectedBlockId: selectedBlockIdRef.current,
        lastSummary: null,
      });

      recomputeBoardLayout();
      drawBoard();
    },
    [drawBoard, recomputeBoardLayout]
  );

  const startSession = useCallback(
    (practice: boolean) => {
      const nextSeed = generateSeed();
      sessionSeedRef.current = nextSeed;
      setSessionSeed(nextSeed);
      metricsRef.current = [];
      setReport(null);
      resetBlurCount();
      if (!practice) {
        markInProgress("cognitive-motion");
      }
      startRound(1, practice);
    },
    [markInProgress, resetBlurCount, startRound]
  );

  const proceedNext = useCallback(() => {
    if (isPracticeRef.current) {
      phaseRef.current = "idle";
      setHud((prev) => ({ ...prev, phase: "idle", isPractice: false, lastSummary: null }));
      return;
    }

    if (roundRef.current >= TOTAL_SCORED_ROUNDS) {
      const sessionReport = scoreCognitiveSession(metricsRef.current);
      // Override composite score with true puzzle efficiency mean for crystal accuracy
      const puzzleMean = Math.round(
        metricsRef.current.reduce(
          (sum, m) =>
            sum +
            scoreMotionPuzzleRound({
              solved: m.hits > 0,
              optimalMoves: m.targetsTotal,
              movesUsed: m.targetsTotal + m.falsePositives,
              elapsedMs: m.elapsedMs,
              timeLimitMs: m.timeLimitMs,
              resetCount: 0,
            }),
          0
        ) / Math.max(1, metricsRef.current.length)
      );
      const finalReport: CognitiveSessionReport = {
        ...sessionReport,
        compositeScore: puzzleMean,
      };
      setReport(finalReport);
      phaseRef.current = "complete";
      setHud((prev) => ({ ...prev, phase: "complete" }));
      recordAttempt({
        sectionId: "cognitive-motion",
        score: finalReport.compositeScore,
        accuracyPct: finalReport.accuracyPct,
        durationSeconds: Math.round(
          metricsRef.current.reduce((s, m) => s + m.elapsedMs, 0) / 1000
        ),
        readinessBand: finalReport.readinessBand,
        source: "engine",
        seed: sessionSeedRef.current,
        metadata: {
          mode: "ball-to-hole",
          meanReactionMs: finalReport.meanReactionMs,
          blurCount,
        },
      });
      return;
    }

    startRound(roundRef.current + 1, false);
  }, [blurCount, recordAttempt, startRound]);

  const handleUndo = useCallback(() => {
    if (phaseRef.current !== "playing" || pausedRef.current) return;
    const prev = historyStackRef.current.pop();
    if (!prev) return;
    blocksRef.current = prev;
    setHud((h) => ({ ...h, canUndo: historyStackRef.current.length > 0 }));
    drawBoard();
  }, [drawBoard]);

  const handleResetBoard = useCallback(() => {
    const puzzle = puzzleRef.current;
    if (!puzzle || phaseRef.current !== "playing" || pausedRef.current) return;
    blocksRef.current = cloneBlocks(puzzle.blocks);
    historyStackRef.current = [];
    resetCountRef.current += 1;
    setHud((h) => ({ ...h, canUndo: false }));
    drawBoard();
  }, [drawBoard]);

  // Smooth rAF loop for ball rolling animation, countdown clock & blocked pulse
  useEffect(() => {
    const tick = (now: number) => {
      const dtSec = Math.min(0.05, Math.max(0, (now - lastFrameMsRef.current) / 1000));
      lastFrameMsRef.current = now;

      const puzzle = puzzleRef.current;
      if (puzzle && !pausedRef.current) {
        if (phaseRef.current === "playing") {
          roundElapsedSecRef.current += dtSec;
          if (blockedPulseRef.current > 0) {
            blockedPulseRef.current = Math.max(0, blockedPulseRef.current - dtSec * 2.5);
            drawBoard();
          }
          if (roundElapsedSecRef.current >= puzzle.timeLimitSec) {
            finishRound(false);
          } else if (now - lastHudSyncMsRef.current > 200) {
            lastHudSyncMsRef.current = now;
            const left = Math.max(0, Math.ceil(puzzle.timeLimitSec - roundElapsedSecRef.current));
            setHud((prev) => (prev.timeLeftSec === left ? prev : { ...prev, timeLeftSec: left }));
          }
        } else if (phaseRef.current === "rolling") {
          ballProgressRef.current += dtSec * 1.45;
          drawBoard();
          if (ballProgressRef.current >= 1) {
            finishRound(true);
          }
        }
      }

      rafRef.current = window.requestAnimationFrame(tick);
    };

    lastFrameMsRef.current = performance.now();
    rafRef.current = window.requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    };
  }, [drawBoard, finishRound]);

  useEffect(() => {
    if (hud.phase === "idle" || hud.phase === "complete" || helpOpen) return;
    const rafId = window.requestAnimationFrame(() => {
      recomputeBoardLayout();
      drawBoard();
    });
    const obs = new ResizeObserver(() => {
      recomputeBoardLayout();
      drawBoard();
    });
    if (containerRef.current) obs.observe(containerRef.current);
    return () => {
      window.cancelAnimationFrame(rafId);
      obs.disconnect();
    };
  }, [drawBoard, helpOpen, hud.phase, hud.round, recomputeBoardLayout]);

  const hitTestBlock = (x: number, y: number): PuzzleBlock | null => {
    const { boardX, boardY, cellSize } = layoutRef.current;
    for (const block of blocksRef.current) {
      const bx = boardX + block.col * cellSize;
      const by = boardY + block.row * cellSize;
      const bw = (block.orientation === "h" ? block.length : 1) * cellSize;
      const bh = (block.orientation === "v" ? block.length : 1) * cellSize;
      if (x >= bx && x <= bx + bw && y >= by && y <= by + bh) {
        return block;
      }
    }
    return null;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const puzzle = puzzleRef.current;
    if (!puzzle || phaseRef.current !== "playing" || pausedRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    // Clicking the ball while blocked gives a subtle visual cue
    const { boardX, boardY, cellSize } = layoutRef.current;
    const ballCx = boardX + (puzzle.ball.col + 0.5) * cellSize;
    const ballCy = boardY + (puzzle.ball.row + 0.5) * cellSize;
    if (Math.hypot(x - ballCx, y - ballCy) <= cellSize * 0.4) {
      blockedPulseRef.current = 1;
      drawBoard();
      return;
    }

    const block = hitTestBlock(x, y);
    if (!block) return;

    const bounds = getBlockSlideBounds(puzzle, blocksRef.current, block.id);
    selectedBlockIdRef.current = block.id;
    dragRef.current = {
      blockId: block.id,
      startPointerX: x,
      startPointerY: y,
      originRow: block.row,
      originCol: block.col,
      currentRow: block.row,
      currentCol: block.col,
      minRow: bounds.minRow,
      maxRow: bounds.maxRow,
      minCol: bounds.minCol,
      maxCol: bounds.maxCol,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    setHud((prev) => ({ ...prev, selectedBlockId: block.id }));
    drawBoard();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag || phaseRef.current !== "playing" || pausedRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const { cellSize } = layoutRef.current;

    const block = blocksRef.current.find((b) => b.id === drag.blockId);
    if (!block) return;

    if (block.orientation === "h") {
      const deltaCols = (x - drag.startPointerX) / cellSize;
      drag.currentCol = Math.max(
        drag.minCol,
        Math.min(drag.maxCol, drag.originCol + deltaCols)
      );
    } else {
      const deltaRows = (y - drag.startPointerY) / cellSize;
      drag.currentRow = Math.max(
        drag.minRow,
        Math.min(drag.maxRow, drag.originRow + deltaRows)
      );
    }
    drawBoard();
  };

  const handlePointerUp = () => {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;

    const snapRow = Math.max(
      drag.minRow,
      Math.min(drag.maxRow, Math.round(drag.currentRow))
    );
    const snapCol = Math.max(
      drag.minCol,
      Math.min(drag.maxCol, Math.round(drag.currentCol))
    );
    const snapshot = cloneBlocks(blocksRef.current);
    commitMoveAndCheck(drag.blockId, snapRow, snapCol, snapshot);
  };

  const togglePause = useCallback(() => {
    if (phaseRef.current !== "playing" && phaseRef.current !== "rolling") return;
    pausedRef.current = !pausedRef.current;
    lastFrameMsRef.current = performance.now();
    setHud((prev) => ({ ...prev, paused: pausedRef.current }));
    drawBoard();
  }, [drawBoard]);

  // Keyboard support: Tab/Shift+Tab cycles obstacles, Arrows slide selected obstacle
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "p" || e.key === "Escape") {
        togglePause();
        return;
      }
      const puzzle = puzzleRef.current;
      if (!puzzle || phaseRef.current !== "playing" || pausedRef.current) return;

      const list = blocksRef.current;
      if (list.length === 0) return;

      if (e.key === "Tab") {
        e.preventDefault();
        const currIdx = list.findIndex((b) => b.id === selectedBlockIdRef.current);
        const dir = e.shiftKey ? -1 : 1;
        const nextIdx = (currIdx + dir + list.length) % list.length;
        selectedBlockIdRef.current = list[nextIdx]?.id ?? null;
        setHud((prev) => ({ ...prev, selectedBlockId: selectedBlockIdRef.current }));
        drawBoard();
        return;
      }

      const selected = list.find((b) => b.id === selectedBlockIdRef.current);
      if (!selected) return;
      const bounds = getBlockSlideBounds(puzzle, list, selected.id);
      const snapshot = cloneBlocks(list);

      if (selected.orientation === "h" && e.key === "ArrowLeft" && selected.col > bounds.minCol) {
        e.preventDefault();
        commitMoveAndCheck(selected.id, selected.row, selected.col - 1, snapshot);
      } else if (selected.orientation === "h" && e.key === "ArrowRight" && selected.col < bounds.maxCol) {
        e.preventDefault();
        commitMoveAndCheck(selected.id, selected.row, selected.col + 1, snapshot);
      } else if (selected.orientation === "v" && e.key === "ArrowUp" && selected.row > bounds.minRow) {
        e.preventDefault();
        commitMoveAndCheck(selected.id, selected.row - 1, selected.col, snapshot);
      } else if (selected.orientation === "v" && e.key === "ArrowDown" && selected.row < bounds.maxRow) {
        e.preventDefault();
        commitMoveAndCheck(selected.id, selected.row + 1, selected.col, snapshot);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [commitMoveAndCheck, drawBoard, togglePause]);

  if (report && hud.phase === "complete") {
    return (
      <CognitiveResultsPanel
        title="Motion Challenge (Ball-to-Hole)"
        seed={sessionSeed}
        report={report}
        previousBestScore={initialBest}
        blurCount={blurCount}
        onPlayAgain={() => startSession(false)}
        onBackHref={
          <Link
            href="/cognitive"
            className={buttonVariants({ variant: "outline" })}
          >
            Back to Cognitive Hub
          </Link>
        }
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/cognitive"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
            Cognitive Hub
          </Link>
          <div>
            <h1 className="text-lg font-semibold tracking-tight">
              Motion Challenge — Path &amp; Obstacle Puzzle
            </h1>
            <p className="text-xs text-muted-foreground">
              BFS-verified solvable screening puzzle · Seed{" "}
              <span className="font-mono tabular-nums">{sessionSeed}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant="outline" className="tabular-nums">
            Tier {hud.tier}/5 · {hud.rows}×{hud.cols}
          </Badge>
          {activeTrial ? (
            <>
              <Badge variant="secondary" className="tabular-nums">
                {hud.isPractice
                  ? "Calibration"
                  : `Round ${hud.round}/${TOTAL_SCORED_ROUNDS}`}
              </Badge>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Open instructions"
                onClick={() => {
                  pauseNow();
                  setHelpOpen(true);
                }}
                className="h-9 w-9 min-h-[36px] min-w-[36px]"
              >
                <HelpCircle className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={togglePause}
                className="gap-1.5"
              >
                {hud.paused ? (
                  <>
                    <Play className="h-3.5 w-3.5" />
                    Resume
                  </>
                ) : (
                  <>
                    <Pause className="h-3.5 w-3.5" />
                    Pause
                  </>
                )}
              </Button>
            </>
          ) : null}
        </div>
      </div>

      {hud.phase === "idle" || helpOpen ? (
        <InstructionScreen
          sectionId="cognitive-motion"
          title="Motion Challenge"
          summary="Measures spatial planning and look-ahead efficiency by clearing blocking obstacles to guide the ball into the hole."
          durationLabel="5 adaptive rounds · 45–85s/round"
          steps={[
            {
              title: "Inspect the corridor",
              detail: "Identify which horizontal or vertical bars obstruct the ball's route to the GOAL hole.",
            },
            {
              title: "Slide movable bars",
              detail: "Drag bars along their arrowed axis. Dark hatched steel walls cannot move.",
            },
            {
              title: "Clear the route",
              detail: "Once an unobstructed path opens, the ball rolls automatically into the hole.",
            },
          ]}
          controls={{
            mouse: "Drag any obstacle along its rail arrows.",
            touch: "Swipe bars smoothly along their allowed axis.",
            keyboard: "Tab selects bar, Arrows slide 1 cell, P/Esc pauses.",
          }}
          scoringRules="Round score = 65% move efficiency (optimal / used) + 25% time margin + 10% no-reset bonus. Optimal moves are computed by BFS. Unsolved timeouts score 0. Adaptive Elo adjusts tier 1–5."
          measuredMetrics={[
            "Move efficiency vs BFS optimal",
            "1st-move planning latency",
            "Consistency index & tier reached",
            "Focus-loss auto-pause count",
          ]}
          tips={[
            "Pause to plan your move sequence before dragging the first bar.",
            "Check vertical bars near the hole first; they are frequent bottlenecks.",
            "Avoid unnecessary resets; use Undo for a single step reversal.",
          ]}
          demoSlot={<MotionMiniDemo />}
          startLabel="Start scored assessment (5 rounds)"
          onStart={() => {
            setHelpOpen(false);
            startSession(false);
          }}
          practiceLabel="Run 1 calibration round"
          onStartPractice={() => {
            setHelpOpen(false);
            startSession(true);
          }}
          allowSkip={!helpOpen}
          onClose={helpOpen ? () => setHelpOpen(false) : undefined}
        />
      ) : null}

      {hud.phase !== "idle" && !helpOpen ? (
        <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-card px-4 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-4 tabular-nums">
            <span className="font-semibold text-foreground">
              Moves: {hud.movesUsed}
            </span>
            <span className="text-muted-foreground">
              Optimal Target: {hud.optimalMoves}
            </span>
            <span className="text-muted-foreground">
              Focus losses: {blurCount}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {hud.phase === "playing" ? (
              <>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={!hud.canUndo || hud.paused}
                  onClick={handleUndo}
                  className="h-7 px-2 text-xs gap-1"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                  Undo
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={hud.paused}
                  onClick={handleResetBoard}
                  className="h-7 px-2 text-xs gap-1"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset
                </Button>
              </>
            ) : null}
            <span className="min-w-[36px] text-right font-semibold tabular-nums">
              {hud.timeLeftSec}s
            </span>
          </div>
        </div>

        <div
          ref={containerRef}
          className="relative flex select-none flex-col items-center overflow-hidden rounded-[8px] border bg-card overscroll-none"
        >
          <p className="w-full border-b bg-muted/40 px-3 py-1.5 text-center text-[11px] text-muted-foreground min-[380px]:hidden">
            Rotate your phone for a wider puzzle view.
          </p>
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            tabIndex={0}
            aria-label="Motion Challenge sliding obstacle board"
            className="mx-auto block max-w-full touch-none select-none cursor-grab active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />

          {hud.phase === "round_feedback" && hud.lastSummary ? (
            <div className="flex w-full flex-col items-center justify-between gap-3 border-t bg-card px-4 py-3 sm:flex-row">
              <div className="flex flex-wrap items-center gap-4 text-xs tabular-nums">
                <span className="flex items-center gap-1.5 font-semibold text-foreground">
                  <CheckCircle2
                    className={cn(
                      "h-4 w-4",
                      hud.lastSummary.solved ? "text-success" : "text-destructive"
                    )}
                  />
                  {hud.lastSummary.solved ? "Path Cleared" : "Time Expired"} ·{" "}
                  Score {hud.lastSummary.roundScore}/100
                </span>
                <span className="text-muted-foreground">
                  Moves: {hud.lastSummary.movesUsed} (Optimal{" "}
                  {hud.lastSummary.optimalMoves})
                </span>
                <span className="text-muted-foreground">
                  Efficiency: {hud.lastSummary.efficiencyPct}%
                </span>
                <span className="text-muted-foreground">
                  1st Move: {(hud.lastSummary.firstMoveLatencyMs / 1000).toFixed(1)}s
                </span>
              </div>
              <Button size="sm" onClick={proceedNext}>
                {hud.isPractice
                  ? "Return to Instructions"
                  : hud.round >= TOTAL_SCORED_ROUNDS
                    ? "View Psychometric Report"
                    : "Next Round"}
              </Button>
            </div>
          ) : null}
        </div>
        </div>
      ) : null}
    </div>
  );
}
