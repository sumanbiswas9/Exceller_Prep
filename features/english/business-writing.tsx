"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { useCountdown } from "@/hooks/use-countdown";
import { fetchSectionSet, getClientSessionHeader } from "@/lib/generators/fetch-section";
import type { BusinessWritingTask, WritingEvaluation } from "@/lib/schemas";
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

interface TaskSubmission {
  responseText: string;
  evaluation: WritingEvaluation;
  source: "gemini" | "fallback";
  notice?: string;
}

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

export function BusinessWritingAssessment() {
  const markInProgress = useProgressStore((s) => s.markInProgress);
  const recordAttempt = useProgressStore((s) => s.recordAttempt);

  const [tasks, setTasks] = useState<BusinessWritingTask[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [submissions, setSubmissions] = useState<Record<string, TaskSubmission>>({});
  const [loading, setLoading] = useState(true);
  const [evaluating, setEvaluating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sourceLabel, setSourceLabel] = useState("loading");
  const [mobileTab, setMobileTab] = useState<"task" | "editor">("editor");
  const startTimeRef = useRef(Date.now());

  const loadTasks = useCallback(
    async (forceRefresh = false) => {
      setLoading(true);
      setError(null);
      setSubmissions({});
      setDrafts({});
      setActiveIndex(0);
      try {
        const res = await fetchSectionSet<
          BusinessWritingTask & { id?: string; topic?: string; question?: string }
        >({
          sectionId: "english-writing",
          difficulty: 3,
          forceRefresh,
        });
        setTasks(res.items);
        setSourceLabel(
          res.source === "cache"
            ? `Cached (${res.cachedOrigin ?? "verified"})`
            : res.source === "gemini"
              ? "Gemini Live"
              : "Offline Verified Bank"
        );
        startTimeRef.current = Date.now();
        markInProgress("english-writing");
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to load writing tasks."
        );
      } finally {
        setLoading(false);
      }
    },
    [markInProgress]
  );

  const initializedRef = useRef(false);
  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;
    void loadTasks(false);
  }, [loadTasks]);

  const activeTask = tasks[activeIndex];
  const currentDraft = activeTask ? drafts[activeTask.id] ?? "" : "";
  const currentWords = useMemo(() => countWords(currentDraft), [currentDraft]);
  const activeSubmission = activeTask ? submissions[activeTask.id] : undefined;

  const { secondsLeft, reset } = useCountdown({
    initialSeconds: 15 * 60,
    running: !loading && !activeSubmission && Boolean(activeTask),
  });

  useEffect(() => {
    reset(15 * 60);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIndex, tasks.length]);

  const handleEvaluate = async () => {
    if (!activeTask || currentWords < 15 || evaluating) return;
    setEvaluating(true);
    setError(null);

    try {
      const response = await fetch("/api/gemini/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getClientSessionHeader() },
        body: JSON.stringify({
          mode: "writing",
          taskTitle: activeTask.title,
          scenario: activeTask.scenario,
          responseText: currentDraft,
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
        evaluation: WritingEvaluation;
      };

      const nextSubmissions: Record<string, TaskSubmission> = {
        ...submissions,
        [activeTask.id]: {
          responseText: currentDraft,
          evaluation: data.evaluation,
          source: data.source,
          notice: data.notice,
        },
      };
      setSubmissions(nextSubmissions);

      // Record attempt once all tasks are evaluated (or update after each task)
      const evaluatedValues = Object.values(nextSubmissions);
      const avgScore = Math.round(
        evaluatedValues.reduce((sum, s) => sum + s.evaluation.overallScore, 0) /
          evaluatedValues.length
      );
      if (evaluatedValues.length >= tasks.length) {
        recordAttempt({
          sectionId: "english-writing",
          score: avgScore,
          durationSeconds: Math.round((Date.now() - startTimeRef.current) / 1000),
          readinessBand: getReadinessBand(avgScore),
          source: data.source,
          metadata: { tasksEvaluated: evaluatedValues.length },
          reviewData: nextSubmissions,
        });
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to evaluate submission."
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
              Business Writing
            </h1>
            <p className="text-xs text-muted-foreground">
              Enterprise email/report tasks evaluated on clarity, tone, grammar,
              structure &amp; professionalism.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline">{sourceLabel}</Badge>
          {activeTask && !activeSubmission ? (
            <TimerBadge secondsLeft={secondsLeft} />
          ) : null}
          <Button
            variant="outline"
            size="sm"
            disabled={loading}
            onClick={() => void loadTasks(true)}
            className="gap-1.5"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            New Tasks
          </Button>
        </div>
      </div>

      {loading ? (
        <Card>
          <CardHeader className="space-y-2">
            <Skeleton className="h-5 w-1/3" />
            <Skeleton className="h-16 w-full" />
          </CardHeader>
          <CardContent>
            <Skeleton className="h-48 w-full" />
          </CardContent>
        </Card>
      ) : activeTask ? (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {tasks.map((task, idx) => {
              const done = Boolean(submissions[task.id]);
              return (
                <Button
                  key={task.id}
                  size="sm"
                  variant={idx === activeIndex ? "default" : "outline"}
                  onClick={() => setActiveIndex(idx)}
                  className="gap-1.5"
                >
                  {done ? <CheckCircle2 className="h-3.5 w-3.5" /> : null}
                  Task {idx + 1}: {task.format}
                </Button>
              );
            })}
          </div>

          {error ? (
            <div className="flex items-center gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          {/* Mobile Task / Answer tabs */}
          <div className="flex rounded-[8px] border bg-muted/40 p-1 lg:hidden" role="tablist">
            {(
              [
                ["task", "Task"],
                ["editor", "Your answer"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={mobileTab === key}
                onClick={() => setMobileTab(key)}
                className={cn(
                  "min-h-[40px] flex-1 rounded-[6px] text-xs font-medium transition-colors",
                  mobileTab === key
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground"
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="grid gap-5 pb-20 lg:grid-cols-2 lg:pb-0">
            <Card className={cn(mobileTab === "editor" ? "hidden lg:flex lg:flex-col" : "flex flex-col")}>
              <CardHeader className="text-left">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle>{activeTask.title}</CardTitle>
                  <Badge variant="secondary" className="uppercase">
                    {activeTask.format}
                  </Badge>
                </div>
                <CardDescription className="text-foreground/90 leading-relaxed">
                  {activeTask.scenario}
                </CardDescription>
                <div className="rounded-[8px] border bg-muted/30 p-3 text-xs">
                  <p className="font-semibold uppercase tracking-wide text-muted-foreground">
                    Requirements
                  </p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-foreground">
                    {activeTask.requirements.map((req, i) => (
                      <li key={i}>{req}</li>
                    ))}
                  </ul>
                </div>
              </CardHeader>
            </Card>

            <Card className={cn(mobileTab === "task" ? "hidden lg:flex lg:flex-col" : "flex flex-col")}>
              <CardContent className="space-y-3 pt-5">
                <div className="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
                  <span>
                    Target: {activeTask.recommendedWordMin}–
                    {activeTask.recommendedWordMax} words
                  </span>
                  <span
                    className={cn(
                      "font-semibold",
                      currentWords >= activeTask.recommendedWordMin &&
                        currentWords <= activeTask.recommendedWordMax
                        ? "text-success"
                        : currentWords > 0
                          ? "text-warning"
                          : "text-muted-foreground"
                    )}
                  >
                    {currentWords} words
                  </span>
                </div>

                <textarea
                  value={currentDraft}
                  disabled={Boolean(activeSubmission) || evaluating}
                  onChange={(e) =>
                    setDrafts((prev) => ({
                      ...prev,
                      [activeTask.id]: e.target.value,
                    }))
                  }
                  rows={10}
                  placeholder="Draft your structured response here (include Subject line if email)..."
                  aria-label="Business writing response editor"
                  className="min-h-[240px] w-full resize-y rounded-[8px] border bg-background p-3.5 text-base leading-relaxed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-75 md:text-sm"
                />
              </CardContent>

              <CardFooter className="hidden flex-wrap items-center justify-between gap-2 border-t pt-4 lg:flex">
                <p className="text-xs text-muted-foreground">
                  Minimum 15 words required to submit.
                </p>
                {!activeSubmission ? (
                  <Button
                    onClick={() => void handleEvaluate()}
                    disabled={currentWords < 15 || evaluating}
                    className="gap-2"
                  >
                    {evaluating ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Evaluating...
                      </>
                    ) : (
                      "Submit for review"
                    )}
                  </Button>
                ) : (
                  <Badge variant="success">Evaluated</Badge>
                )}
              </CardFooter>
            </Card>
          </div>

          {/* Sticky mobile footer with word count, timer & submit */}
          {!activeSubmission ? (
            <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-card px-4 py-3 pb-safe lg:hidden">
              <div className="flex items-center justify-between gap-3">
                <div className="text-xs tabular-nums">
                  <p
                    className={cn(
                      "font-semibold",
                      currentWords >= activeTask.recommendedWordMin &&
                        currentWords <= activeTask.recommendedWordMax
                        ? "text-success"
                        : "text-warning"
                    )}
                  >
                    {currentWords} words
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {activeTask.recommendedWordMin}–{activeTask.recommendedWordMax} target
                  </p>
                </div>
                <TimerBadge secondsLeft={secondsLeft} />
                <Button
                  size="lg"
                  onClick={() => void handleEvaluate()}
                  disabled={currentWords < 15 || evaluating}
                >
                  {evaluating ? "Checking…" : "Submit"}
                </Button>
              </div>
            </div>
          ) : null}

          {activeSubmission ? (
            <Card>
              <CardHeader className="border-b">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-lg">
                    Rubric Evaluation — {activeSubmission.evaluation.overallScore}/100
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

              <CardContent className="space-y-5 pt-5 text-xs">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  {Object.entries(activeSubmission.evaluation.dimensions).map(
                    ([key, val]) => (
                      <div key={key} className="space-y-1.5 rounded-md border p-3">
                        <div className="flex items-center justify-between">
                          <span className="capitalize font-medium">{key}</span>
                          <span className="font-semibold tabular-nums">{val}</span>
                        </div>
                        <Progress value={val} />
                      </div>
                    )
                  )}
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  <div className="rounded-md border bg-muted/25 p-3.5">
                    <p className="font-semibold uppercase tracking-wide text-success">
                      Strengths
                    </p>
                    <ul className="mt-1.5 list-disc space-y-1 pl-4 text-foreground">
                      {activeSubmission.evaluation.strengths.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="rounded-md border bg-muted/25 p-3.5">
                    <p className="font-semibold uppercase tracking-wide text-warning">
                      Improvements
                    </p>
                    <ul className="mt-1.5 list-disc space-y-1 pl-4 text-foreground">
                      {activeSubmission.evaluation.improvements.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  <div className="rounded-md border bg-muted/20 p-3.5">
                    <p className="mb-1.5 font-semibold uppercase tracking-wide text-muted-foreground">
                      Your Submission
                    </p>
                    <p className="whitespace-pre-wrap leading-relaxed text-foreground">
                      {activeSubmission.responseText}
                    </p>
                  </div>
                  <div className="rounded-md border border-primary/30 bg-primary/5 p-3.5">
                    <p className="mb-1.5 font-semibold uppercase tracking-wide text-primary">
                      Improved Executive Sample
                    </p>
                    <p className="whitespace-pre-wrap leading-relaxed text-foreground">
                      {activeSubmission.evaluation.improvedSample}
                    </p>
                  </div>
                </div>

                {activeTask?.commonMistakes && activeTask.commonMistakes.length > 0 ? (
                  <div className="rounded-md border bg-muted/20 p-3.5">
                    <p className="mb-1 font-semibold uppercase tracking-wide text-muted-foreground">
                      Common Mistakes to Avoid
                    </p>
                    <ul className="list-disc space-y-1 pl-4 text-muted-foreground">
                      {activeTask.commonMistakes.map((mistake, i) => (
                        <li key={i}>{mistake}</li>
                      ))}
                    </ul>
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
