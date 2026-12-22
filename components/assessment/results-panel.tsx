"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertTriangle, RotateCcw, ShieldCheck } from "lucide-react";
import type { CognitiveSessionReport } from "@/lib/scoring";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface CognitiveResultsPanelProps {
  title: string;
  seed: number;
  report: CognitiveSessionReport;
  previousBestScore: number | null;
  blurCount: number;
  onPlayAgain: () => void;
  onBackHref?: React.ReactNode;
}

function bandVariant(band: CognitiveSessionReport["readinessBand"]) {
  if (band === "Exceeds Benchmark") return "success" as const;
  if (band === "Meets Benchmark") return "default" as const;
  if (band === "Developing") return "warning" as const;
  return "destructive" as const;
}

export function CognitiveResultsPanel({
  title,
  seed,
  report,
  previousBestScore,
  blurCount,
  onPlayAgain,
  onBackHref,
}: CognitiveResultsPanelProps) {
  const bestDelta =
    previousBestScore === null
      ? null
      : report.compositeScore - previousBestScore;

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader className="flex flex-col justify-between gap-3 border-b sm:flex-row sm:items-center">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="text-xl">{title} — Psychometric Report</CardTitle>
              <Badge variant={bandVariant(report.readinessBand)}>
                {report.readinessBand}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground tabular-nums">
              Seed: <span className="font-mono">{seed}</span> · Rounds:{" "}
              {report.roundsCompleted} · Peak Tier: {report.levelReached}/5
            </p>
          </div>

          <div className="flex items-center gap-2">
            {onBackHref}
            <Button onClick={onPlayAgain} className="gap-2">
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              New Seeded Session
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-5 pt-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <MetricTile
              label="Composite Score"
              value={`${report.compositeScore}/100`}
              detail={
                bestDelta === null
                  ? "First recorded baseline"
                  : bestDelta > 0
                    ? `+${bestDelta} vs prior best (${previousBestScore})`
                    : bestDelta === 0
                      ? `Matched personal best (${previousBestScore})`
                      : `${bestDelta} vs prior best (${previousBestScore})`
              }
            />
            <MetricTile
              label="Target Accuracy"
              value={`${report.accuracyPct}%`}
              detail={`${report.totalHits} hits · ${report.totalMisses} misses (${report.missRatePct}%)`}
            />
            <MetricTile
              label="Response Latency"
              value={`${report.meanReactionMs} ms`}
              detail={`SD ±${report.sdReactionMs} ms · Consistency ${report.consistencyIndex}/100`}
            />
            <MetricTile
              label="False-Positive Rate"
              value={`${report.falsePositiveRatePct}%`}
              detail={`${report.totalFalsePositives} distractor selections`}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex items-start gap-2.5 rounded-md border bg-muted/30 p-3 text-xs">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <div>
                <p className="font-medium text-foreground">
                  Sustained Attention / Fatigue Index
                </p>
                <p className="mt-0.5 text-muted-foreground tabular-nums">
                  {report.fatigueDropOffPct > 0
                    ? `Accuracy declined by ${report.fatigueDropOffPct}% in the second half of trials.`
                    : report.fatigueDropOffPct < 0
                      ? `Accuracy improved by ${Math.abs(report.fatigueDropOffPct)}% across later trials.`
                      : "Accuracy held steady across all trials."}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-md border bg-muted/30 p-3 text-xs">
              <AlertTriangle
                className={`mt-0.5 h-4 w-4 shrink-0 ${
                  blurCount > 0 ? "text-warning" : "text-success"
                }`}
              />
              <div>
                <p className="font-medium text-foreground">
                  Focus Integrity Audit
                </p>
                <p className="mt-0.5 text-muted-foreground tabular-nums">
                  {blurCount === 0
                    ? "No tab switches or window focus losses recorded."
                    : `${blurCount} focus-loss event${blurCount === 1 ? "" : "s"} triggered auto-pause during active trials.`}
                </p>
              </div>
            </div>
          </div>

          {report.perRound.length > 0 ? (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Per-Round Performance &amp; Accuracy Breakdown
              </h3>
              <div className="h-56 w-full rounded-md border bg-background p-3">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={report.perRound}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                    <XAxis
                      dataKey="round"
                      tickFormatter={(v) => `R${v}`}
                      fontSize={12}
                    />
                    <YAxis domain={[0, 100]} fontSize={12} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "hsl(var(--card))",
                        borderColor: "hsl(var(--border))",
                        borderRadius: "6px",
                        fontSize: "12px",
                      }}
                    />
                    <Bar
                      dataKey="accuracyPct"
                      name="Accuracy %"
                      fill="hsl(var(--primary))"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="roundScore"
                      name="Round Score"
                      fill="hsl(var(--muted-foreground))"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}

function MetricTile({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <div className="rounded-md border bg-muted/20 p-3.5">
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
