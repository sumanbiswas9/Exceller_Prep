import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  ADMIN_SECURITY_HEADERS,
  ADMIN_SESSION_COOKIE,
  createAdminSessionCookieValue,
  getAllowedAdminEmails,
} from "@/lib/admin/auth";
import { getTrustedClientIp, hashIp, isSameOrigin } from "@/lib/infra/ip";
import { getRedis } from "@/lib/infra/redis";

export const runtime = "nodejs";

const loginSchema = z.object({
  email: z.string().email().max(180),
  password: z.string().min(1).max(200),
});

const MAX_ATTEMPTS_PER_WINDOW = 5;
const WINDOW_SECONDS = 15 * 60;
const localLoginAttempts = new Map<string, { count: number; expiresAt: number }>();

function checkLocalFallbackLimit(rateKey: string): boolean {
  const now = Date.now();
  const entry = localLoginAttempts.get(rateKey);
  if (!entry || entry.expiresAt <= now) {
    localLoginAttempts.set(rateKey, { count: 1, expiresAt: now + WINDOW_SECONDS * 1000 });
    return true;
  }
  entry.count += 1;
  return entry.count <= MAX_ATTEMPTS_PER_WINDOW;
}

function timingSafeEqualsDigest(a: string, b: string): boolean {
  const hashA = crypto.createHash("sha256").update(a, "utf8").digest();
  const hashB = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

/**
 * Rate-limited admin login checking ADMIN_EMAILS allowlist and ADMIN_PASSWORD
 * via constant-time digest comparison. Never hardcodes credentials.
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json(
      { error: "Forbidden origin." },
      { status: 403, headers: ADMIN_SECURITY_HEADERS }
    );
  }

  const configuredPassword = process.env.ADMIN_PASSWORD?.trim();
  const allowlist = getAllowedAdminEmails();
  if (!configuredPassword || allowlist.size === 0) {
    return new NextResponse("Not Found", {
      status: 404,
      headers: ADMIN_SECURITY_HEADERS,
    });
  }

  const ipHash = hashIp(getTrustedClientIp(request));
  const rateKey = `admin:login:${ipHash}`;
  try {
    const redis = getRedis();
    const tries = await redis.incr(rateKey);
    if (tries === 1) await redis.expire(rateKey, WINDOW_SECONDS);
    if (tries > MAX_ATTEMPTS_PER_WINDOW) {
      return NextResponse.json(
        { error: "Too many sign-in attempts. Wait 15 minutes." },
        { status: 429, headers: ADMIN_SECURITY_HEADERS }
      );
    }
  } catch {
    if (!checkLocalFallbackLimit(rateKey)) {
      return NextResponse.json(
        { error: "Too many sign-in attempts. Wait 15 minutes." },
        { status: 429, headers: ADMIN_SECURITY_HEADERS }
      );
    }
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid request." },
      { status: 400, headers: ADMIN_SECURITY_HEADERS }
    );
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid credentials." },
      { status: 401, headers: ADMIN_SECURITY_HEADERS }
    );
  }

  const email = parsed.data.email.trim().toLowerCase();
  const emailOk = allowlist.has(email);
  const passwordOk = timingSafeEqualsDigest(parsed.data.password, configuredPassword);

  if (!emailOk || !passwordOk) {
    return NextResponse.json(
      { error: "Invalid credentials." },
      { status: 401, headers: ADMIN_SECURITY_HEADERS }
    );
  }

  // Clear brute-force counter on successful sign-in
  localLoginAttempts.delete(rateKey);
  try {
    await getRedis().del(rateKey);
  } catch {
    // Non-blocking
  }

  const cookieValue = createAdminSessionCookieValue(email, 60 * 60);
  const response = NextResponse.json(
    { ok: true, email },
    { headers: ADMIN_SECURITY_HEADERS }
  );
  response.cookies.set(ADMIN_SESSION_COOKIE, cookieValue, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60,
  });
  return response;
}
