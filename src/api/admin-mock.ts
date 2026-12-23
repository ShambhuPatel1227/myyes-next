import { offlineRequests, type OfflineRequest } from "./adoption-mock";
import type { Role } from "@/domain/myyes";
import { allFlags, type HealthInputs, type StaffFlag } from "@/domain/admin";
import {
  futureAssignments,
  futureAssociates,
  futureClient,
  futureLocations,
  futureReqs,
  futureStaff,
  futureUsers,
} from "./future-comp";
import { associates, type Associate } from "./mock";
import { requisitions, type Requisition } from "./orders-mock";

export const pageKeys: [string, string, string][] = [
  ["dashboard", "Dashboard", "Overview"],
  ["requests", "Requests & Questions", "Overview"],
  ["headcount", "Headcount", "Overview"],
  ["terms", "Terminations", "Overview"],
  ["conversions", "Conversion Watchlist", "Overview"],
  ["orders", "Open Orders", "Orders & billing"],
  ["ttf", "Fill Activity", "Orders & billing"],
  ["invoices", "Invoices", "Orders & billing"],
  ["wages", "Market Analysis", "Performance"],
  ["ratings", "Talent Ratings", "Performance"],
  ["nps", "NPS Survey", "Performance"],
  ["mbr", "Reports", "Performance"],
  ["safety_resources", "Safety Resources", "Safety"],
  ["safety_report", "Report an Injury", "Safety"],
  ["safety_claims", "Claims", "Safety"],
  ["resources", "Help & Resources", "Resources"],
  ["questions", "Questions", "Resources"],
  ["locations", "Location Comparison", "Performance"],
  ["settings", "Settings", "Resources"],
];
export const lockedPages = ["dashboard", "settings"];
export const pagePresets: Record<string, string[]> = {
  "Enable All": pageKeys.map((p) => p[0]),
  "Core Only": [
    "dashboard",
    "requests",
    "headcount",
    "terms",
    "orders",
    "ttf",
    "invoices",
    "resources",
    "questions",
    "settings",
  ],
  Minimal: ["dashboard", "headcount", "questions", "settings"],
};
export const industries = [
  "Manufacturing",
  "Warehouse/Distribution",
  "Food Production",
  "Agriculture",
  "Construction",
  "Healthcare",
  "Hospitality",
  "Retail",
  "Technology",
  "Professional Services",
  "Other",
];
export interface Contact {
  name: string;
  email: string;
  phone: string;
}
export interface Client {
  id: string;
  avionteId: string;
  name: string;
  region: string;
  branch: string;
  industry: string;
  contractStart: string;
  billing: string;
  primary: Contact;
  secondary: Contact;
  notes: string;
  features: string[];
  flags: { multiLocation: boolean; timerack: boolean; whippy: boolean };
  active: boolean;
  lifecycle: "Setup" | "Ready for Preview" | "Launched" | "Suspended";
  headcount: number | null;
  starts30: number | null;
  terms30: number | null;
  openOrders: number | null;
  health: HealthInputs;
  trend: number;
  lastLogin: string | null;
  nps: {
    score: number | null;
    responses: number;
    promoters: number;
    detractors: number;
    avg: number | null;
    last: string | null;
  };
  claims: { total: number; indemnity: number; medical: number; denied: number; status: string };
}
export interface Location {
  id: string;
  client: string;
  code: string;
  name: string;
  city: string;
  office: string;
  source: string;
  active: boolean;
  owner: string;
  inbox: string;
  hold: boolean;
}
export interface PortalUser {
  /** Role in the client company; sets the default pages. */
  job?: import("@/domain/myyes").ClientRole;
  id: string;
  email: string;
  first: string;
  last: string;
  client: string;
  role: "admin" | "viewer";
  type: "external" | "internal" | "demo";
  pages: string[] | null;
  status: "Active" | "Pending" | "Inactive";
  lastLogin: string | null;
  scope: "all" | "selected" | "one" | "none";
  sessions: number;
  /** Invite link token (Pending users) and when it stops working. */
  token?: string;
  tokenExpires?: string;
  /** Password set through an invite or reset link; sample users otherwise use the demo password. */
  password?: string;
  resetToken?: string;
  resetExpires?: string;
  /** Set by a client admin's "Force reset": the next sign-in goes to the reset page. */
  forceReset?: boolean;
  /** Internal and demo users can open several client portals (client ids). */
  clients?: string[];
  /** Location ids granted when scope is "one" or "selected". */
  locations?: string[];
  /** When the latest invite was sent from client Settings. */
  invited?: string;
}
export interface Staff {
  id: string;
  email: string;
  name: string;
  role: Role;
  flags: StaffFlag[];
  active: boolean;
  profile: boolean;
  lastLogin: string | null;
  sessions: number;
  /** Password setup link token and when it stops working. */
  token?: string;
  tokenExpires?: string;
  password?: string;
  /** Branch manager: told about late requests and ones no one owns. */
  manager?: boolean;
  /** Home branch; staff can be given work from any client of their branch. */
  branch?: string;
}
export interface Assignment {
  staff: string;
  client: string;
  role: Role;
  primary: boolean;
  notify: boolean;
  preview: boolean;
  /** When set, the staff member only works these locations of the client. */
  locations?: string[];
}
export interface Announcement {
  id: string;
  title: string;
  message: string;
  type: "Info" | "Warning" | "Success" | "Maintenance";
  target: string;
  created: string;
  starts: string;
  expires: string;
  dismissible: boolean;
  dismissed: number;
  active: boolean;
}
export interface Audit {
  id: string;
  at: string;
  area: "admin" | "client";
  who: string;
  action: string;
  target: string;
  client?: string;
  details: Record<string, unknown>;
  ip: string;
}
export interface Notice {
  id: string;
  area: "client" | "staff";
  client: string;
  text: string;
  to: string;
  at: string;
  /** Only this person (by name) sees it; everyone in scope otherwise. */
  person?: string;
}
export interface Region {
  id: string;
  name: string;
  state: string;
  branch: string;
}
export interface MarketFile {
  id: string;
  region: string;
  period: string;
  file: string;
  notes: string;
  uploaded: string;
  current: boolean;
  rows: number | null;
}
export interface Lease {
  id: string;
  staff: string;
  client: string;
  mode: "read_only" | "operational";
  scope: string;
  pages: string[];
  start: string;
  reason: string;
  started: string;
  lastUsed: string;
  expires: string;
  revoked?: string;
}
export interface SafetyDoc {
  id: string;
  title: string;
  client: string;
  description: string;
  file: string;
  updated: string;
  active: boolean;
}
export interface Injury {
  ref: string;
  client: string;
  associate: string;
  date: string;
  nature: string;
  missed: boolean;
  status: "Submitted" | "Under Review" | "Resolved";
  submitted: string;
}
export interface AdminDb {
  /** Avionté job orders and placed associates, shared by the staff and client views. */
  reqs: Requisition[];
  associates: Associate[];
  clients: Client[];
  locations: Location[];
  users: PortalUser[];
  staff: Staff[];
  assignments: Assignment[];
  announcements: Announcement[];
  audit: Audit[];
  notices: Notice[];
  regions: Region[];
  files: MarketFile[];
  mapping: Record<string, string>;
  leases: Lease[];
  /** Phone and email requests logged by staff. */
  offline: OfflineRequest[];
  safetyDocs: SafetyDoc[];
  injuries: Injury[];
  reviews: Record<string, { status: string; note: string }>;
  prefs: Record<string, Record<string, string>>;
  /** Client Settings notification preferences by client id; absent means the seed defaults. */
  /** Per client id: when an order needs the client's own approval first. */
  approvalRules: Record<string, import("@/domain/approvals").ApprovalRule>;
  clientNotifications: Record<
    string,
    { type: string; enabled: boolean; frequency: string; recipients: string }[]
  >;
}
/** Companies in the staffing system that a portal can be deployed for. */
export const avionteCompanies = [
  { id: "7000101", name: "Northwind Packaging Co.", branch: "West Valley" },
  { id: "7000202", name: "Bluebird Home Goods", branch: "Ogden" },
  { id: "7000303", name: "Cascade Cold Storage", branch: "West Valley" },
  { id: "7000404", name: "Summit Ridge Foods", branch: "Ogden" },
  { id: "7000505", name: "Granite Peak Logistics", branch: "Provo" },
  { id: "7000606", name: "Future Comp", branch: "Valley" },
];
export const branchRegion: Record<string, string> = {
  "West Valley": "Salt Lake County, UT",
  Ogden: "Weber County, UT",
  Provo: "Utah County, UT",
  Valley: "Salt Lake County, UT",
};
const all = pageKeys.map((p) => p[0]);
const contact = (name: string, email: string, phone: string): Contact => ({ name, email, phone });
const u = (
  id: number,
  first: string,
  last: string,
  email: string,
  client: string,
  role: "admin" | "viewer",
  status: PortalUser["status"],
  lastLogin: string | null,
  extra: Partial<PortalUser> = {},
): PortalUser => ({
  id: `PU-${100 + id}`,
  email,
  first,
  last,
  client,
  role,
  type: "external",
  pages: null,
  status,
  lastLogin,
  scope: "all",
  sessions: status === "Active" && lastLogin ? 1 : 0,
  ...extra,
});
/** Five weeks of fictional Northwind portal activity, so the client activity log can page. */
function clientHistory(): Audit[] {
  const people = ["Dana Whitfield", "Jordan Lee", "Mina Castillo", "Owen Hart", "Leah Brooks"];
  const steps: [string, string, Record<string, unknown>][] = [
    ["login", "Client Portal", {}],
    ["page_view", "portal/headcount", {}],
    ["export", "Headcount (XLSX)", { rows: 164 }],
    ["page_view", "portal/invoices", {}],
    ["logout", "Client Portal", {}],
  ];
  return Array.from({ length: 60 }, (_, i) => {
    const [action, target, details] = steps[i % steps.length]!;
    const at = new Date(Date.parse("2026-12-09T22:00:00Z") - i * 14.5 * 3600000);
    return {
      id: `AU-${300 - i}`,
      at: at.toISOString(),
      area: "client" as const,
      who: people[Math.floor(i / steps.length) % people.length]!,
      action,
      target,
      client: "northwind",
      details,
      ip: `198.51.100.${120 + (i % 40)}`,
    };
  });
}
export const seedAdmin: AdminDb = {
  reqs: [...requisitions, ...futureReqs],
  associates: [...associates, ...futureAssociates],
  clients: [
    {
      id: "northwind",
      avionteId: "7000101",
      name: "Northwind Packaging Co.",
      region: "Salt Lake County, UT",
      branch: "West Valley",
      industry: "Manufacturing",
      contractStart: "2023-03-01",
      billing: "Weekly",
      primary: contact("Dana Whitfield", "client-admin@example.test", "(555) 010-0142"),
      secondary: contact("Jordan Lee", "client-viewer@example.test", "(555) 010-0177"),
      notes: "Peak season runs October through December. Second shift is the hardest to fill.",
      // Billed totals per assignment are only in the Future Comp sample data.
      features: all.filter((p) => p !== "conversions"),
      flags: { multiLocation: true, timerack: false, whippy: true },
      active: true,
      lifecycle: "Launched",
      headcount: 164,
      starts30: 18,
      terms30: 8,
      openOrders: 14,
      health: {
        daysSinceLogin: 0,
        loginsLast30: 23,
        featuresUsed: 13,
        featuresEnabled: 17,
        daysSinceQuestion: 1,
        exportsLast30: 9,
        userGrowth: 2,
      },
      trend: 4,
      lastLogin: "2026-12-10T15:42:00Z",
      nps: { score: 62, responses: 86, promoters: 71, detractors: 9, avg: 8.9, last: "2026-11-18" },
      claims: { total: 3, indemnity: 1, medical: 2, denied: 0, status: "1 open" },
    },
    {
      id: "bluebird",
      avionteId: "7000202",
      name: "Bluebird Home Goods",
      region: "Weber County, UT",
      branch: "Ogden",
      industry: "Warehouse/Distribution",
      contractStart: "2025-08-18",
      billing: "Biweekly",
      primary: contact("Avery Stone", "avery.stone@example.test", "(555) 010-0190"),
      secondary: contact("", "", ""),
      notes: "",
      features: pagePresets["Core Only"] ?? all,
      flags: { multiLocation: false, timerack: false, whippy: false },
      active: true,
      lifecycle: "Launched",
      headcount: 41,
      starts30: 3,
      terms30: 5,
      openOrders: 2,
      health: {
        daysSinceLogin: 34,
        loginsLast30: 0,
        featuresUsed: 3,
        featuresEnabled: 10,
        daysSinceQuestion: 52,
        exportsLast30: 0,
        userGrowth: 0,
      },
      trend: -11,
      lastLogin: "2026-11-06T17:10:00Z",
      nps: { score: null, responses: 0, promoters: 0, detractors: 0, avg: null, last: null },
      claims: { total: 1, indemnity: 0, medical: 1, denied: 0, status: "Closed" },
    },
    futureClient(all),
  ],
  locations: [
    {
      id: "L1",
      client: "northwind",
      code: "SLC-DC",
      name: "Salt Lake City DC",
      city: "Salt Lake City, UT",
      office: "West Valley",
      source: "Avionté worksite 7000101-01",
      active: true,
      owner: "Marcus Bell",
      inbox: "orders-westvalley@example.test",
      hold: false,
    },
    {
      id: "L2",
      client: "northwind",
      code: "OGD-PL",
      name: "Ogden Plant",
      city: "Ogden, UT",
      office: "Ogden",
      source: "Avionté worksite 7000101-02",
      active: true,
      owner: "Marcus Bell",
      inbox: "orders-ogden@example.test",
      hold: false,
    },
    {
      id: "L3",
      client: "bluebird",
      code: "BBG-01",
      name: "Bluebird Warehouse",
      city: "Ogden, UT",
      office: "Ogden",
      source: "Avionté worksite 7000202-01",
      active: true,
      owner: "",
      inbox: "",
      hold: true,
    },
    ...futureLocations,
  ],
  users: [
    u(
      1,
      "Dana",
      "Whitfield",
      "client-admin@example.test",
      "northwind",
      "admin",
      "Active",
      "2026-12-10T15:42:00Z",
    ),
    u(
      2,
      "Jordan",
      "Lee",
      "client-viewer@example.test",
      "northwind",
      "viewer",
      "Active",
      "2026-12-09T21:05:00Z",
      {
        pages: ["dashboard", "headcount", "orders", "questions", "requests"],
        scope: "one",
        locations: ["L1"],
      },
    ),
    u(
      3,
      "Mina",
      "Castillo",
      "mina.castillo@example.test",
      "northwind",
      "viewer",
      "Active",
      "2026-12-08T16:30:00Z",
    ),
    u(
      4,
      "Owen",
      "Hart",
      "owen.hart@example.test",
      "northwind",
      "viewer",
      "Active",
      "2026-12-04T18:12:00Z",
      {
        scope: "selected",
        locations: ["L1", "L2"],
      },
    ),
    u(
      5,
      "Leah",
      "Brooks",
      "leah.brooks@example.test",
      "northwind",
      "admin",
      "Active",
      "2026-11-30T15:02:00Z",
    ),
    u(6, "Caleb", "Ortiz", "caleb.ortiz@example.test", "northwind", "viewer", "Pending", null, {
      token: "inv-caleb-ortiz",
      tokenExpires: "2026-12-12T17:00:00Z",
    }),
    u(
      7,
      "Nora",
      "Pratt",
      "nora.pratt@example.test",
      "northwind",
      "viewer",
      "Inactive",
      "2026-06-11T15:00:00Z",
    ),
    u(
      8,
      "Riley",
      "Chen",
      "internal@example.test",
      "northwind",
      "admin",
      "Active",
      "2026-12-09T17:20:00Z",
      {
        type: "internal",
        clients: ["northwind", "bluebird"],
      },
    ),
    u(
      9,
      "Avery",
      "Stone",
      "avery.stone@example.test",
      "bluebird",
      "admin",
      "Active",
      "2026-11-06T17:10:00Z",
    ),
    u(10, "Theo", "Lang", "theo.lang@example.test", "bluebird", "viewer", "Pending", null, {
      token: "inv-theo-lang",
      tokenExpires: "2026-12-08T09:00:00Z",
    }),
    ...futureUsers,
  ],
  staff: [
    {
      id: "S1",
      email: "super_admin@example.test",
      branch: "West Valley",
      name: "Sam Okafor",
      role: "super_admin",
      flags: [...allFlags],
      active: true,
      profile: true,
      lastLogin: "2026-12-10T14:55:00Z",
      sessions: 1,
    },
    {
      id: "S2",
      email: "executive@example.test",
      branch: "West Valley",
      name: "Elena Marsh",
      role: "executive",
      flags: [],
      active: true,
      profile: true,
      lastLogin: "2026-12-09T16:10:00Z",
      sessions: 1,
    },
    {
      id: "S3",
      email: "account_manager@example.test",
      branch: "West Valley",
      manager: true,
      name: "Marcus Bell",
      role: "account_manager",
      flags: [],
      active: true,
      profile: true,
      lastLogin: "2026-12-10T15:05:00Z",
      sessions: 2,
    },
    {
      id: "S4",
      email: "support@example.test",
      branch: "West Valley",
      name: "Priya Nand",
      role: "support",
      flags: [],
      active: true,
      profile: true,
      lastLogin: "2026-12-08T19:40:00Z",
      sessions: 0,
    },
    {
      id: "S5",
      email: "ticket_viewer@example.test",
      branch: "West Valley",
      name: "Tom Reyes",
      role: "ticket_viewer",
      flags: [],
      active: true,
      profile: true,
      lastLogin: "2026-12-07T15:25:00Z",
      sessions: 0,
      // A ticket viewer has no shared-password fallback, so the sample profile has its own.
      password: "Demo@2026",
    },
    {
      id: "S6",
      email: "former.recruiter@example.test",
      branch: "Ogden",
      name: "Harlan Voss",
      role: "account_manager",
      flags: [],
      active: false,
      profile: false,
      lastLogin: "2026-07-02T15:00:00Z",
      sessions: 0,
    },
    ...futureStaff,
  ],
  assignments: [
    {
      staff: "executive@example.test",
      client: "northwind",
      role: "executive",
      primary: false,
      notify: false,
      preview: true,
    },
    {
      staff: "account_manager@example.test",
      client: "northwind",
      role: "account_manager",
      primary: true,
      notify: true,
      preview: true,
    },
    {
      staff: "support@example.test",
      client: "northwind",
      role: "support",
      primary: false,
      notify: false,
      preview: true,
    },
    {
      staff: "ticket_viewer@example.test",
      client: "northwind",
      role: "ticket_viewer",
      primary: false,
      notify: false,
      preview: false,
    },
    {
      staff: "former.recruiter@example.test",
      client: "bluebird",
      role: "account_manager",
      primary: false,
      notify: true,
      preview: false,
    },
    ...futureAssignments,
  ],
  announcements: [
    {
      id: "AN-1",
      title: "Holiday payroll schedule",
      message: "Timecards for the week of Dec 20 are due by Monday at noon Mountain Time.",
      type: "Info",
      target: "All Clients",
      created: "2026-12-07T16:00:00Z",
      starts: "2026-12-07",
      expires: "2026-12-28",
      dismissible: true,
      dismissed: 2,
      active: true,
    },
    {
      id: "AN-2",
      title: "Scheduled maintenance Dec 13",
      message: "The portal will be read-only from 10:00 PM to 11:00 PM Mountain Time.",
      type: "Maintenance",
      target: "All Clients",
      created: "2026-12-09T18:30:00Z",
      starts: "2026-12-10",
      expires: "2026-12-14",
      dismissible: false,
      dismissed: 0,
      active: true,
    },
  ],
  audit: [
    ["2026-12-10T15:42:00Z", "client", "Dana Whitfield", "login", "Client Portal", "northwind", {}],
    [
      "2026-12-10T15:44:00Z",
      "client",
      "Dana Whitfield",
      "export",
      "Headcount (XLSX)",
      "northwind",
      { rows: 164 },
    ],
    ["2026-12-10T15:05:00Z", "admin", "Marcus Bell", "login", "myYES Admin", "", {}],
    [
      "2026-12-10T14:58:00Z",
      "admin",
      "Sam Okafor",
      "user.invite",
      "caleb.ortiz@example.test",
      "northwind",
      { role: "viewer" },
    ],
    ["2026-12-09T21:05:00Z", "client", "Jordan Lee", "page_view", "Open Orders", "northwind", {}],
    [
      "2026-12-09T18:30:00Z",
      "admin",
      "Sam Okafor",
      "announcement.create",
      "Scheduled maintenance Dec 13",
      "",
      { target: "All Clients" },
    ],
    [
      "2026-12-09T17:20:00Z",
      "client",
      "Riley Chen",
      "report.generate",
      "November business review",
      "northwind",
      { format: "PPTX" },
    ],
    [
      "2026-12-08T19:40:00Z",
      "admin",
      "Priya Nand",
      "preview.start",
      "Northwind Packaging Co.",
      "northwind",
      { mode: "read_only", minutes: 60 },
    ],
    ["2026-12-08T16:30:00Z", "client", "Mina Castillo", "login", "Client Portal", "northwind", {}],
    [
      "2026-12-07T16:00:00Z",
      "admin",
      "Sam Okafor",
      "client.pages",
      "Bluebird Home Goods",
      "bluebird",
      { preset: "Core Only" },
    ],
    [
      "2026-12-04T18:12:00Z",
      "client",
      "Owen Hart",
      "export",
      "Invoices (XLSX)",
      "northwind",
      { rows: 60 },
    ],
    [
      "2026-12-02T20:15:00Z",
      "admin",
      "Sam Okafor",
      "lightcast.upload",
      "Salt Lake County, UT",
      "",
      { period: "Nov 2026" },
    ],
  ]
    .map(([at, area, who, action, target, client, details], i) => ({
      id: `AU-${500 - i}`,
      at: at as string,
      area: area as "admin" | "client",
      who: who as string,
      action: action as string,
      target: target as string,
      ...(client ? { client: client as string } : {}),
      details: details as Record<string, unknown>,
      ip: `198.51.100.${20 + i}`,
    }))
    .concat(clientHistory()),
  notices: [],
  regions: [
    { id: "R1", name: "Salt Lake County, UT", state: "UT", branch: "West Valley" },
    { id: "R2", name: "Weber County, UT", state: "UT", branch: "Ogden" },
    { id: "R3", name: "Utah County, UT", state: "UT", branch: "Provo" },
  ],
  files: [
    {
      id: "F1",
      region: "R1",
      period: "Nov 2026",
      file: "salt-lake-county-nov-2026.xlsx",
      notes: "",
      uploaded: "2026-12-02T20:15:00Z",
      current: true,
      rows: 412,
    },
    {
      id: "F2",
      region: "R1",
      period: "Aug 2026",
      file: "salt-lake-county-aug-2026.xlsx",
      notes: "",
      uploaded: "2026-09-03T18:00:00Z",
      current: false,
      rows: 398,
    },
    {
      id: "F3",
      region: "R2",
      period: "Aug 2026",
      file: "weber-county-aug-2026.xlsx",
      notes: "Quarterly refresh pending",
      uploaded: "2026-09-04T18:00:00Z",
      current: true,
      rows: 286,
    },
  ],
  mapping: { northwind: "R1", bluebird: "R2", futurecomp: "R1" },
  approvalRules: { futurecomp: { on: true, limit: 5 } },
  clientNotifications: {},
  leases: [
    {
      id: "PL-1",
      staff: "Priya Nand",
      client: "northwind",
      mode: "read_only",
      scope: "Client-wide",
      pages: ["dashboard", "headcount", "orders"],
      start: "dashboard",
      reason: "Checking a headcount export question",
      started: "2026-12-10T16:20:00Z",
      lastUsed: "2026-12-10T16:48:00Z",
      expires: "2026-12-10T17:20:00Z",
    },
  ],
  safetyDocs: [
    {
      id: "SD-1",
      title: "Forklift pre-shift inspection checklist",
      client: "All clients",
      description: "Daily inspection steps for powered industrial trucks.",
      file: "",
      updated: "2026-10-12",
      active: true,
    },
    {
      id: "SD-2",
      title: "Heat illness prevention",
      client: "All clients",
      description: "Hydration, rest and warning signs for warm environments.",
      file: "",
      updated: "2026-06-02",
      active: true,
    },
    {
      id: "SD-3",
      title: "Northwind site orientation",
      client: "Northwind Packaging Co.",
      description: "Site rules, PPE zones and emergency exits.",
      file: "",
      updated: "2026-09-21",
      active: false,
    },
  ],
  offline: offlineRequests,
  injuries: [
    {
      ref: "INJ-2041",
      client: "Northwind Packaging Co.",
      associate: "Lucas Garcia",
      date: "2026-12-03",
      nature: "Hand laceration",
      missed: false,
      status: "Under Review",
      submitted: "2026-12-03T22:10:00Z",
    },
    {
      ref: "INJ-2038",
      client: "Northwind Packaging Co.",
      associate: "Mia Walker",
      date: "2026-11-19",
      nature: "Lower back strain",
      missed: true,
      status: "Resolved",
      submitted: "2026-11-19T17:40:00Z",
    },
    {
      ref: "INJ-2044",
      client: "Bluebird Home Goods",
      associate: "Henry Scott",
      date: "2026-12-08",
      nature: "Slip, bruised knee",
      missed: false,
      status: "Submitted",
      submitted: "2026-12-08T20:05:00Z",
    },
  ],
  reviews: {},
  prefs: {},
};
/** Portal activity for the last 30 days, oldest first. */
export const activity30 = Array.from({ length: 30 }, (_, i) => {
  const weekend = (i + 3) % 7 >= 5;
  return {
    name: `${i < 20 ? "Nov" : "Dec"} ${i < 20 ? 11 + i : i - 19}`,
    logins: weekend ? 1 + (i % 2) : 5 + ((i * 3) % 5),
    views: weekend ? 6 + (i % 4) : 38 + ((i * 7) % 23),
    exports: weekend ? 0 : (i * 2) % 4,
  };
});
export const npsCompany = {
  overall: 58,
  promoters: 68,
  passives: 22,
  detractors: 10,
  yes: 64,
  client: 52,
  campaigns: [
    { name: "30-day check-in", score: 61, responses: 44 },
    { name: "90-day check-in", score: 57, responses: 27 },
    { name: "End of assignment", score: 49, responses: 15 },
  ],
  monthly: [
    { name: "Jul", value: 51 },
    { name: "Aug", value: 54 },
    { name: "Sep", value: 53 },
    { name: "Oct", value: 57 },
    { name: "Nov", value: 58 },
    { name: "Dec", value: 58 },
  ],
};
