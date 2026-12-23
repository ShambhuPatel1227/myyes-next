import { describe, expect, it } from "vitest";
import { NOW, associates, seedTickets } from "@/api/mock";
import {
  ASSOCIATE_REQUEST_FIELDS,
  associateFacts,
  associateRequestProblems,
  nextTicketId,
  submitAssociateRequest,
  submitWorkerRequest,
  workerRequestProblems,
} from "@/domain/request-intake";
import { originalFields } from "@/domain/requests";

const a = associates[1]!;
const b = associates[2]!;
const base = {
  tickets: seedTickets,
  company: "Northwind Packaging Co.",
  author: "Dana Whitfield",
  key: "ar_abcdefghijklmnop",
  now: NOW,
  date: "Dec 10, 2026",
  associates,
};
const change = {
  associateId: a.id,
  requestType: "Removal Request",
  details: " No longer needed ",
  priority: "high",
  values: { effective_date: "2026-12-18", issue_reason: "no_longer_needed" } as Record<
    string,
    string
  >,
};
const openOrders = [{ id: "990101", title: "Demo Packaging Associate" }];
const workers = {
  associateIds: [a.id, b.id, a.id],
  requestType: "general_request",
  orderId: "",
  otherName: "",
  start: "2026-12-21",
  shift: " Day ",
  notes: "",
  first: "Dana",
  last: "Whitfield",
  phone: "",
};
const wctx = { ...base, key: "wr_abcdefghijklmnop", openOrders, location: null };

describe("associate change requests", () => {
  it("names every missing field", () => {
    expect(
      associateRequestProblems({
        associateId: "",
        requestType: "",
        details: " ",
        priority: "now",
        values: {},
      }),
    ).toEqual({
      associate: "Choose the associate this request is about.",
      requestType: "Select a request type.",
      details: "Describe your request.",
      priority: "Select a valid priority",
    });
    expect(associateRequestProblems({ ...change, values: {} })).toEqual({
      effective_date: "Enter the last day worked",
    });
    expect(associateRequestProblems({ ...change, requestType: "Promotion" })).toEqual({
      requestType: "Select a supported associate request type",
    });
  });
  it("saves a ticket with the chosen type's answers only", () => {
    const r = submitAssociateRequest(
      { ...change, values: { ...change.values, new_shift: "Nights" } },
      base,
    );
    if (r.problem !== null) throw new Error(r.problem);
    expect(r.value).toMatchObject({
      kind: "Associate request",
      changeType: "Removal Request",
      message: "No longer needed",
      priority: "high",
      location: a.location,
      workers: [{ name: a.name }],
    });
    const labels = r.value.answers?.map(([k]) => k);
    expect(labels).toEqual(["Placement", "Last day of work", "Reason", "Priority"]);
    expect(originalFields(r.value)).toContainEqual(["Reason", "No Longer Needed"]);
  });
  it("drops the end date when the extension is indefinite", () => {
    const r = submitAssociateRequest(
      {
        ...change,
        requestType: "Extension",
        values: { new_end_date: "2027-01-31", indefinite: "1" },
      },
      base,
    );
    if (r.problem !== null) throw new Error(r.problem);
    const labels = r.value.answers?.map(([k]) => k);
    expect(labels).toContain("Indefinite / No end date");
    expect(labels).not.toContain("New end date");
  });
  it("takes read-only values from the associate", () => {
    expect(ASSOCIATE_REQUEST_FIELDS["Rate Adjustment"]?.some((f) => f.from === "rate")).toBe(true);
    expect(associateFacts(a, NOW).rate).toBe(`$${a.pay.toFixed(2)}/hr`);
  });
  it("returns the saved ticket on a repeated submit and refuses a reused key", () => {
    const first = submitAssociateRequest(change, base);
    if (first.problem !== null) throw new Error(first.problem);
    const tickets = [first.value, ...seedTickets];
    expect(submitAssociateRequest(change, { ...base, tickets })).toMatchObject({ existing: true });
    expect(
      submitAssociateRequest({ ...change, details: "Other" }, { ...base, tickets }).problem,
    ).toBe("This submission identifier belongs to a different request.");
  });
});

describe("named-worker requests", () => {
  it("needs associates in view and an open order", () => {
    const ctx = { associates, openOrders };
    expect(workerRequestProblems({ ...workers, associateIds: [] }, ctx)["associates"]).toBe(
      "No associates selected",
    );
    expect(
      workerRequestProblems({ ...workers, requestType: "specific_order", orderId: "1" }, ctx)[
        "orderId"
      ],
    ).toBe("Select an open job order.");
  });
  it("saves one ticket for all selected associates", () => {
    const r = submitWorkerRequest(workers, wctx);
    if (r.problem !== null) throw new Error(r.problem);
    expect(r.value.kind).toBe("Named workers");
    expect(r.value.subject).toBe("Request for 2 named workers");
    expect(r.value.workers).toEqual([{ name: a.name }, { name: b.name }]);
    expect(r.value.answers).toContainEqual(["Shift preference", "Day"]);
  });
  it("links a specific job order", () => {
    const r = submitWorkerRequest(
      { ...workers, requestType: "specific_order", orderId: "990101" },
      wctx,
    );
    if (r.problem !== null) throw new Error(r.problem);
    expect(r.value.orderNumber).toBe("990101");
    expect(r.value.subject).toBe("Named workers for Demo Packaging Associate");
  });
});

it("numbers tickets after the highest existing one", () => {
  expect(nextTicketId([{ ...seedTickets[0]!, id: "AR-2000" }], "AR", 1060)).toBe("AR-2001");
  expect(nextTicketId([], "AR", 1060)).toBe("AR-1061");
});
