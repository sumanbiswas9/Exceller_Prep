"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { generateNonOverlappingBubbles } from "@/engine/bubble/placement";
import { generateBubbleSequence } from "@/engine/bubble/sequence";
import { getVerifiedFallbackPuzzle } from "@/engine/motion/puzzle";
import { cn } from "@/lib/utils";

/**
 * Unscored looping mini-preview driven by the real Motion Challenge puzzle data.
 */
export function MotionMiniDemo() {
  const [step, setStep] = useState(0);
  const reducedRef = useRef(false);

  const puzzle = useMemo(() => getVerifiedFallbackPuzzle(1, 101), []);

  useEffect(() => {
    reducedRef.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedRef.current) return;
    const id = window.setInterval(() => {
      setStep((prev) => (prev + 1) % 4);
    }, 1100);
    return () => window.clearInterval(id);
  }, []);

  const cell = 38;
  const width = puzzle.cols * cell;
  const height = puzzle.rows * cell;
  const blockMoved = step >= 1;
  const ballRolling = step >= 2;

  return (
    <div className="flex flex-col items-start gap-2 rounded-[8px] border bg-muted/20 p-4">
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="max-w-full rounded-[6px] border bg-background"
        role="img"
        aria-label="Looping demonstration of sliding an obstacle so the ball enters the goal hole"
      >
        {Array.from({ length: puzzle.rows }).map((_, r) =>
          Array.from({ length: puzzle.cols }).map((__, c) => (
            <rect
              key={`${r}-${c}`}
              x={c * cell + 2}
              y={r * cell + 2}
              width={cell - 4}
              height={cell - 4}
              rx={4}
              className="fill-muted/40 stroke-border"
              strokeWidth={1}
            />
          ))
        )}

        {puzzle.fixedWalls.map((w) => (
          <rect
            key={`${w.row}-${w.col}`}
            x={w.col * cell + 4}
            y={w.row * cell + 4}
            width={cell - 8}
            height={cell - 8}
            rx={4}
            fill="#475569"
          />
        ))}

        {/* Demo sliding vertical block */}
        <rect
          x={2 * cell + 4}
          y={(blockMoved ? 2 : 1) * cell + 4}
          width={cell - 8}
          height={cell * 2 - 8}
          rx={6}
          fill="#0369a1"
          style={{ transition: "y 450ms ease" }}
        />

        {/* Hole */}
        <circle
          cx={(puzzle.hole.col + 0.5) * cell}
          cy={(puzzle.hole.row + 0.5) * cell}
          r={12}
          fill="#0f172a"
          stroke="#059669"
          strokeWidth={2.5}
        />

        {/* Ball */}
        <circle
          cx={((ballRolling ? puzzle.hole.col : puzzle.ball.col) + 0.5) * cell}
          cy={(puzzle.ball.row + 0.5) * cell}
          r={10}
          fill="#0f766e"
          stroke="#ffffff"
          strokeWidth={2}
          style={{ transition: "cx 650ms ease" }}
        />
      </svg>
      <p className="text-[11px] text-muted-foreground tabular-nums">
        {step === 0
          ? "1. Obstacle blocks the route"
          : step === 1
            ? "2. Slide bar along its axis"
            : step >= 2
              ? "3. Ball rolls into the hole"
              : "Preview"}
      </p>
    </div>
  );
}

/**
 * Unscored looping mini-preview driven by the real Bubble Memory layout engine.
 */
export function BubbleMiniDemo() {
  const [activePos, setActivePos] = useState(0);

  const bubbles = useMemo(
    () =>
      generateNonOverlappingBubbles({
        count: 6,
        seed: 314,
        fieldWidth: 260,
        fieldHeight: 156,
        radiusPx: 16,
        minGapPx: 8,
        colorblindSafe: true,
      }),
    []
  );

  const sequence = useMemo(
    () => generateBubbleSequence({ bubbleCount: 6, length: 3, seed: 271 }),
    []
  );

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;
    const id = window.setInterval(() => {
      setActivePos((prev) => (prev + 1) % (sequence.length + 1));
    }, 850);
    return () => window.clearInterval(id);
  }, [sequence.length]);

  const activeId = activePos < sequence.length ? sequence[activePos] : -1;

  return (
    <div className="flex flex-col items-start gap-2 rounded-[8px] border bg-muted/20 p-4">
      <div
        className="relative h-[156px] w-full max-w-[260px] rounded-[6px] border bg-background"
        role="img"
        aria-label="Looping demonstration of nodes lighting up in sequence"
      >
        {bubbles.map((b) => {
          const lit = b.id === activeId;
          return (
            <span
              key={b.id}
              style={{
                left: `${b.xPct}%`,
                top: `${b.yPct}%`,
                width: b.radiusPx * 2,
                height: b.radiusPx * 2,
                backgroundColor: b.colorHex,
                transform: `translate(-50%, -50%) ${lit ? "scale(1.16)" : "scale(1)"}`,
              }}
              className={cn(
                "absolute flex items-center justify-center rounded-full border-2 text-[11px] font-semibold text-white transition-transform duration-150",
                lit ? "border-foreground ring-2 ring-primary" : "border-white/60 opacity-80"
              )}
            >
              {b.label}
            </span>
          );
        })}
      </div>
      <p className="text-[11px] text-muted-foreground tabular-nums">
        {activePos < sequence.length
          ? `Watching step ${activePos + 1} of ${sequence.length}`
          : "Reproduce the same sequence"}
      </p>
    </div>
  );
}
