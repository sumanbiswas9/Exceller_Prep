import { describe, expect, it, afterEach } from "vitest";
import {
  createAdminSessionCookieValue,
  verifyAdminSessionToken,
} from "@/lib/admin/auth";
import { summarizeAiUsage } from "@/lib/infra/ai-usage";

const originalEmails = process.env.ADMIN_EMAILS;

afterEach(() => {
  if (originalEmails === undefined) delete process.env.ADMIN_EMAILS;
  else process.env.ADMIN_EMAILS = originalEmails;
});

describe("Admin Authorization Security", () => {
  it("fails closed when ADMIN_EMAILS allowlist is empty", () => {
    delete process.env.ADMIN_EMAILS;
    const token = createAdminSessionCookieValue("owner@example.com");
    expect(verifyAdminSessionToken(token)).toBeNull();
  });

  it("allows only allowlisted emails with valid untampered unexpired tokens", () => {
    process.env.ADMIN_EMAILS = "owner@example.com, ops@example.com";
    const allowed = createAdminSessionCookieValue("owner@example.com", 60);
    expect(verifyAdminSessionToken(allowed)?.email).toBe("owner@example.com");

    const student = createAdminSessionCookieValue("student@example.com", 60);
    expect(verifyAdminSessionToken(student)).toBeNull();

    const tampered = `${allowed.slice(0, -1)}Z`;
    expect(verifyAdminSessionToken(tampered)).toBeNull();

    const expired = createAdminSessionCookieValue("owner@example.com", -10);
    expect(verifyAdminSessionToken(expired)).toBeNull();
  });
});

describe("AI Usage Aggregation by Model", () => {
  it("groups tokens, shares, today totals, and cost estimates accurately per model", () => {
    const now = new Date("2026-12-24T12:00:00Z");
    const agg = summarizeAiUsage(
      [
        {
          model: "gemini-3.5-flash",
          inputTokens: 1000,
          outputTokens: 3000,
          totalTokens: 4000,
          ts: "2026-12-24T10:00:00Z",
        },
        {
          model: "gemini-3.1-flash-lite",
          inputTokens: 500,
          outputTokens: 500,
          totalTokens: 1000,
          ts: "2026-12-23T10:00:00Z",
        },
      ],
      now,
      10000
    );

    expect(agg.totalCalls).toBe(2);
    expect(agg.totalTokens).toBe(5000);
    expect(agg.todayCalls).toBe(1);
    expect(agg.todayTokens).toBe(4000);
    expect(agg.dailyBudgetUsedPct).toBe(40);
    expect(agg.byModel[0]?.model).toBe("gemini-3.5-flash");
    expect(agg.byModel[0]?.sharePct).toBe(80);
    expect(agg.byModel[1]?.model).toBe("gemini-3.1-flash-lite");
    expect(agg.byModel[1]?.sharePct).toBe(20);
    expect(agg.estimatedTotalCostUsd).toBeGreaterThan(0);
  });
});
