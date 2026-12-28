"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, ChevronDown } from "lucide-react";
import { Sheet, SheetContent, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Button, Eyebrow, Modal } from "./primitives";
import { useDemo } from "./context";
import { useCountUp } from "./motion";
import type { AdminDb, Client } from "@/api/admin-mock";
import type { User } from "@/domain/myyes";
import type { z } from "zod";
import type { searchSchema } from "@/domain/myyes";
import { useNavigate, useSearch } from "@/lib/navigation";

type Filters = z.infer<typeof searchSchema>;
/** Filters, tabs and the open record live in the URL so a view can be shared or reloaded. */
export function useFilters() {
  const search = useSearch() as Filters;
  const navigate = useNavigate();
  const set = (patch: { [K in keyof Filters]?: Filters[K] | undefined }) =>
    navigate({
      to: ".",
      search: (prev) => {
        const next: Record<string, unknown> = { ...prev, ...patch };
        for (const k of Object.keys(next))
          if (next[k] === undefined || next[k] === "") delete next[k];
        return next as never;
      },
      replace: true,
    });
  return [search, set] as const;
}

export function when(iso: string | null | undefined, time = true) {
  if (!iso) return "Never";
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso}T19:00:00Z` : iso);
  if (Number.isNaN(date.getTime())) return iso;
  const day = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "America/Denver",
  }).format(date);
  if (!time || iso.length <= 10) return day;
  const clock = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/Denver",
  }).format(date);
  return `${day} · ${clock} MT`;
}
export function daysBetween(from: string, to: string) {
  return Math.floor((new Date(to).getTime() - new Date(from).getTime()) / 86400000);
}
export function roleLabel(role: string) {
  return role
    .split("_")
    .map((w) => (w[0] ?? "").toUpperCase() + w.slice(1))
    .join(" ");
}
/** Restrict the existing business data to the platform's staff scope. */
export function scopeClients(db: AdminDb, staff: User | null): Client[] {
  if (!staff?.platformRole) return [];
  return staff.allClients ? db.clients : db.clients.filter((c) => staff.clients?.includes(c.name));
}
export function download(name: string, content: BlobPart, type = "text/csv;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function AdminHeading({
  title,
  purpose,
  about,
  children,
}: {
  title: string;
  purpose: string;
  about: string;
  children?: ReactNode;
}) {
  return (
    <div className="admin-heading" data-enter>
      <div className="page-heading">
        <div>
          <Eyebrow />
          <h1>{title}</h1>
          <p>{purpose}</p>
        </div>
        <div className="heading-actions">{children}</div>
      </div>
      <details className="about-page">
        <summary>About this page</summary>
        <p>{about}</p>
      </details>
    </div>
  );
}
export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: readonly (T | [T, string])[];
  value: T;
  onChange: (t: T) => void;
  label: string;
}) {
  return (
    <div className="tabs admin-tabs" role="tablist" aria-label={label}>
      {tabs.map((t) => {
        const [id, text] = typeof t === "string" ? [t, t] : t;
        return (
          <button
            key={id}
            role="tab"
            aria-selected={value === id}
            className={value === id ? "active" : ""}
            onClick={() => onChange(id)}
          >
            {text}
          </button>
        );
      })}
    </div>
  );
}
export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  children,
  wide = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  wide?: boolean;
}) {
  const demo = useDemo();
  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent
        className={`associate-sheet admin-drawer myyes ${demo.dark ? "dark" : ""} ${wide ? "wide" : ""}`}
      >
        <SheetTitle>{title}</SheetTitle>
        <SheetDescription>{subtitle ?? `${title} details`}</SheetDescription>
        {children}
      </SheetContent>
    </Sheet>
  );
}
export function DataTable({
  head,
  rows,
  empty = "Nothing to show for these filters.",
  label,
}: {
  head: ReactNode[];
  rows: { key: string; cells: ReactNode[]; onClick?: () => void }[];
  empty?: string;
  label: string;
}) {
  return (
    <div className="table-scroll">
      <table className="data-table" aria-label={label}>
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={i}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className={r.onClick ? "row-link" : ""} onClick={r.onClick}>
              {r.cells.map((c, i) => (
                <td key={i}>{c}</td>
              ))}
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={head.length} className="table-empty">
                {empty}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
const countAttr = (v: ReactNode) =>
  typeof v === "number" || typeof v === "string" ? { "data-count": String(v) } : {};
export function Kpis({
  items,
}: {
  items: { label: string; value: ReactNode; note?: string; tone?: string; onClick?: () => void }[];
}) {
  const ref = useRef<HTMLDivElement>(null);
  useCountUp(ref);
  return (
    <div className="kpi-grid" ref={ref}>
      {items.map((k) =>
        k.onClick ? (
          <button key={k.label} className={`kpi kpi-${k.tone ?? "plain"}`} onClick={k.onClick}>
            <span>{k.label}</span>
            <strong {...countAttr(k.value)}>{k.value}</strong>
            <small>{k.note ?? "View details"}</small>
          </button>
        ) : (
          <div key={k.label} className={`kpi kpi-${k.tone ?? "plain"}`}>
            <span>{k.label}</span>
            <strong {...countAttr(k.value)}>{k.value}</strong>
            {k.note && <small>{k.note}</small>}
          </div>
        ),
      )}
    </div>
  );
}
export function Switch({
  checked,
  onChange,
  label,
  disabled = false,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <label className={`switch-row ${disabled ? "is-disabled" : ""}`}>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>{label}</span>
    </label>
  );
}
/** A confirm dialog that can require a reason before the action runs. */
export function Confirm({
  ask,
  onClose,
}: {
  ask: {
    title: string;
    body: string;
    action: string;
    reason?: boolean;
    run: (reason: string) => void;
  } | null;
  onClose: () => void;
}) {
  const [reason, setReason] = useState("");
  return (
    <Modal title={ask?.title ?? ""} open={Boolean(ask)} onClose={onClose}>
      <form
        className="form-grid"
        onSubmit={(e) => {
          e.preventDefault();
          ask?.run(reason.trim());
          setReason("");
          onClose();
        }}
      >
        <p>{ask?.body}</p>
        {ask?.reason && (
          <label>
            Reason
            <textarea
              required
              minLength={3}
              maxLength={240}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
        )}
        <div className="form-actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button primary type="submit">
            {ask?.action}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="filter-field">
      <span>{label}</span>
      {children}
    </label>
  );
}
export function Choose({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: readonly (string | [string, string])[];
}) {
  const items: [string, string][] = options.map((o) =>
    typeof o === "string" ? [o, o] : [o[0], o[1]],
  );
  const current = items.find(([id]) => id === value)?.[1] ?? value;
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  return (
    <div className="filter-field choose" ref={root}>
      <span>{label}</span>
      <button
        type="button"
        className="choose-button"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((now) => !now)}
      >
        <span>{current || label}</span>
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      {open && (
        <ul className="choose-list" role="listbox" aria-label={label}>
          {items.map(([id, text]) => (
            <li key={id}>
              <button
                type="button"
                role="option"
                aria-selected={id === value}
                onClick={() => {
                  onChange(id);
                  setOpen(false);
                }}
              >
                <span>{text}</span>
                {id === value && <Check size={14} aria-hidden="true" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
export const portalPaths = {
  dashboard: "/portal/dashboard",
  requests: "/portal/requests",
  headcount: "/portal/headcount",
  terms: "/portal/terms",
  conversions: "/portal/conversions",
  orders: "/portal/orders",
  ttf: "/portal/ttf",
  invoices: "/portal/invoices",
  wages: "/portal/wages",
  ratings: "/portal/ratings",
  nps: "/portal/nps",
  mbr: "/portal/mbr",
  safety_resources: "/portal/safety-resources",
  safety_report: "/portal/safety-report",
  safety_claims: "/portal/safety-claims",
  resources: "/portal/resources",
  questions: "/portal/questions",
  locations: "/portal/locations",
  settings: "/portal/settings",
} as const;
export type PageKey = keyof typeof portalPaths;
/** Stands in for the invitation email: a toast carrying the mock invite link. */
export function useInviteToast() {
  const navigate = useNavigate();
  return (email: string, token: string, staff = false) =>
    import("sonner").then(({ toast }) =>
      toast.success("Email sent (simulated)", {
        description: `Invite link for ${email}: ${staff ? "/admin/setup-password/" : "/portal/accept-invite/"}${token}`,
        duration: 12000,
        action: {
          label: "Open invite",
          onClick: () =>
            staff
              ? navigate({ to: "/admin/setup-password/$token", params: { token } })
              : navigate({ to: "/portal/accept-invite/$token", params: { token } }),
        },
      }),
    );
}
