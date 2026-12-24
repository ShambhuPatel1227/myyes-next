import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/session/[action]/route";

const STAFF = "myyes_superadmin_refresh";
const CLIENT = "myyes_clientadmin_refresh";

/** The platform's answers by path. Each test overrides what it needs. */
let answers: Record<string, () => Response>;
const calls: { path: string; body: unknown }[] = [];
const json = (body: unknown, status = 200) => Response.json(body, { status });
const tokens = (name: string) => () =>
  json({
    accessToken: `${name}-access`,
    refreshToken: `${name}-refresh`,
    tokenType: "Bearer",
    expiresIn: 900,
  });
const me = (userType: string) => () => json({ userType });

beforeEach(() => {
  calls.length = 0;
  answers = { "/auth/logout": () => new Response(null, { status: 204 }) };
  vi.spyOn(console, "info").mockImplementation(() => undefined);
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const path = new URL(url).pathname.replace("/api/v1", "");
    calls.push({ path, body: init.body ? JSON.parse(String(init.body)) : null });
    const answer = answers[path];
    if (!answer) throw new TypeError("network");
    return answer();
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function post(action: string, body?: unknown, cookies: Record<string, string> = {}) {
  const response = await POST(
    new NextRequest(`http://localhost:3000/api/session/${action}`, {
      method: "POST",
      headers: {
        cookie: Object.entries(cookies)
          .map(([k, v]) => `${k}=${v}`)
          .join("; "),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    }),
    { params: Promise.resolve({ action }) },
  );
  return { response, set: response.cookies, body: await response.json() };
}
const both = { [STAFF]: "s.staff-old", [CLIENT]: "p.client-old" };

describe("separate session cookies", () => {
  it.each([
    ["superadmin", "staff", STAFF, CLIENT],
    ["clientadmin", "client", CLIENT, STAFF],
  ])("signs in to %s without touching the other cookie", async (area, type, own, other) => {
    answers["/auth/login"] = tokens(type);
    answers["/me"] = me(type);
    const { response, set, body } = await post("login", { area, email: "a", password: "b" }, both);
    expect(response.status).toBe(200);
    expect(set.get(own)).toMatchObject({
      value: `s.${type}-refresh`,
      httpOnly: true,
      sameSite: "strict",
      path: "/api/session",
    });
    expect(set.has(other)).toBe(false);
    expect(JSON.stringify(body)).not.toContain(`${type}-refresh`);
  });

  it("refuses the wrong sign-in page, ends that new session and keeps both cookies", async () => {
    answers["/auth/login"] = tokens("client");
    answers["/me"] = me("client");
    const { response, set, body } = await post("login", { area: "superadmin" }, both);
    expect(response.status).toBe(403);
    expect(body.message).toBe("Use the client portal to sign in.");
    expect(set.getAll()).toEqual([]);
    expect(calls.at(-1)).toEqual({
      path: "/auth/logout",
      body: { refreshToken: "client-refresh" },
    });
  });

  it("keeps both cookies when the account cannot be checked or the password is wrong", async () => {
    answers["/auth/login"] = tokens("staff");
    let result = await post("login", { area: "superadmin" }, both);
    expect(result.response.status).toBe(502);
    expect(result.set.getAll()).toEqual([]);
    answers["/auth/login"] = () => json({ message: "Wrong email or password." }, 401);
    result = await post("login", { area: "superadmin" }, both);
    expect(result.response.status).toBe(401);
    expect(result.set.getAll()).toEqual([]);
  });

  it.each([
    ["staff", "superadmin", STAFF],
    ["client", "clientadmin", CLIENT],
  ])("puts an invited %s account in its own cookie", async (type, area, own) => {
    answers["/auth/accept-invite"] = tokens(type);
    answers["/me"] = me(type);
    const { set, body } = await post("accept-invite", { token: "t", password: "p" }, both);
    expect(body.area).toBe(area);
    expect(set.getAll().map((c) => c.name)).toEqual([own]);
  });

  it.each([
    ["superadmin", STAFF, "staff-old", "s."],
    ["clientadmin", CLIENT, "client-old", "p."],
  ])("renews only %s, and keeps Remember me", async (area, own, sent, prefix) => {
    answers["/auth/refresh"] = tokens("new");
    const { set } = await post("refresh", { area }, both);
    expect(calls).toEqual([{ path: "/auth/refresh", body: { refreshToken: sent } }]);
    expect(set.getAll().map((c) => c.name)).toEqual([own]);
    expect(set.get(own)?.value).toBe(`${prefix}new-refresh`);
    expect(set.get(own)?.maxAge).toBe(prefix === "p." ? 604800 : undefined);
  });

  it("clears only the area whose session has expired", async () => {
    answers["/auth/refresh"] = () => json({}, 401);
    const { set, body } = await post("refresh", { area: "clientadmin" }, both);
    expect(body).toEqual({ session: null });
    expect(set.getAll().map((c) => [c.name, c.maxAge])).toEqual([[CLIENT, 0]]);
  });

  it("does not use one area's cookie for the other", async () => {
    const { body } = await post("refresh", { area: "clientadmin" }, { [STAFF]: "s.staff-old" });
    expect(body).toEqual({ session: null });
    expect(calls).toEqual([]);
  });

  it("signs out only one area, even when the platform is down", async () => {
    let { response, set } = await post("logout", { area: "superadmin" }, both);
    expect(response.status).toBe(200);
    expect(calls).toEqual([{ path: "/auth/logout", body: { refreshToken: "staff-old" } }]);
    expect(set.getAll().map((c) => c.name)).toEqual([STAFF]);
    delete answers["/auth/logout"];
    ({ response, set } = await post("logout", { area: "clientadmin" }, both));
    expect(response.status).toBe(503);
    expect(set.getAll().map((c) => [c.name, c.maxAge])).toEqual([[CLIENT, 0]]);
  });

  it("refuses a missing or unknown area", async () => {
    expect((await post("logout", undefined, both)).response.status).toBe(400);
    expect((await post("refresh", { area: "constructor" }, both)).response.status).toBe(400);
    expect(calls).toEqual([]);
  });

  it("deletes the old shared cookie without using it", async () => {
    const { set } = await post("refresh", { area: "superadmin" }, { myyes_refresh: "s.old" });
    expect(calls).toEqual([]);
    expect(set.getAll().map((c) => [c.name, c.maxAge])).toEqual([["myyes_refresh", 0]]);
  });
});
