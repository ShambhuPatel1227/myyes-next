import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ASSOCIATE_SUBTYPES,
  associateAnswers,
  clientStatus,
  firstAnswers,
  requestAccess,
  requestFilters,
  requestKey,
  requestQuery,
  settled,
  shownDetails,
  splitActivity,
  staffRequestDetail,
} from "@/domain/request-contract";
import { workspaceQueue } from "@/domain/staff-orders";
import { withGrants } from "./access-fixture";

describe("request numbers", () => {
  it.each([
    ["AR-12", "AR-12"],
    [" q-7 ", "Q-7"],
    ["wr-1", "WR-1"],
    ["ORD-1", null],
    ["AR-0", null],
    ["AR-2147483648", null],
    ["../AR-1", null],
    [undefined, null],
  ])("%j is %j", (typed, key) => expect(requestKey(typed)).toBe(key));
});

describe("associate answers", () => {
  it("has the nine types", () => expect(Object.keys(ASSOCIATE_SUBTYPES)).toHaveLength(9));
  it("needs the last day worked for a removal only", () => {
    expect(associateAnswers("removal_request", {}).problems).toEqual({
      effectiveDate: "Enter the last day worked",
    });
    for (const subtype of Object.keys(ASSOCIATE_SUBTYPES).filter((s) => s !== "removal_request"))
      expect(associateAnswers(subtype, firstAnswers(subtype)).problems).toEqual({});
  });
  it("sends typed values and leaves empty ones out", () =>
    expect(
      associateAnswers("attendance_issue", {
        effectiveDate: "2026-12-28",
        noCallNoShow: "yes",
        occurrences: " 3 ",
        newShift: "belongs to another type",
      }).details,
    ).toEqual({ effectiveDate: "2026-12-28", noCallNoShow: true, occurrences: 3 }));
  it("refuses a count that is not a whole number", () =>
    expect(associateAnswers("attendance_issue", { occurrences: "2.5" }).problems).toHaveProperty(
      "occurrences",
    ));
  it("drops the end date of an open-ended extension", () =>
    expect(
      associateAnswers("extension", { newEndDate: "2027-01-31", indefinite: "yes" }).details,
    ).toEqual({ indefinite: true }));
  it("shows them in the form's words and order", () =>
    expect(
      shownDetails({
        subtype: "removal_request",
        details: {
          later: "kept",
          eligibleForRehire: false,
          reason: "no_longer_needed",
          effectiveDate: "2026-12-31",
        },
      }),
    ).toEqual([
      ["Last day of work", "Dec 31, 2026"],
      ["Reason", "No Longer Needed"],
      ["Eligible for rehire?", "No"],
      ["later", "kept"],
    ]));
});

describe("showing a request", () => {
  it("calls a finished question answered", () => {
    expect(clientStatus({ type: "question", status: "done" })[0]).toBe("Answered");
    expect(clientStatus({ type: "worker", status: "done" })[0]).toBe("Completed");
  });
  it("closes named workers only when everyone has a final result", () => {
    expect(settled([])).toMatchObject({ all: false });
    expect(settled([{ outcome: "available" }, { outcome: "declined" }]).all).toBe(false);
    expect(settled([{ outcome: "confirmed_assignment" }, { outcome: "declined" }])).toEqual({
      all: true,
      openPlaces: true,
    });
    expect(settled([{ outcome: "confirmed_assignment" }])).toEqual({
      all: true,
      openPlaces: false,
    });
  });
  it("reads messages from the oldest and history from the newest", () =>
    expect(
      splitActivity([
        { type: "answered" },
        { type: "claimed" },
        { type: "client_replied" },
        { type: "submitted" },
      ]),
    ).toEqual({
      messages: [{ type: "client_replied" }, { type: "answered" }],
      history: [{ type: "claimed" }, { type: "submitted" }],
    }));
});

describe("filters", () => {
  it("reads the address, with the older word for needs reply", () => {
    expect(requestFilters({ view: "reply", q: " #AR-1 ", page: 2 })).toEqual({
      view: "needs_reply",
      search: "AR-1",
      page: 2,
    });
    expect(requestFilters({ view: "nonsense", page: -1 })).toEqual({
      view: "all",
      search: undefined,
      page: 1,
    });
  });
  it("sends only what is set", () =>
    expect(requestQuery({ view: "open", type: undefined, search: "a&b", page: 1 })).toBe(
      "?pageSize=25&view=open&search=a%26b&page=1",
    ));
  it("still opens the sample list from older links", () => {
    expect(workspaceQueue({ queue: "requests" })).toBe("requests");
  });
});

describe("access", () => {
  it("follows each type's own permission", () => {
    expect(
      requestAccess(withGrants("requests", "associate-request", "new-request"), false),
    ).toEqual({ view: true, question: false, associate: true, worker: false });
    expect(
      requestAccess(withGrants("requests", "questions", "new-request", "reply"), false).question,
    ).toBe(true);
  });
  it("gives a staff preview nothing", () =>
    expect(
      Object.values(requestAccess(withGrants("requests", "new-request", "reply"), true)),
    ).not.toContain(true));
});

describe("request calls", () => {
  let sent: { url: string; init: RequestInit }[] = [];
  let answer: { status: number; body: unknown };
  const summary = {
    key: "AR-5",
    type: "associate",
    subtype: "other",
    category: null,
    subject: "Sam P.: Other request",
    status: "received",
    site: null,
    order: null,
    replacementOrder: null,
    sentBy: "Pat Demo",
    sentAt: "2026-12-29T17:00:00.000Z",
    updatedAt: "2026-12-29T17:00:00.000Z",
    respondBy: "2026-12-30T17:00:00.000Z",
    firstResponseAt: null,
    closedAt: null,
    reopenedAt: null,
    needsReply: false,
    message: "Hello",
    details: {},
    people: [{ id: 1, associateId: null, name: "Sam P.", outcome: null, result: null }],
    activity: [],
  };
  const detail = { ...summary, canReply: true, canReplace: false };
  const staffDetail = {
    ...summary,
    version: 4,
    priority: "normal",
    overdue: false,
    client: { id: 1, name: "Demo" },
    assignee: null,
    original: {},
    requester: { name: "Pat Demo", email: "pat@demo.example" },
    correctable: ["message"],
    actions: ["claim"],
  };
  beforeEach(() => {
    vi.resetModules();
    vi.spyOn(console, "info").mockImplementation(() => undefined);
    sent = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      if (url.startsWith("/api/session/"))
        return Response.json({ session: { accessToken: "one", expiresIn: 900 } });
      sent.push({ url, init });
      return Response.json(answer.body, { status: answer.status });
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("send a new request with its own key", async () => {
    answer = { status: 201, body: detail };
    const { requestChange } = await import("@/api/requests");
    const body = {
      subtype: "other",
      person: { name: "Sam P." },
      message: "Hello",
      details: {},
      priority: "normal",
    };
    expect((await requestChange(body, "req_1234567890abcdef")).key).toBe("AR-5");
    expect(sent[0]!.url).toMatch(/\/api\/v1\/requests\/associate$/);
    expect(sent[0]!.init.headers).toMatchObject({ "Idempotency-Key": "req_1234567890abcdef" });
    expect(JSON.parse(String(sent[0]!.init.body))).toEqual(body);
  });
  it("name the version of every staff change", async () => {
    answer = { status: 200, body: staffDetail };
    const { recordOutcome } = await import("@/api/staff-requests");
    await recordOutcome({ key: "WR-9", version: 3 }, 7, { outcome: "available", message: "Yes" });
    expect(sent[0]!.url).toMatch(/\/staff\/requests\/WR-9\/people\/7\/outcome$/);
    expect(JSON.parse(String(sent[0]!.init.body))).toEqual({
      version: 3,
      outcome: "available",
      message: "Yes",
    });
  });
  it("pass on why a change was refused", async () => {
    answer = { status: 409, body: { message: "This request changed. Refresh it before saving." } };
    const { claimRequest } = await import("@/api/staff-requests");
    await expect(claimRequest({ key: "AR-5", version: 1 })).rejects.toMatchObject({
      status: 409,
      message: "This request changed. Refresh it before saving.",
    });
  });
  it("refuse half an answer", () => {
    expect(staffRequestDetail.safeParse(staffDetail).success).toBe(true);
    const { version: _, ...without } = staffDetail;
    expect(staffRequestDetail.safeParse(without).success).toBe(false);
  });
});
