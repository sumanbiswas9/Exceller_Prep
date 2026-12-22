"use client";

import Link from "next/link";
import { useMemo } from "react";
import { ArrowRight, Minus, TrendingDown, TrendingUp } from "lucide-react";
import {
  computeAverageRunsPerSolved,
  computeAverageSeconds,
  computeBugFamilyStats,
  computeCodingCategoryStats,
  computeCodingImprovement,
  computeCodingModeStats,
  computeCompileErrorRatePct,
  computeFirstSubmissionPassRate,
  computeMedianSeconds,
  computeTokensPerSolved,
  computeUniqueSolvedCount,
  computeVerdictCounts,
} from "@/lib/coding/analytics";
import { formatDateShort } from "@/lib/utils";
import { useMounted } from "@/hooks/use-mounted";
import { useProgressStore } from "@/store/progress-store";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

const MODE_LABEL: Record<string, string> = {
  "problem-solving": "Problem Solving",
  debugging: "Debugging",
  "ai-assisted": "AI-Assisted",
};

function formatSec(sec: number | null): string {
  if (sec === null) return "—";
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return s > 0 ? `${m}m ${s}s` : `${m}m`;
}

function DeltaBadge({
  value,
  unit,
  invertGood = false,
}: {
  value: number | null;
  unit: string;
  invertGood?: boolean;
}) {
  if (value === null) return <span className="text-muted-foreground">Not enough data</span>;
  const isNeutral = value === 0;
  const isGood = invertGood ? value < 0 : value > 0;
  const Icon = isNeutral ? Minus : isGood ? TrendingUp : TrendingDown;
  const prefix = value > 0 ? "+" : "";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums",
        isNeutral
          ? "bg-muted text-muted-foreground"
          : isGood
            ? "bg-success/15 text-success"
            : "bg-destructive/15 text-destructive"
      )}
    >
      <Icon className="h-3 w-3" aria-hidden="true" />
      {prefix}
      {value}
      {unit}
    </span>
  );
}

export function CodingAnalyticsPanel({ showPracticeLink = true }: { showPracticeLink?: boolean }) {
  const mounted = useMounted();
  const codingEvents = useProgressStore((s) => s.codingEvents);

  const summary = useMemo(() => {
    if (!mounted || codingEvents.length === 0) return null;
    const uniqueSolved = computeUniqueSolvedCount(codingEvents);
    const totalAccepted = codingEvents.filter((e) => e.finalVerdict === "Accepted").length;
    const avgFirstRunSec = computeAverageSeconds(
      codingEvents.map((e) => e.timeToFirstRunSec)
    );
    const avgAcceptedSec = computeAverageSeconds(
      codingEvents.map((e) => e.timeToAcceptedSec)
    );
    const medianAcceptedSec = computeMedianSeconds(
      codingEvents.map((e) => e.timeToAcceptedSec)
    );
    const avgRunsPerSolved = computeAverageRunsPerSolved(codingEvents);
    const compileErrorRatePct = computeCompileErrorRatePct(codingEvents);
    const firstPassRate = computeFirstSubmissionPassRate(codingEvents);
    const tokensPerSolved = computeTokensPerSolved(codingEvents);
    const improvement = computeCodingImprovement(codingEvents);
    const modeStats = computeCodingModeStats(codingEvents);
    const categoryStats = computeCodingCategoryStats(codingEvents, 5);
    const bugStats = computeBugFamilyStats(codingEvents, 5);
    const verdicts = computeVerdictCounts(codingEvents);

    const weakCategories = categoryStats
      .filter((c) => !c.insufficientData && c.accuracyPct !== null && c.accuracyPct < 75)
      .sort((a, b) => (a.accuracyPct ?? 0) - (b.accuracyPct ?? 0));

    const aiEvents = codingEvents.filter((e) => e.aiCriteriaScores);
    const aiAvg =
      aiEvents.length > 0
        ? {
            aiLiteracy:
              Math.round(
                (aiEvents.reduce((s, e) => s + (e.aiCriteriaScores?.aiLiteracy ?? 0), 0) /
                  aiEvents.length) *
                  10
              ) / 10,
            promptQuality:
              Math.round(
                (aiEvents.reduce((s, e) => s + (e.aiCriteriaScores?.promptQuality ?? 0), 0) /
                  aiEvents.length) *
                  10
              ) / 10,
            problemSolving:
              Math.round(
                (aiEvents.reduce((s, e) => s + (e.aiCriteriaScores?.problemSolving ?? 0), 0) /
                  aiEvents.length) *
                  10
              ) / 10,
            reviewAndAdapt:
              Math.round(
                (aiEvents.reduce((s, e) => s + (e.aiCriteriaScores?.reviewAndAdapt ?? 0), 0) /
                  aiEvents.length) *
                  10
              ) / 10,
          }
        : null;

    return {
      uniqueSolved,
      totalAccepted,
      avgFirstRunSec,
      avgAcceptedSec,
      medianAcceptedSec,
      avgRunsPerSolved,
      compileErrorRatePct,
      firstPassRate,
      tokensPerSolved,
      improvement,
      modeStats,
      categoryStats,
      bugStats,
      weakCategories,
      verdicts,
      aiAvg,
    };
  }, [codingEvents, mounted]);

  if (!mounted || codingEvents.length === 0 || !summary) {
    return (
      <Card>
        <CardHeader className="text-left">
          <CardTitle className="text-base">Coding analytics &amp; improvement</CardTitle>
          <CardDescription className="text-xs">
            No coding attempts recorded yet. Finish a Problem Solving, Debugging, or AI-Assisted round to track questions solved, average run time, accuracy, and improvement trends.
          </CardDescription>
        </CardHeader>
        {showPracticeLink ? (
          <CardContent>
            <Link href="/coding/problem-solving" className={buttonVariants({ variant: "outline", size: "sm" })}>
              Start first coding round
              <ArrowRight className="ml-1.5 h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </CardContent>
        ) : null}
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-left">
          <h2 className="text-base font-semibold tracking-tight text-foreground">
            Coding analytics &amp; improvement
          </h2>
          <p className="text-xs text-muted-foreground">
            Computed directly from {codingEvents.length} raw attempt(s) across all 3 rounds.
          </p>
        </div>
        {showPracticeLink ? (
          <Link href="/history" className={buttonVariants({ variant: "outline", size: "sm" })}>
            Full history
          </Link>
        ) : null}
      </div>

      {/* Primary KPI row */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-[8px] border bg-card p-4 text-left">
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Questions solved
          </p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{summary.uniqueSolved}</p>
          <p className="mt-1 text-xs tabular-nums text-muted-foreground">
            {summary.totalAccepted} accepted / {codingEvents.length} attempts
          </p>
        </div>

        <div className="rounded-[8px] border bg-card p-4 text-left">
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Avg time to 1st run
          </p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">
            {formatSec(summary.avgFirstRunSec)}
          </p>
          <p className="mt-1 text-xs tabular-nums text-muted-foreground">
            Avg runs / solve: {summary.avgRunsPerSolved ?? "—"}
          </p>
        </div>

        <div className="rounded-[8px] border bg-card p-4 text-left">
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Avg time to solve
          </p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">
            {formatSec(summary.avgAcceptedSec)}
          </p>
          <p className="mt-1 text-xs tabular-nums text-muted-foreground">
            Median: {formatSec(summary.medianAcceptedSec)}
          </p>
        </div>

        <div className="rounded-[8px] border bg-card p-4 text-left">
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            1st-submit pass rate
          </p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">
            {summary.firstPassRate !== null ? `${summary.firstPassRate}%` : "—"}
          </p>
          <p className="mt-1 text-xs tabular-nums text-muted-foreground">
            Compile err: {summary.compileErrorRatePct !== null ? `${summary.compileErrorRatePct}%` : "—"}
          </p>
        </div>
      </div>

      {/* Improvement factor card + recent score trend */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3 text-left">
            <CardTitle className="text-sm">Improvement factor</CardTitle>
            <CardDescription className="text-xs">
              Compares your earlier attempts against your most recent half.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            {!summary.improvement.hasEnoughData ? (
              <p className="text-muted-foreground">
                Complete at least 2 coding attempts to measure score, speed, and acceptance improvements.
              </p>
            ) : (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 rounded-[6px] border bg-muted/20 px-3 py-2">
                  <div>
                    <p className="font-medium text-foreground">Score trend</p>
                    <p className="tabular-nums text-[11px] text-muted-foreground">
                      {summary.improvement.earlierAvgScorePct}% → {summary.improvement.recentAvgScorePct}%
                    </p>
                  </div>
                  <DeltaBadge value={summary.improvement.scoreDeltaPct} unit="%" />
                </div>

                <div className="flex items-center justify-between gap-2 rounded-[6px] border bg-muted/20 px-3 py-2">
                  <div>
                    <p className="font-medium text-foreground">Time to 1st run</p>
                    <p className="tabular-nums text-[11px] text-muted-foreground">
                      {formatSec(summary.improvement.earlierAvgFirstRunSec)} →{" "}
                      {formatSec(summary.improvement.recentAvgFirstRunSec)}
                    </p>
                  </div>
                  <DeltaBadge
                    value={summary.improvement.firstRunSpeedDeltaSec}
                    unit="s"
                    invertGood
                  />
                </div>

                <div className="flex items-center justify-between gap-2 rounded-[6px] border bg-muted/20 px-3 py-2">
                  <div>
                    <p className="font-medium text-foreground">Acceptance rate</p>
                    <p className="tabular-nums text-[11px] text-muted-foreground">
                      {summary.improvement.earlierAcceptRatePct}% →{" "}
                      {summary.improvement.recentAcceptRatePct}%
                    </p>
                  </div>
                  <DeltaBadge value={summary.improvement.acceptRateDeltaPct} unit="%" />
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3 text-left">
            <CardTitle className="text-sm">Last 10 attempts score trend</CardTitle>
            <CardDescription className="text-xs">
              Per-attempt weighted score (%) from oldest to newest.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div
              className="flex h-28 items-end gap-1.5 border-b pb-1"
              role="img"
              aria-label="Bar chart of last 10 coding attempt scores"
            >
              {summary.improvement.recentScoreSeries.map((pt, idx) => (
                <div
                  key={pt.id}
                  title={`#${idx + 1} ${pt.title}: ${pt.scorePct}% (${pt.verdict})`}
                  className="flex flex-1 flex-col items-center justify-end gap-1"
                >
                  <span className="text-[10px] tabular-nums text-muted-foreground">
                    {Math.round(pt.scorePct)}
                  </span>
                  <div
                    style={{ height: `${Math.max(4, Math.round(pt.scorePct * 0.85))}%` }}
                    className={cn(
                      "w-full min-w-[12px] max-w-[36px] rounded-t-[4px] transition-all",
                      pt.verdict === "Accepted"
                        ? "bg-success"
                        : pt.verdict === "Partial"
                          ? "bg-warning"
                          : "bg-destructive/75"
                    )}
                  />
                </div>
              ))}
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
              <span>Older</span>
              <span className="tabular-nums">
                AI tokens / solve: {summary.tokensPerSolved ?? "—"}
              </span>
              <span>Latest</span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Per-mode breakdown */}
      {summary.modeStats.length > 0 ? (
        <div className="grid gap-3 md:grid-cols-3">
          {summary.modeStats.map((m) => (
            <div key={m.mode} className="rounded-[8px] border bg-card p-3.5 text-left text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-foreground">
                  {MODE_LABEL[m.mode] ?? m.mode}
                </span>
                <Badge variant="outline" className="tabular-nums">
                  {m.accepted}/{m.attempts} solved
                </Badge>
              </div>
              <div className="mt-2 flex items-center justify-between tabular-nums text-muted-foreground">
                <span>Avg score: {m.avgScorePct}%</span>
                <span>1st run: {formatSec(m.avgFirstRunSec)}</span>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3 text-left">
            <CardTitle className="text-sm">Accuracy by category</CardTitle>
            <CardDescription className="text-xs">
              Shows &ldquo;not enough data&rdquo; below 5 attempts.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {summary.categoryStats.map((cat) => (
              <div key={cat.category} className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium">{cat.category}</span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">
                    {cat.insufficientData
                      ? `Not enough data (${cat.attempts}/5)`
                      : `${cat.accuracyPct}% (${cat.accepted}/${cat.attempts})`}
                  </span>
                </div>
                {!cat.insufficientData && cat.accuracyPct !== null ? (
                  <Progress value={cat.accuracyPct} />
                ) : null}
              </div>
            ))}

            {summary.weakCategories.length > 0 ? (
              <div className="space-y-1.5 border-t pt-3">
                <p className="font-medium text-foreground">Suggested next</p>
                {summary.weakCategories.slice(0, 2).map((wk) => (
                  <div
                    key={wk.category}
                    className="flex items-center justify-between rounded-[6px] border bg-muted/20 px-2.5 py-2"
                  >
                    <span>
                      {wk.category} ({wk.accuracyPct}%)
                    </span>
                    <Link
                      href="/coding/problem-solving"
                      className="font-medium text-primary hover:underline"
                    >
                      Practice this next
                    </Link>
                  </div>
                ))}
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3 text-left">
            <CardTitle className="text-sm">Bug families &amp; verdict counts</CardTitle>
            <CardDescription className="text-xs">
              Debugging accuracy per family (&lt;5 attempts marked) and execution verdicts.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div className="space-y-2">
              {summary.bugStats.length === 0 ? (
                <p className="text-muted-foreground">No debugging bug-family events yet.</p>
              ) : (
                summary.bugStats.map((bf) => (
                  <div key={bf.family} className="flex items-center justify-between gap-2">
                    <span className="font-medium capitalize">{bf.family}</span>
                    <span className="tabular-nums text-muted-foreground">
                      {bf.insufficientData
                        ? `Not enough data (${bf.attempts}/5)`
                        : `${bf.accuracyPct}% (${bf.accepted}/${bf.attempts})`}
                    </span>
                  </div>
                ))
              )}
            </div>

            <div className="border-t pt-3">
              <p className="mb-2 font-medium text-foreground">Verdict distribution</p>
              {Object.keys(summary.verdicts).length === 0 ? (
                <p className="text-muted-foreground">No verdict events logged.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(summary.verdicts)
                    .sort((a, b) => b[1] - a[1])
                    .map(([verdict, count]) => (
                      <Badge key={verdict} variant="outline" className="tabular-nums">
                        {verdict}: {count}
                      </Badge>
                    ))}
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {summary.aiAvg ? (
        <Card>
          <CardHeader className="pb-3 text-left">
            <CardTitle className="text-sm">AI-Assisted 4-criteria average (0–10)</CardTitle>
            <CardDescription className="text-xs">
              Averaged across scored Round 4 attempts.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: "AI Literacy", val: summary.aiAvg.aiLiteracy },
              { label: "Prompt Quality", val: summary.aiAvg.promptQuality },
              { label: "Problem-Solving", val: summary.aiAvg.problemSolving },
              { label: "Review & Adapt", val: summary.aiAvg.reviewAndAdapt },
            ].map((row) => (
              <div key={row.label} className="space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-medium">{row.label}</span>
                  <span className="tabular-nums text-muted-foreground">{row.val}/10</span>
                </div>
                <Progress value={row.val * 10} />
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader className="pb-3 text-left">
          <CardTitle className="text-sm">Recent coding attempts</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2.5 md:hidden">
            {codingEvents.slice(0, 12).map((ev) => (
              <div key={ev.id} className="space-y-1.5 rounded-[8px] border bg-background p-3 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{ev.title}</p>
                    <p className="tabular-nums text-muted-foreground">
                      {MODE_LABEL[ev.mode] ?? ev.mode} · {formatDateShort(ev.timestamp)}
                    </p>
                  </div>
                  <Badge
                    variant={
                      ev.finalVerdict === "Accepted"
                        ? "success"
                        : ev.finalVerdict === "Partial"
                          ? "warning"
                          : "destructive"
                    }
                  >
                    {ev.finalVerdict}
                  </Badge>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2 tabular-nums text-muted-foreground">
                  <span>Score: {ev.scorePct}%</span>
                  <span>1st run: {formatSec(ev.timeToFirstRunSec)}</span>
                  <span>Runs: {ev.runs}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b text-[11px] uppercase tracking-wide text-muted-foreground">
                  <th className="py-2 pr-4 font-medium">Date</th>
                  <th className="py-2 pr-4 font-medium">Problem</th>
                  <th className="py-2 pr-4 font-medium">Mode</th>
                  <th className="py-2 pr-4 font-medium">Verdict</th>
                  <th className="py-2 pr-4 font-medium">1st run</th>
                  <th className="py-2 pr-4 font-medium">Tests</th>
                  <th className="py-2 pr-4 font-medium">Score</th>
                  <th className="py-2 font-medium">Audit</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {codingEvents.slice(0, 12).map((ev) => (
                  <tr key={ev.id} className="hover:bg-muted/25">
                    <td className="py-2.5 pr-4 whitespace-nowrap tabular-nums text-muted-foreground">
                      {formatDateShort(ev.timestamp)}
                    </td>
                    <td className="py-2.5 pr-4 font-medium">{ev.title}</td>
                    <td className="py-2.5 pr-4 text-muted-foreground">
                      {MODE_LABEL[ev.mode] ?? ev.mode}
                    </td>
                    <td className="py-2.5 pr-4">
                      <Badge
                        variant={
                          ev.finalVerdict === "Accepted"
                            ? "success"
                            : ev.finalVerdict === "Partial"
                              ? "warning"
                              : "destructive"
                        }
                      >
                        {ev.finalVerdict}
                      </Badge>
                    </td>
                    <td className="py-2.5 pr-4 tabular-nums text-muted-foreground">
                      {formatSec(ev.timeToFirstRunSec)}
                    </td>
                    <td className="py-2.5 pr-4 tabular-nums text-muted-foreground">
                      {ev.publicPassed + ev.hiddenPassed}/{ev.publicTotal + ev.hiddenTotal}
                    </td>
                    <td className="py-2.5 pr-4 font-semibold tabular-nums">{ev.scorePct}%</td>
                    <td className="py-2.5 tabular-nums text-muted-foreground">
                      {ev.tokensUsed !== undefined ? `${ev.tokensUsed} tok · ` : ""}
                      {ev.runs} runs · {ev.integrityEvents.length} events
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
