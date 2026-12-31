import { describe, expect, it } from "vitest";
import {
  headcountIssue,
  releaseBody,
  type Releasable,
  type ReleaseForm,
} from "@/domain/order-changes";
import {
  associateList,
  leavingFacts,
  shownDetails,
  staffRequestDetail,
  subtypeLabel,
} from "@/domain/request-contract";

const today = "2026-12-30";
const person = (placementId: number, more: Partial<Releasable> = {}): Releasable => ({
  placementId,
  associateId: placementId + 100,
  name: `Person ${placementId}`,
  title: "Packer",
  shift: "1st",
  siteId: 1,
  siteName: "Ogden",
  orderKey: "JO-9",
  orderShift: "1st",
  startDate: "2026-10-01",
  hours: 300,
  releasing: null,
  ...more,
});
const options = (...people: Releasable[]) => ({ order: null, canReplace: true, people });
const leaves = { lastDay: today, reason: "attendance", rehire: "yes" as const };
const form = (more: Partial<ReleaseForm> = {}): ReleaseForm => ({
  leaving: { 1: leaves },
  notes: "",
  replace: true,
  replacements: "1",
  neededBy: "2027-01-04",
  shift: "",
  ...more,
});

describe("release and replace", () => {
  it("sends each person's own answers and the replacement", () => {
    const leaving = {
      1: leaves,
      2: { lastDay: "2027-01-02", reason: "safety", rehire: "no" as const },
    };
    const { problems, body } = releaseBody(
      form({ leaving, replacements: "2" }),
      options(person(1), person(2), person(3)),
      today,
    );
    expect(problems).toEqual({});
    expect(body).toEqual({
      people: [
        {
          associateId: 101,
          placementId: 1,
          lastDay: today,
          reason: "attendance",
          eligibleForRehire: true,
        },
        {
          associateId: 102,
          placementId: 2,
          lastDay: "2027-01-02",
          reason: "safety",
          eligibleForRehire: false,
        },
      ],
      replacement: { positions: 2, neededBy: "2027-01-04" },
    });
  });
  it("leaves the replacement out when nobody should come, or this person may not order", () => {
    expect(
      releaseBody(form({ replace: false }), options(person(1)), today).body,
    ).not.toHaveProperty("replacement");
    const mayNot = { ...options(person(1)), canReplace: false };
    expect(releaseBody(form(), mayNot, today).body).not.toHaveProperty("replacement");
  });
  it.each<[string, Partial<ReleaseForm>, Releasable[], string]>([
    ["nobody", { leaving: {} }, [person(1)], "people"],
    ["someone already leaving", {}, [person(1, { releasing: "AR-4" })], "people"],
    ["no reason", { leaving: { 1: { ...leaves, reason: "" } } }, [person(1)], "reason-1"],
    ["no rehire answer", { leaving: { 1: { ...leaves, rehire: "" } } }, [person(1)], "rehire-1"],
    [
      "other without a note",
      { leaving: { 1: { ...leaves, reason: "other" } } },
      [person(1)],
      "notes",
    ],
    ["more replacements than people", { replacements: "2" }, [person(1)], "replacements"],
    ["a day in the past", { neededBy: "2026-12-29" }, [person(1)], "neededBy"],
    ["a job without a shift", {}, [person(1, { orderShift: null })], "shift"],
    [
      "two sites",
      { leaving: { 1: leaves, 2: leaves } },
      [person(1), person(2, { siteId: 2 })],
      "people",
    ],
  ])("refuses %s", (_what, change, people, input) =>
    expect(Object.keys(releaseBody(form(change), options(...people), today).problems)).toEqual([
      input,
    ]),
  );
});

describe("headcount change", () => {
  it("never goes below the people already placed", () => {
    const now = { requested: 10, filled: 6 };
    expect(headcountIssue(now, 6)).toBe("");
    expect(headcountIssue(now, 12)).toBe("");
    expect(headcountIssue(now, 5)).toContain("Release associates before going below 6");
    for (const wrong of [10, 0, 1.5, 501]) expect(headcountIssue(now, wrong)).not.toBe("");
  });
});

describe("showing the new requests", () => {
  it("reads a headcount change and a release in plain words", () => {
    expect(subtypeLabel({ type: "associate", subtype: "headcount_change", category: null })).toBe(
      "Headcount change",
    );
    expect(
      shownDetails({
        subtype: "headcount_change",
        details: { effectiveDate: "2027-01-04", reason: "more_work", stopPostings: false },
      }),
    ).toEqual([
      ["Effective date", "Jan 4, 2027"],
      ["Reason", "More work than planned"],
      ["Stop job postings", "No"],
    ]);
    expect(
      leavingFacts({
        id: 1,
        associateId: 2,
        name: "Ann P.",
        outcome: null,
        result: "",
        lastDay: "2026-12-30",
        reason: "no_longer_needed",
        eligibleForRehire: false,
        placement: null,
      }),
    ).toEqual(["Last day Dec 30, 2026", "No Longer Needed", "Not eligible for rehire"]);
  });
  it("still reads answers from before these fields existed", () => {
    const old = { id: 1, name: "Ann P.", status: "started", startDate: null, endDate: null };
    expect(associateList.parse([{ ...old, site: null, order: null }])[0]?.position).toBe("");
    const { tasks, headcountChange, updatesAvionte } = staffRequestDetail.shape;
    expect([tasks, headcountChange, updatesAvionte].map((s) => s.parse(undefined))).toEqual([
      [],
      null,
      false,
    ]);
  });
});
