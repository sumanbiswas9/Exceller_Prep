import { NextResponse } from "next/server";
import { ADMIN_SECURITY_HEADERS, getAuthorizedAdmin } from "@/lib/admin/auth";
import { APP_VERSION } from "@/lib/app-meta";
import { getExecutionProvider } from "@/lib/coding/execution";
import { getGeminiKeyStatus } from "@/lib/gemini/client";
import { getCircuitState } from "@/lib/infra/circuit-breaker";
import { getFeatureFlags } from "@/lib/infra/feature-flags";
import { getRedis } from "@/lib/infra/redis";

export const runtime = "nodejs";

/**
 * Private admin overview API. Always returns plain 404 to non-admins and anonymous users
 * so the route does not reveal itself.
 */
export async function GET() {
  const session = await getAuthorizedAdmin();
  if (!session) {
    return new NextResponse("Not Found", { status: 404, headers: ADMIN_SECURITY_HEADERS });
  }

  const redis = getRedis();
  const [redisPing, flags, recentRaw, feedbackRaw] = await Promise.all([
    redis.ping(),
    getFeatureFlags(),
    redis.lrange("obs:events:ring", 0, 49),
    redis.lrange("obs:feedback:inbox", 0, 24),
  ]);

  const recentEvents = recentRaw
    .map((r) => {
      try {
        return JSON.parse(r) as Record<string, unknown>;
      } catch {
        return null;
      }
    })
    .filter((v): v is Record<string, unknown> => v !== null);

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
      flags,
      recentEvents,
      feedback,
      timestamp: new Date().toISOString(),
    },
    { headers: ADMIN_SECURITY_HEADERS }
  );
}
