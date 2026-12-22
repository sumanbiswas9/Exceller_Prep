"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Flag,
  Grid2x2,
  HelpCircle,
  Mail,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { useCountdown } from "@/hooks/use-countdown";
import type { RawQuestionEvent } from "@/lib/analytics";
import {
  SECTIONS,
  type DifficultyTier,
  type SectionId,
} from "@/lib/constants";
import { fetchSectionSet } from "@/lib/generators/fetch-section";
import { questionFingerprint } from "@/lib/hash";
import type { GeneratableSectionId, McqItem } from "@/lib/schemas";
import { scoreMcqSet, type McqScoreResult } from "@/lib/scoring";
import { useProgressStore } from "@/store/progress-store";
import { useSettingsStore } from "@/store/settings-store";
import { Badge } from "@/components/ui/badge";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { OptionCard } from "@/components/ui/option-card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { ConfirmDialog } from "./confirm-dialog";
import { InstructionScreen } from "./instruction-screen";
import { SolutionsDrawer, type SolutionReviewItem } from "./solutions-drawer";
import { TimerBadge } from "./timer-badge";

const TopicAccuracyChart = dynamic(
  () => import("./topic-chart").then((m) => m.TopicAccuracyChart),
  { ssr: false, loading: () => <Skeleton className="h-56 w-full" /> }
);

const CodeBlock = dynamic(
  () => import("./code-block").then((m) => m.CodeBlock),
  { ssr: false, loading: () => <Skeleton className="h-24 w-full" /> }
);

export interface ExtendedMcqItem extends McqItem {
  contextHeading?: string;
  contextBody?: string;
  modelAnswer?: string;
}

interface McqRunnerProps {
  sectionId: GeneratableSectionId;
  backHref: string;
  backLabel: string;
  difficulty?: DifficultyTier;
  onAttemptComplete?: (result: McqScoreResult, items: ExtendedMcqItem[]) => void;
  mapItem?: (raw: Record<string, unknown>) => ExtendedMcqItem;
}

const KEY_TO_INDEX: Record<string, number> = {
  "1": 0,
  "2": 1,
  "3": 2,
  "4": 3,
  a: 0,
  b: 1,
  c: 2,
  d: 3,
};

export function McqRunner({
  sectionId,
  backHref,
  backLabel,
  difficulty = 3,
  onAttemptComplete,
  mapItem,
}: McqRunnerProps) {
  const section = SECTIONS[sectionId as SectionId];
  const markInProgress = useProgressStore((s) => s.markInProgress);
  const recordAttempt = useProgressStore((s) => s.recordAttempt);
  const addSeenQuestionIds = useProgressStore((s) => s.addSeenQuestionIds);
  const skipInstructions = useSettingsStore(
    (s) => Boolean(s.skipInstructions[sectionId as SectionId])
  );

  const [started, setStarted] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [tabletNavExpanded, setTabletNavExpanded] = useState(false);
  const [mobilePane, setMobilePane] = useState<"passage" | "question">("question");
  const [savedNotice, setSavedNotice] = useState(false);

  const [items, setItems] = useState<ExtendedMcqItem[]>([]);
  const [sourceLabel, setSourceLabel] = useState<string>("Loading");
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [flagged, setFlagged] = useState<Record<string, boolean>>({});
  const [submitted, setSubmitted] = useState(false);
  const [result, setResult] = useState<McqScoreResult | null>(null);
  const [showSolutions, setShowSolutions] = useState(false);

  const startTimeRef = useRef<number>(Date.now());
  const itemEnteredAtRef = useRef<number>(Date.now());
  const itemTimeMsRef = useRef<Record<string, number>>({});
  const submittedRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const refreshingRef = useRef(false);
  const savedTimerRef = useRef<number | null>(null);

  const skipCheckedRef = useRef(false);
  useEffect(() => {
    if (skipCheckedRef.current) return;
    skipCheckedRef.current = true;
    if (skipInstructions) {
      setStarted(true);
    }
  }, [skipInstructions]);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current !== null) window.clearTimeout(savedTimerRef.current);
    };
  }, []);

  const flashSaved = useCallback(() => {
    setSavedNotice(true);
    if (savedTimerRef.current !== null) window.clearTimeout(savedTimerRef.current);
    savedTimerRef.current = window.setTimeout(() => setSavedNotice(false), 1200);
  }, []);

  const recordCurrentItemTime = useCallback(() => {
    const item = items[currentIndex];
    if (!item || submittedRef.current) return;
    const elapsed = Math.max(0, Date.now() - itemEnteredAtRef.current);
    itemTimeMsRef.current[item.id] = (itemTimeMsRef.current[item.id] ?? 0) + elapsed;
    itemEnteredAtRef.current = Date.now();
  }, [currentIndex, items]);

  const loadSet = useCallback(
    async (forceRefresh = false) => {
      if (forceRefresh && refreshingRef.current) return;
      refreshingRef.current = true;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setLoading(true);
      setError(null);
      setNotice(null);
      setSubmitted(false);
      submittedRef.current = false;
      setResult(null);
      setShowSolutions(false);
      setAnswers({});
      setFlagged({});
      setCurrentIndex(0);
      itemTimeMsRef.current = {};

      try {
        const seenIds = useProgressStore.getState().seenQuestionIds;
        const res = await fetchSectionSet<Record<string, unknown>>({
          sectionId,
          difficulty,
          excludeIds: seenIds,
          forceRefresh,
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;

        const mapped = res.items.map((raw) =>
          mapItem ? mapItem(raw) : (raw as unknown as ExtendedMcqItem)
        );
        setItems(mapped);
        setSourceLabel(
          res.source === "cache"
            ? `Cached (${res.cachedOrigin ?? "verified"})`
            : res.source === "gemini"
              ? "Live AI set"
              : "Offline bank"
        );
        setNotice(res.notice ?? null);
        startTimeRef.current = Date.now();
        itemEnteredAtRef.current = Date.now();
        markInProgress(sectionId as SectionId);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError("Unable to load questions right now. Check connection and try again.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
        refreshingRef.current = false;
      }
    },
    [difficulty, mapItem, markInProgress, sectionId]
  );

  useEffect(() => {
    if (!started) return;
    void loadSet(false);
    return () => {
      abortRef.current?.abort();
    };
  }, [loadSet, started]);

  const handleSubmit = useCallback(() => {
    if (submittedRef.current || items.length === 0) return;
    submittedRef.current = true;
    recordCurrentItemTime();
    setConfirmSubmitOpen(false);
    setMobileNavOpen(false);
    setHelpOpen(false);

    const elapsedSec = Math.max(1, (Date.now() - startTimeRef.current) / 1000);
    const scored = scoreMcqSet(items, answers, elapsedSec);
    const timestamp = new Date().toISOString();

    const rawEvents: RawQuestionEvent[] = items.map((item) => {
      const selected = answers[item.id];
      const skipped = selected === undefined || selected < 0;
      return {
        questionId: questionFingerprint(item.question, item.topic),
        sectionId: sectionId as SectionId,
        topic: item.topic,
        difficulty,
        selectedIndex: skipped ? null : selected,
        correctIndex: item.correctIndex,
        correct: !skipped && selected === item.correctIndex,
        skipped,
        timeMs: Math.round(itemTimeMsRef.current[item.id] ?? 0),
        timestamp,
      };
    });

    const reviewItems: SolutionReviewItem[] = items.map((item) => ({
      id: item.id,
      topic: item.topic,
      contextHeading: item.contextHeading,
      contextBody: item.contextBody,
      codeSnippet: item.codeSnippet,
      codeLanguage: item.codeLanguage,
      question: item.question,
      options: item.options,
      correctIndex: item.correctIndex,
      selectedIndex: answers[item.id],
      flagged: Boolean(flagged[item.id]),
      explanation: item.explanation,
      modelAnswer: item.modelAnswer,
    }));

    setResult(scored);
    setSubmitted(true);
    addSeenQuestionIds(rawEvents.map((e) => e.questionId));
    recordAttempt(
      {
        sectionId: sectionId as SectionId,
        score: scored.score,
        accuracyPct:
          scored.correct + scored.wrong > 0
            ? Math.round((scored.correct / (scored.correct + scored.wrong)) * 1000) / 10
            : 0,
        durationSeconds: scored.elapsedSeconds,
        readinessBand: scored.readinessBand,
        source: sourceLabel.toLowerCase().includes("ai") ? "gemini" : "fallback",
        metadata: {
          correct: scored.correct,
          wrong: scored.wrong,
          unanswered: scored.unanswered,
          total: scored.total,
          avgSecondsPerItem: scored.avgSecondsPerItem,
        },
        reviewData: reviewItems,
      },
      rawEvents
    );
    onAttemptComplete?.(scored, items);
  }, [
    addSeenQuestionIds,
    answers,
    difficulty,
    flagged,
    items,
    onAttemptComplete,
    recordAttempt,
    recordCurrentItemTime,
    sectionId,
    sourceLabel,
  ]);

  const { secondsLeft, reset: resetTimer } = useCountdown({
    initialSeconds: section.durationMinutes * 60,
    running: started && !loading && !submitted && !helpOpen && items.length > 0,
    onExpire: handleSubmit,
  });

  useEffect(() => {
    const active = started && !loading && !submitted && items.length > 0;
    if (!active) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [items.length, loading, started, submitted]);

  const goToIndex = useCallback(
    (nextIdx: number) => {
      recordCurrentItemTime();
      setCurrentIndex(Math.min(items.length - 1, Math.max(0, nextIdx)));
      setMobileNavOpen(false);
      itemEnteredAtRef.current = Date.now();
    },
    [items.length, recordCurrentItemTime]
  );

  const handleSelectOption = useCallback(
    (optionIdx: number) => {
      const current = items[currentIndex];
      if (!current) return;
      setAnswers((prev) => ({ ...prev, [current.id]: optionIdx }));
      flashSaved();
    },
    [currentIndex, flashSaved, items]
  );

  const currentItem = items[currentIndex];
  const answeredCount = useMemo(
    () => items.filter((item) => answers[item.id] !== undefined).length,
    [answers, items]
  );
  const flaggedCount = useMemo(
    () => items.filter((item) => flagged[item.id]).length,
    [flagged, items]
  );
  const unansweredCount = items.length - answeredCount;
  const isLastQuestion = currentIndex === items.length - 1;
  const isPassageItem = currentItem?.contextHeading === "Passage";
  const isEmailScenario = currentItem?.contextHeading === "Workplace Scenario";

  // Keyboard shortcuts: 1-4 / A-D select, F flags, Arrows move, Enter advances
  useEffect(() => {
    if (!started || loading || submitted || helpOpen || confirmSubmitOpen || mobileNavOpen || !currentItem) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLTextAreaElement ||
        event.target instanceof HTMLSelectElement
      ) {
        return;
      }
      const lower = event.key.toLowerCase();
      if (lower in KEY_TO_INDEX) {
        const optionIdx = KEY_TO_INDEX[lower];
        if (optionIdx !== undefined && currentItem.options[optionIdx] !== undefined) {
          handleSelectOption(optionIdx);
        }
      } else if (lower === "f") {
        setFlagged((prev) => ({ ...prev, [currentItem.id]: !prev[currentItem.id] }));
      } else if (event.key === "ArrowRight") {
        goToIndex(currentIndex + 1);
      } else if (event.key === "ArrowLeft") {
        goToIndex(currentIndex - 1);
      } else if (event.key === "Enter" && !(event.target instanceof HTMLButtonElement)) {
        event.preventDefault();
        if (isLastQuestion) setConfirmSubmitOpen(true);
        else goToIndex(currentIndex + 1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [confirmSubmitOpen, currentIndex, currentItem, goToIndex, handleSelectOption, helpOpen, isLastQuestion, loading, mobileNavOpen, started, submitted]);

  const handleReviewUnanswered = () => {
    const firstUnanswered = items.findIndex((item) => answers[item.id] === undefined);
    setConfirmSubmitOpen(false);
    if (firstUnanswered >= 0) goToIndex(firstUnanswered);
  };

  const reviewItems: SolutionReviewItem[] = useMemo(
    () =>
      items.map((item) => ({
        id: item.id,
        topic: item.topic,
        contextHeading: item.contextHeading,
        contextBody: item.contextBody,
        codeSnippet: item.codeSnippet,
        codeLanguage: item.codeLanguage,
        question: item.question,
        options: item.options,
        correctIndex: item.correctIndex,
        selectedIndex: answers[item.id],
        flagged: Boolean(flagged[item.id]),
        explanation: item.explanation,
        modelAnswer: item.modelAnswer,
      })),
    [answers, flagged, items]
  );

  const navigatorGrid = (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-3 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-[3px] border border-primary/40 bg-primary/15" />
          Answered ({answeredCount})
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-full border border-warning bg-warning/20" />
          Flagged ({flaggedCount})
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-[3px] border border-border bg-card" />
          Open ({unansweredCount})
        </span>
      </div>
      <div className="grid grid-cols-5 gap-2" aria-label="Question navigator">
        {items.map((item, idx) => {
          const isAnswered = answers[item.id] !== undefined;
          const isFlagged = Boolean(flagged[item.id]);
          const isCurrent = idx === currentIndex;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => goToIndex(idx)}
              aria-label={`Question ${idx + 1}${isAnswered ? ", answered" : ", unanswered"}${isFlagged ? ", flagged" : ""}`}
              className={cn(
                "relative flex h-11 w-full items-center justify-center border text-xs font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                isFlagged ? "rounded-full" : "rounded-[6px]",
                isCurrent
                  ? "border-primary bg-primary text-primary-foreground"
                  : isFlagged
                    ? "border-warning bg-warning/15 text-foreground"
                    : isAnswered
                      ? "border-primary/40 bg-primary/10 text-primary"
                      : "border-border bg-card text-muted-foreground hover:bg-accent"
              )}
            >
              {idx + 1}
            </button>
          );
        })}
      </div>
    </div>
  );

  if (!started || helpOpen) {
    return (
      <div className="mx-auto max-w-[720px] space-y-4">
        <Link
          href={backHref}
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          <ArrowLeft className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
          {backLabel}
        </Link>
        <InstructionScreen
          sectionId={sectionId as SectionId}
          title={section.title}
          summary={section.subtitle}
          durationLabel={`${section.itemCount} questions · ${section.durationMinutes} min`}
          steps={[
            {
              title: "Read each item",
              detail: "Check passages, email drafts, or code snippets before answering.",
            },
            {
              title: "Pick an option or flag",
              detail: "Tap an option or use keys 1–4 / A–D. Press F to flag for review.",
            },
            {
              title: "Submit when ready",
              detail: "Review unanswered and flagged counts before confirming submission.",
            },
          ]}
          controls={{
            mouse: "Click options and navigator numbers.",
            touch: "Tap full-width cards and open the question sheet.",
            keyboard: "1–4 or A–D select, F flags, Arrows move, Enter next.",
          }}
          scoringRules="No negative marking. Score = correct / total. Accuracy = correct / attempted. Unattempted items remain explicitly labeled."
          measuredMetrics={[
            "Score (correct / total)",
            "Accuracy (correct / attempted)",
            "Median pace per question",
            "Topic breakdown",
          ]}
          tips={[
            "Skip difficult items temporarily and flag them for a second pass.",
            "Eliminate clearly wrong options first to narrow choices.",
            "Answers auto-submit if the timer reaches 00:00.",
          ]}
          startLabel="Start section"
          onStart={() => setStarted(true)}
          allowSkip={!helpOpen}
          onClose={helpOpen ? () => setHelpOpen(false) : undefined}
        />
      </div>
    );
  }

  const attemptedCount = result ? result.correct + result.wrong : 0;
  const accuracyOnAttempted =
    result && attemptedCount > 0
      ? Math.round((result.correct / attemptedCount) * 1000) / 10
      : null;

  return (
    <div className="space-y-4">
      {/* Sticky assessment header */}
      <div className="sticky top-0 z-20 -mx-4 border-b bg-background/95 px-4 py-3 backdrop-blur md:-mx-6 md:px-6 lg:-mx-8 lg:px-8">
        <div className="mx-auto flex max-w-[1120px] items-center justify-between gap-2">
          <div className="min-w-0 text-left">
            <h1 className="truncate text-sm font-semibold sm:text-base">
              {section.title}
            </h1>
            <p className="text-xs text-muted-foreground tabular-nums">
              {!loading && !submitted && items.length > 0
                ? `Question ${currentIndex + 1} of ${items.length}${savedNotice ? " · Saved" : ""}`
                : sourceLabel}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {!loading && !submitted && items.length > 0 ? (
              <>
                <TimerBadge secondsLeft={secondsLeft} label="Time left" dangerThresholdSec={60} />
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setHelpOpen(true)}
                  aria-label="Instructions"
                  className="hidden h-9 w-9 sm:inline-flex"
                >
                  <HelpCircle className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                </Button>
              </>
            ) : null}
            <Link
              href={backHref}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Exit
            </Link>
          </div>
        </div>
        {!loading && !submitted && items.length > 0 ? (
          <div className="mx-auto mt-2.5 max-w-[1120px]">
            <Progress value={(answeredCount / items.length) * 100} />
          </div>
        ) : null}
      </div>

      {notice ? (
        <div className="flex items-start gap-2 rounded-[8px] border border-warning/30 bg-warning/10 px-3.5 py-2.5 text-xs text-foreground">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      ) : null}

      {loading ? (
        <Card>
          <CardHeader className="space-y-3">
            <p className="text-xs font-medium text-muted-foreground">
              Preparing your questions…
            </p>
            <Skeleton className="h-6 w-3/4" />
          </CardHeader>
          <CardContent className="space-y-2.5">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </CardContent>
        </Card>
      ) : error ? (
        <Card>
          <CardContent className="flex flex-col items-start gap-3 p-6">
            <AlertCircle className="h-6 w-6 text-destructive" aria-hidden="true" />
            <p className="text-sm font-medium">{error}</p>
            <Button onClick={() => void loadSet(true)} variant="outline">
              Try again
            </Button>
          </CardContent>
        </Card>
      ) : submitted && result ? (
        <div className="space-y-5">
          <Card>
            <CardHeader className="flex flex-col justify-between gap-3 border-b sm:flex-row sm:items-center">
              <div className="space-y-1 text-left">
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="text-xl tabular-nums">
                    Score: {result.score}% ({result.correct}/{result.total})
                  </CardTitle>
                  <Badge
                    variant={
                      result.readinessBand === "Exceeds Benchmark"
                        ? "success"
                        : result.readinessBand === "Meets Benchmark"
                          ? "default"
                          : result.readinessBand === "Developing"
                            ? "warning"
                            : "destructive"
                    }
                  >
                    {result.readinessBand}
                  </Badge>
                </div>
                <CardDescription className="tabular-nums">
                  Accuracy on attempted:{" "}
                  {accuracyOnAttempted !== null ? `${accuracyOnAttempted}%` : "N/A"} ·{" "}
                  {result.wrong} wrong · {result.unanswered} skipped ·{" "}
                  {result.elapsedSeconds}s total
                </CardDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="lg"
                  variant={showSolutions ? "secondary" : "default"}
                  onClick={() => setShowSolutions((prev) => !prev)}
                >
                  {showSolutions ? "Hide answers" : "Review answers"}
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  onClick={() => {
                    resetTimer(section.durationMinutes * 60);
                    void loadSet(true);
                  }}
                  className="gap-1.5"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  New set
                </Button>
              </div>
            </CardHeader>

            <CardContent className="space-y-5 pt-5">
              <TopicAccuracyChart data={result.perTopic} />
            </CardContent>
          </Card>

          {showSolutions ? <SolutionsDrawer items={reviewItems} /> : null}
        </div>
      ) : currentItem ? (
        <div className="pb-24 lg:pb-0">
          {/* Mobile quick navigator trigger */}
          <div className="mb-3 flex items-center justify-between gap-2 lg:hidden">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                if (window.innerWidth >= 768) setTabletNavExpanded((v) => !v);
                else setMobileNavOpen(true);
              }}
              className="min-h-[44px] gap-2 tabular-nums"
            >
              <Grid2x2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>
                Questions {currentIndex + 1}/{items.length}
              </span>
              <span className="hidden md:inline">
                {tabletNavExpanded ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </span>
            </Button>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                resetTimer(section.durationMinutes * 60);
                void loadSet(true);
              }}
              className="min-h-[44px] gap-1.5 text-xs text-muted-foreground"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              New set
            </Button>
          </div>

          {/* Tablet collapsible navigator */}
          {tabletNavExpanded ? (
            <div className="mb-4 hidden rounded-[8px] border bg-card p-4 md:block lg:hidden">
              {navigatorGrid}
            </div>
          ) : null}

          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
            {/* Main column */}
            <div className="min-w-0 space-y-4">
              {isPassageItem ? (
                <div className="flex rounded-[8px] border bg-muted/40 p-1 md:hidden" role="tablist">
                  {(["passage", "question"] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      role="tab"
                      aria-selected={mobilePane === tab}
                      onClick={() => setMobilePane(tab)}
                      className={cn(
                        "min-h-[40px] flex-1 rounded-[6px] text-xs font-medium capitalize transition-colors",
                        mobilePane === tab
                          ? "bg-card text-foreground shadow-sm"
                          : "text-muted-foreground"
                      )}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
              ) : null}

              <Card>
                <CardContent className="p-4 sm:p-6">
                  <div
                    className={cn(
                      "grid gap-5",
                      isPassageItem ? "md:grid-cols-2" : "grid-cols-1"
                    )}
                  >
                    {/* Passage / Email context */}
                    {currentItem.contextBody &&
                    (!isPassageItem || mobilePane === "passage" || typeof window === "undefined" || true) ? (
                      <div
                        className={cn(
                          isPassageItem && mobilePane === "question" ? "hidden md:block" : "block",
                          isPassageItem ? "max-h-[420px] overflow-y-auto md:border-r md:pr-5" : ""
                        )}
                      >
                        {isEmailScenario ? (
                          <div className="rounded-[8px] border bg-muted/25 p-4 text-left text-sm">
                            <div className="mb-2 flex items-center gap-2 border-b pb-2 text-xs font-medium text-muted-foreground">
                              <Mail className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                              <span>Workplace scenario</span>
                            </div>
                            <p className="whitespace-pre-wrap leading-relaxed text-foreground">
                              {currentItem.contextBody}
                            </p>
                          </div>
                        ) : (
                          <div className="space-y-2 text-left text-sm">
                            {currentItem.contextHeading ? (
                              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                {currentItem.contextHeading}
                              </p>
                            ) : null}
                            <p className="whitespace-pre-wrap leading-relaxed text-foreground">
                              {currentItem.contextBody}
                            </p>
                          </div>
                        )}
                      </div>
                    ) : null}

                    {/* Question & options */}
                    <div
                      className={cn(
                        "min-w-0 space-y-4 text-left",
                        isPassageItem && mobilePane === "passage" ? "hidden md:block" : "block"
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-medium text-muted-foreground">
                          {currentItem.topic} · Tier {difficulty}
                        </span>
                        <span className="hidden text-[11px] text-muted-foreground lg:inline">
                          1–4 / A–D select · F flag · Enter next
                        </span>
                      </div>

                      <h2 className="fluid-stem font-medium text-foreground">
                        {currentItem.question}
                      </h2>

                      {currentItem.codeSnippet ? (
                        <div className="max-h-[300px] overflow-auto">
                          <CodeBlock
                            code={currentItem.codeSnippet}
                            language={currentItem.codeLanguage}
                          />
                        </div>
                      ) : null}

                      <div className="space-y-2.5 pt-1">
                        {currentItem.options.map((opt, idx) => (
                          <OptionCard
                            key={`${currentItem.id}-${idx}`}
                            index={idx}
                            label={opt}
                            selected={answers[currentItem.id] === idx}
                            onSelect={handleSelectOption}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Desktop static action bar */}
              <div className="hidden items-center justify-between gap-3 rounded-[8px] border bg-card p-3 lg:flex">
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    disabled={currentIndex === 0}
                    onClick={() => goToIndex(currentIndex - 1)}
                  >
                    <ArrowLeft className="mr-1.5 h-4 w-4" aria-hidden="true" />
                    Previous
                  </Button>
                  <Button
                    variant={flagged[currentItem.id] ? "secondary" : "ghost"}
                    onClick={() =>
                      setFlagged((prev) => ({
                        ...prev,
                        [currentItem.id]: !prev[currentItem.id],
                      }))
                    }
                    className="gap-1.5"
                  >
                    <Flag
                      className={cn(
                        "h-4 w-4",
                        flagged[currentItem.id] && "fill-warning text-warning"
                      )}
                      aria-hidden="true"
                    />
                    {flagged[currentItem.id] ? "Flagged" : "Flag"}
                  </Button>
                </div>

                {isLastQuestion ? (
                  <Button size="lg" onClick={() => setConfirmSubmitOpen(true)}>
                    Review and submit
                  </Button>
                ) : (
                  <Button size="lg" onClick={() => goToIndex(currentIndex + 1)}>
                    Next
                    <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden="true" />
                  </Button>
                )}
              </div>
            </div>

            {/* Desktop right 280px sticky navigator panel */}
            <aside className="hidden lg:block">
              <div className="sticky top-[116px] space-y-4 rounded-[8px] border bg-card p-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Navigator
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      resetTimer(section.durationMinutes * 60);
                      void loadSet(true);
                    }}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    New set
                  </button>
                </div>
                {navigatorGrid}
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => setConfirmSubmitOpen(true)}
                >
                  Submit section
                </Button>
              </div>
            </aside>
          </div>

          {/* Mobile / tablet sticky bottom action bar above safe area */}
          <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-card px-4 py-3 pb-safe lg:hidden">
            <div className="flex items-center justify-between gap-2">
              <Button
                variant="outline"
                size="lg"
                disabled={currentIndex === 0}
                onClick={() => goToIndex(currentIndex - 1)}
                className="px-3"
                aria-label="Previous question"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button
                variant={flagged[currentItem.id] ? "secondary" : "outline"}
                size="lg"
                onClick={() =>
                  setFlagged((prev) => ({
                    ...prev,
                    [currentItem.id]: !prev[currentItem.id],
                  }))
                }
                aria-label={flagged[currentItem.id] ? "Unflag question" : "Flag question"}
                className="px-3"
              >
                <Flag
                  className={cn(
                    "h-4 w-4",
                    flagged[currentItem.id] && "fill-warning text-warning"
                  )}
                  aria-hidden="true"
                />
              </Button>
              {isLastQuestion ? (
                <Button
                  size="lg"
                  className="flex-1"
                  onClick={() => setConfirmSubmitOpen(true)}
                >
                  Review &amp; submit
                </Button>
              ) : (
                <Button
                  size="lg"
                  className="flex-1"
                  onClick={() => goToIndex(currentIndex + 1)}
                >
                  Next
                  <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden="true" />
                </Button>
              )}
            </div>
          </div>
        </div>
      ) : null}

      <BottomSheet
        open={mobileNavOpen}
        title="Questions"
        subtitle={`${answeredCount} answered · ${unansweredCount} open · ${flaggedCount} flagged`}
        onClose={() => setMobileNavOpen(false)}
      >
        <div className="space-y-4">
          {navigatorGrid}
          <Button
            size="lg"
            className="w-full"
            onClick={() => {
              setMobileNavOpen(false);
              setConfirmSubmitOpen(true);
            }}
          >
            Review and submit
          </Button>
        </div>
      </BottomSheet>

      <ConfirmDialog
        open={confirmSubmitOpen}
        title="Submit section?"
        description="Your answers will be scored and solutions will unlock."
        confirmLabel="Confirm submit"
        cancelLabel={unansweredCount > 0 ? "Review unanswered" : "Keep reviewing"}
        details={
          <div className="grid grid-cols-3 gap-2 rounded-[8px] border bg-muted/30 p-3 text-xs tabular-nums">
            <div>
              <p className="text-muted-foreground">Answered</p>
              <p className="text-base font-semibold text-foreground">{answeredCount}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Unanswered</p>
              <p className="text-base font-semibold text-warning">{unansweredCount}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Flagged</p>
              <p className="text-base font-semibold text-foreground">{flaggedCount}</p>
            </div>
          </div>
        }
        onConfirm={handleSubmit}
        onCancel={
          unansweredCount > 0 ? handleReviewUnanswered : () => setConfirmSubmitOpen(false)
        }
      />
    </div>
  );
}
