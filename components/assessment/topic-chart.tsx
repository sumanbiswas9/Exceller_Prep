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
import type { TopicBreakdown } from "@/lib/scoring";

export function TopicAccuracyChart({ data }: { data: TopicBreakdown[] }) {
  if (data.length === 0) return null;

  return (
    <div className="space-y-3">
      <div className="h-56 w-full rounded-[8px] border bg-background p-3">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data}>
            <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
            <XAxis dataKey="topic" fontSize={11} />
            <YAxis domain={[0, 100]} fontSize={11} />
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
              name="Score %"
              fill="hsl(var(--primary))"
              radius={[4, 4, 0, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Accessible tabular fallback */}
      <div className="overflow-x-auto rounded-[8px] border">
        <table className="w-full text-left text-xs">
          <caption className="sr-only">Score breakdown by topic</caption>
          <thead className="border-b bg-muted/40 text-[11px] uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-medium">Topic</th>
              <th className="px-3 py-2 font-medium">Correct</th>
              <th className="px-3 py-2 font-medium">Total</th>
              <th className="px-3 py-2 font-medium">Score</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {data.map((row) => (
              <tr key={row.topic}>
                <td className="px-3 py-2 font-medium">{row.topic}</td>
                <td className="px-3 py-2 tabular-nums">{row.correct}</td>
                <td className="px-3 py-2 tabular-nums">{row.total}</td>
                <td className="px-3 py-2 tabular-nums">{row.accuracyPct}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
