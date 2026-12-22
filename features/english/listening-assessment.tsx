"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Headphones,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Square,
  Subtitles,
  Volume2,
} from "lucide-react";
import { fetchSectionSet } from "@/lib/generators/fetch-section";
import type { ListeningItem } from "@/lib/schemas";
import { scoreMcqSet, type McqScoreResult } from "@/lib/scoring";
import { rankEnglishVoices, splitIntoSentences } from "@/lib/speech";
import { useProgressStore } from "@/store/progress-store";
import { useSettingsStore } from "@/store/settings-store";
import {
  SolutionsDrawer,
  type SolutionReviewItem,
} from "@/components/assessment/solutions-drawer";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { OptionCard } from "@/components/ui/option-card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

const WAVE_BARS = [16, 28, 36, 22, 34, 40, 26, 32, 20, 38, 24, 30];

export function ListeningAssessment() {
  const markInProgress = useProgressStore((s) => s.markInProgress);
  const recordAttempt = useProgressStore((s) => s.recordAttempt);
  const maxReplays = useSettingsStore((s) => s.listeningMaxReplays);
  const setMaxReplays = useSettingsStore((s) => s.setListeningMaxReplays);

  const [items, setItems] = useState<ListeningItem[]>([]);
  const [sourceLabel, setSourceLabel] = useState("loading");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [playsUsed, setPlaysUsed] = useState<Record<string, number>>({});

  // Enhanced voice clarity controls
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceUri, setSelectedVoiceUri] = useState<string>("");
  const [rate, setRate] = useState<number>(0.9);
  const [volume, setVolume] = useState<number>(1);
  const [showCaptions, setShowCaptions] = useState<boolean>(false);
  const [sentenceProgress, setSentenceProgress] = useState<{ current: number; total: number }>({
    current: 0,
    total: 0,
  });
  const [speechState, setSpeechState] = useState<"idle" | "playing" | "paused">("idle");
  const [ttsSupported, setTtsSupported] = useState(true);

  const [submitted, setSubmitted] = useState(false);
  const [result, setResult] = useState<McqScoreResult | null>(null);
  const [showSolutions, setShowSolutions] = useState(false);

  const startTimeRef = useRef(Date.now());
  const playbackTokenRef = useRef(0);
  const gapTimerRef = useRef<number | null>(null);
  const sentenceQueueRef = useRef<string[]>([]);
  const sentenceIdxRef = useRef(0);
  const pausedManuallyRef = useRef(false);

  const clearGapTimer = useCallback(() => {
    if (gapTimerRef.current !== null) {
      window.clearTimeout(gapTimerRef.current);
      gapTimerRef.current = null;
    }
  }, []);

  const stopSpeech = useCallback(() => {
    playbackTokenRef.current += 1;
    pausedManuallyRef.current = false;
    clearGapTimer();
    sentenceQueueRef.current = [];
    sentenceIdxRef.current = 0;
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeechState("idle");
    setSentenceProgress({ current: 0, total: 0 });
  }, [clearGapTimer]);

  // Discover and rank clearest English voices asynchronously
  useEffect(() => {
    const supported =
      typeof window !== "undefined" &&
      "speechSynthesis" in window &&
      typeof SpeechSynthesisUtterance !== "undefined";
    setTtsSupported(supported);
    if (!supported) return;

    const synth = window.speechSynthesis;
    const loadVoices = () => {
      const ranked = rankEnglishVoices(synth.getVoices());
      setVoices(ranked);
      setSelectedVoiceUri((prev) => {
        if (prev && ranked.some((v) => v.voiceURI === prev)) return prev;
        return ranked[0]?.voiceURI ?? "";
      });
    };

    loadVoices();
    synth.addEventListener("voiceschanged", loadVoices);
    return () => {
      synth.removeEventListener("voiceschanged", loadVoices);
      stopSpeech();
    };
  }, [stopSpeech]);

  const selectedVoice = useMemo(
    () => voices.find((v) => v.voiceURI === selectedVoiceUri) ?? voices[0] ?? null,
    [selectedVoiceUri, voices]
  );

  const speakSentenceAt = useCallback(
    (index: number, token: number) => {
      if (token !== playbackTokenRef.current) return;
      const sentences = sentenceQueueRef.current;
      if (index >= sentences.length) {
        setSpeechState("idle");
        setSentenceProgress({ current: 0, total: 0 });
        return;
      }

      const text = sentences[index];
      if (!text) {
        speakSentenceAt(index + 1, token);
        return;
      }

      sentenceIdxRef.current = index;
      setSentenceProgress({ current: index + 1, total: sentences.length });

      const synth = window.speechSynthesis;
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = selectedVoice?.lang ?? "en-US";
      if (selectedVoice) {
        utterance.voice = selectedVoice;
      }
      utterance.rate = rate;
      utterance.pitch = 1.0;
      utterance.volume = volume;

      utterance.onend = () => {
        if (token !== playbackTokenRef.current || pausedManuallyRef.current) return;
        clearGapTimer();
        // Natural breath pause between sentences improves clarity dramatically
        gapTimerRef.current = window.setTimeout(() => {
          speakSentenceAt(index + 1, token);
        }, 320);
      };

      utterance.onerror = () => {
        if (token !== playbackTokenRef.current || pausedManuallyRef.current) return;
        setSpeechState("idle");
        setSentenceProgress({ current: 0, total: 0 });
      };

      synth.speak(utterance);
    },
    [clearGapTimer, rate, selectedVoice, volume]
  );

  const loadSet = useCallback(
    async (forceRefresh = false) => {
      stopSpeech();
      setLoading(true);
      setError(null);
      setAnswers({});
      setPlaysUsed({});
      setSubmitted(false);
      setResult(null);
      setShowSolutions(false);
      setCurrentIndex(0);
      try {
        const res = await fetchSectionSet<
          ListeningItem & { id?: string; topic?: string; question?: string }
        >({
          sectionId: "english-listening",
          difficulty: 3,
          forceRefresh,
        });
        setItems(res.items);
        setSourceLabel(
          res.source === "cache"
            ? `Cached (${res.cachedOrigin ?? "verified"})`
            : res.source === "gemini"
              ? "Gemini Live"
              : "Offline Verified Bank"
        );
        startTimeRef.current = Date.now();
        markInProgress("english-listening");
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load listening items."
        );
      } finally {
        setLoading(false);
      }
    },
    [markInProgress, stopSpeech]
  );

  const initializedRef = useRef(false);
  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;
    void loadSet(false);
  }, [loadSet]);

  const currentItem = items[currentIndex];
  const usedCount = currentItem ? playsUsed[currentItem.id] ?? 0 : 0;
  const replaysLeft = Math.max(0, maxReplays - usedCount);

  const handleTestVoice = () => {
    if (!ttsSupported) return;
    stopSpeech();
    const synth = window.speechSynthesis;
    const utterance = new SpeechSynthesisUtterance(
      "Good morning. This is a voice clarity check for your listening assessment."
    );
    utterance.lang = selectedVoice?.lang ?? "en-US";
    if (selectedVoice) utterance.voice = selectedVoice;
    utterance.rate = rate;
    utterance.pitch = 1.0;
    utterance.volume = volume;
    synth.speak(utterance);
  };

  const handlePlayOrResume = () => {
    if (!currentItem || !ttsSupported) return;
    const synth = window.speechSynthesis;

    if (speechState === "paused") {
      pausedManuallyRef.current = false;
      setSpeechState("playing");
      // Resume safely; if browser lost queue, replay from current sentence
      const token = ++playbackTokenRef.current;
      synth.cancel();
      speakSentenceAt(sentenceIdxRef.current, token);
      return;
    }

    if (replaysLeft <= 0) return;

    stopSpeech();
    const sentences = splitIntoSentences(currentItem.transcript);
    sentenceQueueRef.current = sentences;
    sentenceIdxRef.current = 0;

    setPlaysUsed((prev) => ({
      ...prev,
      [currentItem.id]: (prev[currentItem.id] ?? 0) + 1,
    }));
    setSpeechState("playing");
    const token = ++playbackTokenRef.current;
    speakSentenceAt(0, token);
  };

  const handlePause = () => {
    if (!ttsSupported) return;
    pausedManuallyRef.current = true;
    clearGapTimer();
    window.speechSynthesis.cancel();
    setSpeechState("paused");
  };

  const handleSubmit = () => {
    if (submitted || items.length === 0) return;
    stopSpeech();
    const elapsedSec = Math.max(1, (Date.now() - startTimeRef.current) / 1000);
    const scored = scoreMcqSet(items, answers, elapsedSec);

    const review: SolutionReviewItem[] = items.map((item) => ({
      id: item.id,
      topic: `${item.topic} · ${item.title}`,
      contextHeading: "Audio Transcript",
      contextBody: item.transcript,
      question: item.question,
      options: item.options,
      correctIndex: item.correctIndex,
      selectedIndex: answers[item.id],
      explanation: item.explanation,
    }));

    setResult(scored);
    setSubmitted(true);
    recordAttempt({
      sectionId: "english-listening",
      score: scored.score,
      accuracyPct: scored.accuracyPct,
      durationSeconds: scored.elapsedSeconds,
      readinessBand: scored.readinessBand,
      source: sourceLabel.toLowerCase().includes("gemini") ? "gemini" : "fallback",
      metadata: {
        correct: scored.correct,
        total: scored.total,
        maxReplays,
      },
      reviewData: review,
    });
  };

  const reviewItems: SolutionReviewItem[] = useMemo(
    () =>
      items.map((item) => ({
        id: item.id,
        topic: `${item.topic} · ${item.title}`,
        contextHeading: "Audio Transcript",
        contextBody: item.transcript,
        question: item.question,
        options: item.options,
        correctIndex: item.correctIndex,
        selectedIndex: answers[item.id],
        explanation: item.explanation,
      })),
    [answers, items]
  );

  const activeCaptionText =
    showCaptions && currentItem
      ? sentenceProgress.current > 0
        ? splitIntoSentences(currentItem.transcript)[sentenceProgress.current - 1] ??
          currentItem.transcript
        : currentItem.transcript
      : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
        <div className="flex items-center gap-3">
          <Link
            href="/english"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
            English Hub
          </Link>
          <div>
            <h1 className="text-lg font-semibold tracking-tight sm:text-xl">
              Listening Comprehension
            </h1>
            <p className="text-xs text-muted-foreground">
              Enhanced natural-voice audio briefings with sentence pacing &amp; replay cap.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">{sourceLabel}</Badge>
          <Button
            variant="outline"
            size="sm"
            disabled={loading}
            onClick={() => void loadSet(true)}
            className="gap-1.5"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            New Set
          </Button>
        </div>
      </div>

      {!ttsSupported ? (
        <div className="flex items-start gap-2 rounded-md border border-warning/30 bg-warning/10 p-3 text-xs">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
          <span>
            Browser SpeechSynthesis is unavailable in this environment. Audio
            transcripts are shown directly so you can still complete the
            assessment.
          </span>
        </div>
      ) : null}

      {loading ? (
        <Card>
          <CardHeader>
            <Skeleton className="h-5 w-1/3" />
          </CardHeader>
          <CardContent className="space-y-3">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </CardContent>
        </Card>
      ) : error ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-10">
            <AlertCircle className="h-8 w-8 text-destructive" />
            <p className="text-sm">{error}</p>
            <Button variant="outline" onClick={() => void loadSet(true)}>
              Retry
            </Button>
          </CardContent>
        </Card>
      ) : submitted && result ? (
        <div className="space-y-5">
          <Card>
            <CardHeader className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <CardTitle className="text-xl">
                  Listening Score: {result.score}%
                </CardTitle>
                <CardDescription className="tabular-nums">
                  {result.correct}/{result.total} correct ·{" "}
                  {result.readinessBand}
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  onClick={() => setShowSolutions((v) => !v)}
                  className="gap-1.5"
                >
                  {showSolutions ? (
                    <>
                      <EyeOff className="h-4 w-4" />
                      Hide Solutions
                    </>
                  ) : (
                    <>
                      <Eye className="h-4 w-4" />
                      View Solutions &amp; Transcripts
                    </>
                  )}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void loadSet(true)}
                  className="gap-1.5"
                >
                  <RotateCcw className="h-4 w-4" />
                  New Attempt
                </Button>
              </div>
            </CardHeader>
          </Card>

          {showSolutions ? <SolutionsDrawer items={reviewItems} /> : null}
        </div>
      ) : currentItem ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground tabular-nums">
            <span>
              Audio Clip {currentIndex + 1} of {items.length}
            </span>
            <div className="flex items-center gap-2">
              <span>Replay Cap:</span>
              {[1, 2, 3].map((cap) => (
                <button
                  key={cap}
                  type="button"
                  onClick={() => setMaxReplays(cap)}
                  className={cn(
                    "rounded border px-2 py-0.5 text-[11px] font-medium",
                    maxReplays === cap
                      ? "border-primary bg-primary/10 text-primary"
                      : "hover:bg-accent"
                  )}
                >
                  {cap}x
                </button>
              ))}
            </div>
          </div>
          <Progress value={((currentIndex + 1) / items.length) * 100} />

          <Card>
            <CardHeader className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge variant="outline">{currentItem.topic}</Badge>
                  <CardTitle className="text-base">{currentItem.title}</CardTitle>
                </div>
                <Badge
                  variant={replaysLeft > 0 ? "secondary" : "warning"}
                  className="tabular-nums"
                >
                  Plays remaining: {replaysLeft}/{maxReplays}
                </Badge>
              </div>

              {/* Audio player + ranked voice clarity controls */}
              <div className="space-y-3 rounded-lg border bg-muted/30 p-4">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 items-end gap-1" aria-hidden="true">
                      {WAVE_BARS.map((h, idx) => (
                        <span
                          key={idx}
                          style={{
                            height: speechState === "playing" ? `${h}px` : "8px",
                            transitionDelay: `${idx * 25}ms`,
                          }}
                          className={cn(
                            "w-1.5 rounded-full transition-all duration-300 motion-reduce:transition-none",
                            speechState === "playing"
                              ? "bg-primary animate-pulse"
                              : "bg-muted-foreground/40"
                          )}
                        />
                      ))}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      <p className="flex items-center gap-1.5 font-medium text-foreground">
                        <Volume2 className="h-3.5 w-3.5 text-primary" />
                        {speechState === "playing"
                          ? `Playing briefing (Sentence ${sentenceProgress.current}/${sentenceProgress.total})...`
                          : speechState === "paused"
                            ? `Paused at sentence ${sentenceProgress.current}/${sentenceProgress.total}`
                            : "Ready to play"}
                      </p>
                      <p className="tabular-nums">
                        Pace: {rate.toFixed(2).replace(/\.00$/, ".0")}x · Volume:{" "}
                        {Math.round(volume * 100)}%
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Playback speed"
                      value={rate}
                      onChange={(e) => setRate(Number(e.target.value))}
                      className="h-8 rounded-md border bg-background px-2 text-xs tabular-nums"
                    >
                      <option value={0.75}>0.75x (Slow)</option>
                      <option value={0.85}>0.85x (Clear)</option>
                      <option value={0.9}>0.9x (Natural)</option>
                      <option value={1}>1.0x (Standard)</option>
                      <option value={1.1}>1.1x (Brisk)</option>
                    </select>

                    {speechState === "playing" ? (
                      <Button size="sm" variant="outline" onClick={handlePause}>
                        <Pause className="mr-1.5 h-3.5 w-3.5" />
                        Pause
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        disabled={
                          !ttsSupported ||
                          (speechState === "idle" && replaysLeft <= 0)
                        }
                        onClick={handlePlayOrResume}
                      >
                        <Play className="mr-1.5 h-3.5 w-3.5" />
                        {speechState === "paused"
                          ? "Resume"
                          : usedCount > 0
                            ? "Replay Audio"
                            : "Play Audio"}
                      </Button>
                    )}

                    {speechState !== "idle" ? (
                      <Button size="sm" variant="ghost" onClick={stopSpeech} aria-label="Stop playback">
                        <Square className="h-3.5 w-3.5" />
                      </Button>
                    ) : null}
                  </div>
                </div>

                {ttsSupported ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <Headphones className="h-3.5 w-3.5 text-muted-foreground" />
                      <select
                        aria-label="Select speaking voice"
                        value={selectedVoiceUri}
                        onChange={(e) => {
                          stopSpeech();
                          setSelectedVoiceUri(e.target.value);
                        }}
                        className="h-7 max-w-[240px] rounded-md border bg-background px-2 text-xs"
                      >
                        {voices.length === 0 ? (
                          <option value="">System Default English Voice</option>
                        ) : (
                          voices.map((v) => (
                            <option key={v.voiceURI} value={v.voiceURI}>
                              {v.name} ({v.lang})
                            </option>
                          ))
                        )}
                      </select>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 text-[11px]"
                        onClick={handleTestVoice}
                      >
                        Test Voice
                      </Button>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <label className="flex items-center gap-1.5 text-muted-foreground">
                        <span>Vol</span>
                        <input
                          type="range"
                          min={0.2}
                          max={1}
                          step={0.05}
                          value={volume}
                          onChange={(e) => setVolume(Number(e.target.value))}
                          className="h-1.5 w-16 accent-primary"
                          aria-label="Audio volume"
                        />
                      </label>

                      <Button
                        size="sm"
                        variant={showCaptions ? "secondary" : "ghost"}
                        className="h-7 gap-1 px-2 text-[11px]"
                        onClick={() => setShowCaptions((prev) => !prev)}
                      >
                        <Subtitles className="h-3.5 w-3.5" />
                        {showCaptions ? "Hide Captions" : "Show Captions"}
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>

              {!ttsSupported ? (
                <div className="rounded-md border bg-muted/20 p-3 text-xs leading-relaxed text-foreground">
                  {currentItem.transcript}
                </div>
              ) : activeCaptionText ? (
                <div className="rounded-md border border-primary/25 bg-primary/5 p-3 text-xs leading-relaxed text-foreground">
                  <span className="mr-1.5 font-semibold uppercase tracking-wide text-primary">
                    Caption:
                  </span>
                  {activeCaptionText}
                </div>
              ) : null}

              <p className="pt-1 text-sm font-medium leading-relaxed">
                {currentItem.question}
              </p>
            </CardHeader>

            <CardContent className="space-y-2.5">
              {currentItem.options.map((opt, idx) => (
                <OptionCard
                  key={`${currentItem.id}-${idx}`}
                  index={idx}
                  label={opt}
                  selected={answers[currentItem.id] === idx}
                  onSelect={(optIdx) =>
                    setAnswers((prev) => ({ ...prev, [currentItem.id]: optIdx }))
                  }
                />
              ))}
              {replaysLeft <= 0 && speechState === "idle" ? (
                <p className="pt-1 text-xs text-muted-foreground">
                  Replay limit reached for this clip. Select your best answer to continue.
                </p>
              ) : null}
            </CardContent>

            <CardFooter className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={currentIndex === 0}
                  onClick={() => {
                    stopSpeech();
                    setCurrentIndex((p) => Math.max(0, p - 1));
                  }}
                >
                  <ArrowLeft className="mr-1 h-3.5 w-3.5" />
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={currentIndex === items.length - 1}
                  onClick={() => {
                    stopSpeech();
                    setCurrentIndex((p) => Math.min(items.length - 1, p + 1));
                  }}
                >
                  Next
                  <ArrowRight className="ml-1 h-3.5 w-3.5" />
                </Button>
              </div>
              <Button size="sm" onClick={handleSubmit} className="gap-1.5">
                <CheckCircle2 className="h-4 w-4" />
                Submit Section
              </Button>
            </CardFooter>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
