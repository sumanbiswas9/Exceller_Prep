import { NextResponse } from "next/server";
import { ADMIN_SECURITY_HEADERS, getAuthorizedAdmin } from "@/lib/admin/auth";
import { APP_VERSION } from "@/lib/app-meta";
import { getExecutionProvider } from "@/lib/coding/execution";
import { getGeminiKeyStatus } from "@/lib/gemini/client";
import {
  AI_USAGE_RING_KEY,
  summarizeAiUsage,
  type AiUsageRecord,
} from "@/lib/infra/ai-usage";
import { getCircuitState } from "@/lib/infra/circuit-breaker";
import { getFeatureFlags } from "@/lib/infra/feature-flags";
import { getRedis } from "@/lib/infra/redis";

export const runtime = "nodejs";

interface StoredEvent {
  type?: string;
  route?: string;
  visitorId?: string;
  sessionId?: string;
  ipTruncated?: string;
  ts?: string;
  receivedAt?: string;
  meta?: Record<string, string | number | boolean>;
}

/**
 * Private admin overview API with real aggregated incoming traffic statistics.
 * Always returns plain 404 to non-admins and anonymous users.
 */
export async function GET() {
  const session = await getAuthorizedAdmin();
  if (!session) {
    return new NextResponse("Not Found", { status: 404, headers: ADMIN_SECURITY_HEADERS });
  }

  const redis = getRedis();
  const [redisPing, flags, rawEvents, feedbackRaw, aiUsageRaw] = await Promise.all([
    redis.ping(),
    getFeatureFlags(),
    redis.lrange("obs:events:ring", 0, 999),
    redis.lrange("obs:feedback:inbox", 0, 49),
    redis.lrange(AI_USAGE_RING_KEY, 0, 1999),
  ]);

  const parsedAiUsage: AiUsageRecord[] = [];
  for (const raw of aiUsageRaw) {
    try {
      parsedAiUsage.push(JSON.parse(raw) as AiUsageRecord);
    } catch {
      // Skip malformed entry
    }
  }
  const aiUsage = summarizeAiUsage(parsedAiUsage);

  const parsedEvents: StoredEvent[] = [];
  for (const raw of rawEvents) {
    try {
      parsedEvents.push(JSON.parse(raw) as StoredEvent);
    } catch {
      // Skip malformed entry
    }
  }

  const nowMs = Date.now();
  const fiveMinAgo = nowMs - 5 * 60 * 1000;
  const oneHourAgo = nowMs - 60 * 60 * 1000;
  const sevenDaysAgo = nowMs - 7 * 24 * 60 * 60 * 1000;
  const todayUtcKey = new Date(nowMs).toISOString().slice(0, 10);

  const activeVisitors5m = new Set<string>();
  const visitorsToday = new Set<string>();
  const visitors7d = new Set<string>();
  const routeCounts = new Map<string, number>();
  const devices: Record<"desktop" | "tablet" | "mobile", number> = {
    desktop: 0,
    tablet: 0,
    mobile: 0,
  };
  let eventsLastHour = 0;
  let totalPageViews = 0;

  // Build 12 hourly buckets (oldest -> newest)
  const hourBuckets: Array<{ label: string; startMs: number; count: number }> = [];
  const currentHourStart = Math.floor(nowMs / 3_600_000) * 3_600_000;
  for (let i = 11; i >= 0; i--) {
    const startMs = currentHourStart - i * 3_600_000;
    const d = new Date(startMs);
    hourBuckets.push({
      label: `${String(d.getUTCHours()).padStart(2, "0")}:00`,
      startMs,
      count: 0,
    });
  }

  for (const ev of parsedEvents) {
    const tsStr = ev.receivedAt || ev.ts;
    const tsMs = tsStr ? new Date(tsStr).getTime() : Number.NaN;
    const vid = ev.visitorId;

    if (!Number.isNaN(tsMs)) {
      if (tsMs >= fiveMinAgo && vid) activeVisitors5m.add(vid);
      if (tsMs >= oneHourAgo) eventsLastHour += 1;
      if (tsMs >= sevenDaysAgo && vid) visitors7d.add(vid);
      if (new Date(tsMs).toISOString().slice(0, 10) === todayUtcKey && vid) {
        visitorsToday.add(vid);
      }

      const bucketIdx = Math.floor((tsMs - hourBuckets[0]!.startMs) / 3_600_000);
      if (bucketIdx >= 0 && bucketIdx < hourBuckets.length) {
        hourBuckets[bucketIdx]!.count += 1;
      }
    }

    if (ev.type === "page_view") {
      totalPageViews += 1;
      const route = ev.route || "/";
      routeCounts.set(route, (routeCounts.get(route) ?? 0) + 1);
    }

    const dev = ev.meta?.device;
    if (dev === "mobile" || dev === "tablet" || dev === "desktop") {
      devices[dev] += 1;
    }
  }

  const topRoutes = Array.from(routeCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([route, views]) => ({
      route,
      views,
      pct: totalPageViews > 0 ? Math.round((views / totalPageViews) * 100) : 0,
    }));

  const feedback = feedbackRaw
    .map((r) => {
      try {
        return JSON.parse(r) as Record<string, unknown>;
      } catch {
        return null;
      }
    })
    .filter((v): v is Record<string, unknown> => v !== null);

  return NextResponse.json(
    {
      appVersion: APP_VERSION,
      admin: session.email,
      health: {
        gemini: getGeminiKeyStatus(),
        geminiCircuit: getCircuitState(),
        judgeProvider: getExecutionProvider().name,
        redis: { kind: redis.kind, ...redisPing },
      },
      traffic: {
        activeVisitors5m: activeVisitors5m.size,
        visitorsToday: visitorsToday.size,
        visitors7d: visitors7d.size,
        eventsLastHour,
        totalPageViews,
        sampledEvents: parsedEvents.length,
        topRoutes,
        hourlyTraffic: hourBuckets.map(({ label, count }) => ({ label, count })),
        devices,
      },
      aiUsage,
      flags,
      recentEvents: parsedEvents.slice(0, 40).map((ev) => ({
        type: ev.type ?? "event",
        route: ev.route ?? "/",
        device: typeof ev.meta?.device === "string" ? ev.meta.device : "—",
        ipTruncated: ev.ipTruncated ?? "masked",
        ts: ev.receivedAt || ev.ts || "",
      })),
      feedback,
      timestamp: new Date().toISOString(),
    },
    { headers: ADMIN_SECURITY_HEADERS }
  );
}
