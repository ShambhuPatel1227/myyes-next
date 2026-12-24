"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useOpenHref, usePath, useSearch } from "@/lib/navigation";
import {
  MessagesSquare,
  Users,
  BriefcaseBusiness,
  ReceiptText,
  CircleHelp,
  Settings,
  LogOut,
  Bell,
  ChevronDown,
  Search,
  Menu,
  Sun,
  Moon,
  ArrowUpRight,
  Building2,
  X,
  CheckCheck,
  PanelLeft,
  Command,
  ClipboardList,
  ArrowUpDown,
  MapPin,
} from "lucide-react";
import { pageKeys } from "@/api/admin-mock";
import { locationPages, useLocationView, useSiteScope, useSwitchClient } from "./use-location";
import { namesOtherSite } from "@/domain/access";
import { NEAR_HOURS, nearLine, watchlist, within } from "@/domain/conversions";
import { dueAlerts, hearsClient } from "@/domain/notifications";
import { visibleKinds, visibleRequests } from "@/domain/requests";
import { staffOrderFilters } from "@/domain/staff-orders";
import { NOW } from "@/api/mock";
import { endSession } from "@/api/platform";
import { staffOrderListOptions } from "@/api/staff-orders";
import { useTourStatus } from "@/lib/tour-status";
import { isClosed } from "@/domain/admin";
import { daysBetween, scopeClients } from "./admin-ui";
import { StaffNotificationPrefs } from "./settings-tabs";
import { Assistant, AssistantButton, NewBadge, Tour } from "./extras";
import { useDemo } from "./context";
import { useWorkspaceQuery } from "./use-data";
import { orderLabel, useOrders } from "./orders-shared";
import { sessionUser, can } from "@/domain/myyes";
import { jobNo } from "@/domain/job-orders";
import { Button, Badge, Modal } from "./primitives";
import { toast } from "sonner";
import { portalGroups, adminGroups } from "./nav";
import { useNavMarker, usePageEnter, usePopIn } from "./motion";
import { Wordmark } from "./logo";
export { Wordmark };
/** The portal has its own sign-in, so it gets its own tab and the console stays open. */
export function ClientPortalLink({
  className,
  onClick,
  children,
}: {
  className?: string;
  onClick?: () => void;
  children: ReactNode;
}) {
  return (
    <Link
      to="/portal/login"
      target="_blank"
      rel="noopener"
      className={className}
      onClick={() => onClick?.()}
    >
      {children}
      <span className="sr-only"> (opens in a new tab)</span>
      <ArrowUpRight size={14} aria-hidden />
    </Link>
  );
}
export function Shell({ children, admin = false }: { children: ReactNode; admin?: boolean }) {
  const demo = useDemo();
  const user = sessionUser(admin ? demo.staff : demo.client);
  const pathname = usePath();
  const search = useSearch();
  const navigate = useNavigate();
  const openHref = useOpenHref();
  const [collapsed, setCollapsed] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const markerRef = useRef<HTMLSpanElement>(null);
  const notesRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const [mobile, setMobile] = useState(false);
  const [notifications, setNotifications] = useState(false);
  const [expanded, setExpanded] = useState<string[]>([]);
  const [prefs, setPrefs] = useState(false);
  const [assistant, setAssistant] = useState(false);
  const [replay, setReplay] = useState(false);
  const tour = useTourStatus(user.id);
  const workspace = useWorkspaceQuery();
  const [userMenu, setUserMenu] = useState(false);
  const [globalSearch, setGlobalSearch] = useState(false);
  const [query, setQuery] = useState("");
  const groups = [...(admin ? adminGroups : portalGroups)];
  const allItems = [
    ...portalGroups.flatMap((g) => [...g.items]),
    ...adminGroups.flatMap((g) => [...g.items]),
  ];
  // Pages below a nav item (a form page) show the item as a link, then their own name.
  const subPages: Record<string, [string, string]> = {
    "/portal/orders/new": ["/portal/orders", "Submit new order"],
    "/portal/requests/new": ["/portal/requests", "New request"],
  };
  const sub: [string, string] | undefined =
    subPages[pathname] ??
    (pathname.startsWith("/portal/orders/")
      ? [
          "/portal/orders",
          pathname.endsWith("/release")
            ? "Release & replace"
            : decodeURIComponent(pathname.split("/")[3] ?? ""),
        ]
      : undefined);
  const parent = sub ? allItems.find((item) => item[1] === sub[0]) : undefined;
  const current =
    sub?.[1] ??
    allItems.find((item) => item[1] === pathname)?.[0] ??
    (pathname.startsWith("/admin/orders")
      ? "Order workspace"
      : pathname === "/portal/settings"
        ? "Settings"
        : "Dashboard");
  const ticketOnly = admin && !user.platformRole && user.role === "ticket_viewer";
  // Key the entrance on the resolved location: it changes when the new page has rendered.
  const shown = usePath();
  usePageEnter(mainRef, shown);
  useNavMarker(navRef, markerRef, [pathname, collapsed, mobile, admin]);
  usePopIn(notesRef, notifications);
  usePopIn(userMenuRef, userMenu, "bottom");
  const { db } = demo;
  // A location outside the person's sites must not follow them to the next page.
  const place = useLocationView().selected ?? undefined;
  const siteScope = useSiteScope();
  const portalClient = db.clients.find((c) => c.name === demo.company);
  const previewing = demo.preview || demo.operational;
  const lease = previewing
    ? db.leases.find((l) => l.staff === demo.staff?.name && !l.revoked)
    : undefined;
  const ownRequests = {
    company: demo.company,
    me: user.name,
    kinds: visibleKinds(
      lease
        ? {
            ...user,
            capabilities: (user.capabilities ?? []).filter((k) => lease.pages.includes(k)),
          }
        : user,
      previewing,
    ),
    scope: "mine" as const,
    sites: siteScope,
    approver: can(user, "approve-client-order", { preview: demo.preview }),
  };
  const toAnswer = admin
    ? 0
    : visibleRequests(demo.tickets, { ...ownRequests, view: "reply" }).length;
  const visibleAdmin = adminGroups.flatMap((g) => g.items.filter((i) => can(user, i[3])));
  const scope = admin ? scopeClients(db, user) : [];
  const scopeNames = scope.map((c) => c.name);
  const { work } = useOrders();
  const seeWork = admin && can(user, "workspace");
  // The workspace's first list, so its count and this one are one request and always agree.
  const openOrders = useQuery({
    ...staffOrderListOptions(user.email, staffOrderFilters({})),
    enabled: seeWork,
    refetchInterval: 60_000,
  });
  const openCount = (seeWork && openOrders.data?.total) || 0;
  const unclaimed = seeWork ? work.filter((o) => o.stage === "Received" && !o.assignee) : [];
  const openOrder = (id: string) => navigate({ to: "/admin/orders/$id", params: { id } });
  const notes: { text: string; time: string; go: () => void }[] = [];
  if (admin) {
    if (seeWork) {
      const waiting = work.filter(
        (o) =>
          o.request === "Question" &&
          ["Received", "Waiting on YES"].includes(o.ticket?.status ?? ""),
      ).length;
      const awaiting = unclaimed.filter((o) => o.request === "New order").length;
      // Alerts for one person come first; the rest are about requests this person can open.
      const profile = db.staff.find((s) => s.email === user.email);
      for (const a of profile ? dueAlerts(work, profile, NOW) : [])
        notes.push({ text: a.text, time: "Response time", go: () => openOrder(a.id) });
      const mineFirst = db.notices
        .filter(
          (n) =>
            n.area === "staff" &&
            (n.person
              ? n.person === user.name
              : work.some(
                  (o) =>
                    o.id === n.to &&
                    (o.assignee === user.name ||
                      hearsClient(db.assignments, db.clients, user.email, n.client)),
                )),
        )
        .sort((a, b) => Number(Boolean(b.person)) - Number(Boolean(a.person)));
      for (const n of mineFirst)
        notes.push({ text: n.text, time: `${n.client} · just now`, go: () => openOrder(n.to) });
      if (waiting)
        notes.push({
          text: `${waiting} unanswered question${waiting === 1 ? "" : "s"}`,
          time: "Order workspace",
          go: () => navigate({ to: "/admin/orders", search: { quick: "open", kind: "Question" } }),
        });
      if (awaiting)
        notes.push({
          text: `${awaiting} new order${awaiting === 1 ? "" : "s"} awaiting intake`,
          time: "Order workspace",
          go: () =>
            navigate({
              to: "/admin/orders",
              search: { stage: "Received", who: "unassigned", kind: "New order" },
            }),
        });
    }
    for (const r of db.regions) {
      const file = db.files.find((x) => x.region === r.id && x.current);
      const age = file ? daysBetween(file.uploaded, NOW) : 0;
      if (age > 45)
        notes.push({
          text: `${r.name} market file is ${age} days old`,
          time: "Lightcast",
          go: () => navigate({ to: "/admin/lightcast" }),
        });
    }
    for (const c of scope) {
      const idle = c.lastLogin ? daysBetween(c.lastLogin, NOW) : null;
      if (c.active && (idle === null || idle >= 30))
        notes.push({
          text:
            idle === null
              ? `${c.name}: no portal sign-in yet`
              : `${c.name}: no portal activity in ${idle} days`,
          time: "Clients",
          go: () => navigate({ to: "/admin/clients", search: { client: c.id } }),
        });
    }
  } else {
    const near =
      workspace && can(user, "manage") && can(user, "conversions")
        ? within(watchlist(workspace.associates, demo.tickets, NOW), NEAR_HOURS)
        : [];
    if (near.length)
      notes.push({
        text: `${nearLine(near.length)}: ${near.map((r) => r.associate.name).join(", ")}`,
        time: "Conversion Watchlist",
        go: () => navigate({ to: "/portal/conversions" }),
      });
    const records = { tickets: demo.tickets, reqs: db.reqs, associates: db.associates };
    for (const n of db.notices.filter(
      (x) =>
        x.area === "client" &&
        x.client === demo.company &&
        (!x.person || x.person === user.name) &&
        can(user, "requests") &&
        !namesOtherSite(x.text, demo.company, siteScope, records),
    ))
      notes.push({
        text: n.text,
        time: "Just now",
        go: () => openHref(n.to.startsWith("/portal/") ? n.to : "/portal/requests"),
      });
    for (const a of db.announcements.filter(
      (x) =>
        x.active &&
        (x.target === "All Clients" ||
          x.target === demo.company ||
          (x.target === "Client Admins" && can(user, "manage")) ||
          (x.target === "Client Viewers" && !can(user, "manage"))),
    ))
      notes.push({
        text: `${a.type}: ${a.title} — ${a.message}`,
        time: "Announcement from YES",
        go: () => undefined,
      });
    const samples: [string, string, string, string][] = [
      ["mbr", "Your November business review is ready", "5 minutes ago", "/portal/mbr"],
      ["questions", "YES replied to your billing question", "1 hour ago", "/portal/requests"],
      ["headcount", "New associate starts this week", "2 hours ago", "/portal/headcount"],
    ];
    for (const [key, text, time, to] of samples)
      if (can(user, key)) notes.push({ text, time, go: () => navigate({ to }) });
  }
  const keyed = notes.map((n) => ({ ...n, key: `${n.time}|${n.text}` }));
  const visibleNotes = keyed.filter((n) => !demo.ui.notesDismissed.includes(n.key));
  const unread = visibleNotes.filter((n) => !demo.ui.notesRead.includes(n.key)).length;
  const dismissNotes = (keys: string[]) =>
    demo.setUi((u) => ({ ...u, notesDismissed: [...u.notesDismissed, ...keys] }));
  const shortcuts = visibleAdmin
    .slice(0, 6)
    .map((i) => i[1])
    .join("|");
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setGlobalSearch(true);
        return;
      }
      const el = e.target as HTMLElement | null;
      if (!admin || ticketOnly || e.ctrlKey || e.metaKey || e.altKey) return;
      if (el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable)) return;
      if (document.querySelector('[role="dialog"]')) return;
      if (e.key === "/") {
        e.preventDefault();
        setGlobalSearch(true);
      }
      if (e.key.toLowerCase() === "o" && seeWork) navigate({ to: "/admin/orders" });
      const to = shortcuts.split("|")[Number(e.key) - 1];
      if (to) navigate({ to });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [admin, ticketOnly, shortcuts, navigate, seeWork]);
  const endPreview = () => {
    demo.log("admin", "formal_preview.end", demo.company, { lease: lease?.id ?? null });
    demo.setClient(null);
    demo.setPreview(false);
    demo.setOperational(false);
    demo.setDb((d) => ({
      ...d,
      leases: d.leases.map((l) =>
        l.staff === demo.staff?.name && !l.revoked
          ? { ...l, revoked: "Ended by the previewing staff member" }
          : l,
      ),
    }));
    navigate({ to: "/admin/clients" });
  };
  const signOut = () => {
    void endSession(admin ? "superadmin" : "clientadmin").catch(() =>
      toast.error("Server sign-out could not be confirmed."),
    );
    navigate({ to: admin ? "/admin/login" : "/portal/login" });
  };
  return (
    <div
      className={`myyes density-${demo.ui.density} ${demo.dark ? "dark" : ""} ${collapsed ? "sidebar-collapsed" : ""}`}
    >
      <a href="#workspace" className="skip-link">
        Skip to content
      </a>
      {!ticketOnly && (
        <>
          <aside className={`sidebar ${mobile ? "mobile-open" : ""}`}>
            <div className="sidebar-brand">
              <Wordmark admin={admin} />
              <button
                className="icon-button collapse-button"
                aria-label="Collapse sidebar"
                onClick={() => setCollapsed(!collapsed)}
              >
                <PanelLeft size={16} />
              </button>
              <button
                className="icon-button mobile-close"
                aria-label="Close navigation"
                onClick={() => setMobile(false)}
              >
                <X size={18} />
              </button>
            </div>
            <div className="company-card">
              <div className="company-icon">
                <Building2 size={18} />
              </div>
              <div className="company-label">
                <strong title={demo.company}>{admin ? "myYES Admin" : demo.company}</strong>
                <span>{admin ? "Portal Management" : "Client Portal"}</span>
              </div>
              <ChevronDown size={14} />
            </div>
            {!admin && locationPages.includes(pathname.split("/")[2] ?? "") && <LocationSelect />}
            <nav ref={navRef} aria-label={admin ? "Staff navigation" : "Portal navigation"}>
              <span ref={markerRef} className="nav-marker" aria-hidden="true" />
              {groups.map((group) => {
                const items = group.items.filter(
                  (i) =>
                    can(user, i[3], { preview: previewing }) &&
                    (admin ||
                      i[3] === "dashboard" ||
                      user.platformRole ||
                      !portalClient ||
                      portalClient.features.includes(i[3])) &&
                    (user.platformRole ||
                      i[3] !== "locations" ||
                      Boolean(portalClient?.flags.multiLocation)) &&
                    (admin || !lease || lease.pages.includes(i[3])) &&
                    (!demo.preview || !["requests", "questions", "settings"].includes(i[3])),
                );
                return (
                  items.length > 0 && (
                    <div className="nav-group" key={group.name}>
                      <div className="nav-label">
                        <span>{group.name}</span>
                      </div>
                      {items.map(([label, to, Icon]) => (
                        <Link
                          key={to}
                          to={to}
                          search={
                            admin
                              ? {}
                              : {
                                  ...(place ? { location: place } : {}),
                                  ...(search.period ? { period: search.period } : {}),
                                  ...(search.period === "custom" && search.start && search.end
                                    ? { start: search.start, end: search.end }
                                    : {}),
                                }
                          }
                          title={collapsed ? label : undefined}
                          className={`nav-item ${pathname === to || sub?.[0] === to || (to === "/admin/orders" && pathname.startsWith("/admin/orders")) || (pathname === "/" && label === "Dashboard") ? "active" : ""}`}
                          onClick={() => setMobile(false)}
                        >
                          <Icon size={18} />
                          <span>{label}</span>
                          {label === "Requests & Questions" && toAnswer > 0 && (
                            <b
                              className="nav-count"
                              aria-label={`${toAnswer} waiting for your answer`}
                            >
                              {toAnswer}
                            </b>
                          )}
                          {label === "Order workspace" && openCount > 0 && (
                            <b className="nav-count" aria-label={`${openCount} open orders`}>
                              {openCount}
                            </b>
                          )}
                        </Link>
                      ))}
                    </div>
                  )
                );
              })}
            </nav>
            <div className="sidebar-bottom">
              <button className="nav-item" onClick={() => setNotifications(!notifications)}>
                <Bell size={18} />
                <span>Notifications</span>
                {unread > 0 && <b className="nav-count">{unread}</b>}
              </button>
              {!admin && can(user, "settings") && !previewing && (
                <Link
                  to="/portal/settings"
                  className={`nav-item ${pathname === "/portal/settings" ? "active" : ""}`}
                >
                  <Settings size={18} />
                  <span>Settings</span>
                </Link>
              )}
              <div className="user-wrap">
                <button
                  className="user-block"
                  onClick={() => setUserMenu(!userMenu)}
                  aria-expanded={userMenu}
                >
                  <span className="avatar">
                    {user.name
                      .split(" ")
                      .map((n) => n[0])
                      .join("")}
                  </span>
                  <span className="user-label">
                    <strong>{user.name}</strong>
                    <small>
                      {admin
                        ? (user.roleName ?? user.role.replaceAll("_", " "))
                        : (user.roleName ??
                          user.job ??
                          (user.role === "admin" ? "Client Admin" : "Client Viewer"))}
                    </small>
                  </span>
                  <ChevronDown size={15} />
                </button>
                {userMenu && (
                  <div className="user-popover" ref={userMenuRef}>
                    <button
                      onClick={() => {
                        demo.setDark(!demo.dark);
                        setUserMenu(false);
                      }}
                    >
                      {demo.dark ? <Sun size={16} /> : <Moon size={16} />}{" "}
                      {demo.dark ? "Light" : "Dark"} mode
                    </button>
                    <button
                      onClick={() => {
                        demo.reset();
                        toast.success("Demo data reset");
                        setUserMenu(false);
                      }}
                    >
                      Reset demo data
                    </button>
                    <button
                      onClick={() =>
                        demo.setUi((u) => ({
                          ...u,
                          density: u.density === "compact" ? "comfortable" : "compact",
                        }))
                      }
                    >
                      <PanelLeft size={16} />
                      {demo.ui.density === "compact" ? "Comfortable" : "Compact"} tables
                    </button>
                    <button
                      onClick={() => {
                        setReplay(true);
                        setUserMenu(false);
                      }}
                    >
                      <CircleHelp size={16} /> Replay tour
                    </button>
                    {admin ? (
                      <ClientPortalLink onClick={() => setUserMenu(false)}>
                        Open client portal
                      </ClientPortalLink>
                    ) : (
                      <Link to="/admin/login">Open staff console</Link>
                    )}
                    {admin && (
                      <button
                        onClick={() => {
                          setPrefs(true);
                          setUserMenu(false);
                        }}
                      >
                        <Bell size={16} /> Notification preferences
                      </button>
                    )}
                    {(admin || !previewing) && (
                      <button onClick={signOut}>
                        <LogOut size={16} />
                        Sign out
                      </button>
                    )}
                  </div>
                )}
              </div>
              {admin && (
                <div className="admin-footer">
                  <span title={user.email}>{user.email}</span>
                  <button onClick={signOut}>Sign Out</button>
                </div>
              )}
            </div>
          </aside>
          {mobile && (
            <button
              className="mobile-backdrop"
              aria-label="Close navigation"
              onClick={() => setMobile(false)}
            />
          )}
        </>
      )}
      <div className={ticketOnly ? "ticket-only" : "main-shell"}>
        {!ticketOnly && (
          <header className="topbar">
            <div className="breadcrumb">
              <button
                className="icon-button mobile-menu"
                aria-label="Open navigation"
                onClick={() => setMobile(true)}
              >
                <Menu size={19} />
              </button>
              <span>{admin ? "myYES Admin" : "Client Portal"}</span>
              <span className="breadcrumb-separator">/</span>
              {parent && (
                <>
                  <Link
                    className="breadcrumb-parent"
                    to={parent[1]}
                    search={place ? { location: place } : {}}
                  >
                    {parent[0]}
                  </Link>
                  <span className="breadcrumb-separator breadcrumb-parent">/</span>
                </>
              )}
              <strong>{current}</strong>
            </div>
            <div className="topbar-actions">
              <span className="demo-pill">
                <i />
                Demo workspace
              </span>
              <AssistantButton onClick={() => setAssistant(true)} />
              <button
                className="icon-button"
                aria-label="Search workspace"
                onClick={() => setGlobalSearch(true)}
              >
                <Search size={18} />
              </button>
              <span className="topbar-divider" />
              <button
                className="icon-button"
                aria-label="Toggle color mode"
                onClick={() => demo.setDark(!demo.dark)}
              >
                {demo.dark ? <Sun size={18} /> : <Moon size={18} />}
              </button>
              <button
                className="icon-button notification-icon"
                aria-label="Open notifications"
                onClick={() => setNotifications(!notifications)}
              >
                <Bell size={18} />
                {unread > 0 && <i />}
              </button>
              {admin ? (
                <ClientPortalLink className="action portal-link">Client Portal</ClientPortalLink>
              ) : (
                <span className="avatar avatar-small">
                  {user.name
                    .split(" ")
                    .map((n) => n[0])
                    .join("")}
                </span>
              )}
            </div>
          </header>
        )}
        {previewing && (
          <div className={`preview-banner ${demo.operational ? "operational" : ""}`}>
            <span>
              {demo.operational
                ? `ADMIN CLIENT VIEW - ACTIONS ARE LIVE — ${demo.company}`
                : `READ-ONLY ADMIN PREVIEW — ${demo.company}`}
            </span>
            {lease && (
              <details className="preview-details">
                <summary>Session details</summary>
                <dl>
                  <dt>Staff member</dt>
                  <dd>{lease.staff}</dd>
                  <dt>Reason</dt>
                  <dd>{lease.reason || "Not recorded"}</dd>
                  <dt>Issued access</dt>
                  <dd>
                    {lease.mode === "operational" ? "Operational, actions are live" : "Read-only"}
                    {" · "}
                    {lease.scope}
                    {" · until "}
                    {new Date(lease.expires).toLocaleTimeString("en-US", {
                      hour: "numeric",
                      minute: "2-digit",
                      timeZone: "America/Denver",
                    })}{" "}
                    MT
                  </dd>
                  <dt>Pages</dt>
                  <dd>
                    {lease.pages.map((k) => pageKeys.find((p) => p[0] === k)?.[1] ?? k).join(", ")}
                  </dd>
                </dl>
              </details>
            )}
            <Button onClick={endPreview}>End preview</Button>
          </div>
        )}
        <main id="workspace" className="workspace" ref={mainRef}>
          {children}
        </main>
        <footer className="workspace-footer">
          <span>Reporting periods and availability are shown with each view.</span>
          <span>
            <i className="dot dot-green" /> America/Denver · Mountain Time
          </span>
        </footer>
      </div>
      {notifications && (
        <div className="notification-popover" ref={notesRef}>
          <div className="panel-heading">
            <h2>
              Notifications <Badge tone="green">{unread} new</Badge>
            </h2>
            <button
              className="icon-button"
              aria-label="Close notifications"
              onClick={() => setNotifications(false)}
            >
              <X size={18} />
            </button>
          </div>
          {visibleNotes.length > 0 ? (
            visibleNotes.map((n) => {
              const read = demo.ui.notesRead.includes(n.key);
              const long = n.text.length > 90 && !expanded.includes(n.key);
              return (
                <div className="notification-item" key={n.key}>
                  <button
                    className="notification-row"
                    onClick={() => {
                      if (!read) demo.setUi((u) => ({ ...u, notesRead: [...u.notesRead, n.key] }));
                      setNotifications(false);
                      n.go();
                    }}
                  >
                    <span className="notification-symbol">
                      <Bell size={17} />
                    </span>
                    <span>
                      <strong>{long ? `${n.text.slice(0, 90).trimEnd()}…` : n.text}</strong>
                      <small>{n.time}</small>
                    </span>
                    {!read && <i className="dot dot-green" aria-label="Unread" />}
                  </button>
                  {long && (
                    <button
                      className="notification-more"
                      onClick={() => setExpanded((e) => [...e, n.key])}
                    >
                      Show more
                    </button>
                  )}
                  <button
                    className="icon-button notification-dismiss"
                    title="Dismiss"
                    aria-label={`Dismiss: ${n.text.slice(0, 60)}`}
                    onClick={() => dismissNotes([n.key])}
                  >
                    <X size={15} />
                  </button>
                </div>
              );
            })
          ) : (
            <div className="empty-state">All caught up!</div>
          )}
          {visibleNotes.length > 0 && (
            <button
              className="dismiss-all"
              onClick={() => dismissNotes(visibleNotes.map((n) => n.key))}
            >
              <CheckCheck size={16} /> Dismiss all
            </button>
          )}
        </div>
      )}
      {!admin && <ClientSwitcher />}
      <Modal
        title={admin ? "Search your workspace" : "Command palette"}
        open={globalSearch}
        onClose={() => setGlobalSearch(false)}
      >
        <label className="search-field">
          <Search size={17} />
          <input
            autoFocus
            placeholder={
              admin
                ? "Search clients, users, requests (ORD-1101, Q-1042) or pages"
                : "Search pages, associates, orders, invoices or requests"
            }
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <div className="search-results">
          {groups.map((g) => {
            const items = g.items.filter(
              (i) => can(user, i[3]) && i[0].toLowerCase().includes(query.toLowerCase()),
            );
            return (
              items.length > 0 && (
                <div className="search-group" key={g.name}>
                  <h3>{g.name}</h3>
                  {items.map(([label, to, Icon]) => (
                    <Link key={to} to={to} onClick={() => setGlobalSearch(false)}>
                      <Icon size={18} />
                      {label}
                      <ArrowUpRight size={16} />
                    </Link>
                  ))}
                </div>
              )
            );
          })}
          {!admin &&
            workspace &&
            query.trim().length > 1 &&
            (() => {
              const q = query.trim().toLowerCase();
              const close = () => setGlobalSearch(false);
              const show = (key: string) => can(user, key) && (!lease || lease.pages.includes(key));
              return (
                <>
                  {show("headcount") &&
                    workspace.associates
                      .filter((a) => `${a.name} ${a.id}`.toLowerCase().includes(q))
                      .slice(0, 6)
                      .map((a) => (
                        <Link
                          key={a.id}
                          to="/portal/headcount"
                          search={{ associate: a.id }}
                          onClick={close}
                        >
                          <Users size={18} />
                          {a.name} · {a.id} · Associate
                          <ArrowUpRight size={16} />
                        </Link>
                      ))}
                  {show("orders") &&
                    workspace.orders
                      .filter((o) => `${o.title} JO-${o.id}`.toLowerCase().includes(q))
                      .slice(0, 5)
                      .map((o) => (
                        <Link
                          key={o.id}
                          to="/portal/orders/$id"
                          params={{ id: jobNo(o.id) }}
                          onClick={close}
                        >
                          <BriefcaseBusiness size={18} />
                          {o.title} · {jobNo(o.id)} · Order
                          <ArrowUpRight size={16} />
                        </Link>
                      ))}
                  {show("invoices") &&
                    workspace.invoices
                      .filter((i) => i.id.toLowerCase().includes(q))
                      .slice(0, 5)
                      .map((i) => (
                        <Link
                          key={i.id}
                          to="/portal/invoices"
                          search={{ invoice: i.id }}
                          onClick={close}
                        >
                          <ReceiptText size={18} />
                          {i.id} · Invoice
                          <ArrowUpRight size={16} />
                        </Link>
                      ))}
                  {show("requests") &&
                    visibleRequests(demo.tickets, {
                      ...ownRequests,
                      scope: can(user, "manage") ? "company" : "mine",
                      q,
                    })
                      .slice(0, 5)
                      .map((t) => (
                        <Link
                          key={t.id}
                          to="/portal/requests"
                          search={{ ticket: t.id }}
                          onClick={close}
                        >
                          <MessagesSquare size={18} />
                          {t.id} · {t.subject}
                          <ArrowUpRight size={16} />
                        </Link>
                      ))}
                </>
              );
            })()}
          {admin &&
            query.trim().length > 1 &&
            (() => {
              const q = query.trim().replace(/^#/, "").toLowerCase();
              const close = () => setGlobalSearch(false);
              return (
                <>
                  {scope
                    .filter((c) => `${c.name} ${c.avionteId}`.toLowerCase().includes(q))
                    .map((c) => (
                      <Link
                        key={c.id}
                        to="/admin/clients"
                        search={{ client: c.id }}
                        onClick={close}
                      >
                        <Building2 size={18} />
                        {c.name} · Client
                        <ArrowUpRight size={16} />
                      </Link>
                    ))}
                  {db.users
                    .filter(
                      (u) =>
                        scope.some((c) => c.id === u.client) &&
                        `${u.first} ${u.last} ${u.email}`.toLowerCase().includes(q),
                    )
                    .slice(0, 6)
                    .map((u) => (
                      <Link key={u.id} to="/admin/users" search={{ user: u.id }} onClick={close}>
                        <Users size={18} />
                        {u.first} {u.last} · Portal user
                        <ArrowUpRight size={16} />
                      </Link>
                    ))}
                  {seeWork &&
                    work
                      .filter((o) =>
                        `${orderLabel(o)} ${o.id} ${o.req ? jobNo(o.req.id) : ""} ${o.title}`
                          .toLowerCase()
                          .includes(q),
                      )
                      .slice(0, 10)
                      .map((o) => (
                        <Link
                          key={o.id}
                          to="/admin/orders/$id"
                          params={{ id: o.id }}
                          onClick={close}
                        >
                          {o.request === "New order" ? (
                            <ClipboardList size={18} />
                          ) : (
                            <MessagesSquare size={18} />
                          )}
                          {orderLabel(o)} · {o.title} · {o.stage}
                          <ArrowUpRight size={16} />
                        </Link>
                      ))}
                </>
              );
            })()}
        </div>
      </Modal>
      {!ticketOnly && (
        <>
          {assistant && <Assistant admin={admin} open onClose={() => setAssistant(false)} />}
          <Tour
            admin={admin}
            open={replay || (!previewing && !tour.done)}
            onClose={() => {
              setReplay(false);
              tour.finish();
            }}
          />
        </>
      )}
      <Modal title="My Notification Preferences" open={prefs} onClose={() => setPrefs(false)}>
        <StaffNotificationPrefs />
      </Modal>
    </div>
  );
}

/** Sidebar "Location view": the global location filter for operational portal pages. */
function LocationSelect() {
  const view = useLocationView();
  const navigate = useNavigate();
  const search = useSearch();
  const pin = view.mode === "one" && view.allowed.length === 1 ? view.allowed[0] : undefined;
  useEffect(() => {
    // A user limited to one location always sees that location.
    if (pin && !search.location)
      navigate({ to: ".", search: (prev) => ({ ...prev, location: pin.name }), replace: true });
  }, [pin, search.location, navigate]);
  if (!view.all.length) return null;
  const help =
    view.mode === "one"
      ? "Your account is limited to this location."
      : view.mode === "all"
        ? "Operational pages and exports follow this view. Company-wide pages are labeled separately."
        : "Operational pages and exports include only your authorized locations.";
  return (
    <div className="location-view">
      <span className="location-view-label">Location view</span>
      {pin ? (
        <strong className="location-view-fixed">
          <MapPin size={14} />
          {pin.name}
        </strong>
      ) : (
        <label className="location-view-select">
          <MapPin size={14} />
          <span className="sr-only">Location</span>
          <select
            value={view.selected ?? "all"}
            onChange={(e) =>
              navigate({
                to: ".",
                search: (prev) => ({
                  ...prev,
                  location: e.target.value === "all" ? undefined : e.target.value,
                }),
              })
            }
          >
            <option value="all">All my sites</option>
            {view.allowed.map((l) => (
              <option key={l.id} value={l.name}>
                {l.name}
              </option>
            ))}
          </select>
          <ChevronDown size={13} />
        </label>
      )}
      <small>{help}</small>
    </div>
  );
}

/** Floating "Switch client" pill for internal and demo users (never during a preview). */
function ClientSwitcher() {
  const demo = useDemo();
  const [open, setOpen] = useState(false);
  const { clients, switchTo } = useSwitchClient();
  if (!clients || demo.preview || demo.operational) return null;
  return (
    <div className="client-switcher">
      {open && (
        <div className="client-switcher-menu" role="menu" aria-label="Switch client">
          <strong>Switch client</strong>
          {clients.map((c) => {
            const active = c.name === demo.company;
            return (
              <button
                key={c.id}
                role="menuitemradio"
                aria-checked={active}
                onClick={() => {
                  setOpen(false);
                  if (!active) switchTo(c.id);
                }}
              >
                <span>{c.name}</span>
                {active && <Badge tone="green">Active</Badge>}
              </button>
            );
          })}
          <Link to="/portal/select-client" onClick={() => setOpen(false)}>
            View all clients →
          </Link>
        </div>
      )}
      <button
        className="client-switcher-pill"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen(!open)}
      >
        <ArrowUpDown size={15} />
        {demo.company}
      </button>
    </div>
  );
}
