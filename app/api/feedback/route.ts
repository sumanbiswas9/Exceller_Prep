import { NextResponse } from "next/server";
import { z } from "zod";
import { APP_VERSION } from "@/lib/app-meta";
import { getTrustedClientIp, hashIp, isSameOrigin, truncateIp } from "@/lib/infra/ip";
import { getRedis } from "@/lib/infra/redis";

export const runtime = "nodejs";

const feedbackSchema = z.object({
  category: z.enum(["feedback", "bug", "complaint", "suggestion"]).default("feedback"),
  route: z.string().min(1).max(160).default("/feedback"),
  message: z.string().min(5).max(1500),
  contact: z.string().max(120).optional(),
});

const FEEDBACK_KEY = "obs:feedback:inbox";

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
  const parsed = feedbackSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Please write at least 5 characters (max 1,500)." },
      { status: 400 }
    );
  }

  const rawIp = getTrustedClientIp(request);
  const ipHash = hashIp(rawIp);

  // Simple spam guard: max 10 submissions per IP hash per hour
  try {
    const redis = getRedis();
    const rateKey = `feedback:rate:${ipHash}`;
    const count = await redis.incr(rateKey);
    if (count === 1) await redis.expire(rateKey, 3600);
    if (count > 10) {
      return NextResponse.json(
        { error: "Too many submissions recently. Please try again later." },
        { status: 429 }
      );
    }

    const entry = {
      id: `fb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      category: parsed.data.category,
      route: parsed.data.route,
      message: parsed.data.message.trim(),
      contact: parsed.data.contact?.trim() || undefined,
      appVersion: APP_VERSION,
      ipHash,
      ipTruncated: truncateIp(rawIp),
      createdAt: new Date().toISOString(),
    };

    await redis.lpush(FEEDBACK_KEY, JSON.stringify(entry));
    await redis.ltrim(FEEDBACK_KEY, 0, 299);
    return NextResponse.json({ ok: true, id: entry.id });
  } catch {
    return NextResponse.json(
      { error: "Unable to record feedback right now. Please retry." },
      { status: 503 }
    );
  }
}
