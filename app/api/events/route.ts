import { NextResponse } from "next/server";
import { z } from "zod";
import { getTrustedClientIp, hashIp, isSameOrigin, truncateIp } from "@/lib/infra/ip";
import { getRedis } from "@/lib/infra/redis";

export const runtime = "nodejs";

const eventSchema = z.object({
  type: z.enum([
    "page_view",
    "module_start",
    "module_complete",
    "coding_run",
    "coding_submit",
    "token_exhausted",
    "client_error",
  ]),
  route: z.string().min(1).max(120),
  meta: z.record(z.union([z.string().max(80), z.number(), z.boolean()])).optional(),
  ts: z.string().max(40),
});

const batchSchema = z.object({
  visitorId: z.string().min(1).max(80),
  sessionId: z.string().min(1).max(80),
  events: z.array(eventSchema).min(1).max(20),
});

const EVENTS_RING_KEY = "obs:events:ring";
const RING_CAP = 5000;

/**
 * Ingests batched anonymous client telemetry (max 20/batch).
 * Stores only HMAC IP hash + truncated IP (/24 or /48), never raw personal data.
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden origin." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid payload." }, { status: 400 });
  }
  const parsed = batchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid event batch." }, { status: 400 });
  }

  const rawIp = getTrustedClientIp(request);
  const ipHash = hashIp(rawIp);
  const ipTruncated = truncateIp(rawIp);
  const dayKey = new Date().toISOString().slice(0, 10);

  try {
    const redis = getRedis();
    await redis.incr(`obs:counter:${dayKey}:batches`);
    await redis.expire(`obs:counter:${dayKey}:batches`, 60 * 60 * 24 * 30);

    for (const ev of parsed.data.events) {
      const record = JSON.stringify({
        ...ev,
        visitorId: parsed.data.visitorId.slice(0, 24),
        sessionId: parsed.data.sessionId.slice(0, 24),
        ipHash,
        ipTruncated,
        receivedAt: new Date().toISOString(),
      });
      await redis.lpush(EVENTS_RING_KEY, record);
    }
    await redis.ltrim(EVENTS_RING_KEY, 0, RING_CAP - 1);
  } catch {
    // Non-blocking: never fail student flow on telemetry issues
  }

  return new NextResponse(null, { status: 204 });
}
