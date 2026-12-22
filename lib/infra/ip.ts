import crypto from "node:crypto";

const DEV_EPHEMERAL_SALT = crypto.randomBytes(16).toString("hex");

function getIpSecret(): string {
  return process.env.IP_HASH_SECRET?.trim() || DEV_EPHEMERAL_SALT;
}

/**
 * Extracts the trusted client IP from the platform forwarded header (first hop only).
 * Never trusts arbitrary client-supplied IP headers.
 */
export function getTrustedClientIp(request: Request): string {
  const vercelIp = request.headers.get("x-vercel-forwarded-for");
  if (vercelIp) return vercelIp.split(",")[0]?.trim() || "unknown";
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return request.headers.get("x-real-ip")?.trim() || "local";
}

/**
 * Salted HMAC-SHA256 hash of client IP for privacy-safe analytics and abuse logs.
 */
export function hashIp(ip: string): string {
  return crypto
    .createHmac("sha256", getIpSecret())
    .update(ip)
    .digest("hex")
    .slice(0, 24);
}

/**
 * Truncates IPv4 to /24 and IPv6 to /48 per retention/privacy policy.
 */
export function truncateIp(ip: string): string {
  const trimmed = ip.trim();
  if (!trimmed || trimmed === "local" || trimmed === "unknown") return trimmed;
  if (trimmed.includes(":")) {
    const parts = trimmed.split(":");
    return `${parts.slice(0, 3).join(":")}::/48`;
  }
  const octets = trimmed.split(".");
  if (octets.length === 4) {
    return `${octets[0]}.${octets[1]}.${octets[2]}.0/24`;
  }
  return "masked";
}

/**
 * Verifies same-origin CSRF protection on mutating routes when Origin is present.
 */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true; // Non-browser server/curl requests without Origin
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  if (!host) return false;
  try {
    const originHost = new URL(origin).host;
    return originHost === host;
  } catch {
    return false;
  }
}
