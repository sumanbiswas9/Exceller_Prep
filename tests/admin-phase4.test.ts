import { describe, expect, it, afterEach } from "vitest";
import {
  createAdminSessionCookieValue,
  verifyAdminSessionToken,
} from "@/lib/admin/auth";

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
