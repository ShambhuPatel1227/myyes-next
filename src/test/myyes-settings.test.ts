import { describe, expect, it } from "vitest";
import { seedAdmin } from "@/api/admin-mock";
import {
  ACTIVITY_PAGE_SIZE,
  PAGE_ACCESS_KEYS,
  actionLabel,
  activeSessions,
  defaultNotificationPrefs,
  filterActivity,
  forcePasswordReset,
  frequencyOptions,
  savePrefs,
  terminateSession,
  editUser,
  inviteUser,
  normalizePageAccess,
  pageAccessFor,
  pagesLabel,
  resendInvite,
  toggleActive,
} from "@/domain/settings";

const users = seedAdmin.users;
const NOW = "2026-12-10T17:00:00Z";
const me = "client-admin@example.test";
const ctx = { users, client: "northwind", now: NOW, id: "PU-900", token: "tok" };
const jordan = users.find((u) => u.email === "client-viewer@example.test")!;
const dana = users.find((u) => u.email === me)!;

describe("page access", () => {
  it("normalises like the server", () => {
    expect(normalizePageAccess("all")).toBeNull();
    expect(normalizePageAccess(["orders", "orders", "nope"])).toEqual(["dashboard", "orders"]);
    expect(normalizePageAccess(PAGE_ACCESS_KEYS)).toBeNull();
    expect(pageAccessFor("admin", ["dashboard"])).toBeNull();
    expect(pagesLabel({ role: "viewer", pages: ["dashboard", "orders"] })).toBe(
      `2 of ${PAGE_ACCESS_KEYS.length} pages`,
    );
    expect(pagesLabel({ role: "admin", pages: ["dashboard"] })).toBe("All pages");
  });
});

describe("invite user", () => {
  const base = { email: "new.person@example.test", first: "New", last: "Person", role: "viewer" };
  it("checks fields, email and duplicates", () => {
    expect(inviteUser({ ...base, first: " ", pages: null }, ctx).problem).toBe(
      "Please fill in all required fields",
    );
    expect(inviteUser({ ...base, email: "nobody@example", pages: null }, ctx).problem).toBe(
      "Valid email is required",
    );
    expect(
      inviteUser({ ...base, email: " Client-Viewer@Example.test", pages: null }, ctx).problem,
    ).toBe("A user with that email already exists");
  });
  it("creates a pending user with a 72-hour link and coerces the role", () => {
    const r = inviteUser({ ...base, role: "owner", pages: ["orders"] }, ctx);
    if (r.problem !== null) throw new Error(r.problem);
    expect(r.value).toMatchObject({
      status: "Pending",
      role: "viewer",
      pages: ["dashboard", "orders"],
      token: "tok",
      tokenExpires: "2026-12-13T17:00:00.000Z",
    });
  });
});

describe("edit, deactivate and resend", () => {
  const edit = { users, client: "northwind", me };
  it("blocks your own role and other clients", () => {
    expect(
      editUser({ first: "Dana", last: "W", role: "viewer", pages: null }, { ...edit, id: dana.id })
        .problem,
    ).toBe("You cannot change your own role");
    expect(editUser({ first: "", last: "", pages: null }, { ...edit, id: "PU-999" }).problem).toBe(
      "User not found",
    );
    expect(
      editUser({ first: "J", last: "L", role: "owner", pages: null }, { ...edit, id: jordan.id })
        .problem,
    ).toBe("Invalid role");
  });
  it("accepts blank names and reports changes", () => {
    const r = editUser(
      { first: "", last: "Lee", role: "admin", pages: [] },
      { ...edit, id: jordan.id },
    );
    if (r.problem !== null) throw new Error(r.problem);
    expect(r.value.roleChanged).toBe(true);
    expect(r.value.user.pages).toBeNull();
    expect(r.value.changes).toEqual(["first name", "portal access", "page access"]);
  });
  it("toggles active and ends sessions", () => {
    expect(toggleActive({ ...edit, id: dana.id }).problem).toBe("You cannot deactivate yourself");
    const r = toggleActive({ ...edit, id: jordan.id });
    if (r.problem !== null) throw new Error(r.problem);
    expect(r.value).toMatchObject({ status: "Inactive", sessions: 0 });
  });
  it("resends only to users without an account", () => {
    expect(resendInvite({ ...ctx, id: jordan.id }).problem).toBe(
      "User has already set up their account",
    );
    const pending = users.find((u) => u.client === "northwind" && u.status === "Pending")!;
    const r = resendInvite({ ...ctx, id: pending.id });
    expect(r.problem).toBeNull();
  });
});

describe("notifications, sessions and activity", () => {
  it("offers 'As it happens' only on ticket types and coerces bad frequencies", () => {
    expect(frequencyOptions("weekly_summary").map((o) => o[0])).toEqual([
      "daily",
      "weekly",
      "monthly",
    ]);
    expect(frequencyOptions("order_intake")[0]).toEqual(["immediate", "As it happens"]);
    const saved = savePrefs(defaultNotificationPrefs(), [
      { type: "weekly_summary", enabled: true, frequency: "immediate" },
      { type: "order_intake", enabled: true, frequency: "immediate" },
      { type: "unknown", enabled: true, frequency: "daily" },
    ]);
    expect(saved.find((p) => p.type === "weekly_summary")?.frequency).toBe("weekly");
    expect(saved.find((p) => p.type === "order_intake")).toMatchObject({
      enabled: true,
      frequency: "immediate",
    });
    expect(saved).toHaveLength(defaultNotificationPrefs().length);
  });
  it("lists unexpired sessions and protects your own", () => {
    const sessions = activeSessions(users, "northwind", NOW);
    expect(sessions.map((s) => s.user.email)).toEqual([me, "client-viewer@example.test"]);
    expect(terminateSession({ sessions, id: sessions[0]!.id, me }).problem).toBe(
      "You cannot terminate your own session",
    );
    expect(terminateSession({ sessions, id: "S-x", me }).problem).toBe("Session not found");
    const r = terminateSession({ sessions, id: sessions[1]!.id, me });
    expect(r.problem === null && r.value.sessions).toBe(0);
  });
  it("forces a reset and ends sessions", () => {
    const r = forcePasswordReset({ users, client: "northwind", id: jordan.id });
    expect(r.problem === null && r.value).toMatchObject({ forceReset: true, sessions: 0 });
    expect(forcePasswordReset({ users, client: "bluebird", id: jordan.id }).problem).toBe(
      "User not found",
    );
  });
  it("filters the activity log by user, action and dates", () => {
    const audit = seedAdmin.audit;
    const last30 = filterActivity(audit, { client: "northwind", now: NOW });
    expect(last30.every((e) => e.at >= "2026-11-10T17:00:00.000Z")).toBe(true);
    expect(last30.length).toBeGreaterThan(ACTIVITY_PAGE_SIZE);
    const views = filterActivity(audit, {
      client: "northwind",
      now: NOW,
      action: "view_headcount",
    });
    expect(views.length).toBeGreaterThan(0);
    expect(views.every((e) => e.target === "portal/headcount")).toBe(true);
    const day = filterActivity(audit, {
      client: "northwind",
      now: NOW,
      start: "2026-12-10",
      end: "2026-12-10",
    });
    expect(day.every((e) => e.at.startsWith("2026-12-10"))).toBe(true);
    expect(actionLabel({ action: "page_view", target: "portal/headcount" })).toBe(
      "Viewed Headcount",
    );
  });
});
