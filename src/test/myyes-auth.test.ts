import { describe, expect, it } from "vitest";
import {
  addHours,
  normalizeEmail,
  passwordProblem,
  portalNext,
  staffNext,
  tokenExpired,
} from "@/domain/auth";
import {
  platformProfile,
  platformTokens,
  browserSession,
  platformScope,
} from "@/domain/platform-contract";
import { can, sessionUser } from "@/domain/myyes";

describe("API session contract", () => {
  it("normalizes only the email", () =>
    expect(normalizeEmail("  User@EXAMPLE.test ")).toBe("user@example.test"));
  it("does not accept an empty token response", () =>
    expect(platformTokens.safeParse({}).success).toBe(false));
  it("rejects access without a refresh token", () =>
    expect(
      platformTokens.safeParse({
        accessToken: crypto.randomUUID(),
        expiresIn: 900,
        tokenType: "Bearer",
      }).success,
    ).toBe(false));
  it("requires a positive lifetime", () =>
    expect(
      browserSession.safeParse({ session: { accessToken: crypto.randomUUID(), expiresIn: 0 } })
        .success,
    ).toBe(false));
  it("allows explicit signed out state", () =>
    expect(browserSession.parse({ session: null })).toEqual({ session: null }));
  it("rejects a partial user response", () =>
    expect(platformProfile.safeParse({ role: { code: "super_admin" } }).success).toBe(false));
  it("requires scope information", () =>
    expect(platformScope.safeParse({ clients: [] }).success).toBe(false));
  it("denies anonymous actions", () => expect(can(null, "dashboard")).toBe(false));
  it("never substitutes a default account", () => expect(() => sessionUser(null)).toThrow());
  it("rejects passwords exceeding the backend byte limit", () =>
    expect(passwordProblem("é".repeat(37), "é".repeat(37))).toContain("72 bytes"));
});

describe("continue-to links", () => {
  it("honours only the listed portal pages", () => {
    expect(portalNext("/portal/invoices")).toBe("/portal/invoices");
    expect(portalNext("/portal/orders/JO-48177?x=1")).toBe("/portal/orders/JO-48177");
    expect(portalNext("/portal/orders/../settings")).toBeNull();
    expect(portalNext("/portal/wages")).toBeNull();
    expect(portalNext("//evil.example/portal/dashboard")).toBeNull();
    expect(portalNext("https://evil.example/portal/x")).toBeNull();
    expect(portalNext("/portal/requests?ticket=ORD-1101&scope=company&x=1")).toBe(
      "/portal/requests?ticket=ORD-1101&scope=company",
    );
    expect(portalNext("/portal/requests?ticket=BAD")).toBeNull();
  });
  it("keeps only known staff queue parameters", () => {
    expect(staffNext("/admin/tickets?ticket=Q-1042&evil=%3Cx%3E&page=2")).toBe(
      "/admin/tickets?ticket=Q-1042&page=2",
    );
    expect(staffNext("/admin/orders/ORD-1101")).toBe("/admin/orders/ORD-1101");
    expect(staffNext("/portal/dashboard")).toBeNull();
    expect(staffNext(undefined, "tickets?priority=urgent")).toBe("/admin/tickets?priority=urgent");
    expect(staffNext(undefined, "elsewhere")).toBeNull();
  });
});

describe("link tokens and passwords", () => {
  it("expires a token at its expiry time", () => {
    const expires = addHours("2026-12-10T17:00:00Z", 1);
    expect(tokenExpired(expires, "2026-12-10T17:59:00Z")).toBe(false);
    expect(tokenExpired(expires, "2026-12-10T18:00:00Z")).toBe(true);
    expect(tokenExpired(undefined, "2030-01-01T00:00:00Z")).toBe(false);
  });
  it("uses the inventory's password messages", () => {
    expect(passwordProblem("short", "short")).toBe("Password must be at least 12 characters.");
    expect(passwordProblem("longenough12", "other123")).toBe("Passwords do not match.");
  });
});
