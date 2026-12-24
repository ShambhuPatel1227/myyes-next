import { act, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** An in-memory BroadcastChannel, so a test can speak as another tab. */
class Channel extends EventTarget {
  static all: Channel[] = [];
  static sent: { name: string; data: unknown }[] = [];
  constructor(readonly name: string) {
    super();
    Channel.all.push(this);
  }
  postMessage(data: unknown) {
    Channel.sent.push({ name: this.name, data });
  }
}
const otherTab = (name: string, data: unknown) =>
  Channel.all
    .filter((c) => c.name === name)
    .forEach((c) => c.dispatchEvent(new MessageEvent("message", { data })));

const staffProfile = {
  id: 1,
  email: "admin@yes.example",
  firstName: "Ada",
  lastName: "Staff",
  userType: "staff",
  role: { id: 1, code: "super_admin", name: "Super Admin" },
  permissions: [],
  modules: [],
  consoleAdmin: true,
  activeClientId: null,
  scope: { allClients: true, clientIds: [], branchIds: [], previewClientIds: [] },
};
const clientProfile = {
  ...staffProfile,
  id: 2,
  email: "client@demo.example",
  userType: "client",
  consoleAdmin: false,
  activeClientId: 7,
  scope: { clientId: 7, allSites: true, siteIds: [] },
};

/** Tokens the fake server still accepts, and what the session routes were asked. */
let valid: Set<string>;
let cookies: Record<string, boolean>;
let requests: { action: string; area: string }[];
let issued: number;
let platform: typeof import("@/api/platform");

beforeEach(async () => {
  Channel.all = [];
  Channel.sent = [];
  valid = new Set();
  cookies = { superadmin: false, clientadmin: false };
  requests = [];
  issued = 0;
  vi.spyOn(console, "info").mockImplementation(() => undefined);
  vi.stubGlobal("BroadcastChannel", Channel);
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (url.startsWith("/api/session/")) {
      const action = url.split("/").at(-1)!;
      const { area } = JSON.parse(String(init.body)) as { area: string };
      requests.push({ action, area });
      if (action === "logout") {
        cookies[area] = false;
        return Response.json({ session: null });
      }
      if (action === "login") cookies[area] = true;
      if (!cookies[area]) return Response.json({ session: null });
      const accessToken = `${area}-${++issued}`;
      valid.add(accessToken);
      return Response.json({ area, session: { accessToken, expiresIn: 900 } });
    }
    const token = new Headers(init.headers).get("Authorization")!.replace("Bearer ", "");
    if (!valid.has(token)) return Response.json({}, { status: 401 });
    if (url.endsWith("/access/scope"))
      return Response.json({ clients: [{ id: 7, name: "Demo" }], sites: [] });
    if (url.endsWith("/me"))
      return Response.json(token.startsWith("superadmin") ? staffProfile : clientProfile);
    return Response.json({ token });
  });
  vi.resetModules();
  platform = await import("@/api/platform");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
const signInBoth = async () => {
  await platform.signInWithPassword("a", "b", "superadmin");
  await platform.signInWithPassword("a", "b", "clientadmin");
};

describe("independent staff and client sessions", () => {
  it("holds both and calls the platform with the right one", async () => {
    await signInBoth();
    expect(await platform.api("superadmin", "/x")).toEqual({ token: "superadmin-1" });
    expect(await platform.api("clientadmin", "/x")).toEqual({ token: "clientadmin-2" });
  });

  it("announces each sign-in and sign-out on its own channel only", async () => {
    await signInBoth();
    await platform.endSession("superadmin");
    expect(Channel.sent).toEqual([
      { name: "myyes-superadmin-session", data: { type: "signed-in", userId: 1 } },
      { name: "myyes-clientadmin-session", data: { type: "signed-in", userId: 2 } },
      { name: "myyes-superadmin-session", data: { type: "signed-out" } },
    ]);
  });

  it.each([
    ["superadmin", "clientadmin", 2],
    ["clientadmin", "superadmin", 1],
  ] as const)("signing out of %s leaves %s working", async (out, stays, id) => {
    await signInBoth();
    await platform.endSession(out);
    expect(await platform.restoreSession(out)).toBeNull();
    expect((await platform.restoreSession(stays))?.id).toBe(id);
    expect(requests.filter((r) => r.action === "logout")).toEqual([
      { action: "logout", area: out },
    ]);
  });

  it("renews one expired token without touching the other", async () => {
    await signInBoth();
    valid.delete("superadmin-1");
    expect(await platform.api("superadmin", "/x")).toEqual({ token: "superadmin-3" });
    expect(await platform.api("clientadmin", "/x")).toEqual({ token: "clientadmin-2" });
    expect(requests.filter((r) => r.action === "refresh")).toEqual([
      { action: "refresh", area: "superadmin" },
    ]);
  });

  it("ends only the area whose session is over", async () => {
    await signInBoth();
    valid.delete("clientadmin-2");
    cookies["clientadmin"] = false;
    await expect(platform.api("clientadmin", "/x")).rejects.toMatchObject({ status: 401 });
    expect(await platform.api("superadmin", "/x")).toEqual({ token: "superadmin-1" });
  });

  it("follows another tab in the same area, and ignores the other area", async () => {
    await signInBoth();
    otherTab("myyes-superadmin-session", { type: "signed-out" });
    expect(await platform.restoreSession("superadmin")).toBeNull();
    expect((await platform.restoreSession("clientadmin"))?.id).toBe(2);
    // Someone signs in again elsewhere: this tab may ask for the session once more.
    otherTab("myyes-superadmin-session", { type: "signed-in", userId: 5 });
    expect((await platform.restoreSession("superadmin"))?.id).toBe(1);
  });
});

describe("what a tab shows", () => {
  async function tab(person: "staff" | "client" | "preview") {
    // Imported after the reset, so the screen and the sessions share one module.
    const { DemoProvider, useDemo } = await import("@/components/myyes/context");
    const { staffFromProfile } = await import("@/domain/roles");
    function Screen() {
      const demo = useDemo();
      return (
        <>
          <button
            onClick={() => {
              if (person !== "client") demo.setStaff(staffFromProfile(staffProfile));
              if (person !== "staff") demo.setClient(staffFromProfile(clientProfile));
              if (person === "preview") demo.setPreview(true);
            }}
          >
            in
          </button>
          <p data-testid="who">
            {[demo.staff?.id, demo.client?.id, demo.preview && "preview"].filter(Boolean).join()}
          </p>
        </>
      );
    }
    render(
      <QueryClientProvider client={new QueryClient()}>
        <DemoProvider>
          <Screen />
        </DemoProvider>
      </QueryClientProvider>,
    );
    act(() => screen.getByRole("button").click());
    return () => screen.getByTestId("who").textContent;
  }
  const say = (area: string, data: unknown) => act(() => otherTab(`myyes-${area}-session`, data));

  it.each([
    ["staff", "clientadmin", "superadmin", "1"],
    ["client", "superadmin", "clientadmin", "2"],
    ["preview", "clientadmin", "superadmin", "1,2,preview"],
  ] as const)("a %s tab ignores %s and follows %s", async (person, other, own, shown) => {
    const who = await tab(person);
    say(other, { type: "signed-in", userId: 99 });
    say(other, { type: "signed-out" });
    expect(who()).toBe(shown);
    say(own, { type: "signed-out" });
    expect(who()).toBe("");
  });

  it("stays as it is when the same person signs in again elsewhere", async () => {
    await platform.signInWithPassword("a", "b", "superadmin");
    const who = await tab("staff");
    say("superadmin", { type: "signed-in", userId: 1 });
    expect(who()).toBe("1");
    say("superadmin", { type: "signed-in", userId: 5 });
    expect(who()).toBe("");
  });
});
