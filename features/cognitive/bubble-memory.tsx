"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, HelpCircle, Pause, Play, Volume2, VolumeX } from "lucide-react";
import { generateNonOverlappingBubbles } from "@/engine/bubble/placement";
import {
  checkBubbleStep,
  generateBubbleSequence,
  getExpectedSequence,
} from "@/engine/bubble/sequence";
import type { BubbleMode, PlacedBubble } from "@/engine/bubble/types";
import { useVisibilityPause } from "@/hooks/use-visibility-pause";
import {
  getBubbleParamsForTier,
  getRecommendedTier,
} from "@/lib/adaptive";
import type { DifficultyTier } from "@/lib/constants";
import { generateSeed } from "@/lib/prng";
import {
  scoreCognitiveRound,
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
import { disposeAudioContext, playErrorTone, playNeutralTone } from "./audio-cues";
import { BubbleMiniDemo } from "./mini-demos";

type BubblePhase =
  | "idle"
  | "showing"
  | "input"
  | "round_feedback"
  | "complete";

const TOTAL_SCORED_ROUNDS = 5;
const MAX_MISTAKES = 2;

export function BubbleMemory() {
  const adaptive = useProgressStore((s) => s.adaptive);
  const previousBest = useProgressStore(
    (s) => s.sections["cognitive-bubble"]?.bestScore ?? null
  );
  const markInProgress = useProgressStore((s) => s.markInProgress);
  const recordAttempt = useProgressStore((s) => s.recordAttempt);
  const recordCognitiveRound = useProgressStore((s) => s.recordCognitiveRound);

  const audioCuesEnabled = useSettingsStore((s) => s.audioCuesEnabled);
  const setAudioCuesEnabled = useSettingsStore((s) => s.setAudioCuesEnabled);
  const colorPalette = useSettingsStore((s) => s.colorPalette);
  const setColorPalette = useSettingsStore((s) => s.setColorPalette);

  const [mode, setMode] = useState<BubbleMode>("forward");
  const [phase, setPhase] = useState<BubblePhase>("idle");
  const [isPractice, setIsPractice] = useState(false);
  const [paused, setPaused] = useState(false);
  const [sessionSeed, setSessionSeed] = useState<number>(() => generateSeed());
  const [round, setRound] = useState(1);
  const [tier, setTier] = useState<DifficultyTier>(() =>
    getRecommendedTier(adaptive, "bubble")
  );
  const [bubbles, setBubbles] = useState<PlacedBubble[]>([]);
  const [activeBubbleId, setActiveBubbleId] = useState<number | null>(null);
  const [errorBubbleId, setErrorBubbleId] = useState<number | null>(null);
  const [mistakes, setMistakes] = useState(0);
  const [inputStep, setInputStep] = useState(0);
  const [sequenceLength, setSequenceLength] = useState(3);
  const [lastRoundNote, setLastRoundNote] = useState<string>("");
  const [report, setReport] = useState<CognitiveSessionReport | null>(null);
  const [initialBest] = useState<number | null>(previousBest);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => () => disposeAudioContext(), []);

  const displayedSeqRef = useRef<number[]>([]);
  const expectedSeqRef = useRef<number[]>([]);
  const metricsRef = useRef<CognitiveRoundMetric[]>([]);
  const roundReactionsRef = useRef<number[]>([]);
  const roundHitsRef = useRef(0);
  const roundFalsePositivesRef = useRef(0);
  const roundMistakesRef = useRef(0);
  const inputStartMsRef = useRef(0);
  const timeLimitMsRef = useRef(18_000);
  const timersRef = useRef<number[]>([]);
  const mistakesRef = useRef(0);
  const isPracticeRef = useRef(false);
  const roundRef = useRef(1);
  const tierRef = useRef<DifficultyTier>(tier);
  const seedRef = useRef(sessionSeed);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const listener = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", listener);
    return () => mq.removeEventListener("change", listener);
  }, []);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  const activeTrial = phase === "showing" || phase === "input";
  const pauseNow = useCallback(() => {
    if (activeTrial) {
      clearTimers();
      setPaused(true);
    }
  }, [activeTrial, clearTimers]);

  const { blurCount, resetBlurCount } = useVisibilityPause(activeTrial, pauseNow);

  const finalizeSession = useCallback(() => {
    clearTimers();
    const sessionReport = scoreCognitiveSession(metricsRef.current);
    setReport(sessionReport);
    setPhase("complete");
    recordAttempt({
      sectionId: "cognitive-bubble",
      score: sessionReport.compositeScore,
      accuracyPct: sessionReport.accuracyPct,
      durationSeconds: Math.round(
        metricsRef.current.reduce((s, r) => s + r.elapsedMs, 0) / 1000
      ),
      readinessBand: sessionReport.readinessBand,
      source: "engine",
      seed: seedRef.current,
      metadata: {
        mode,
        meanReactionMs: sessionReport.meanReactionMs,
        mistakes: mistakesRef.current,
        blurCount,
      },
    });
  }, [blurCount, clearTimers, mode, recordAttempt]);

  const playSequence = useCallback(
    (seq: number[], flashDurationMs: number, gapMs: number) => {
      clearTimers();
      setPhase("showing");
      setActiveBubbleId(null);

      let cursorMs = 350;
      seq.forEach((bubbleId, idx) => {
        const onId = window.setTimeout(() => {
          setActiveBubbleId(bubbleId);
          playNeutralTone(bubbleId, audioCuesEnabled);
        }, cursorMs);
        const offId = window.setTimeout(() => {
          setActiveBubbleId(null);
        }, cursorMs + flashDurationMs);
        timersRef.current.push(onId, offId);
        cursorMs += flashDurationMs + gapMs;

        if (idx === seq.length - 1) {
          const doneId = window.setTimeout(() => {
            setActiveBubbleId(null);
            setPhase("input");
            inputStartMsRef.current = performance.now();
          }, cursorMs);
          timersRef.current.push(doneId);
        }
      });
    },
    [audioCuesEnabled, clearTimers]
  );

  const startRound = useCallback(
    (roundNumber: number, practice: boolean) => {
      clearTimers();
      const storeAdaptive = useProgressStore.getState().adaptive;
      const nextTier: DifficultyTier = practice
        ? 1
        : getRecommendedTier(storeAdaptive, "bubble");
      const params = getBubbleParamsForTier(nextTier);
      const seqLen = practice
        ? 3
        : Math.min(9, params.baseSequenceLength + Math.floor((roundNumber - 1) / 2));
      const bubbleCount = practice ? 6 : params.bubbleCount;
      const roundSeed = practice
        ? seedRef.current + 503
        : seedRef.current + roundNumber * 211;

      const generatedBubbles = generateNonOverlappingBubbles({
        count: bubbleCount,
        seed: roundSeed,
        fieldWidth: 680,
        fieldHeight: 380,
        colorblindSafe: colorPalette === "colorblind-safe",
      });
      const seq = generateBubbleSequence({
        bubbleCount,
        length: seqLen,
        seed: roundSeed + 41,
      });

      displayedSeqRef.current = seq;
      expectedSeqRef.current = getExpectedSequence(seq, mode);
      roundReactionsRef.current = [];
      roundHitsRef.current = 0;
      roundFalsePositivesRef.current = 0;
      roundMistakesRef.current = 0;
      timeLimitMsRef.current = params.responseTimeLimitSec * 1000;
      isPracticeRef.current = practice;
      roundRef.current = roundNumber;
      tierRef.current = nextTier;

      setIsPractice(practice);
      setRound(roundNumber);
      setTier(nextTier);
      setBubbles(generatedBubbles);
      setSequenceLength(seqLen);
      setInputStep(0);
      setErrorBubbleId(null);
      setPaused(false);
      setLastRoundNote("");

      playSequence(seq, params.flashDurationMs, params.interFlashGapMs);
    },
    [clearTimers, colorPalette, mode, playSequence]
  );

  const startSession = useCallback(
    (practice: boolean) => {
      const nextSeed = generateSeed();
      seedRef.current = nextSeed;
      setSessionSeed(nextSeed);
      metricsRef.current = [];
      mistakesRef.current = 0;
      setMistakes(0);
      setReport(null);
      resetBlurCount();
      if (!practice) {
        markInProgress("cognitive-bubble");
      }
      startRound(1, practice);
    },
    [markInProgress, resetBlurCount, startRound]
  );

  const concludeRound = useCallback(
    (completedPerfectly: boolean, terminatedByMistakes: boolean) => {
      const elapsedMs = Math.max(
        100,
        Math.round(performance.now() - inputStartMsRef.current)
      );
      const totalTargets = expectedSeqRef.current.length;
      const hits = roundHitsRef.current;
      const misses = Math.max(0, totalTargets - hits);
      const metric: CognitiveRoundMetric = {
        round: roundRef.current,
        tier: tierRef.current,
        targetsTotal: totalTargets,
        hits,
        misses,
        falsePositives: roundFalsePositivesRef.current,
        reactionTimesMs: [...roundReactionsRef.current],
        timeLimitMs: timeLimitMsRef.current,
        elapsedMs,
      };
      const roundScore = scoreCognitiveRound(metric);

      if (!isPracticeRef.current) {
        metricsRef.current = [...metricsRef.current, metric];
        const meanRt =
          metric.reactionTimesMs.length > 0
            ? Math.round(
                metric.reactionTimesMs.reduce((a, b) => a + b, 0) /
                  metric.reactionTimesMs.length
              )
            : elapsedMs;
        recordCognitiveRound({
          moduleId: "bubble",
          tierAtRound: tierRef.current,
          performanceScore: roundScore / 100,
          accuracyPct: Math.round((hits / Math.max(1, totalTargets)) * 100),
          meanReactionMs: meanRt,
          falsePositiveRate: Math.round(
            (metric.falsePositives / Math.max(1, hits + metric.falsePositives)) *
              100
          ),
        });
      }

      if (terminatedByMistakes && !isPracticeRef.current) {
        finalizeSession();
        return;
      }

      setLastRoundNote(
        completedPerfectly
          ? `Sequence reproduced accurately (${hits}/${totalTargets}) · Score ${roundScore}/100`
          : `Round ended (${hits}/${totalTargets} correct, ${roundMistakesRef.current} mistake) · Score ${roundScore}/100`
      );
      setPhase("round_feedback");
    },
    [finalizeSession, recordCognitiveRound]
  );

  const handleBubbleSelect = useCallback(
    (bubbleId: number) => {
      if (phase !== "input" || paused) return;
      const rt = Math.round(performance.now() - inputStartMsRef.current);
      roundReactionsRef.current.push(rt);
      const isCorrect = checkBubbleStep(
        expectedSeqRef.current,
        inputStep,
        bubbleId
      );

      if (isCorrect) {
        playNeutralTone(bubbleId, audioCuesEnabled);
        setActiveBubbleId(bubbleId);
        const tId = window.setTimeout(() => setActiveBubbleId(null), 160);
        timersRef.current.push(tId);

        roundHitsRef.current += 1;
        const nextStep = inputStep + 1;
        setInputStep(nextStep);
        if (nextStep >= expectedSeqRef.current.length) {
          concludeRound(true, false);
        }
      } else {
        playErrorTone(audioCuesEnabled);
        setErrorBubbleId(bubbleId);
        const tId = window.setTimeout(() => setErrorBubbleId(null), 280);
        timersRef.current.push(tId);

        roundFalsePositivesRef.current += 1;
        roundMistakesRef.current += 1;

        if (!isPracticeRef.current) {
          mistakesRef.current += 1;
          setMistakes(mistakesRef.current);
          if (mistakesRef.current >= MAX_MISTAKES) {
            concludeRound(false, true);
            return;
          }
        }
        concludeRound(false, false);
      }
    },
    [audioCuesEnabled, concludeRound, inputStep, paused, phase]
  );

  const resumeTrial = useCallback(() => {
    setPaused(false);
    if (phase === "showing") {
      const params = getBubbleParamsForTier(tierRef.current);
      playSequence(
        displayedSeqRef.current,
        params.flashDurationMs,
        params.interFlashGapMs
      );
    }
  }, [phase, playSequence]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === "p" || event.key === "Escape") {
        if (activeTrial) {
          if (paused) resumeTrial();
          else pauseNow();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeTrial, paused, pauseNow, resumeTrial]);

  const modeLabel = useMemo(() => {
    if (mode === "reverse") return "Reverse Order";
    if (mode === "position-only") return "Position-Only (Uniform Color)";
    return "Forward Order";
  }, [mode]);

  if (report && phase === "complete") {
    return (
      <CognitiveResultsPanel
        title={`Bubble Memory (${modeLabel})`}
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
              Bubble Memory Span
            </h1>
            <p className="text-xs text-muted-foreground">
              Spatial working memory test · Seed{" "}
              <span className="font-mono tabular-nums">{sessionSeed}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="tabular-nums">
            Tier {tier}/5
          </Badge>
          {activeTrial ? (
            <Badge
              variant={mistakes > 0 ? "destructive" : "secondary"}
              className="tabular-nums"
            >
              Errors: {mistakes}/{MAX_MISTAKES}
            </Badge>
          ) : null}
          <Button
            variant="outline"
            size="sm"
            onClick={() => setAudioCuesEnabled(!audioCuesEnabled)}
            aria-label={audioCuesEnabled ? "Mute audio cues" : "Enable audio cues"}
            className="gap-1.5"
          >
            {audioCuesEnabled ? (
              <Volume2 className="h-3.5 w-3.5" />
            ) : (
              <VolumeX className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">
              {audioCuesEnabled ? "Tone On" : "Muted"}
            </span>
          </Button>
          {activeTrial ? (
            <>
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
                onClick={() => (paused ? resumeTrial() : pauseNow())}
                className="gap-1.5"
              >
                {paused ? (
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

      {phase === "idle" || helpOpen ? (
        <InstructionScreen
          sectionId="cognitive-bubble"
          title="Bubble Memory Span"
          summary="Measures sequential working-memory span and spatial recall as sequence length and tempo scale up."
          durationLabel="5 adaptive rounds · 2 mistakes end run"
          steps={[
            {
              title: "Watch the sequence",
              detail: "Nodes illuminate one at a time in a seeded, non-overlapping layout.",
            },
            {
              title: "Recall in order",
              detail: `Reproduce the pattern in ${modeLabel} order once flashing stops.`,
            },
            {
              title: "Avoid two errors",
              detail: "The scored session ends immediately after 2 total mistakes.",
            },
          ]}
          controls={{
            mouse: "Click illuminated nodes in order.",
            touch: "Tap nodes (>= 44px diameter scaled for small screens).",
            keyboard: "Tab moves between nodes, Enter/Space selects, P/Esc pauses.",
          }}
          scoringRules="Round score = 70% recall accuracy + 30% speed margin minus false-positive penalty. Length and tempo scale with adaptive Elo tier 1–5. Two mistakes terminate the scored run."
          measuredMetrics={[
            "Recall accuracy & sequence span",
            "Response latency & consistency",
            "False-positive errors & tier reached",
            "Focus-loss auto-pause count",
          ]}
          tips={[
            "Group long sequences into chunks of 2–3 spatial pairs.",
            "Keep eyes near the center of the arena during encoding.",
            "Enable optional neutral tones only if audio helps your focus.",
          ]}
          demoSlot={<BubbleMiniDemo />}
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
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Protocol variant
              </p>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ["forward", "Forward"],
                    ["reverse", "Reverse"],
                    ["position-only", "Position only"],
                  ] as const
                ).map(([value, label]) => (
                  <Button
                    key={value}
                    variant={mode === value ? "default" : "outline"}
                    size="sm"
                    onClick={() => setMode(value)}
                  >
                    {label}
                  </Button>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Contrast palette
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant={colorPalette === "colorblind-safe" ? "default" : "outline"}
                  onClick={() => setColorPalette("colorblind-safe")}
                >
                  Colorblind-safe
                </Button>
                <Button
                  size="sm"
                  variant={colorPalette === "standard" ? "default" : "outline"}
                  onClick={() => setColorPalette("standard")}
                >
                  Standard
                </Button>
              </div>
            </div>
          </div>
        </InstructionScreen>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-card px-4 py-2.5 text-xs">
            <span className="font-medium">
              {phase === "showing"
                ? `Encoding sequence (${sequenceLength} items) — watch carefully`
                : phase === "input"
                  ? `Reproduce ${modeLabel} (${inputStep}/${sequenceLength})`
                  : lastRoundNote}
            </span>
            <span className="tabular-nums text-muted-foreground">
              {isPractice
                ? "Calibration"
                : `Round ${round}/${TOTAL_SCORED_ROUNDS}`}{" "}
              · Focus losses: {blurCount}
            </span>
          </div>

          <div className="relative h-[380px] w-full touch-none select-none overscroll-none overflow-hidden rounded-[8px] border bg-card sm:h-[420px]">
            <p className="border-b bg-muted/40 px-3 py-1 text-center text-[11px] text-muted-foreground min-[360px]:hidden">
              Rotate your phone for extra spacing.
            </p>
            {bubbles.map((bubble) => {
              const isLit = activeBubbleId === bubble.id;
              const isError = errorBubbleId === bubble.id;
              const bg =
                mode === "position-only"
                  ? "hsl(var(--primary))"
                  : bubble.colorHex;
              return (
                <button
                  key={bubble.id}
                  type="button"
                  disabled={phase !== "input" || paused}
                  onClick={() => handleBubbleSelect(bubble.id)}
                  aria-label={`Node ${bubble.label}`}
                  style={{
                    left: `${bubble.xPct}%`,
                    top: `${bubble.yPct}%`,
                    width: Math.max(44, bubble.radiusPx * 2),
                    height: Math.max(44, bubble.radiusPx * 2),
                    backgroundColor: isError ? "#dc2626" : bg,
                    transform: `translate(-50%, -50%) ${
                      isLit && !reducedMotion ? "scale(1.18)" : "scale(1)"
                    }`,
                  }}
                  className={cn(
                    "absolute flex items-center justify-center rounded-full border-2 text-xs font-semibold text-white transition-all duration-150 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring disabled:cursor-default",
                    isLit
                      ? "border-white ring-4 ring-primary/60 brightness-125"
                      : isError
                        ? "border-white ring-4 ring-destructive/60"
                        : "border-white/50 opacity-85 hover:opacity-100"
                  )}
                >
                  {mode === "position-only" ? "" : bubble.label}
                </button>
              );
            })}

            {paused ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-background/85 backdrop-blur-sm">
                <p className="text-base font-semibold">Assessment Paused</p>
                <p className="text-xs text-muted-foreground">
                  Press Resume to replay the sequence and continue.
                </p>
                <Button onClick={resumeTrial} className="gap-1.5">
                  <Play className="h-4 w-4" />
                  Resume Trial
                </Button>
              </div>
            ) : null}
          </div>

          {phase === "round_feedback" ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border bg-card px-4 py-3">
              <p className="text-xs font-medium text-foreground">
                {lastRoundNote}
              </p>
              <Button
                size="sm"
                onClick={() => {
                  if (isPractice) {
                    setPhase("idle");
                    return;
                  }
                  if (round >= TOTAL_SCORED_ROUNDS) {
                    finalizeSession();
                  } else {
                    startRound(round + 1, false);
                  }
                }}
              >
                {isPractice
                  ? "Return to Instructions"
                  : round >= TOTAL_SCORED_ROUNDS
                    ? "View Psychometric Report"
                    : "Next Round"}
              </Button>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
