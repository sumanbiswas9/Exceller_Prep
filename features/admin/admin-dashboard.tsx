"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut, RefreshCw } from "lucide-react";
import type { FeatureFlagMap, FeatureFlagName } from "@/lib/infra/feature-flags";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

interface AdminOverviewData {
  appVersion: string;
  admin: string;
  health: {
    gemini: { configured: boolean; model: string; reason?: string };
    geminiCircuit: string;
    judgeProvider: string;
    redis: { kind: string; ok: boolean; latencyMs: number };
  };
  flags: FeatureFlagMap;
  recentEvents: Array<{
    type?: string;
    route?: string;
    ipTruncated?: string;
    ts?: string;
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

export function AdminDashboard({ adminEmail }: { adminEmail: string }) {
  const router = useRouter();
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyFlag, setBusyFlag] = useState<string | null>(null);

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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">
            Private Operations Console
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">System Overview</h1>
          <p className="text-xs text-muted-foreground">
            Signed in as {adminEmail} · Auto-refreshes every 30s when visible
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
        <p className="text-sm text-muted-foreground">Loading telemetry…</p>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Gemini Status</CardDescription>
                <CardTitle className="text-base">
                  {data.health.gemini.configured ? "Configured" : "Offline Bank"}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                {data.health.gemini.model} · circuit: {data.health.geminiCircuit}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Code Judge</CardDescription>
                <CardTitle className="text-base">{data.health.judgeProvider}</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                Sandboxed execution provider
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Redis Store</CardDescription>
                <CardTitle className="text-base">
                  {data.health.redis.ok ? "Healthy" : "Degraded"} ({data.health.redis.kind})
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs tabular-nums text-muted-foreground">
                Ping: {data.health.redis.latencyMs}ms
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Recent Events</CardDescription>
                <CardTitle className="text-base tabular-nums">
                  {data.recentEvents.length}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs tabular-nums text-muted-foreground">
                Feedback reports: {data.feedback.length} · v{data.appVersion}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Feature Flags &amp; Controls</CardTitle>
              <CardDescription className="text-xs">
                Cached for 15s on edge/server instances.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {(Object.keys(FLAG_LABELS) as FeatureFlagName[]).map((flag) => {
                const enabled = Boolean(data.flags[flag]);
                return (
                  <div
                    key={flag}
                    className="flex items-center justify-between gap-2 rounded-[8px] border bg-muted/20 px-3 py-2.5 text-xs"
                  >
                    <span className="font-medium">{FLAG_LABELS[flag]}</span>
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

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Recent Telemetry Events</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {data.recentEvents.length === 0 ? (
                  <p className="text-muted-foreground">No events recorded yet.</p>
                ) : (
                  data.recentEvents.slice(0, 15).map((ev, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between gap-2 rounded-[6px] border px-2.5 py-2"
                    >
                      <div className="min-w-0">
                        <Badge variant="outline" className="mr-2">
                          {ev.type}
                        </Badge>
                        <span className="font-mono text-[11px]">{ev.route}</span>
                      </div>
                      <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                        {ev.ipTruncated}
                      </span>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Student Problem Reports</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {data.feedback.length === 0 ? (
                  <p className="text-muted-foreground">Inbox is empty.</p>
                ) : (
                  data.feedback.map((fb) => (
                    <div key={fb.id} className="space-y-1 rounded-[6px] border p-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                        <div className="flex items-center gap-1.5">
                          {fb.category ? (
                            <Badge
                              variant={fb.category === "complaint" || fb.category === "bug" ? "warning" : "outline"}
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
