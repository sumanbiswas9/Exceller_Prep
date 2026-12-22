import { describe, expect, it } from "vitest";
import { issueAttemptToken, verifyAttemptToken } from "@/lib/infra/attempt-token";
import {
  canAttemptUpstream,
  getCircuitState,
  recordUpstreamFailure,
  recordUpstreamSuccess,
  resetCircuitBreaker,
} from "@/lib/infra/circuit-breaker";
import { clearFeatureFlagsCache, getFeatureFlags, setFeatureFlags } from "@/lib/infra/feature-flags";
import { hashIp, truncateIp } from "@/lib/infra/ip";
import {
  acquirePoolRefillLock,
  buildPoolKey,
  drawFromPool,
  pushToPool,
  releasePoolRefillLock,
} from "@/lib/infra/question-pool";
import { resetMemoryRedisForTests } from "@/lib/infra/redis";

describe("Phase 3 Infrastructure Primitives", () => {
  it("hashes IPs deterministically and truncates IPv4 /24 and IPv6 /48", () => {
    const h1 = hashIp("203.0.113.42");
    const h2 = hashIp("203.0.113.42");
    const h3 = hashIp("203.0.113.99");
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
    expect(truncateIp("203.0.113.42")).toBe("203.0.113.0/24");
    expect(truncateIp("2001:0db8:85a3:0000:0000:8a2e:0370:7334")).toBe(
      "2001:0db8:85a3::/48"
    );
  });

  it("signs, verifies, and rejects tampered or expired HMAC attempt tokens", () => {
    const valid = issueAttemptToken("att-123", "ai-assisted", 60);
    const decoded = verifyAttemptToken(valid);
    expect(decoded?.attemptId).toBe("att-123");
    expect(decoded?.mode).toBe("ai-assisted");

    const tampered = `${valid.slice(0, -1)}X`;
    expect(verifyAttemptToken(tampered)).toBeNull();

    const expired = issueAttemptToken("att-exp", "ai-assisted", -5);
    expect(verifyAttemptToken(expired)).toBeNull();
  });

  it("transitions circuit breaker closed -> open -> half_open -> closed", () => {
    resetCircuitBreaker();
    const t0 = 1_000_000;
    expect(getCircuitState(t0)).toBe("closed");

    for (let i = 0; i < 4; i++) recordUpstreamFailure(t0);
    expect(getCircuitState(t0 + 1000)).toBe("open");
    expect(canAttemptUpstream(t0 + 1000)).toBe(false);

    expect(getCircuitState(t0 + 31_000)).toBe("half_open");
    expect(canAttemptUpstream(t0 + 31_000)).toBe(true);

    recordUpstreamSuccess();
    expect(getCircuitState(t0 + 32_000)).toBe("closed");
  });

  it("supports single-flight lock and unseen draws on the shared question pool", async () => {
    resetMemoryRedisForTests();
    const key = buildPoolKey("technical", "dsa", 2);

    expect(await acquirePoolRefillLock(key)).toBe(true);
    expect(await acquirePoolRefillLock(key)).toBe(false);
    await releasePoolRefillLock(key);
    expect(await acquirePoolRefillLock(key)).toBe(true);

    await pushToPool({
      setId: "set-1",
      poolKey: key,
      items: [{ id: "q1" }],
      createdAt: new Date().toISOString(),
      source: "gemini",
    });
    await pushToPool({
      setId: "set-2",
      poolKey: key,
      items: [{ id: "q2" }],
      createdAt: new Date().toISOString(),
      source: "gemini",
    });

    const drawn = await drawFromPool(key, ["set-1"]);
    expect(drawn?.setId).toBe("set-2");
    expect(await drawFromPool(key, ["set-1", "set-2"])).toBeNull();
  });

  it("reads and updates cached feature flags", async () => {
    resetMemoryRedisForTests();
    clearFeatureFlagsCache();
    const initial = await getFeatureFlags();
    expect(initial.ai_generation).toBe(true);
    expect(initial.maintenance).toBe(false);

    const updated = await setFeatureFlags({ maintenance: true });
    expect(updated.maintenance).toBe(true);
  });
});
