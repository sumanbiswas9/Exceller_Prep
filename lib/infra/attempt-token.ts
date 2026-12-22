import crypto from "node:crypto";

export interface AttemptTokenPayload {
  attemptId: string;
  mode: string;
  exp: number;
}

const DEV_TOKEN_SECRET = crypto.randomBytes(32).toString("hex");

function getSigningSecret(): string {
  return process.env.ATTEMPT_TOKEN_SECRET?.trim() || DEV_TOKEN_SECRET;
}

function sign(encodedPayload: string): string {
  return crypto
    .createHmac("sha256", getSigningSecret())
    .update(encodedPayload)
    .digest("base64url");
}

/**
 * Issues an HMAC-signed attempt token binding `attemptId`, `mode`, and expiry
 * so clearing browser storage cannot spoof or reset server-side token budgets.
 */
export function issueAttemptToken(
  attemptId: string,
  mode: string,
  ttlSeconds = 60 * 60
): string {
  const payload: AttemptTokenPayload = {
    attemptId,
    mode,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  return `${encoded}.${sign(encoded)}`;
}

/**
 * Timing-safe verification of signed attempt tokens. Returns null on tampering or expiry.
 */
export function verifyAttemptToken(
  token: string | null | undefined
): AttemptTokenPayload | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, signature] = parts;
  if (!encoded || !signature) return null;

  const expected = sign(encoded);
  const sigBuf = Buffer.from(signature, "utf8");
  const expBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as AttemptTokenPayload;
    if (!parsed.attemptId || !parsed.mode || typeof parsed.exp !== "number") {
      return null;
    }
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}
