"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, Download, Flame, Trash2 } from "lucide-react";
import {
  computeAccuracyVsScore,
  computeCognitiveSummary,
  computeMedian,
  computeSpeedAccuracyMatrix,
  computeTopicAnalytics,
  computeWeakTopicsRanked,
} from "@/lib/analytics";
import { clearAllCachedSets } from "@/lib/cache";
import { SECTIONS, type SectionId } from "@/lib/constants";
import { formatDateShort, formatDuration } from "@/lib/utils";
import { useMounted } from "@/hooks/use-mounted";
import { useStreak } from "@/hooks/use-streak";
import { useProgressStore } from "@/store/progress-store";
import { cn } from "@/lib/utils";
import { ConfirmDialog } from "@/components/assessment/confirm-dialog";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

const CognitiveSkillGraph = dynamic(
  () => import("@/features/cognitive/skill-graph").then((m) => m.CognitiveSkillGraph),
  { ssr: false, loading: () => <Skeleton className="h-72 w-full" /> }
);

const CodingAnalyticsPanel = dynamic(
  () => import("@/features/coding/coding-analytics-panel").then((m) => m.CodingAnalyticsPanel),
  { ssr: false, loading: () => <Skeleton className="h-48 w-full" /> }
);

export default function HistoryPage() {
  const mounted = useMounted();
  const history = useProgressStore((s) => s.history);
  const rawEvents = useProgressStore((s) => s.rawEvents);
  const { currentStreak } = useStreak();
  const exportSnapshot = useProgressStore((s) => s.exportSnapshot);
  const resetAll = useProgressStore((s) => s.resetAll);

  const [historyTab, setHistoryTab] = useState<"overview" | "coding" | "log">("overview");
  const [filterSection, setFilterSection] = useState<string>("all");
  const [notice, setNotice] = useState<string | null>(null);
  const [resetDialogOpen, setResetDialogOpen] = useState(false);

  const filtered = useMemo(() => {
    if (!mounted) return [];
    if (filterSection === "all") return history;
    return history.filter((item) => item.sectionId === filterSection);
  }, [filterSection, history, mounted]);

  const split = useMemo(
    () => (mounted ? computeAccuracyVsScore(rawEvents) : null),
    [mounted, rawEvents]
  );

  const medianTimeSec = useMemo(() => {
    if (!mounted) return null;
    const med = computeMedian(
      rawEvents.filter((e) => !e.skipped && e.timeMs > 0).map((e) => e.timeMs)
    );
    return med !== null ? Math.round(med / 100) / 10 : null;
  }, [mounted, rawEvents]);

  const matrix = useMemo(
    () => (mounted ? computeSpeedAccuracyMatrix(rawEvents) : null),
    [mounted, rawEvents]
  );

  const topicStats = useMemo(
    () => (mounted ? computeTopicAnalytics(rawEvents) : []),
    [mounted, rawEvents]
  );

  const weakTopics = useMemo(
    () => (mounted ? computeWeakTopicsRanked(rawEvents, 4) : []),
    [mounted, rawEvents]
  );

  const cognitiveSummary = useMemo(() => {
    if (!mounted) return null;
    const cogAttempts = history.filter(
      (h) => h.sectionId === "cognitive-motion" || h.sectionId === "cognitive-bubble"
    );
    return computeCognitiveSummary(cogAttempts);
  }, [history, mounted]);

  const handleExport = () => {
    const json = exportSnapshot();
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `capgemini-exceller-history-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleClearCache = async () => {
    await clearAllCachedSets();
    setNotice("Cached question sets cleared.");
  };

  const confirmResetAll = () => {
    resetAll();
    setResetDialogOpen(false);
    setNotice("All local assessment progress has been reset.");
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-2 border-b pb-3 sm:flex-row sm:items-end">
        <div className="text-left">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">
            Analytics and audit log
          </p>
          <h1 className="mt-0.5 text-2xl font-semibold tracking-tight">
            Results and history
          </h1>
          <p className="text-xs text-muted-foreground">
            Metrics computed directly from raw question events and cognitive attempts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-[6px] border bg-secondary/60 px-3 py-1.5 text-xs font-medium tabular-nums">
            <Flame className="h-3.5 w-3.5 text-warning" aria-hidden="true" />
            <span>{mounted ? currentStreak : 0} day streak</span>
          </div>
          <Button variant="outline" size="sm" onClick={handleExport} className="gap-1.5">
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export JSON
          </Button>
          <Button variant="outline" size="sm" onClick={() => void handleClearCache()}>
            Clear cache
          </Button>
          <Button
            variant="destructive"
            size="sm"
            onClick={() => setResetDialogOpen(true)}
            className="gap-1.5"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Reset all
          </Button>
        </div>
      </div>

      {notice ? (
        <div className="rounded-[8px] border border-primary/30 bg-primary/5 px-3.5 py-2.5 text-xs text-foreground">
          {notice}
        </div>
      ) : null}

      <div
        role="tablist"
        aria-label="History sections"
        className="inline-flex rounded-[8px] border bg-muted/40 p-1 text-xs"
      >
        {(
          [
            ["overview", "Overview & Cognitive"],
            ["coding", "Coding Analytics"],
            ["log", "Attempt Log"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={historyTab === key}
            onClick={() => setHistoryTab(key)}
            className={cn(
              "min-h-[34px] rounded-[6px] px-3 font-medium transition-colors",
              historyTab === key
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Pure raw-event analytics summary */}
      {historyTab === "overview" && split && split.total > 0 ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatTile
              label="Accuracy (correct / attempted)"
              value={split.accuracyPct !== null ? `${split.accuracyPct}%` : "—"}
              detail={`${split.correct} of ${split.attempted} attempted`}
            />
            <StatTile
              label="Overall score (correct / total)"
              value={`${split.scorePct}%`}
              detail={`${split.unattempted} unattempted / skipped`}
            />
            <StatTile
              label="Median time per question"
              value={medianTimeSec !== null ? `${medianTimeSec}s` : "—"}
              detail="Resistant to pause outliers"
            />
            <StatTile
              label="Cognitive personal best"
              value={
                cognitiveSummary?.personalBest !== null &&
                cognitiveSummary?.personalBest !== undefined
                  ? `${cognitiveSummary.personalBest}/100`
                  : "—"
              }
              detail={
                cognitiveSummary
                  ? `Best streak: ${cognitiveSummary.bestStreak} · Trimmed avg RT: ${cognitiveSummary.avgReactionMs ?? "—"} ms`
                  : "No cognitive attempts"
              }
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            {matrix ? (
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm">Speed vs accuracy</CardTitle>
                  <CardDescription>
                    Split at median question time ({(matrix.thresholdMs / 1000).toFixed(1)}s)
                  </CardDescription>
                </CardHeader>
                <CardContent className="grid grid-cols-2 gap-2.5 text-xs tabular-nums">
                  <div className="rounded-[8px] border border-success/30 bg-success/5 p-3">
                    <p className="text-muted-foreground">Fast and correct</p>
                    <p className="mt-1 text-xl font-semibold">{matrix.fastCorrect}</p>
                  </div>
                  <div className="rounded-[8px] border border-warning/30 bg-warning/5 p-3">
                    <p className="text-muted-foreground">Fast and wrong</p>
                    <p className="mt-1 text-xl font-semibold">{matrix.fastWrong}</p>
                  </div>
                  <div className="rounded-[8px] border bg-muted/25 p-3">
                    <p className="text-muted-foreground">Slow and correct</p>
                    <p className="mt-1 text-xl font-semibold">{matrix.slowCorrect}</p>
                  </div>
                  <div className="rounded-[8px] border border-destructive/30 bg-destructive/5 p-3">
                    <p className="text-muted-foreground">Slow and wrong</p>
                    <p className="mt-1 text-xl font-semibold">{matrix.slowWrong}</p>
                  </div>
                </CardContent>
              </Card>
            ) : null}

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Weak topics (ranked)</CardTitle>
                <CardDescription>
                  Topics with fewer than 5 attempts show not enough data.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {weakTopics.length > 0 ? (
                  weakTopics.map((wt) => (
                    <div
                      key={wt.topic}
                      className="flex items-center justify-between gap-2 rounded-[8px] border bg-muted/20 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-foreground">{wt.topic}</p>
                        <p className="tabular-nums text-muted-foreground">
                          {wt.accuracyPct}% ({wt.correct}/{wt.attempted})
                        </p>
                      </div>
                      <Link
                        href={wt.suggestedHref}
                        className={buttonVariants({ variant: "outline", size: "sm" })}
                      >
                        Practice next
                        <ArrowRight className="ml-1 h-3 w-3" aria-hidden="true" />
                      </Link>
                    </div>
                  ))
                ) : (
                  <p className="py-4 text-muted-foreground">
                    Not enough topic data yet. Attempt at least 5 items in a topic to rank weak areas.
                  </p>
                )}

                {topicStats.some((t) => t.insufficientData) ? (
                  <p className="pt-1 text-[11px] text-muted-foreground">
                    {topicStats.filter((t) => t.insufficientData).length} topic(s) hidden below the 5-attempt threshold.
                  </p>
                ) : null}
              </CardContent>
            </Card>
          </div>
        </div>
      ) : null}

      {historyTab === "overview" ? <CognitiveSkillGraph /> : null}

      {historyTab === "coding" ? <CodingAnalyticsPanel showPracticeLink={false} /> : null}

      {historyTab === "log" ? (
      <Card>
        <CardHeader className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <CardTitle>Attempt log</CardTitle>
            <CardDescription>
              {mounted ? history.length : 0} sessions stored locally in this browser.
            </CardDescription>
          </div>
          <select
            aria-label="Filter by assessment section"
            value={filterSection}
            onChange={(e) => setFilterSection(e.target.value)}
            className="h-10 rounded-[8px] border bg-background px-3 text-xs"
          >
            <option value="all">All sections</option>
            {(Object.keys(SECTIONS) as SectionId[]).map((id) => (
              <option key={id} value={id}>
                {SECTIONS[id].title}
              </option>
            ))}
          </select>
        </CardHeader>

        <CardContent>
          {filtered.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              No attempts recorded yet for this filter.
            </p>
          ) : (
            <>
              {/* Mobile stacked cards (< md) */}
              <div className="space-y-3 md:hidden">
                {filtered.map((att) => (
                  <div
                    key={att.id}
                    className="space-y-2 rounded-[8px] border bg-background p-3.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 text-left">
                        <p className="truncate text-sm font-semibold text-foreground">
                          {SECTIONS[att.sectionId]?.title ?? att.sectionId}
                        </p>
                        <p className="text-muted-foreground tabular-nums">
                          {formatDateShort(att.timestamp)} · {formatDuration(att.durationSeconds)}
                        </p>
                      </div>
                      <Badge
                        variant={
                          att.readinessBand === "Exceeds Benchmark"
                            ? "success"
                            : att.readinessBand === "Meets Benchmark"
                              ? "default"
                              : att.readinessBand === "Developing"
                                ? "warning"
                                : "destructive"
                        }
                      >
                        {att.readinessBand}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between border-t pt-2 tabular-nums">
                      <span>
                        Score: <strong className="text-foreground">{att.score}%</strong>
                      </span>
                      <span className="text-muted-foreground">
                        Accuracy: {typeof att.accuracyPct === "number" ? `${att.accuracyPct}%` : "—"}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop / tablet table (>= md) */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b text-[11px] uppercase tracking-wide text-muted-foreground">
                      <th className="py-2.5 pr-4 font-medium">Date</th>
                      <th className="py-2.5 pr-4 font-medium">Section</th>
                      <th className="py-2.5 pr-4 font-medium">Score</th>
                      <th className="py-2.5 pr-4 font-medium">Accuracy</th>
                      <th className="py-2.5 pr-4 font-medium">Band</th>
                      <th className="py-2.5 pr-4 font-medium">Duration</th>
                      <th className="py-2.5 font-medium">Seed / Audit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {filtered.map((att) => (
                      <tr key={att.id} className="hover:bg-muted/30">
                        <td className="py-3 pr-4 whitespace-nowrap text-muted-foreground tabular-nums">
                          {formatDateShort(att.timestamp)}
                        </td>
                        <td className="py-3 pr-4 font-medium">
                          {SECTIONS[att.sectionId]?.title ?? att.sectionId}
                        </td>
                        <td className="py-3 pr-4 font-semibold tabular-nums">
                          {att.score}%
                        </td>
                        <td className="py-3 pr-4 tabular-nums text-muted-foreground">
                          {typeof att.accuracyPct === "number" ? `${att.accuracyPct}%` : "—"}
                        </td>
                        <td className="py-3 pr-4">
                          <Badge
                            variant={
                              att.readinessBand === "Exceeds Benchmark"
                                ? "success"
                                : att.readinessBand === "Meets Benchmark"
                                  ? "default"
                                  : att.readinessBand === "Developing"
                                    ? "warning"
                                    : "destructive"
                            }
                          >
                            {att.readinessBand}
                          </Badge>
                        </td>
                        <td className="py-3 pr-4 tabular-nums text-muted-foreground">
                          {formatDuration(att.durationSeconds)}
                        </td>
                        <td className="py-3 font-mono text-[11px] text-muted-foreground tabular-nums">
                          {att.seed ? `#${att.seed}` : "—"}
                          {typeof att.metadata?.blurCount === "number"
                            ? ` · blurs:${att.metadata.blurCount}`
                            : ""}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </CardContent>
      </Card>
      ) : null}

      <ConfirmDialog
        open={resetDialogOpen}
        title="Reset all progress?"
        description="This deletes all local attempts, raw analytics events, streaks, and adaptive cognitive ratings. Export JSON first if you want a backup."
        confirmLabel="Delete all progress"
        variant="destructive"
        onConfirm={confirmResetAll}
        onCancel={() => setResetDialogOpen(false)}
      />
    </div>
  );
}

function StatTile({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <div className="rounded-[8px] border bg-card p-4 text-left">
      <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">
        {value}
      </p>
      <p className="mt-1 text-xs text-muted-foreground tabular-nums">{detail}</p>
    </div>
  );
}
