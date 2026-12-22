"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useMounted } from "@/hooks/use-mounted";
import { useProgressStore } from "@/store/progress-store";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export function CognitiveSkillGraph() {
  const mounted = useMounted();
  const adaptive = useProgressStore((s) => s.adaptive);

  const chartData = mounted
    ? adaptive.history.length > 0
      ? adaptive.history
      : [{ index: 0, rating: 1000, tier: 3, moduleId: "motion", timestamp: "" }]
    : [];

  return (
    <Card>
      <CardHeader className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
        <div>
          <CardTitle>Adaptive Cognitive Skill Rating</CardTitle>
          <CardDescription>
            Elo-style trajectory updated across the last 5 rounds from all
            cognitive instruments.
          </CardDescription>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="tabular-nums">
            Rating: {mounted ? adaptive.rating : 1000}
          </Badge>
          <Badge variant="default" className="tabular-nums">
            Tier {mounted ? adaptive.tier : 3}/5
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="grid gap-2 sm:grid-cols-3">
          {(["motion", "bubble", "deductive"] as const).map((mod) => (
            <div
              key={mod}
              className="flex items-center justify-between rounded-md border bg-muted/25 px-3 py-2 text-xs"
            >
              <span className="capitalize text-muted-foreground">
                {mod === "motion"
                  ? "Motion Tracking"
                  : mod === "bubble"
                    ? "Bubble Memory"
                    : "Deductive Logic"}
              </span>
              <span className="font-semibold tabular-nums">
                {mounted ? adaptive.perModuleRating[mod] : 1000}
              </span>
            </div>
          ))}
        </div>

        <div className="h-52 w-full rounded-md border bg-background p-3">
          {mounted ? (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                <XAxis
                  dataKey="index"
                  tickFormatter={(v) => (v === 0 ? "Base" : `#${v}`)}
                  fontSize={12}
                />
                <YAxis domain={[700, 1450]} fontSize={12} />
                <ReferenceLine
                  y={1000}
                  stroke="hsl(var(--muted-foreground))"
                  strokeDasharray="4 4"
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "hsl(var(--card))",
                    borderColor: "hsl(var(--border))",
                    borderRadius: "6px",
                    fontSize: "12px",
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="rating"
                  name="Elo Rating"
                  stroke="hsl(var(--primary))"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                  activeDot={{ r: 5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
