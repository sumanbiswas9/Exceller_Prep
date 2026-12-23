"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Mic,
  MicOff,
  RefreshCw,
  Square,
} from "lucide-react";
import { useCountdown } from "@/hooks/use-countdown";
import { SPOKEN_PREP_SECONDS, SPOKEN_RECORD_SECONDS } from "@/lib/constants";
import { fetchSectionSet, getClientSessionHeader } from "@/lib/generators/fetch-section";
import type { SpeakingEvaluation, SpokenTopicItem } from "@/lib/schemas";
import { getReadinessBand } from "@/lib/scoring";
import { useProgressStore } from "@/store/progress-store";
import { TimerBadge } from "@/components/assessment/timer-badge";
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
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

type SpokenStage = "ready" | "prep" | "recording" | "review" | "evaluated";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0?: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface TopicSubmission {
  transcript: string;
  durationSeconds: number;
  evaluation: SpeakingEvaluation;
  source: "gemini" | "fallback";
  notice?: string;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function SpokenTopicsAssessment() {
  const markInProgress = useProgressStore((s) => s.markInProgress);
  const recordAttempt = useProgressStore((s) => s.recordAttempt);

  const [topics, setTopics] = useState<SpokenTopicItem[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [stage, setStage] = useState<SpokenStage>("ready");
  const [transcript, setTranscript] = useState("");
  const [interimText, setInterimText] = useState("");
  const [speechSupported, setSpeechSupported] = useState(true);
  const [micError, setMicError] = useState<string | null>(null);
  const [submissions, setSubmissions] = useState<Record<string, TopicSubmission>>({});
  const [loading, setLoading] = useState(true);
  const [evaluating, setEvaluating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const recordStartRef = useRef<number>(0);
  const recordedDurationRef = useRef<number>(0);
  const sessionStartRef = useRef<number>(Date.now());

  useEffect(() => {
    setSpeechSupported(Boolean(getSpeechRecognitionCtor()));
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore teardown errors
      }
    };
  }, []);

  const stopRecording = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore
    }
    recognitionRef.current = null;
    if (recordStartRef.current > 0) {
      recordedDurationRef.current = Math.max(
        1,
        Math.round((Date.now() - recordStartRef.current) / 1000)
      );
      recordStartRef.current = 0;
    }
    setInterimText("");
    setStage((prev) => (prev === "recording" ? "review" : prev));
  }, []);

  const loadTopics = useCallback(
    async (forceRefresh = false) => {
      stopRecording();
      setLoading(true);
      setError(null);
      setSubmissions({});
      setTranscript("");
      setInterimText("");
      setActiveIndex(0);
      setStage("ready");
      try {
        const res = await fetchSectionSet<
          SpokenTopicItem & { id?: string; topic?: string; question?: string }
        >({
          sectionId: "english-spoken",
          difficulty: 3,
          forceRefresh,
        });
        setTopics(res.items);
        sessionStartRef.current = Date.now();
        markInProgress("english-spoken");
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Unable to load speaking topics."
        );
      } finally {
        setLoading(false);
      }
    },
    [markInProgress, stopRecording]
  );

  const initializedRef = useRef(false);
  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;
    void loadTopics(false);
  }, [loadTopics]);

  const startRecording = useCallback(() => {
    setMicError(null);
    setStage("recording");
    recordStartRef.current = Date.now();

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setSpeechSupported(false);
      setMicError(
        "Web Speech API is unavailable in this browser. Type your spoken response below while the 90s timer runs."
      );
      return;
    }

    try {
      const rec = new Ctor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = "en-US";

      rec.onresult = (event) => {
        let finalChunk = "";
        let interimChunk = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const text = result?.[0]?.transcript ?? "";
          if (result?.isFinal) finalChunk += `${text} `;
          else interimChunk += text;
        }
        if (finalChunk) {
          setTranscript((prev) => `${prev}${finalChunk}`.trimStart());
        }
        setInterimText(interimChunk);
      };

      rec.onerror = (event) => {
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          setMicError(
            "Microphone permission denied. Please grant mic access or type your response manually below."
          );
        } else {
          setMicError(
            `Speech capture warning (${event.error}). You may continue typing manually.`
          );
        }
      };

      rec.onend = () => {
        setInterimText("");
      };

      recognitionRef.current = rec;
      rec.start();
    } catch {
      setMicError(
        "Could not start microphone capture. Please use the manual transcript box below."
      );
    }
  }, []);

  const prepCountdown = useCountdown({
    initialSeconds: SPOKEN_PREP_SECONDS,
    running: stage === "prep",
    onExpire: startRecording,
  });

  const recordCountdown = useCountdown({
    initialSeconds: SPOKEN_RECORD_SECONDS,
    running: stage === "recording",
    onExpire: stopRecording,
  });

  const activeTopic = topics[activeIndex];
  const activeSubmission = activeTopic ? submissions[activeTopic.id] : undefined;

  const beginPrep = () => {
    setTranscript("");
    setInterimText("");
    setMicError(null);
    prepCountdown.reset(SPOKEN_PREP_SECONDS);
    recordCountdown.reset(SPOKEN_RECORD_SECONDS);
    setStage("prep");
  };

  const skipPrepToRecord = () => {
    recordCountdown.reset(SPOKEN_RECORD_SECONDS);
    startRecording();
  };

  const selectTopic = (idx: number) => {
    stopRecording();
    setActiveIndex(idx);
    const topic = topics[idx];
    const existing = topic ? submissions[topic.id] : undefined;
    setTranscript(existing?.transcript ?? "");
    setStage(existing ? "evaluated" : "ready");
    setMicError(null);
  };

  const handleEvaluate = async () => {
    if (!activeTopic || evaluating) return;
    const cleaned = transcript.trim();
    if (cleaned.length < 10) {
      setError("Please record or type at least a short response before submitting.");
      return;
    }

    setEvaluating(true);
    setError(null);
    try {
      const durationSec = Math.max(
        1,
        recordedDurationRef.current || SPOKEN_RECORD_SECONDS - recordCountdown.secondsLeft
      );
      const response = await fetch("/api/gemini/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getClientSessionHeader() },
        body: JSON.stringify({
          mode: "speaking",
          topicTitle: activeTopic.title,
          prompt: activeTopic.prompt,
          transcript: cleaned,
          durationSeconds: durationSec,
        }),
      });

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(payload?.error ?? "Evaluation request failed.");
      }

      const data = (await response.json()) as {
        source: "gemini" | "fallback";
        notice?: string;
        evaluation: SpeakingEvaluation;
      };

      const nextSubmissions: Record<string, TopicSubmission> = {
        ...submissions,
        [activeTopic.id]: {
          transcript: cleaned,
          durationSeconds: durationSec,
          evaluation: data.evaluation,
          source: data.source,
          notice: data.notice,
        },
      };
      setSubmissions(nextSubmissions);
      setStage("evaluated");

      const evaluated = Object.values(nextSubmissions);
      if (evaluated.length >= topics.length) {
        const avg = Math.round(
          evaluated.reduce((s, e) => s + e.evaluation.overallScore, 0) /
            evaluated.length
        );
        recordAttempt({
          sectionId: "english-spoken",
          score: avg,
          durationSeconds: Math.round((Date.now() - sessionStartRef.current) / 1000),
          readinessBand: getReadinessBand(avg),
          source: data.source,
          metadata: { topicsCompleted: evaluated.length },
          reviewData: nextSubmissions,
        });
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to evaluate spoken response."
      );
    } finally {
      setEvaluating(false);
    }
  };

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
              Spoken Topics
            </h1>
            <p className="text-xs text-muted-foreground">
              60s preparation · 90s recorded response · Rubric scoring via Gemini.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {stage === "prep" ? (
            <TimerBadge secondsLeft={prepCountdown.secondsLeft} label="Prep time" />
          ) : stage === "recording" ? (
            <TimerBadge
              secondsLeft={recordCountdown.secondsLeft}
              label="Speaking time"
              dangerThresholdSec={15}
            />
          ) : null}
          <Button
            variant="outline"
            size="sm"
            disabled={loading}
            onClick={() => void loadTopics(true)}
            className="gap-1.5"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            New Topics
          </Button>
        </div>
      </div>

      {!speechSupported ? (
        <div className="flex items-start gap-2 rounded-md border border-warning/30 bg-warning/10 p-3 text-xs">
          <MicOff className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
          <span>
            Web Speech API (SpeechRecognition) is not supported in this browser.
            You can type your spoken response directly inside the transcript box
            during the 90s window (Chrome/Edge recommended for live mic capture).
          </span>
        </div>
      ) : null}

      {loading ? (
        <Card>
          <CardHeader>
            <Skeleton className="h-5 w-1/3" />
            <Skeleton className="h-14 w-full" />
          </CardHeader>
          <CardContent>
            <Skeleton className="h-36 w-full" />
          </CardContent>
        </Card>
      ) : activeTopic ? (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {topics.map((t, idx) => (
              <Button
                key={t.id}
                size="sm"
                variant={idx === activeIndex ? "default" : "outline"}
                onClick={() => selectTopic(idx)}
                className="gap-1.5"
              >
                {submissions[t.id] ? <CheckCircle2 className="h-3.5 w-3.5" /> : null}
                Topic {idx + 1}: {t.title}
              </Button>
            ))}
          </div>

          {error ? (
            <div className="flex items-center gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          {micError ? (
            <div className="flex items-center gap-2 rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-xs">
              <MicOff className="h-4 w-4 shrink-0 text-warning" />
              <span>{micError}</span>
            </div>
          ) : null}

          {/* Phase stepper */}
          <div
            aria-label="Assessment phase"
            className="grid grid-cols-3 gap-2 rounded-[8px] border bg-card p-2 text-xs font-medium"
          >
            {(
              [
                ["prep", "1. Prepare (60s)"],
                ["recording", "2. Speak (90s)"],
                ["review", "3. Review"],
              ] as const
            ).map(([stepKey, label]) => {
              const active =
                stage === stepKey ||
                (stepKey === "review" && stage === "evaluated");
              return (
                <div
                  key={stepKey}
                  className={cn(
                    "rounded-[6px] px-2 py-2 text-center tabular-nums",
                    active
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted/40 text-muted-foreground"
                  )}
                >
                  {label}
                </div>
              );
            })}
          </div>

          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle>{activeTopic.title}</CardTitle>
                <Badge
                  variant={
                    stage === "recording"
                      ? "destructive"
                      : stage === "prep"
                        ? "warning"
                        : stage === "evaluated"
                          ? "success"
                          : "outline"
                  }
                  className="uppercase"
                >
                  {stage}
                </Badge>
              </div>
              <CardDescription className="text-foreground/90 leading-relaxed">
                {activeTopic.prompt}
              </CardDescription>
              <div className="rounded-md border bg-muted/30 p-3 text-xs">
                <p className="font-semibold uppercase tracking-wide text-muted-foreground">
                  Assessment Focus
                </p>
                <ul className="mt-1 list-disc space-y-1 pl-4">
                  {activeTopic.evaluationTips.map((tip, i) => (
                    <li key={i}>{tip}</li>
                  ))}
                </ul>
                {activeTopic.suggestedStructure && activeTopic.suggestedStructure.length > 0 ? (
                  <div className="mt-2.5 border-t pt-2">
                    <p className="font-semibold uppercase tracking-wide text-muted-foreground">
                      Suggested Structure
                    </p>
                    <ol className="mt-1 list-decimal space-y-0.5 pl-4">
                      {activeTopic.suggestedStructure.map((step, i) => (
                        <li key={i}>{step}</li>
                      ))}
                    </ol>
                  </div>
                ) : null}
              </div>
            </CardHeader>

            <CardContent className="space-y-3">
              {stage === "ready" ? (
                <div className="flex flex-wrap items-center gap-3 rounded-md border bg-muted/20 p-4">
                  <Button onClick={beginPrep} className="gap-2">
                    <Mic className="h-4 w-4" />
                    Start 60s Prep Timer
                  </Button>
                  <Button variant="outline" onClick={skipPrepToRecord}>
                    Skip Prep &amp; Record Now
                  </Button>
                </div>
              ) : stage === "prep" ? (
                <div className="flex flex-col items-center gap-4 rounded-[8px] border border-warning/40 bg-warning/10 p-5 text-center sm:flex-row sm:justify-between sm:text-left">
                  <div className="flex items-center gap-4">
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-4 border-warning bg-card text-lg font-semibold tabular-nums text-foreground">
                      {prepCountdown.secondsLeft}s
                    </div>
                    <p className="text-sm text-foreground">
                      Structure your key points now. Recording begins at 00:00.
                    </p>
                  </div>
                  <Button size="lg" className="w-full sm:w-auto" onClick={skipPrepToRecord}>
                    Begin speaking now
                  </Button>
                </div>
              ) : null}

              {stage === "recording" || stage === "review" || stage === "evaluated" ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span className="flex items-center gap-1.5 font-medium text-foreground">
                      {stage === "recording" ? (
                        <>
                          <span className="h-2 w-2 rounded-full bg-destructive animate-pulse" />
                          Live Transcript (editable if mic misses a word)
                        </>
                      ) : (
                        "Recorded Transcript"
                      )}
                    </span>
                    <span className="tabular-nums">
                      {transcript.trim().split(/\s+/).filter(Boolean).length} words
                    </span>
                  </div>
                  <textarea
                    rows={6}
                    value={`${transcript}${interimText ? ` ${interimText}` : ""}`}
                    disabled={stage === "evaluated" || evaluating}
                    onChange={(e) => {
                      setInterimText("");
                      setTranscript(e.target.value);
                    }}
                    placeholder="Speak clearly into your microphone or type your response here..."
                    className="h-40 w-full resize-none overflow-y-auto rounded-[8px] border bg-background p-3.5 text-base leading-relaxed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-75 md:text-sm"
                  />
                </div>
              ) : null}
            </CardContent>

            <CardFooter className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
              {stage === "recording" ? (
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={stopRecording}
                  className="gap-1.5"
                >
                  <Square className="h-3.5 w-3.5" />
                  Stop Recording
                </Button>
              ) : (
                <span className="text-xs text-muted-foreground">
                  Complete both topics to finalize your Spoken module score.
                </span>
              )}

              {stage === "review" ? (
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" onClick={beginPrep}>
                    Re-record
                  </Button>
                  <Button
                    size="sm"
                    disabled={evaluating}
                    onClick={() => void handleEvaluate()}
                    className="gap-1.5"
                  >
                    {evaluating ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Evaluating...
                      </>
                    ) : (
                      "Evaluate Response"
                    )}
                  </Button>
                </div>
              ) : null}
            </CardFooter>
          </Card>

          {activeSubmission ? (
            <Card>
              <CardHeader className="border-b">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-lg">
                    Speaking Evaluation — {activeSubmission.evaluation.overallScore}/100
                  </CardTitle>
                  <Badge variant="outline">
                    {activeSubmission.source === "gemini"
                      ? "Gemini Rubric"
                      : "Offline Heuristic"}
                  </Badge>
                </div>
                {activeSubmission.notice ? (
                  <p className="text-xs text-warning">{activeSubmission.notice}</p>
                ) : null}
                <CardDescription>
                  {activeSubmission.evaluation.summaryFeedback}
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-4 pt-5 text-xs">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  {Object.entries(activeSubmission.evaluation.dimensions).map(
                    ([k, v]) => (
                      <div key={k} className="space-y-1.5 rounded-md border p-3">
                        <div className="flex items-center justify-between">
                          <span className="capitalize font-medium">{k}</span>
                          <span className="font-semibold tabular-nums">{v}</span>
                        </div>
                        <Progress value={v} />
                      </div>
                    )
                  )}
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  <div className="rounded-md border bg-muted/25 p-3.5">
                    <p className="font-semibold uppercase tracking-wide text-success">
                      Strengths
                    </p>
                    <ul className="mt-1.5 list-disc space-y-1 pl-4">
                      {activeSubmission.evaluation.strengths.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="rounded-md border bg-muted/25 p-3.5">
                    <p className="font-semibold uppercase tracking-wide text-warning">
                      Improvements
                    </p>
                    <ul className="mt-1.5 list-disc space-y-1 pl-4">
                      {activeSubmission.evaluation.improvements.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="rounded-md border border-primary/30 bg-primary/5 p-3.5">
                  <p className="mb-1 font-semibold uppercase tracking-wide text-primary">
                    Refined Model Response
                  </p>
                  <p className="whitespace-pre-wrap leading-relaxed">
                    {activeSubmission.evaluation.refinedSample}
                  </p>
                </div>

                {activeTopic.modelResponse ? (
                  <div className="rounded-md border bg-muted/20 p-3.5">
                    <p className="mb-1 font-semibold uppercase tracking-wide text-muted-foreground">
                      Reference Spoken Answer
                    </p>
                    <p className="whitespace-pre-wrap leading-relaxed">
                      {activeTopic.modelResponse}
                    </p>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
