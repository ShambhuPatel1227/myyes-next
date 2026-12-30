"use client";

import { useHref, useHydrated, useNavigate, usePath, useSearch } from "@/lib/navigation";
import { Suspense, useEffect, useState, type ReactNode } from "react";
import { useDemo } from "./context";
import { AccessDenied } from "./access-denied";
import { Shell } from "./shell";
import { useLocationView } from "./use-location";
import { ApiError, restoreSession } from "@/api/platform";
import { siteOfLink } from "@/domain/access";
import { adminHome } from "./nav";
import { clientFromProfile, staffFromProfile } from "@/domain/roles";
import { can, mayPreviewClient } from "@/domain/myyes";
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
  requests: "client-requests",
  "job-settings": "clients",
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
  const action =
    path === "/portal/orders/new"
      ? "new-order"
      : path === "/portal/headcount/release"
        ? "associate-request"
        : path.endsWith("/release")
          ? "release"
          : path === "/portal/requests/new"
            ? "new-request"
            : null;
  const allowed =
    publicPage ||
    Boolean(
      user &&
      user.platformRole &&
      (!action || (!demo.preview && can(user, action))) &&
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
      // Request numbers in the address are the platform's, not those of the sample tickets.
      {
        tickets: path.startsWith("/portal/requests") ? [] : demo.tickets,
        reqs: demo.db.reqs,
        associates: demo.db.associates,
      },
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
  const [checked, setChecked] = useState(false);
  const [problem, setProblem] = useState(false);
  const looking = hydrated && !publicPage && !user && !checked;
  const {
    setStaff,
    setClient,
    setCompany,
    setPreview,
    setOperational,
    forget,
    company,
    operational,
  } = demo;
  const previewing = demo.preview || demo.operational;
  // Each area has its own sign-in. A preview shows the portal but runs on the staff one.
  const area = admin || previewing ? "superadmin" : "clientadmin";
  const shown = demo.staff ?? demo.client;
  const shownId = shown?.id;
  const someone = Boolean(shown);
  useEffect(() => {
    // Look again before sending anyone to sign in: another tab may have changed the account.
    const again = () => setChecked(false);
    window.addEventListener("myyes-ended", again);
    return () => window.removeEventListener("myyes-ended", again);
  }, []);
  useEffect(() => {
    if (!hydrated || publicPage) return;
    let here = true;
    let running = false;
    const check = async () => {
      if (running) return;
      running = true;
      try {
        const profile = await restoreSession(area);
        if (!here) return;
        // Coming from the other area, or a new person: keep nothing of the last one.
        if (profile && someone && shownId !== profile.id) forget();
        if (!profile) {
          setStaff(null);
          setClient(null);
          setPreview(false);
          setOperational(false);
        } else if (profile.userType === "staff") {
          const staff = staffFromProfile(profile);
          setStaff(staff);
          if (!previewing) setClient(null);
          if (
            previewing &&
            (!mayPreviewClient(staff, company) ||
              (operational && !can(staff, "operational-preview")))
          ) {
            setClient(null);
            setPreview(false);
            setOperational(false);
          }
        } else {
          setStaff(null);
          setPreview(false);
          setOperational(false);
          setClient(clientFromProfile(profile));
          setCompany(profile.company);
        }
        setProblem(false);
      } catch (error) {
        if (here && !(error instanceof ApiError && error.status === 401)) setProblem(true);
      } finally {
        running = false;
        if (here) setChecked(true);
      }
    };
    if (looking || user?.email) void check();
    window.addEventListener("focus", check);
    window.addEventListener("myyes-recheck", check);
    const timer = window.setInterval(check, 60000);
    return () => {
      here = false;
      clearInterval(timer);
      window.removeEventListener("focus", check);
      window.removeEventListener("myyes-recheck", check);
    };
  }, [
    hydrated,
    publicPage,
    previewing,
    looking,
    user?.email,
    path,
    setStaff,
    setClient,
    setCompany,
    setPreview,
    setOperational,
    company,
    operational,
    area,
    forget,
    shownId,
    someone,
  ]);
  useEffect(() => {
    // During a move between areas this layout can still be mounted on the other area's path.
    if (!path.startsWith(admin ? "/admin" : "/portal")) return;
    if (!hydrated || publicPage || looking || problem) return;
    // A staff member who just ended a preview is on the way back to the console.
    if (!admin && !user && demo.staff) return;
    if (!user) {
      // Keep the page they asked for; sign-in only honours safe destinations.
      navigate({
        to: admin ? "/admin/login" : "/portal/login",
        search: { next: href },
        replace: true,
      });
      return;
    }
    if (!allowed && admin && adminHome(user) !== path) {
      toast.error("You do not have access to this page.");
      navigate({
        to: adminHome(user),
        replace: true,
      });
    }
  }, [
    hydrated,
    publicPage,
    looking,
    problem,
    user,
    allowed,
    admin,
    navigate,
    path,
    href,
    demo.staff,
  ]);
  if (publicPage) return children;
  if (problem)
    return (
      <div className="app-loading">
        Could not verify your session.
        <button onClick={() => window.location.reload()}>Retry</button>
      </div>
    );
  if (page === "select-client" && allowed) return children;
  if (admin && user && !allowed && path === adminHome(user))
    return (
      <Shell admin>
        <section className="access-denied" aria-labelledby="no-access-title">
          <h1 id="no-access-title">You don't have access to any pages yet.</h1>
          <p>
            You are signed in as {user.email} ({user.roleName ?? user.role}). Ask a Super Admin to
            give you a role or permissions.
          </p>
        </section>
      </Shell>
    );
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
