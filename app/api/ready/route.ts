import { NextResponse } from "next/server";
import { getExecutionProvider } from "@/lib/coding/execution";
import { getGeminiKeyStatus } from "@/lib/gemini/client";
import { getCircuitState } from "@/lib/infra/circuit-breaker";
import { getRedis } from "@/lib/infra/redis";

export const runtime = "nodejs";

/** Dependency readiness check — exposes status only, never credentials. */
export async function GET() {
  const redis = getRedis();
  const [redisPing] = await Promise.all([redis.ping()]);
  const gemini = getGeminiKeyStatus();
  const circuit = getCircuitState();
  const ready = redisPing.ok;

  return NextResponse.json(
    {
      ready,
      checks: {
        redis: { ok: redisPing.ok, kind: redis.kind, latencyMs: redisPing.latencyMs },
        gemini: { configured: gemini.configured, circuit },
        judge: { provider: getExecutionProvider().name },
      },
      ts: new Date().toISOString(),
    },
    { status: ready ? 200 : 503, headers: { "Cache-Control": "no-store" } }
  );
}
