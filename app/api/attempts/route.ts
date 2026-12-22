import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { issueAttemptToken } from "@/lib/infra/attempt-token";
import { getTrustedClientIp, hashIp, isSameOrigin } from "@/lib/infra/ip";
import { getRedis } from "@/lib/infra/redis";

export const runtime = "nodejs";

const reqSchema = z.object({
  mode: z.enum(["problem-solving", "debugging", "ai-assisted"]),
});

const MAX_NEW_AI_ATTEMPTS_PER_IP_DAY = 30;

/**
 * Issues an HMAC-signed attempt token binding `attemptId`, `mode`, and expiry
 * so clearing browser storage cannot spoof/reset token budgets.
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Forbidden origin." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }
  const parsed = reqSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid attempt mode." }, { status: 400 });
  }

  const { mode } = parsed.data;
  if (mode === "ai-assisted") {
    const ipHash = hashIp(getTrustedClientIp(request));
    const dayKey = new Date().toISOString().slice(0, 10);
    const redisKey = `attempts:ai:${dayKey}:${ipHash}`;
    try {
      const redis = getRedis();
      const count = await redis.incr(redisKey);
      if (count === 1) await redis.expire(redisKey, 86_400);
      if (count > MAX_NEW_AI_ATTEMPTS_PER_IP_DAY) {
        return NextResponse.json(
          { error: "Daily AI-Assisted attempt limit reached for this network." },
          { status: 429 }
        );
      }
    } catch {
      // Allow gracefully if Redis is transiently unreachable
    }
  }

  const attemptId = `${mode}_${Date.now()}_${crypto.randomBytes(6).toString("hex")}`;
  const token = issueAttemptToken(attemptId, mode, 60 * 90);
  return NextResponse.json({ attemptId, token, expiresInSec: 60 * 90 });
}
