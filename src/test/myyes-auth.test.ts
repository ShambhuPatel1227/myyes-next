import { describe, expect, it } from "vitest";
import { seedAdmin } from "@/api/admin-mock";
import {
  addHours,
  DEMO_PASSWORD,
  passwordProblem,
  portalNext,
  portalSignIn,
  staffNext,
  staffSignIn,
  tokenExpired,
  without,
} from "@/domain/auth";

const db = { users: seedAdmin.users, clients: seedAdmin.clients };

describe("portal sign-in", () => {
  it("trims and lowercases the email", () => {
    const r = portalSignIn({ email: "  Client-Admin@Example.test ", password: DEMO_PASSWORD }, db);
    expect(r.ok && r.user.email).toBe("client-admin@example.test");
  });
  it("needs both fields", () => {
    expect(portalSignIn({ email: "", password: "x" }, db)).toEqual({
      ok: false,
      error: "Email and password are required.",
    });
  });
  it("gives one message for unknown, inactive, pending and wrong password", () => {
    const tries = [
      ["nobody@example.test", DEMO_PASSWORD],
      ["nora.pratt@example.test", DEMO_PASSWORD],
      ["caleb.ortiz@example.test", DEMO_PASSWORD],
      ["client-admin@example.test", "wrong"],
    ];
    for (const [email = "", password = ""] of tries)
      expect(portalSignIn({ email, password }, db)).toEqual({
        ok: false,
        error: "Invalid email or password.",
      });
  });
  it("uses a password set through a link instead of the demo password", () => {
    const users = seedAdmin.users.map((u) =>
      u.email === "client-admin@example.test" ? { ...u, password: "NewPass#1" } : u,
    );
    expect(
      portalSignIn(
        { email: "client-admin@example.test", password: DEMO_PASSWORD },
        { ...db, users },
      ).ok,
    ).toBe(false);
    expect(
      portalSignIn({ email: "client-admin@example.test", password: "NewPass#1" }, { ...db, users })
        .ok,
    ).toBe(true);
  });
  it("flags a forced reset and lists an internal user's clients", () => {
    const users = seedAdmin.users.map((u) =>
      u.email === "client-admin@example.test" ? { ...u, forceReset: true } : u,
    );
    const forced = portalSignIn(
      { email: "client-admin@example.test", password: DEMO_PASSWORD },
      { ...db, users },
    );
    expect(forced.ok && forced.forceReset).toBe(true);
    const internal = portalSignIn({ email: "internal@example.test", password: DEMO_PASSWORD }, db);
    expect(internal.ok && internal.clients).toEqual(["northwind", "bluebird"]);
  });
  it("refuses an internal user with no client portals", () => {
    const users = seedAdmin.users.map((u) =>
      u.email === "internal@example.test" ? { ...u, clients: [] } : u,
    );
    expect(
      portalSignIn({ email: "internal@example.test", password: DEMO_PASSWORD }, { ...db, users }),
    ).toEqual({
      ok: false,
      error: "No client portals are assigned to your account yet.",
    });
  });
});

describe("staff sign-in", () => {
  it("refuses emails without an active staff profile", () => {
    expect(
      staffSignIn({ email: "client-admin@example.test", password: DEMO_PASSWORD }, seedAdmin.staff),
    ).toEqual({
      ok: false,
      error: "Access denied. Your email is not authorized.",
    });
  });
  it("says Invalid password for a wrong password", () => {
    expect(
      staffSignIn({ email: "super_admin@example.test", password: "nope" }, seedAdmin.staff),
    ).toEqual({
      ok: false,
      error: "Invalid password.",
    });
  });
  it("gives a ticket viewer no shared-password fallback", () => {
    const staff = seedAdmin.staff.map((s) =>
      s.role === "ticket_viewer" ? without(s, "password") : s,
    );
    expect(
      staffSignIn({ email: "ticket_viewer@example.test", password: DEMO_PASSWORD }, staff).ok,
    ).toBe(false);
    expect(
      staffSignIn({ email: "ticket_viewer@example.test", password: DEMO_PASSWORD }, seedAdmin.staff)
        .ok,
    ).toBe(true);
  });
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
    expect(passwordProblem("short", "short")).toBe("Password must be at least 8 characters.");
    expect(passwordProblem("longenough", "other123")).toBe("Passwords do not match.");
  });
});
