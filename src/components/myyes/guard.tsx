"use client";

import { useHref, useHydrated, useNavigate, usePath, useSearch } from "@/lib/navigation";
import { Suspense, useEffect, type ReactNode } from "react";
import { useDemo } from "./context";
import { AccessDenied } from "./access-denied";
import { Shell } from "./shell";
import { useLocationView } from "./use-location";
import { siteOfLink } from "@/domain/access";
import { can } from "@/domain/myyes";
import { toast } from "sonner";
const portalKeys: Record<string, string> = {
  "safety-resources": "safety_resources",
  "safety-report": "safety_report",
  "safety-claims": "safety_claims",
};
const adminKeys: Record<string, string> = {
  lightcast: "lightcast",
  staff: "staff",
  system: "system",
  safety: "safety",
  orders: "workspace",
  announcements: "announcements",
};
/** Shown while the browser takes over and the signed-in person is checked. */
export function Opening() {
  return (
    <div className="app-loading">
      <div className="loading-mark">
        my<b>YES</b>
        <i>.</i>
      </div>
      <p>Opening your workspace…</p>
    </div>
  );
}
export function AreaLayout({ admin = false, children }: { admin?: boolean; children: ReactNode }) {
  const demo = useDemo();
  const hydrated = useHydrated();
  const navigate = useNavigate();
  const path = usePath();
  const href = useHref();
  const user = admin ? demo.staff : demo.client;
  const page = path.split("/")[2] ?? "dashboard";
  const publicPage = [
    "login",
    "forgot-password",
    "reset-password",
    "accept-invite",
    "setup-password",
  ].includes(page);
  const capability = admin ? (adminKeys[page] ?? page) : (portalKeys[page] ?? page);
  const portalClient = demo.db.clients.find((c) => c.name === demo.company);
  const featureOn =
    admin ||
    !portalClient ||
    ["dashboard", "select-client"].includes(page) ||
    portalClient.features.includes(capability);
  const allowed =
    publicPage ||
    Boolean(
      user &&
      featureOn &&
      (page === "select-client" ||
        can(user, capability, { preview: demo.preview || demo.operational })),
    );
  const view = useLocationView();
  const search = useSearch();
  const own = view.allowed.map((l) => l.name);
  const elsewhere =
    !admin &&
    Boolean(user) &&
    view.mode !== "all" &&
    siteOfLink(
      path,
      search,
      demo.company,
      view.all.map((l) => l.name),
      { tickets: demo.tickets, reqs: demo.db.reqs, associates: demo.db.associates },
    ).some((s) => !own.includes(s));
  // Client users stay on the link they opened and are told why it is closed to them.
  const denied =
    admin || publicPage || !user || !path.startsWith("/portal")
      ? null
      : !allowed
        ? "page"
        : elsewhere
          ? "location"
          : null;
  const title = admin ? `admin/${page}` : `portal/${page}`;
  useEffect(() => {
    if (!hydrated || publicPage || !user || (!allowed && !denied)) return;
    demo.log(
      admin ? "admin" : "client",
      denied ? "access_denied" : "page_view",
      denied ? path : title,
    );
    // one entry per page opened
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, title, user?.email, allowed, denied]);
  useEffect(() => {
    // During a move between areas this layout can still be mounted on the other area's path.
    if (!path.startsWith(admin ? "/admin" : "/portal")) return;
    if (!hydrated || publicPage) return;
    if (!user) {
      // Keep the page they asked for; sign-in only honours safe destinations.
      navigate({
        to: admin ? "/admin/login" : "/portal/login",
        search: { next: href },
        replace: true,
      });
      return;
    }
    if (!allowed && admin) {
      toast.error("You do not have access to this page.");
      navigate({
        to: user.role === "ticket_viewer" ? "/admin/orders" : "/admin/dashboard",
        replace: true,
      });
    }
  }, [hydrated, publicPage, user, allowed, admin, navigate, path, href]);
  if (publicPage || (page === "select-client" && allowed)) return children;
  if (hydrated && denied)
    return (
      <Shell>
        <AccessDenied kind={denied} />
      </Shell>
    );
  if (!hydrated || !allowed) return <Opening />;
  return (
    <Shell admin={admin}>
      <Suspense fallback={<div className="loading-skeleton" />}>{children}</Suspense>
    </Shell>
  );
}
