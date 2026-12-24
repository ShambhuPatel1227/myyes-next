import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** The order calls with a fake network: what is sent, and what happens when access is refused. */
type Reply = { status: number; body?: unknown };
let replies: Reply[] = [];
let sent: { url: string; init: RequestInit }[] = [];
let renewals: (Reply | null)[] = [];
const session = (token: string): Reply => ({
  status: 200,
  body: { session: { accessToken: token, expiresIn: 900 } },
});
const list = { items: [], total: 0, page: 1, pageSize: 25, lastUpdated: null };
const auth = (i: number) => (sent[i]!.init.headers as Record<string, string>)["Authorization"];

beforeEach(() => {
  vi.resetModules();
  vi.spyOn(console, "info").mockImplementation(() => undefined);
  replies = [];
  sent = [];
  renewals = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const renewing = url.startsWith("/api/session/");
    if (!renewing) sent.push({ url, init });
    const reply = renewing ? renewals.shift() : replies.shift();
    if (!reply) throw new Error(`Unexpected call: ${url}`);
    return new Response(reply.body === undefined ? null : JSON.stringify(reply.body), {
      status: reply.status,
    });
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
const load = async (query = {}) => {
  const { orderListOptions } = await import("@/api/orders");
  const { queryFn } = orderListOptions("a@b.example", query);
  return (queryFn as unknown as () => Promise<typeof list>)();
};

describe("order calls", () => {
  it("carry the person's token and filters", async () => {
    renewals = [session("one")];
    replies = [{ status: 200, body: list }];
    expect((await load({ siteId: 2 })).total).toBe(0);
    expect(sent[0]!.url).toMatch(/\/api\/v1\/orders\?siteId=2&page=1&pageSize=25$/);
    expect(auth(0)).toBe("Bearer one");
  });
  it("renew an expired token once and repeat the call", async () => {
    renewals = [session("old"), session("new")];
    replies = [{ status: 401 }, { status: 200, body: list }];
    await load();
    expect([auth(0), auth(1)]).toEqual(["Bearer old", "Bearer new"]);
  });
  it("end the session when it cannot be renewed", async () => {
    const ended = vi.fn();
    window.addEventListener("myyes-ended", ended);
    renewals = [session("old"), { status: 200, body: { session: null } }];
    replies = [{ status: 401 }];
    await expect(load()).rejects.toMatchObject({ status: 401 });
    expect(ended).toHaveBeenCalledOnce();
    // Nothing more is sent for the ended session.
    await expect(load()).rejects.toMatchObject({ status: 401 });
    expect(sent).toHaveLength(1);
    window.removeEventListener("myyes-ended", ended);
  });
  it("read the access again after a refusal, and keep the session", async () => {
    const recheck = vi.fn();
    const ended = vi.fn();
    window.addEventListener("myyes-recheck", recheck);
    window.addEventListener("myyes-ended", ended);
    renewals = [session("one")];
    replies = [{ status: 403, body: { message: "Access denied" } }];
    await expect(load()).rejects.toMatchObject({ status: 403, message: "Access denied" });
    expect(recheck).toHaveBeenCalledOnce();
    expect(ended).not.toHaveBeenCalled();
    window.removeEventListener("myyes-recheck", recheck);
    window.removeEventListener("myyes-ended", ended);
  });
  it("do not ask again for an order that is not theirs", async () => {
    const { ApiError, retryOutages } = await import("@/api/platform");
    expect(retryOutages(0, new ApiError(404, ""))).toBe(false);
    expect(retryOutages(0, new ApiError(503, ""))).toBe(true);
    expect(retryOutages(2, new ApiError(503, ""))).toBe(false);
  });
  it("refuse an answer that is not an order list", async () => {
    renewals = [session("one")];
    replies = [{ status: 200, body: { items: "none" } }];
    await expect(load()).rejects.toMatchObject({ status: 502 });
  });
  it("send the submission key with a new order", async () => {
    const { submitOrder } = await import("@/api/orders");
    renewals = [session("one")];
    replies = [{ status: 409, body: { message: "Already used" } }];
    await expect(submitOrder({ siteId: 1, positions: 2 }, "ord_1234567890abcdef")).rejects.toThrow(
      "Already used",
    );
    const { method, headers, body } = sent[0]!.init;
    expect(method).toBe("POST");
    expect((headers as Record<string, string>)["Idempotency-Key"]).toBe("ord_1234567890abcdef");
    expect(JSON.parse(String(body))).toEqual({ siteId: 1, positions: 2 });
  });
});
