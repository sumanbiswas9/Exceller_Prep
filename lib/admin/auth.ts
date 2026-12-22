import crypto from "node:crypto";
import { cookies } from "next/headers";

export const ADMIN_SESSION_COOKIE = "exceller_admin_session";
const DEV_ADMIN_SECRET = crypto.randomBytes(32).toString("hex");

function getAdminSecret(): string {
  return process.env.ADMIN_SESSION_SECRET?.trim() || DEV_ADMIN_SECRET;
}

export function getAllowedAdminEmails(): Set<string> {
  const raw = process.env.ADMIN_EMAILS?.trim() ?? "";
  return new Set(
    raw
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean)
  );
}

export interface AdminSessionPayload {
  email: string;
  exp: number;
}

function signPayload(encoded: string): string {
  return crypto
    .createHmac("sha256", getAdminSecret())
    .update(encoded)
    .digest("base64url");
}

export function createAdminSessionCookieValue(email: string, ttlSeconds = 3600): string {
  const payload: AdminSessionPayload = {
    email: email.trim().toLowerCase(),
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  return `${encoded}.${signPayload(encoded)}`;
}

/**
 * Verifies an admin session token against signature, expiry, AND ADMIN_EMAILS allowlist.
 * Returns null if unauthorized or allowlist is empty.
 */
export function verifyAdminSessionToken(
  token: string | null | undefined
): AdminSessionPayload | null {
  if (!token) return null;
  const allowlist = getAllowedAdminEmails();
  if (allowlist.size === 0) return null;

  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expected = signPayload(encoded);
  const sigBuf = Buffer.from(sig, "utf8");
  const expBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as AdminSessionPayload;
    if (!parsed.email || typeof parsed.exp !== "number") return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    if (!allowlist.has(parsed.email.toLowerCase())) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function getAuthorizedAdmin(): Promise<AdminSessionPayload | null> {
  const store = await cookies();
  return verifyAdminSessionToken(store.get(ADMIN_SESSION_COOKIE)?.value);
}

export const ADMIN_SECURITY_HEADERS: Record<string, string> = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
};
