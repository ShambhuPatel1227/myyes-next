import { defaultPages } from "@/domain/settings";
import type { Assignment, Client, Location, PortalUser, Staff } from "./admin-mock";
import type { Associate, Ticket } from "./mock";
import { ord, type Candidate, type Requisition } from "./orders-mock";

/**
 * Future Comp: the fictional client behind the handoff's eight enhancements. Two sites, served by
 * Valley Branch. Associates are shown with a first name and last initial only.
 */
export const FUTURE_COMP = "Future Comp";
export const SITE_A = "Site A – North Warehouse";
export const SITE_B = "Site B – East Plant";
const PRIYA = "Priya Shah";
const DAY_SHIFT = "Day 6:00–14:30";
const SWING = "Swing 14:30–23:00";
const NIGHT = "Night 22:00–6:30";

const contact = (name: string, email: string, phone: string) => ({ name, email, phone });
export const futureClient = (features: string[]): Client => ({
  id: "futurecomp",
  avionteId: "7000606",
  name: FUTURE_COMP,
  region: "Salt Lake County, UT",
  branch: "Valley",
  industry: "Warehouse/Distribution",
  contractStart: "2025-02-03",
  billing: "Weekly",
  primary: contact("Dana Cole", "dana.cole@example.test", "(555) 010-0120"),
  secondary: contact("Marco Diaz", "marco.diaz@example.test", "(555) 010-0121"),
  notes: "Two sites. Each site manager works with their own site only.",
  features,
  flags: { multiLocation: true, timerack: false, whippy: false },
  active: true,
  lifecycle: "Launched",
  headcount: 10,
  starts30: 1,
  terms30: 1,
  openOrders: 3,
  health: {
    daysSinceLogin: 0,
    loginsLast30: 19,
    featuresUsed: 10,
    featuresEnabled: 17,
    daysSinceQuestion: 1,
    exportsLast30: 4,
    userGrowth: 1,
  },
  trend: 6,
  lastLogin: "2026-12-10T15:10:00Z",
  nps: { score: 58, responses: 12, promoters: 8, detractors: 1, avg: 8.8, last: "2026-11-12" },
  claims: { total: 0, indemnity: 0, medical: 0, denied: 0, status: "None" },
});

const site = (id: string, code: string, name: string, worksite: string): Location => ({
  id,
  client: "futurecomp",
  code,
  name,
  city: "Salt Lake City, UT",
  office: "Valley",
  source: `Avionté worksite 7000606-${worksite}`,
  active: true,
  owner: PRIYA,
  inbox: "orders-valley@example.test",
  hold: false,
});
export const futureLocations: Location[] = [
  site("L4", "FC-A", SITE_A, "01"),
  site("L5", "FC-B", SITE_B, "02"),
];

const user = (
  id: number,
  first: string,
  last: string,
  role: PortalUser["role"],
  lastLogin: string,
  extra: Partial<PortalUser> = {},
): PortalUser => ({
  id: `PU-${id}`,
  email: `${first}.${last}@example.test`.toLowerCase(),
  first,
  last,
  client: "futurecomp",
  role,
  type: "external",
  pages: null,
  status: "Active",
  lastLogin,
  scope: "all",
  sessions: 1,
  ...extra,
});
export const futureUsers: PortalUser[] = [
  user(121, "Dana", "Cole", "admin", "2026-12-10T15:10:00Z", {
    job: "HR Director",
  }),
  user(122, "Marco", "Diaz", "viewer", "2026-12-10T13:20:00Z", {
    job: "Site Manager",
    pages: defaultPages("Site Manager"),
    scope: "one",
    locations: ["L4"],
  }),
  user(123, "Lena", "Fischer", "viewer", "2026-12-09T20:40:00Z", {
    job: "Finance",
    pages: defaultPages("Finance"),
  }),
  user(124, "Pat", "Molina", "viewer", "", {
    job: "Supervisor",
    pages: defaultPages("Supervisor"),
    scope: "one",
    locations: ["L5"],
    status: "Pending",
    lastLogin: null,
    sessions: 0,
    token: "inv-pat-molina",
    tokenExpires: "2026-12-12T16:00:00Z",
    invited: "2026-12-09T16:00:00Z",
  }),
  user(125, "Owen", "Reed", "viewer", "", {
    job: "Finance",
    pages: defaultPages("Finance"),
    status: "Pending",
    lastLogin: null,
    sessions: 0,
    token: "inv-owen-reed",
    tokenExpires: "2026-12-05T18:00:00Z",
    invited: "2026-12-02T18:00:00Z",
  }),
];

const person = (id: string, name: string, role: Staff["role"], lastLogin: string): Staff => ({
  id,
  email: `${name.replace(" ", ".")}@example.test`.toLowerCase(),
  name,
  role,
  flags: [],
  active: true,
  profile: true,
  lastLogin,
  sessions: 1,
  branch: "Valley",
});
export const futureStaff: Staff[] = [
  person("S7", PRIYA, "account_manager", "2026-12-10T14:30:00Z"),
  person("S8", "Sam Ortiz", "support", "2026-12-10T14:05:00Z"),
  { ...person("S9", "Jordan Blake", "account_manager", "2026-12-09T22:15:00Z"), manager: true },
];
export const futureAssignments: Assignment[] = futureStaff.map((s, i) => ({
  staff: s.email,
  client: "futurecomp",
  role: s.role,
  primary: i === 0,
  notify: i === 0,
  preview: true,
}));

const worker = (
  n: number,
  name: string,
  order: string,
  position: string,
  shift: string,
  location: string,
  start: string,
  hours: number,
  pay: number,
  status = "Active",
): Associate => ({
  id: `B-${205100 + n}`,
  name,
  client: FUTURE_COMP,
  ...(order ? { order } : {}),
  position,
  department: position === "Line Worker" ? "Production" : "Warehouse",
  shift,
  pay,
  bill: Math.round(pay * 1.42 * 100) / 100,
  start,
  location,
  hours,
  ...(status === "Active"
    ? {
        weekly: Math.round(
          hours / ((Date.parse("2026-12-10") - Date.parse(start)) / (7 * 86400000)),
        ),
      }
    : {}),
  status,
});
/** `hours` is billed hours with Future Comp. "Scheduled" means placed, first shift still ahead. */
export const futureAssociates: Associate[] = [
  worker(1, "Maria G.", "48160", "Line Worker", DAY_SHIFT, SITE_A, "2026-09-14", 462, 19),
  worker(2, "Tom R.", "48160", "Line Worker", DAY_SHIFT, SITE_A, "2026-09-14", 455, 19),
  worker(3, "Devon P.", "48160", "Line Worker", DAY_SHIFT, SITE_A, "2026-09-21", 441, 18.5),
  worker(4, "Aisha K.", "48160", "Line Worker", DAY_SHIFT, SITE_A, "2026-09-28", 398, 18.5),
  worker(5, "Rosa M.", "48160", "Line Worker", DAY_SHIFT, SITE_A, "2026-10-05", 374, 18.5),
  worker(6, "Ben T.", "48160", "Line Worker", DAY_SHIFT, SITE_A, "2026-11-23", 88, 18),
  worker(7, "Carlos V.", "48177", "Forklift Operator", NIGHT, SITE_B, "2026-09-21", 451, 22),
  worker(8, "Hana S.", "48177", "Forklift Operator", NIGHT, SITE_B, "2026-09-28", 432, 22),
  worker(9, "Felix O.", "48177", "Forklift Operator", NIGHT, SITE_B, "2026-10-19", 310, 21.5),
  worker(10, "Olga N.", "48214", "Shipping Clerk", DAY_SHIFT, SITE_B, "2026-12-01", 56, 20),
  worker(11, "Nina V.", "48190", "Packer", DAY_SHIFT, SITE_A, "2026-12-14", 0, 18, "Scheduled"),
  worker(12, "Luis P.", "48190", "Packer", DAY_SHIFT, SITE_A, "2026-12-14", 0, 18, "Scheduled"),
  worker(13, "Grace L.", "", "Packer", DAY_SHIFT, SITE_A, "2026-07-06", 336, 18, "Termed"),
  worker(14, "Ivan C.", "", "Packer", SWING, SITE_A, "2026-06-15", 288, 18, "Termed"),
  worker(15, "Omar D.", "", "Machine Operator", SWING, SITE_A, "2026-05-11", 412, 20, "Termed"),
  worker(16, "Tess W.", "", "Forklift Operator", NIGHT, SITE_B, "2026-08-03", 264, 21, "Termed"),
];

const cand = (name: string, status: string, since: string, outcome?: string): Candidate => ({
  name,
  status,
  source: "Web application",
  since,
  ...(outcome ? { outcome } : {}),
});
const job = (
  r: Pick<
    Requisition,
    "id" | "title" | "location" | "shift" | "positions" | "filled" | "opened" | "start" | "type"
  > &
    Partial<Requisition>,
): Requisition => ({
  client: FUTURE_COMP,
  candidates: [],
  activity: {
    "Web Applied": 0,
    "AI Screened": 0,
    Nominated: 0,
    "Selection Signals": 0,
    Placed: r.filled,
    Started: r.filled,
  },
  avgDaysToNominate: 2,
  sourceUpdated: "2026-12-10T13:00:00Z",
  checked: "2026-12-10T16:30:00Z",
  fills: [],
  ...r,
});
const working = (order: string) =>
  futureAssociates
    .filter((a) => a.order === order)
    .map((a) => cand(a.name, "Started", a.start, "Working"));
const N = "Nominated / In Process";
const X = "Selection / Next Steps";
const D = "Declined / Dropped";
export const futureReqs: Requisition[] = [
  job({
    id: "48190",
    title: "Packer",
    location: SITE_A,
    shift: DAY_SHIFT,
    positions: 4,
    filled: 2,
    opened: "2026-12-08",
    start: "2026-12-14",
    type: "Temp to Perm",
    candidates: [
      cand("Nina V.", "Placed", "2026-12-09"),
      cand("Luis P.", "Placed", "2026-12-09"),
      cand("Casey M.", X, "2026-12-09"),
      cand("Avery T.", X, "2026-12-09"),
      cand("Morgan L.", X, "2026-12-10"),
      cand("Quinn R.", N, "2026-12-09"),
      cand("Skyler D.", N, "2026-12-09"),
      cand("Reese B.", N, "2026-12-10"),
      cand("Emerson K.", N, "2026-12-10"),
      cand("Harley W.", D, "2026-12-09", "Took another job"),
      cand("Rowan F.", D, "2026-12-09", "Took another job"),
      cand("Sage N.", D, "2026-12-09", "Shift did not suit"),
      cand("River S.", D, "2026-12-10", "No response"),
      cand("Jordan P.", D, "2026-12-10", "No response"),
    ],
    activity: {
      "Web Applied": 20,
      "AI Screened": 12,
      Nominated: 9,
      "Selection Signals": 5,
      Placed: 2,
      Started: 0,
    },
    fills: [
      { at: "2026-12-09T21:30:00Z", text: "Nina V. placed." },
      { at: "2026-12-09T22:05:00Z", text: "Luis P. placed." },
    ],
  }),
  job({
    id: "48160",
    title: "Line Worker",
    location: SITE_A,
    shift: DAY_SHIFT,
    positions: 6,
    filled: 6,
    opened: "2026-09-08",
    start: "2026-09-14",
    type: "Temp to Perm",
    job: "Closed",
    candidates: working("48160"),
    activity: {
      "Web Applied": 31,
      "AI Screened": 19,
      Nominated: 12,
      "Selection Signals": 8,
      Placed: 6,
      Started: 6,
    },
  }),
  job({
    id: "48201",
    title: "Machine Operator",
    location: SITE_A,
    shift: SWING,
    positions: 2,
    filled: 0,
    opened: "2026-12-09",
    start: "2026-12-21",
    type: "Temp to Perm",
    candidates: [
      cand("Taylor J.", N, "2026-12-10"),
      cand("Jamie H.", N, "2026-12-10"),
      cand("Drew C.", "Sourcing", "2026-12-10"),
    ],
    activity: {
      "Web Applied": 7,
      "AI Screened": 4,
      Nominated: 2,
      "Selection Signals": 0,
      Placed: 0,
      Started: 0,
    },
  }),
  job({
    id: "48177",
    title: "Forklift Operator",
    location: SITE_B,
    shift: NIGHT,
    positions: 3,
    filled: 3,
    opened: "2026-09-15",
    start: "2026-09-21",
    type: "Temp to Perm",
    job: "Closed",
    candidates: working("48177"),
    activity: {
      "Web Applied": 18,
      "AI Screened": 11,
      Nominated: 7,
      "Selection Signals": 4,
      Placed: 3,
      Started: 3,
    },
  }),
  job({
    id: "48214",
    title: "Shipping Clerk",
    location: SITE_B,
    shift: DAY_SHIFT,
    positions: 2,
    filled: 1,
    opened: "2026-11-23",
    start: "2026-12-01",
    type: "Short Term",
    job: "On Hold",
    candidates: [...working("48214"), cand("Kai B.", N, "2026-12-02")],
    activity: {
      "Web Applied": 9,
      "AI Screened": 5,
      Nominated: 2,
      "Selection Signals": 1,
      Placed: 1,
      Started: 1,
    },
  }),
];

const DANA = "Dana Cole";
const MARCO = "Marco Diaz";
const order = (
  n: number,
  author: string,
  location: string,
  title: string,
  positions: number,
  s: Parameters<typeof ord>[5],
): Ticket => {
  const t = ord(n, FUTURE_COMP, location, title, positions, { ...s, author });
  const shift = futureReqs.find((r) => r.id === s.number)?.shift ?? DAY_SHIFT;
  return {
    ...t,
    order: { positions, shift },
    request: {
      ...t.request!,
      department: location === SITE_A ? "Warehouse" : "Shipping",
      supervisor: location === SITE_A ? MARCO : "Pat Molina",
      line: "",
      shift,
      schedule: "Mon–Fri",
      notes: "",
    },
  };
};
const other = (
  id: string,
  kind: string,
  subject: string,
  message: string,
  author: string,
  opened: string,
  due: string,
  extra: Partial<Ticket>,
): Ticket => ({
  id,
  kind,
  subject,
  message,
  author,
  opened,
  due,
  client: FUTURE_COMP,
  status: "Received",
  date: "Dec 9, 2026",
  priority: "normal",
  assignee: "",
  version: 1,
  events: [],
  deliveries: [
    { channel: "Email", to: "orders-valley@example.test", status: "Delivered", at: opened },
  ],
  ...extra,
});
/** Requests behind the five job orders, one new order to review, and one of each other type. */
export const futureTickets: Ticket[] = [
  order(1120, MARCO, SITE_A, "Warehouse Associate", 4, {
    status: "Received",
    opened: "2026-12-09T21:10:00Z",
    start: "2026-12-21",
    type: "Temp to Perm",
  }),
  order(1088, MARCO, SITE_A, "Packer", 4, {
    status: "Intake closed",
    opened: "2026-12-07T21:20:00Z",
    closedAt: "2026-12-08T16:14:00Z",
    assignee: PRIYA,
    number: "48190",
    start: "2026-12-14",
    type: "Temp to Perm",
  }),
  order(1087, MARCO, SITE_A, "Machine Operator", 2, {
    status: "Intake closed",
    opened: "2026-12-08T17:00:00Z",
    closedAt: "2026-12-09T15:40:00Z",
    assignee: PRIYA,
    number: "48201",
    start: "2026-12-21",
    type: "Temp to Perm",
  }),
  order(1086, DANA, SITE_B, "Shipping Clerk", 2, {
    status: "Intake closed",
    opened: "2026-11-20T18:00:00Z",
    closedAt: "2026-11-23T16:30:00Z",
    assignee: "Jordan Blake",
    number: "48214",
    start: "2026-12-01",
    type: "Short Term",
  }),
  order(1085, DANA, SITE_B, "Forklift Operator", 3, {
    status: "Intake closed",
    opened: "2026-09-14T16:00:00Z",
    closedAt: "2026-09-15T15:05:00Z",
    assignee: PRIYA,
    number: "48177",
    start: "2026-09-21",
    type: "Temp to Perm",
  }),
  order(1084, DANA, SITE_A, "Line Worker", 6, {
    status: "Intake closed",
    opened: "2026-09-04T15:30:00Z",
    closedAt: "2026-09-08T15:00:00Z",
    assignee: PRIYA,
    number: "48160",
    start: "2026-09-14",
    type: "Temp to Perm",
  }),
  other(
    "Q-1059",
    "Question",
    "Badge pickup for Monday's packers",
    "Where should the new packers pick up their badges on Monday?",
    MARCO,
    "2026-12-09T22:30:00Z",
    "2026-12-10T22:30:00.000Z",
    { category: "Orders", location: SITE_A, context: { type: "order", order: "48190" } },
  ),
  other(
    "WR-1058",
    "Named workers",
    "Request for 2 named workers",
    "Both worked well on our swing shift this summer. Please check if they are available.",
    MARCO,
    "2026-12-08T16:00:00Z",
    "2026-12-09T16:00:00.000Z",
    {
      date: "Dec 8, 2026",
      status: "YES is reviewing",
      assignee: PRIYA,
      responded: "2026-12-08T18:20:00Z",
      location: SITE_A,
      workers: [{ name: "Grace L.", outcome: "contacted" }, { name: "Ivan C." }],
      orderNumber: "48201",
    },
  ),
];
