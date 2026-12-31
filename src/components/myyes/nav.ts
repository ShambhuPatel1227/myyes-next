import { can, type User } from "@/domain/myyes";
import {
  Activity,
  BadgeCheck,
  BookOpen,
  BriefcaseBusiness,
  Building2,
  ChartColumnIncreasing,
  ChartNoAxesCombined,
  CircleHelp,
  ClipboardCheck,
  ClipboardList,
  SlidersHorizontal,
  Database,
  Files,
  Gauge,
  HeartPulse,
  KeyRound,
  LayoutDashboard,
  Link2,
  MapPin,
  MessageSquareText,
  MessagesSquare,
  ReceiptText,
  Rocket,
  ShieldCheck,
  Smile,
  Star,
  Stethoscope,
  UserCog,
  UserRoundCheck,
  UserRoundMinus,
  Users,
} from "lucide-react";

/** Sidebar groups for each area. The group name doubles as the page eyebrow. */
export const portalGroups = [
  {
    name: "Overview",
    tone: "green",
    items: [
      ["Dashboard", "/portal/dashboard", LayoutDashboard, "dashboard"],
      ["Requests & Questions", "/portal/requests", MessagesSquare, "requests"],
      ["Headcount", "/portal/headcount", Users, "headcount"],
      ["Terminations", "/portal/terms", UserRoundMinus, "terms"],
      ["Conversion Watchlist", "/portal/conversions", UserRoundCheck, "conversions"],
    ],
  },
  {
    name: "Orders & billing",
    tone: "blue",
    items: [
      ["Open Orders", "/portal/orders", BriefcaseBusiness, "orders"],
      ["Fill Activity", "/portal/ttf", ChartNoAxesCombined, "ttf"],
      ["Invoices", "/portal/invoices", ReceiptText, "invoices"],
    ],
  },
  {
    name: "Performance",
    tone: "amber",
    items: [
      ["Market Analysis", "/portal/wages", ChartColumnIncreasing, "wages"],
      ["Talent Ratings", "/portal/ratings", Star, "ratings"],
      ["NPS Survey", "/portal/nps", Smile, "nps"],
      ["Reports", "/portal/mbr", Files, "mbr"],
      ["Location Comparison", "/portal/locations", MapPin, "locations"],
    ],
  },
  {
    name: "Safety",
    tone: "rose",
    items: [
      ["Resources", "/portal/safety-resources", ShieldCheck, "safety_resources"],
      ["Report an Injury", "/portal/safety-report", HeartPulse, "safety_report"],
      ["Claims", "/portal/safety-claims", ShieldCheck, "safety_claims"],
    ],
  },
  {
    name: "Resources",
    tone: "neutral",
    items: [
      ["Help & Resources", "/portal/resources", BookOpen, "resources"],
      ["Questions", "/portal/questions", CircleHelp, "questions"],
    ],
  },
] as const;
export const adminGroups = [
  {
    name: "Workspace",
    tone: "blue",
    items: [
      ["Dashboard", "/admin/dashboard", LayoutDashboard, "dashboard"],
      ["Clients", "/admin/clients", Building2, "clients"],
      ["Users", "/admin/users", Users, "users"],
      ["Order workspace", "/admin/orders", ClipboardList, "workspace"],
      ["Requests & Questions", "/admin/requests", MessageSquareText, "client-requests"],
      ["Client job settings", "/admin/job-settings", SlidersHorizontal, "clients"],
    ],
  },
  {
    name: "Insight",
    tone: "blue",
    items: [
      ["Portal adoption", "/admin/adoption", Gauge, "adoption"],
      ["Activity Log", "/admin/activity", Activity, "activity"],
      ["Lightcast", "/admin/lightcast", ChartColumnIncreasing, "lightcast"],
      ["Data Health", "/admin/data-health", Stethoscope, "data-health"],
      ["Lifecycle", "/admin/lifecycle", Rocket, "lifecycle"],
    ],
  },
  {
    name: "Governance",
    tone: "blue",
    items: [
      ["Access Review", "/admin/access-review", ClipboardCheck, "access-review"],
      ["Staff Certification Inventory", "/admin/certification", BadgeCheck, "certification"],
      ["Assignments", "/admin/assignments", Link2, "assignments"],
      ["Staff Access", "/admin/staff", UserCog, "staff"],
      ["Roles & Permissions", "/admin/roles", KeyRound, "roles"],
      ["Safety", "/admin/safety", ShieldCheck, "safety"],
      ["System", "/admin/system", Database, "system"],
    ],
  },
] as const;

/** The nav group a path belongs to, used as the eyebrow above each page title. */
export function sectionFor(pathname: string): string {
  const groups = pathname.startsWith("/admin") ? adminGroups : portalGroups;
  for (const g of groups) {
    if (g.items.some(([, to]) => pathname === to || pathname.startsWith(`${to}/`))) return g.name;
  }
  if (pathname.startsWith("/portal/settings")) return "Account";
  return pathname.startsWith("/admin") ? "Staff console" : "Your staffing program";
}

export function adminHome(user: User) {
  for (const group of adminGroups) {
    const item = group.items.find((entry) => can(user, entry[3]));
    if (item) return item[1];
  }
  return "/admin/dashboard";
}
