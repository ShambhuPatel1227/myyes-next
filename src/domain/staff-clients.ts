import { z } from "zod";

const id = z.number().int().positive();
const text = z.string();

export const staffClientListItem = z.object({
  id,
  name: text,
  branchId: id,
  branchName: text,
  isActive: z.boolean(),
  avionteCompanyId: z.number().int().positive().nullable(),
  region: text,
  userCount: z.number().int().nonnegative(),
  siteCount: z.number().int().nonnegative(),
});
export const staffClientList = z.object({ items: z.array(staffClientListItem) });

export const companyHit = z.object({
  companyKey: id,
  name: text,
  branch: text,
  activeHeadcount: z.number().int().nonnegative(),
  deployedAs: text.nullable(),
});
export const companyHits = z.array(companyHit);

export const clientPage = z.object({
  code: text,
  name: text,
  isEnabled: z.boolean(),
});
export const clientSite = z.object({
  id,
  name: text,
  address: text,
  contactName: text,
  contactPhone: text,
  isActive: z.boolean(),
});
export const clientUser = z.object({
  id,
  email: text,
  firstName: text,
  lastName: text,
  status: text,
  roleName: text,
  allSites: z.boolean(),
});
export const clientStaff = z.object({
  id,
  email: text,
  firstName: text,
  lastName: text,
  roleName: text,
  canPreview: z.boolean(),
  isPrimary: z.boolean(),
  receivesNotifications: z.boolean(),
});

export const staffClientDetail = staffClientListItem.extend({
  industry: text,
  billing: text,
  contractStart: text.nullable(),
  primaryContactName: text,
  primaryContactEmail: text,
  primaryContactPhone: text,
  secondaryContactName: text,
  secondaryContactEmail: text,
  secondaryContactPhone: text,
  notes: text,
  pages: z.array(clientPage),
  sites: z.array(clientSite),
  users: z.array(clientUser),
  staff: z.array(clientStaff),
  stats: z.object({
    headcount: z.number().int().nonnegative(),
    openOrders: z.number().int().nonnegative(),
  }),
  invite: z.enum(["sent", "skipped", "failed"]).optional(),
});

export const LOCKED_PAGES = ["client_dashboard"];
export const PAGE_PRESETS: Record<string, string[] | "all"> = {
  "Enable All": "all",
  "Core Only": [
    "client_dashboard",
    "associate_requests",
    "worker_requests",
    "questions",
    "headcount",
    "terms",
    "orders",
    "fill_activity",
    "invoices",
    "resources",
  ],
  Minimal: ["client_dashboard", "headcount", "questions"],
};
export const INDUSTRIES = [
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
export const BILLING = ["Weekly", "Biweekly", "Monthly"];

export function presetPages(name: string, all: string[]) {
  const preset = PAGE_PRESETS[name];
  const chosen = preset === "all" || !preset ? all : preset;
  return [...new Set([...chosen, ...LOCKED_PAGES])];
}

export const staffDeployScope = z.object({
  branches: z.array(z.object({ id, name: text })),
  clients: z.array(
    z.object({
      id,
      name: text,
      previewKeys: z.array(text).optional(),
    }),
  ),
});

export const CLIENT_PAGES = [
  { code: "client_dashboard", name: "Dashboard" },
  { code: "associate_requests", name: "Associate requests" },
  { code: "worker_requests", name: "Named worker requests" },
  { code: "questions", name: "Questions" },
  { code: "headcount", name: "Headcount" },
  { code: "terms", name: "Terminations" },
  { code: "fill_activity", name: "Fill Activity" },
  { code: "orders", name: "Open Orders" },
  { code: "invoices", name: "Invoices" },
  { code: "wages", name: "Market Analysis" },
  { code: "ratings", name: "Talent Ratings" },
  { code: "nps", name: "NPS Survey" },
  { code: "client_reports", name: "Reports" },
  { code: "client_safety", name: "Safety" },
  { code: "resources", name: "Help & Resources" },
];

const PAGE_UI: Record<string, string[]> = {
  client_dashboard: ["dashboard"],
  associate_requests: ["requests"],
  worker_requests: ["requests"],
  questions: ["questions", "requests"],
  headcount: ["headcount", "conversions", "locations"],
  terms: ["terms"],
  fill_activity: ["ttf"],
  orders: ["orders"],
  invoices: ["invoices"],
  wages: ["wages"],
  ratings: ["ratings"],
  nps: ["nps"],
  client_reports: ["mbr"],
  client_safety: ["safety_claims", "safety_resources", "safety_report"],
  resources: ["resources"],
  client_settings: ["settings"],
};

export function previewPages(pages: { code: string; isEnabled: boolean }[]) {
  return [
    ...new Set(pages.filter((page) => page.isEnabled).flatMap((page) => PAGE_UI[page.code] ?? [])),
  ];
}

export type StaffClientDetail = z.infer<typeof staffClientDetail>;
export type StaffClientListItem = z.infer<typeof staffClientListItem>;
export type CompanyHit = z.infer<typeof companyHit>;
