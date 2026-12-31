import { z } from "zod";
import { can, type User } from "./myyes";
import { CHANGE_REASONS, RELEASE_REASONS } from "./order-changes";
import { PRIORITIES } from "./staff-orders";

/** Requests & Questions as the platform API returns them (`/requests`, `/staff/requests`). */

const id = z.number().int().positive();
const count = z.number().int().nonnegative();
const text = z.string();
const when = z.string().nullable();
const named = z.object({ id, name: text });

export const REQUEST_TYPES = ["question", "associate", "worker"] as const;
export type RequestType = (typeof REQUEST_TYPES)[number];
export const TYPE_LABEL: Record<RequestType, string> = {
  question: "Question",
  associate: "Associate request",
  worker: "Named workers",
};

const STATUSES = [
  "received",
  "in_review",
  "waiting_on_client",
  "client_replied",
  "done",
  "declined",
  "cancelled",
] as const;
export type RequestStatus = (typeof STATUSES)[number];
export const isClosed = (status: RequestStatus) =>
  status === "done" || status === "declined" || status === "cancelled";

/** What the client reads, with its badge colour. */
export function clientStatus({ type, status }: { type: RequestType; status: RequestStatus }) {
  const labels: Record<RequestStatus, readonly [string, string]> = {
    received: ["Received", "neutral"],
    in_review: ["In review", "neutral"],
    waiting_on_client: ["Needs your reply", "amber"],
    client_replied: ["Reply sent to YES", "neutral"],
    done: [type === "question" ? "Answered" : "Completed", "green"],
    declined: ["Declined", "rose"],
    cancelled: ["Cancelled", "neutral"],
  };
  return labels[status];
}
/** What staff read, with its pill colour. */
export const STAFF_STATUS: Record<RequestStatus, readonly [string, string]> = {
  received: ["Received", "intake"],
  in_review: ["In review", "intake"],
  waiting_on_client: ["Needs client reply", "waiting"],
  client_replied: ["Client replied", "intake"],
  done: ["Completed", "entered"],
  declined: ["Declined", "stopped"],
  cancelled: ["Cancelled", "closed"],
};

const OUTCOME_CODES = [
  "requested",
  "contacted",
  "awaiting_response",
  "available",
  "unavailable",
  "declined",
  "expected",
  "confirmed_assignment",
] as const;
export type PersonOutcome = (typeof OUTCOME_CODES)[number];
export const OUTCOMES: Record<PersonOutcome, string> = {
  requested: "Requested",
  contacted: "Contacted",
  awaiting_response: "Awaiting response",
  available: "Available",
  unavailable: "Unavailable",
  declined: "Declined",
  expected: "Expected",
  confirmed_assignment: "Confirmed assignment",
};
/** The results staff can record; a person starts as `requested`. */
export const STAFF_OUTCOMES = OUTCOME_CODES.filter((code) => code !== "requested");
const FINAL: PersonOutcome[] = ["unavailable", "declined", "confirmed_assignment"];

const person = z.object({
  id,
  associateId: id.nullable(),
  name: text,
  outcome: z.enum(OUTCOME_CODES).nullable(),
  result: text.nullable(),
  /** The release answers. Null on other requests. */
  lastDay: when.default(null),
  reason: when.default(null),
  eligibleForRehire: z.boolean().nullable().default(null),
  /** The assignment this is about, when one was chosen. */
  placement: z
    .object({
      id,
      position: text,
      site: text.nullable(),
      startDate: when,
      endDate: when,
      isActive: z.boolean(),
      orderKey: text.nullable(),
    })
    .nullable()
    .default(null),
});
export type RequestPerson = z.infer<typeof person>;
/** Whether everyone has a final result, and whether some of them are not coming. */
export const settled = (people: Pick<RequestPerson, "outcome">[]) => ({
  all: people.length > 0 && people.every((p) => p.outcome !== null && FINAL.includes(p.outcome)),
  openPlaces: people.some((p) => p.outcome !== "confirmed_assignment"),
});

export const requestSummary = z.object({
  key: z.string().regex(/^(Q|AR|WR)-\d+$/),
  type: z.enum(REQUEST_TYPES),
  subtype: text.nullable(),
  category: text.nullable(),
  subject: text,
  status: z.enum(STATUSES),
  site: named.nullable(),
  order: z.object({ key: text, title: text }).nullable(),
  replacementOrder: text.nullable(),
  sentBy: text.nullable(),
  sentAt: text,
  updatedAt: text,
  respondBy: text,
  firstResponseAt: when,
  closedAt: when,
  reopenedAt: when,
  needsReply: z.boolean(),
});
export type RequestSummary = z.infer<typeof requestSummary>;
const page = { total: count, page: id, pageSize: id };
export const requestPage = z.object({ items: z.array(requestSummary), ...page });

const event = z.object({
  at: text,
  type: text,
  message: text,
  by: text.nullable(),
  fromYes: z.boolean(),
});
const content = {
  message: text,
  details: z.record(text, z.unknown()),
  people: z.array(person),
};
export const requestDetail = requestSummary.extend({
  ...content,
  canReply: z.boolean(),
  canReplace: z.boolean(),
  activity: z.array(event),
});
export type RequestDetail = z.infer<typeof requestDetail>;

export const associateList = z.array(
  z.object({
    id,
    name: text,
    position: text.default(""),
    status: z.enum(["placed", "started", "ended"]),
    startDate: when,
    endDate: when,
    site: named.nullable(),
    order: z.object({ key: text, title: text }).nullable(),
  }),
);
export type AssociateChoice = z.infer<typeof associateList>[number];
/** The most people one answer of `/requests/associates` holds. */
export const ASSOCIATE_LIMIT = 200;

/** People who worked here before (`/requests/past-workers`). Ratings only for who may see them. */
export const pastWorkerPage = z.object({
  items: z.array(
    z.object({
      associateId: id,
      name: text,
      position: text,
      site: named.nullable(),
      endDate: text,
      rating: z.number().nullable(),
      tier: text.nullable(),
      eligibleForRehire: z.boolean().nullable(),
      onAssignment: z.boolean(),
    }),
  ),
  ...page,
  canSeeRatings: z.boolean(),
});
export type PastWorker = z.infer<typeof pastWorkerPage>["items"][number];

/** The steps staff finish before a release or a headcount change can be closed. */
export const TASKS: Record<string, string> = {
  contact_associates: "Contact the associates",
  end_assignments: "End the assignments in Avionté",
  confirm_replacement: "Review the replacement order",
  lower_positions: "Lower the positions in Avionté",
  stop_postings: "Stop the job postings",
};

const staff = {
  version: id,
  priority: z.enum(PRIORITIES),
  overdue: z.boolean(),
  client: named,
  assignee: named.nullable(),
};
const staffSummary = requestSummary.extend(staff);
export type StaffRequest = z.infer<typeof staffSummary>;
export const staffRequestPage = z.object({ items: z.array(staffSummary), ...page });
export const CORRECTIONS = { subject: "Subject", message: "Message", shift: "Shift" } as const;
export type CorrectionField = keyof typeof CORRECTIONS;
const correction = z.enum(["subject", "message", "shift"]);
export const staffRequestDetail = staffSummary.extend({
  ...content,
  /** What the client sent, for the fields staff corrected. */
  original: z.partialRecord(correction, text),
  requester: z.object({ name: text.nullable(), email: text.nullable() }),
  correctable: z.array(correction),
  tasks: z.array(z.object({ task: text, doneAt: when, by: text.nullable() })).default([]),
  /** Null for anything but a headcount change. */
  headcountChange: z
    .object({
      from: count,
      to: count,
      stopPostings: z.boolean(),
      approvedAt: when,
      appliedAt: when,
    })
    .nullable()
    .default(null),
  /** Whether approving also changes the number in Avionté, or staff do that by hand. */
  updatesAvionte: z.boolean().default(false),
  /** What this person may do now. The platform checks each action again. */
  actions: z.array(text),
  activity: z.array(event.extend({ isPublic: z.boolean() })),
});
export type StaffRequestDetail = z.infer<typeof staffRequestDetail>;
export const bulkAssigned = z.object({ assigned: count });

/** `AR-12`, `WR-12` and `Q-12` in the platform's own spelling, or null. */
export function requestKey(value: string | undefined): string | null {
  const key = (value ?? "").trim().toUpperCase();
  const number = Number(/^(?:Q|AR|WR)-([1-9]\d{0,9})$/.exec(key)?.[1]);
  return number <= 2_147_483_647 ? key : null;
}

/* Associate requests: each type's own answers, named as the API takes them. */

export interface Answer {
  key: string;
  label: string;
  kind: "day" | "text" | "count" | "yes_no" | "choice";
  required?: boolean;
  placeholder?: string;
  options?: readonly (readonly [string, string])[];
  /** Chosen until the person changes it. */
  initial?: string;
}
const effective = (label: string): Answer => ({ key: "effectiveDate", label, kind: "day" });
export const ASSOCIATE_SUBTYPES: Record<string, { label: string; answers: Answer[] }> = {
  schedule_change: {
    label: "Schedule change",
    answers: [
      effective("Effective date"),
      {
        key: "newShift",
        label: "New schedule / shift",
        kind: "text",
        placeholder: "e.g., Day shift, M-F 6am-2pm",
      },
      {
        key: "permanent",
        label: "Duration",
        kind: "yes_no",
        options: [
          ["yes", "Permanent"],
          ["no", "Temporary"],
        ],
        initial: "yes",
      },
    ],
  },
  shift_transfer: {
    label: "Shift transfer",
    answers: [
      effective("Effective date"),
      {
        key: "newShift",
        label: "Transfer to",
        kind: "text",
        placeholder: "e.g., Graves - Production",
      },
    ],
  },
  performance_issue: {
    label: "Performance issue",
    answers: [
      effective("Date of incident"),
      { key: "verbalWarning", label: "Verbal warning given?", kind: "yes_no" },
    ],
  },
  attendance_issue: {
    label: "Attendance issue",
    answers: [
      effective("Date of absence"),
      {
        key: "noCallNoShow",
        label: "Type",
        kind: "yes_no",
        options: [
          ["yes", "No Call / No Show"],
          ["no", "Called Out"],
        ],
        initial: "no",
      },
      {
        key: "occurrences",
        label: "Occurrences (if pattern)",
        kind: "count",
        placeholder: "e.g., 3",
      },
    ],
  },
  removal_request: {
    label: "Removal request",
    answers: [
      { ...effective("Last day of work"), required: true },
      {
        key: "reason",
        label: "Reason",
        kind: "choice",
        options: RELEASE_REASONS,
      },
      { key: "eligibleForRehire", label: "Eligible for rehire?", kind: "yes_no" },
    ],
  },
  rate_adjustment: {
    label: "Rate adjustment",
    answers: [
      effective("Effective date"),
      {
        key: "requestedRate",
        label: "Requested new rate",
        kind: "text",
        placeholder: "e.g., $32.00/hr",
      },
      {
        key: "reason",
        label: "Reason",
        kind: "choice",
        options: [
          ["performance", "Performance / Merit"],
          ["market", "Market Adjustment"],
          ["role_change", "Role / Position Change"],
          ["tenure", "Tenure Milestone"],
          ["other", "Other"],
        ],
      },
    ],
  },
  extension: {
    label: "Extension",
    answers: [
      { key: "newEndDate", label: "New end date", kind: "day" },
      {
        key: "indefinite",
        label: "End date",
        kind: "yes_no",
        options: [
          ["no", "Has an end date"],
          ["yes", "No end date"],
        ],
        initial: "no",
      },
    ],
  },
  conversion_to_hire: {
    label: "Conversion to hire",
    answers: [
      effective("Target hire date"),
      {
        key: "proposedSalary",
        label: "Proposed salary / rate (optional)",
        kind: "text",
        placeholder: "e.g., $55,000/yr or $28/hr",
      },
      {
        key: "newPosition",
        label: "Position title (if different from current)",
        kind: "text",
        placeholder: "Leave blank if same role",
      },
    ],
  },
  other: { label: "Other", answers: [] },
};
export const YES_NO = [
  ["yes", "Yes"],
  ["no", "No"],
] as const;

export const firstAnswers = (subtype: string): Record<string, string> =>
  Object.fromEntries(
    (ASSOCIATE_SUBTYPES[subtype]?.answers ?? []).flatMap((a) =>
      a.initial ? [[a.key, a.initial]] : [],
    ),
  );

/** The API's `details` from the form, and what is wrong with the entries. Empty ones are left out. */
export function associateAnswers(subtype: string, values: Record<string, string>) {
  const details: Record<string, string | number | boolean> = {};
  const problems: Record<string, string> = {};
  for (const { key, label, kind, required } of ASSOCIATE_SUBTYPES[subtype]?.answers ?? []) {
    const value = (values[key] ?? "").trim();
    if (!value) {
      if (required) problems[key] = "Enter the last day worked";
    } else if (kind === "yes_no") details[key] = value === "yes";
    else if (kind === "count") {
      if (/^[1-9]\d{0,2}$/.test(value)) details[key] = Number(value);
      else problems[key] = `${label} must be a whole number from 1 to 999`;
    } else details[key] = value;
  }
  if (details["indefinite"] === true) delete details["newEndDate"];
  return { details, problems };
}

/* Showing a request. */

/** Answers that come from the order page and the release page instead of this form. */
const ORDER_ANSWERS: Record<string, Answer[]> = {
  headcount_change: [
    effective("Effective date"),
    { key: "reason", label: "Reason", kind: "choice", options: CHANGE_REASONS },
    { key: "stopPostings", label: "Stop job postings", kind: "yes_no" },
  ],
  removal_request: [
    { key: "replace", label: "Replace them", kind: "yes_no" },
    { key: "replacements", label: "Replacements wanted", kind: "count" },
    { key: "neededBy", label: "Replacements needed by", kind: "day" },
  ],
};
/** What was answered about one person who is leaving. */
export const leavingFacts = (p: RequestPerson) =>
  [
    p.placement &&
      [p.placement.position, p.placement.site, p.placement.orderKey].filter(Boolean).join(", "),
    p.lastDay && `Last day ${day(p.lastDay)}`,
    RELEASE_REASONS.find(([code]) => code === p.reason)?.[1],
    p.eligibleForRehire !== null &&
      (p.eligibleForRehire ? "Eligible for rehire" : "Not eligible for rehire"),
  ].filter((fact): fact is string => Boolean(fact));

const WORKER_ANSWERS: Record<string, string> = {
  jobName: "Job",
  startDate: "Preferred start date",
  shift: "Shift preference",
  contactName: "Contact",
  contactPhone: "Contact phone",
  invoiceNumber: "Invoice",
};
export function subtypeLabel({
  type,
  subtype,
  category,
}: Pick<RequestSummary, "type" | "subtype" | "category">) {
  if (type === "question") return category ?? "General";
  if (type === "worker") return subtype === "specific_order" ? "For one job" : "General request";
  if (subtype === "headcount_change") return "Headcount change";
  return ASSOCIATE_SUBTYPES[subtype ?? ""]?.label ?? "Other";
}
const day = (value: string) =>
  new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00Z`));
/** The answers as label and text, in the form's order. An unknown answer is never dropped. */
export function shownDetails({
  subtype,
  details,
}: Pick<RequestDetail, "subtype" | "details">): [string, string][] {
  const answers = [
    ...(ASSOCIATE_SUBTYPES[subtype ?? ""]?.answers ?? []),
    ...(ORDER_ANSWERS[subtype ?? ""] ?? []),
  ];
  const known = [...answers.map((a) => a.key), ...Object.keys(WORKER_ANSWERS)];
  const place = (key: string) => (known.includes(key) ? known.indexOf(key) : known.length);
  return Object.entries(details)
    .sort(([a], [b]) => place(a) - place(b))
    .map(([key, value]) => {
      const answer = answers.find((a) => a.key === key);
      const label = answer?.label ?? WORKER_ANSWERS[key] ?? key;
      const code = typeof value === "boolean" ? (value ? "yes" : "no") : String(value);
      const chosen = (answer?.options ?? (typeof value === "boolean" ? YES_NO : [])).find(
        ([option]) => option === code,
      )?.[1];
      return [label, chosen ?? (/^\d{4}-\d{2}-\d{2}$/.test(code) ? day(code) : code)];
    });
}

const EVENTS: Record<string, string> = {
  submitted: "Request sent",
  claimed: "YES started working on it",
  assigned: "Owner changed",
  priority_changed: "Priority changed",
  yes_replied: "YES replied",
  information_requested: "YES asked for information",
  client_replied: "Client replied",
  staff_note: "Internal note",
  answered: "Answered",
  completed: "Completed",
  declined: "Declined",
  cancelled: "Cancelled",
  reopened: "Reopened",
  reopen_reason: "Reason for reopening",
  corrected: "Corrected",
  person_updated: "Result for a worker",
  replacement_ordered: "Replacement ordered",
  task_done: "Step finished",
  task_reopened: "Step opened again",
  headcount_approved: "Headcount approved",
};
export const requestEvent = (type: string) => EVENTS[type] ?? type.replaceAll("_", " ");
const MESSAGES = [
  "yes_replied",
  "information_requested",
  "client_replied",
  "staff_note",
  "answered",
  "completed",
  "declined",
  "cancelled",
];
/** The messages from the oldest down, like a chat; everything else with the newest first. */
export function splitActivity<T extends { type: string }>(newestFirst: T[]) {
  return {
    messages: newestFirst.filter((e) => MESSAGES.includes(e.type)).reverse(),
    history: newestFirst.filter((e) => !MESSAGES.includes(e.type)),
  };
}

/* Lists. */

export const REQUEST_VIEWS = [
  ["all", "All"],
  ["needs_reply", "Needs your reply"],
  ["open", "Open"],
  ["closed", "Closed"],
] as const;
export type RequestView = (typeof REQUEST_VIEWS)[number][0];
export const REQUEST_PAGE_SIZE = 25;
export interface RequestQuery {
  view?: RequestView | undefined;
  type?: RequestType | undefined;
  siteId?: number | undefined;
  search?: string | undefined;
  page?: number | undefined;
  pageSize?: number | undefined;
}
export interface StaffRequestQuery {
  view: "open" | "closed" | "all";
  type?: RequestType | undefined;
  assignee?: "me" | "nobody" | undefined;
  due?: "overdue" | undefined;
  priority?: string | undefined;
  clientId?: number | undefined;
  search?: string | undefined;
  page: number;
}
export function requestQuery(query: object) {
  const params = new URLSearchParams({ pageSize: String(REQUEST_PAGE_SIZE) });
  for (const [key, value] of Object.entries(query)) if (value) params.set(key, String(value));
  return `?${params}`;
}
const pageOf = (asked: number | undefined) =>
  asked && Number.isInteger(asked) && asked > 0 ? asked : 1;
const words = (q: string | undefined) => q?.trim().replace(/^#/, "").slice(0, 100) || undefined;
/** The API's filters from the address. Older links say `reply` for "needs your reply". */
export function requestFilters(address: {
  view?: string | undefined;
  q?: string | undefined;
  page?: number | undefined;
}) {
  const asked = address.view === "reply" ? "needs_reply" : address.view;
  return {
    view: REQUEST_VIEWS.find(([id]) => id === asked)?.[0] ?? "all",
    search: words(address.q),
    page: pageOf(address.page),
  };
}
/** The `type` filter of the staff list; the other filters are those of the order list. */
export const requestType = (value: string | undefined) => REQUEST_TYPES.find((t) => t === value);

/** What the signed-in person may do here. The platform checks every call again. */
export function requestAccess(user: User | null, previewing: boolean) {
  const may = (capability: string) => !previewing && can(user, capability);
  return {
    view: may("requests"),
    question: may("new-request") && may("reply"),
    associate: may("associate-request"),
    worker: may("worker-request"),
  };
}
