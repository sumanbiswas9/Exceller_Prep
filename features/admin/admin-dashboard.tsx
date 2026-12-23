"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Activity, Cpu, LogOut, RefreshCw, Search, Users } from "lucide-react";
import type { AiUsageAggregate } from "@/lib/infra/ai-usage";
import type { FeatureFlagMap, FeatureFlagName } from "@/lib/infra/feature-flags";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";

interface AdminOverviewData {
  appVersion: string;
  admin: string;
  health: {
    gemini: { configured: boolean; model: string; reason?: string };
    geminiCircuit: string;
    judgeProvider: string;
    redis: { kind: string; ok: boolean; latencyMs: number };
  };
  traffic: {
    activeVisitors5m: number;
    visitorsToday: number;
    visitors7d: number;
    eventsLastHour: number;
    totalPageViews: number;
    sampledEvents: number;
    topRoutes: Array<{ route: string; views: number; pct: number }>;
    hourlyTraffic: Array<{ label: string; count: number }>;
    devices: { desktop: number; tablet: number; mobile: number };
  };
  aiUsage: AiUsageAggregate;
  flags: FeatureFlagMap;
  recentEvents: Array<{
    type: string;
    route: string;
    device: string;
    ipTruncated: string;
    ts: string;
  }>;
  feedback: Array<{
    id: string;
    category?: string;
    route: string;
    message: string;
    contact?: string;
    appVersion: string;
    ipTruncated: string;
    createdAt: string;
  }>;
  timestamp: string;
}

const FLAG_LABELS: Record<FeatureFlagName, string> = {
  ai_generation: "AI Question Generation",
  assistant: "Round 4 Code Generator",
  run: "Judge Run",
  submit: "Judge Submit",
  speech_eval: "Speaking Evaluation",
  writing_eval: "Writing Evaluation",
  maintenance: "Maintenance Mode",
};

function formatTimeShort(iso: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export function AdminDashboard({ adminEmail }: { adminEmail: string }) {
  const router = useRouter();
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyFlag, setBusyFlag] = useState<string | null>(null);
  const [routeFilter, setRouteFilter] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/overview", { cache: "no-store" });
      if (res.ok) {
        setData((await res.json()) as AdminOverviewData);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => {
      if (!document.hidden) void load();
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [load]);

  const toggleFlag = async (flag: FeatureFlagName, nextVal: boolean) => {
    setBusyFlag(flag);
    try {
      const res = await fetch("/api/admin/flags", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [flag]: nextVal }),
      });
      if (res.ok) {
        const json = (await res.json()) as { flags: FeatureFlagMap };
        setData((prev) => (prev ? { ...prev, flags: json.flags } : prev));
      }
    } finally {
      setBusyFlag(null);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/admin/logout", { method: "POST" });
    router.replace("/admin/login");
    router.refresh();
  };

  const filteredEvents = useMemo(() => {
    if (!data) return [];
    const q = routeFilter.trim().toLowerCase();
    if (!q) return data.recentEvents;
    return data.recentEvents.filter(
      (ev) =>
        ev.route.toLowerCase().includes(q) ||
        ev.type.toLowerCase().includes(q) ||
        ev.device.toLowerCase().includes(q)
    );
  }, [data, routeFilter]);

  const maxHourCount = useMemo(() => {
    if (!data) return 1;
    return Math.max(1, ...data.traffic.hourlyTraffic.map((b) => b.count));
  }, [data]);

  const totalDevices = data
    ? data.traffic.devices.desktop +
      data.traffic.devices.tablet +
      data.traffic.devices.mobile
    : 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">
            Private Operations Console
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">Traffic &amp; System Overview</h1>
          <p className="text-xs text-muted-foreground">
            Signed in as {adminEmail} · Auto-refreshes every 30s when visible · v{data?.appVersion ?? "1.0.0"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </Button>
          <Button variant="ghost" size="sm" onClick={() => void handleLogout()}>
            <LogOut className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            Sign out
          </Button>
        </div>
      </div>

      {!data ? (
        <p className="text-sm text-muted-foreground">Loading live traffic &amp; telemetry…</p>
      ) : (
        <>
          {/* Live incoming traffic KPIs */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Card>
              <CardHeader className="p-4 pb-1">
                <CardDescription className="flex items-center gap-1.5 text-xs">
                  <Activity className="h-3.5 w-3.5 text-success" aria-hidden="true" />
                  Active now (5 min)
                </CardDescription>
                <CardTitle className="text-2xl tabular-nums">
                  {data.traffic.activeVisitors5m}
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4 pt-0 text-xs text-muted-foreground">
                Unique anonymous visitors
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="p-4 pb-1">
                <CardDescription className="flex items-center gap-1.5 text-xs">
                  <Users className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  Visitors today
                </CardDescription>
                <CardTitle className="text-2xl tabular-nums">
                  {data.traffic.visitorsToday}
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4 pt-0 text-xs tabular-nums text-muted-foreground">
                Last 7 days: {data.traffic.visitors7d}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="p-4 pb-1">
                <CardDescription className="text-xs">Events (last hour)</CardDescription>
                <CardTitle className="text-2xl tabular-nums">
                  {data.traffic.eventsLastHour}
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4 pt-0 text-xs tabular-nums text-muted-foreground">
                Total page views: {data.traffic.totalPageViews}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="p-4 pb-1">
                <CardDescription className="text-xs">System health</CardDescription>
                <CardTitle className="text-base">
                  {data.health.redis.ok ? "Redis OK" : "Redis Degraded"}
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4 pt-0 text-[11px] tabular-nums text-muted-foreground">
                Gemini: {data.health.geminiCircuit} · {data.health.judgeProvider} ·{" "}
                {data.health.redis.latencyMs}ms
              </CardContent>
            </Card>
          </div>

          {/* 12-hour traffic chart + Top routes & device split */}
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Incoming traffic (last 12 hours, UTC)</CardTitle>
                <CardDescription className="text-xs">
                  Real batched events received from {data.traffic.sampledEvents} ring-buffer records.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div
                  className="flex h-36 items-end gap-1.5 border-b pb-1"
                  role="img"
                  aria-label="Bar chart of incoming traffic over the last 12 hours"
                >
                  {data.traffic.hourlyTraffic.map((b) => (
                    <div
                      key={b.label}
                      title={`${b.label} UTC: ${b.count} event(s)`}
                      className="flex flex-1 flex-col items-center justify-end gap-1"
                    >
                      <span className="text-[9px] tabular-nums text-muted-foreground">
                        {b.count > 0 ? b.count : ""}
                      </span>
                      <div
                        style={{
                          height: `${b.count > 0 ? Math.max(6, Math.round((b.count / maxHourCount) * 90)) : 2}%`,
                        }}
                        className="w-full min-w-[8px] rounded-t-[3px] bg-primary/80"
                      />
                    </div>
                  ))}
                </div>
                <div className="mt-1.5 flex justify-between text-[10px] tabular-nums text-muted-foreground">
                  <span>{data.traffic.hourlyTraffic[0]?.label}</span>
                  <span>Now (UTC)</span>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Top routes &amp; devices</CardTitle>
                <CardDescription className="text-xs">
                  Most visited pages and anonymous device classes.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                {data.traffic.topRoutes.length === 0 ? (
                  <p className="text-muted-foreground">
                    No page views recorded yet. Visit any student page to see live stats.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {data.traffic.topRoutes.slice(0, 5).map((r) => (
                      <div key={r.route} className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-mono text-[11px]">{r.route}</span>
                          <span className="shrink-0 tabular-nums text-muted-foreground">
                            {r.views} ({r.pct}%)
                          </span>
                        </div>
                        <Progress value={r.pct} />
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap gap-2 border-t pt-2.5">
                  {(["desktop", "tablet", "mobile"] as const).map((dev) => {
                    const cnt = data.traffic.devices[dev];
                    const pct = totalDevices > 0 ? Math.round((cnt / totalDevices) * 100) : 0;
                    return (
                      <Badge key={dev} variant="outline" className="capitalize tabular-nums">
                        {dev}: {cnt} ({pct}%)
                      </Badge>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* AI token consumption by model */}
          <Card>
            <CardHeader className="flex flex-col justify-between gap-2 pb-3 sm:flex-row sm:items-center">
              <div>
                <CardTitle className="flex items-center gap-1.5 text-sm">
                  <Cpu className="h-4 w-4 text-primary" aria-hidden="true" />
                  AI token consumption by model
                </CardTitle>
                <CardDescription className="text-xs">
                  Real Gemini `usageMetadata` across last {data.aiUsage.totalCalls} call(s) · Est. cost: $
                  {data.aiUsage.estimatedTotalCostUsd.toFixed(4)}
                </CardDescription>
              </div>
              <Badge
                variant={
                  data.aiUsage.dailyBudgetUsedPct >= 90
                    ? "destructive"
                    : data.aiUsage.dailyBudgetUsedPct >= 70
                      ? "warning"
                      : "outline"
                }
                className="w-fit tabular-nums"
              >
                Today: {data.aiUsage.todayTokens.toLocaleString()} /{" "}
                {data.aiUsage.dailyBudgetTokens.toLocaleString()} ({data.aiUsage.dailyBudgetUsedPct}%)
              </Badge>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
                  <span>Daily token budget used ({data.aiUsage.todayCalls} call(s) today)</span>
                  <span>
                    Total in: {data.aiUsage.totalInputTokens.toLocaleString()} · out:{" "}
                    {data.aiUsage.totalOutputTokens.toLocaleString()}
                  </span>
                </div>
                <Progress value={data.aiUsage.dailyBudgetUsedPct} />
              </div>

              {data.aiUsage.byModel.length === 0 ? (
                <p className="py-2 text-muted-foreground">
                  No AI calls logged yet. Generate a question set or code snippet to see live per-model token usage.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b text-[11px] uppercase tracking-wide text-muted-foreground">
                        <th className="py-2 pr-3 font-medium">Model</th>
                        <th className="py-2 pr-3 font-medium">Calls</th>
                        <th className="py-2 pr-3 font-medium">Input tok</th>
                        <th className="py-2 pr-3 font-medium">Output tok</th>
                        <th className="py-2 pr-3 font-medium">Total tok</th>
                        <th className="py-2 pr-3 font-medium">Share</th>
                        <th className="py-2 font-medium">Est. cost</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {data.aiUsage.byModel.map((row) => (
                        <tr key={row.model} className="hover:bg-muted/25">
                          <td className="py-2 pr-3 font-mono text-[11px] font-medium text-foreground">
                            {row.model}
                          </td>
                          <td className="py-2 pr-3 tabular-nums text-muted-foreground">
                            {row.calls}
                          </td>
                          <td className="py-2 pr-3 tabular-nums text-muted-foreground">
                            {row.inputTokens.toLocaleString()}
                          </td>
                          <td className="py-2 pr-3 tabular-nums text-muted-foreground">
                            {row.outputTokens.toLocaleString()}
                          </td>
                          <td className="py-2 pr-3 font-semibold tabular-nums">
                            {row.totalTokens.toLocaleString()}
                          </td>
                          <td className="py-2 pr-3 w-28">
                            <div className="flex items-center gap-2">
                              <Progress value={row.sharePct} />
                              <span className="w-9 shrink-0 tabular-nums text-[10px] text-muted-foreground">
                                {row.sharePct}%
                              </span>
                            </div>
                          </td>
                          <td className="py-2 tabular-nums text-muted-foreground">
                            ${row.estimatedCostUsd.toFixed(4)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Live incoming traffic log */}
          <Card>
            <CardHeader className="flex flex-col justify-between gap-2 pb-3 sm:flex-row sm:items-center">
              <div>
                <CardTitle className="text-sm">Live incoming traffic log</CardTitle>
                <CardDescription className="text-xs">
                  Masked IP prefixes only (`/24` IPv4, `/48` IPv6) — no raw personal data.
                </CardDescription>
              </div>
              <div className="relative w-full sm:w-56">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="search"
                  value={routeFilter}
                  onChange={(e) => setRouteFilter(e.target.value)}
                  placeholder="Filter route or type…"
                  className="h-9 w-full rounded-[6px] border bg-background pl-8 pr-2.5 text-xs"
                />
              </div>
            </CardHeader>
            <CardContent>
              {filteredEvents.length === 0 ? (
                <p className="py-4 text-xs text-muted-foreground">
                  No incoming traffic events matching this filter.
                </p>
              ) : (
                <div className="max-h-72 overflow-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-card">
                      <tr className="border-b text-[11px] uppercase tracking-wide text-muted-foreground">
                        <th className="py-2 pr-3 font-medium">Time</th>
                        <th className="py-2 pr-3 font-medium">Type</th>
                        <th className="py-2 pr-3 font-medium">Route</th>
                        <th className="py-2 pr-3 font-medium">Device</th>
                        <th className="py-2 font-medium">Masked IP</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {filteredEvents.map((ev, i) => (
                        <tr key={i} className="hover:bg-muted/25">
                          <td className="py-2 pr-3 whitespace-nowrap tabular-nums text-muted-foreground">
                            {formatTimeShort(ev.ts)}
                          </td>
                          <td className="py-2 pr-3">
                            <Badge variant="outline">{ev.type}</Badge>
                          </td>
                          <td className="py-2 pr-3 font-mono text-[11px]">{ev.route}</td>
                          <td className="py-2 pr-3 capitalize text-muted-foreground">
                            {ev.device}
                          </td>
                          <td className="py-2 font-mono text-[11px] text-muted-foreground">
                            {ev.ipTruncated}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Feature Flags &amp; Controls</CardTitle>
                <CardDescription className="text-xs">
                  Cached for 15s on server instances.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-2 sm:grid-cols-2">
                {(Object.keys(FLAG_LABELS) as FeatureFlagName[]).map((flag) => {
                  const enabled = Boolean(data.flags[flag]);
                  return (
                    <div
                      key={flag}
                      className="flex items-center justify-between gap-2 rounded-[8px] border bg-muted/20 px-3 py-2 text-xs"
                    >
                      <span className="truncate font-medium">{FLAG_LABELS[flag]}</span>
                      <Button
                        size="sm"
                        variant={enabled ? "default" : "outline"}
                        disabled={busyFlag === flag}
                        onClick={() => void toggleFlag(flag, !enabled)}
                      >
                        {enabled ? "On" : "Off"}
                      </Button>
                    </div>
                  );
                })}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">
                  Student Problem Reports ({data.feedback.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="max-h-72 space-y-2 overflow-y-auto text-xs">
                {data.feedback.length === 0 ? (
                  <p className="text-muted-foreground">Inbox is empty.</p>
                ) : (
                  data.feedback.map((fb) => (
                    <div key={fb.id} className="space-y-1 rounded-[6px] border p-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                        <div className="flex items-center gap-1.5">
                          {fb.category ? (
                            <Badge
                              variant={
                                fb.category === "complaint" || fb.category === "bug"
                                  ? "warning"
                                  : "outline"
                              }
                              className="capitalize"
                            >
                              {fb.category}
                            </Badge>
                          ) : null}
                          <span className="font-mono">{fb.route}</span>
                        </div>
                        <span>v{fb.appVersion}</span>
                      </div>
                      <p className="text-foreground">{fb.message}</p>
                      {fb.contact ? (
                        <p className="text-[11px] text-muted-foreground">
                          Contact: {fb.contact}
                        </p>
                      ) : null}
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
