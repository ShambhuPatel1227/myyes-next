"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowUpRight, CalendarDays, ChevronDown, Download, Inbox } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { dateLabel, periodRange } from "@/domain/myyes";
import { PERIODS, customRange, periodCode } from "@/domain/dashboard-layout";
import { useNavigate, usePath, useSearch } from "@/lib/navigation";
import { sectionFor } from "./nav";
import { useCountUp } from "./motion";
export function Button({
  children,
  onClick,
  primary = false,
  disabled = false,
  className = "",
  type = "button",
  id,
  title,
  expanded,
}: {
  children: ReactNode;
  onClick?: () => void;
  primary?: boolean;
  disabled?: boolean;
  className?: string;
  type?: "button" | "submit";
  id?: string | undefined;
  title?: string | undefined;
  /** For buttons that open a panel: its aria-expanded state. */
  expanded?: boolean | undefined;
}) {
  return (
    <button
      type={type}
      id={id}
      title={title}
      aria-expanded={expanded}
      disabled={disabled}
      onClick={onClick}
      className={`action ${primary ? "action-primary" : ""} ${className}`}
    >
      {children}
    </button>
  );
}
export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: string }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}
export function Modal({
  title,
  children,
  open,
  onClose,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  open: boolean;
  onClose: () => void;
  wide?: boolean;
}) {
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className={`myyes-dialog ${wide ? "wide" : ""}`}>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription className="sr-only">
          {title} details and available actions
        </DialogDescription>
        {children}
      </DialogContent>
    </Dialog>
  );
}
export function Section({
  title,
  subtitle,
  children,
  action,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className="panel">
      <div className="panel-heading">
        <div>
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
/** `earliest` is the first day a page has data for. */
export function PeriodControl({ earliest }: { earliest?: string | undefined }) {
  const search = useSearch();
  const navigate = useNavigate();
  const period = periodCode(search.period);
  const [from, setFrom] = useState(search.start ?? "");
  const [to, setTo] = useState(search.end ?? "");
  const [open, setOpen] = useState(false);
  useEffect(() => {
    setFrom(search.start ?? "");
    setTo(search.end ?? "");
  }, [search.start, search.end]);
  const range = customRange(search.start, search.end);
  return (
    <span className="period-control">
      <label className="select-control">
        <span className="sr-only">Activity period</span>
        <select
          id="dashboard-period"
          value={period}
          onChange={(e) => {
            const code = e.target.value;
            setOpen(code === "custom");
            navigate({
              to: ".",
              search: (prev) => ({
                ...prev,
                period: code,
                ...(code === "custom" ? {} : { start: undefined, end: undefined }),
              }),
            });
          }}
        >
          {PERIODS.map(([code, label]) => (
            <option key={code} value={code}>
              {label}
            </option>
          ))}
        </select>
        <ChevronDown size={14} />
      </label>
      {period === "custom" && (
        <span className="custom-dates">
          <button
            type="button"
            className="action"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            <CalendarDays size={14} />
            {range ? `${dateLabel(range.start)} – ${dateLabel(range.end)}` : "Choose dates"}
          </button>
          {open && (
            <span className="custom-dates-panel" role="group" aria-label="Choose dates">
              <label>
                From
                <input
                  id="custom-start"
                  type="date"
                  value={from}
                  min={earliest}
                  max={to || undefined}
                  onChange={(e) => setFrom(e.target.value)}
                />
              </label>
              <label>
                To
                <input
                  id="custom-end"
                  type="date"
                  value={to}
                  min={from || earliest}
                  onChange={(e) => setTo(e.target.value)}
                />
              </label>
              <button
                id="custom-apply-btn"
                type="button"
                className="action action-primary"
                disabled={!customRange(from, to)}
                onClick={() => {
                  setOpen(false);
                  navigate({
                    to: ".",
                    search: (prev) => ({ ...prev, period: "custom", start: from, end: to }),
                  });
                }}
              >
                Apply
              </button>
            </span>
          )}
        </span>
      )}
    </span>
  );
}
export function PeriodLine() {
  const search = useSearch();
  const range = periodRange(search.period, search.start, search.end);
  return (
    <span>
      {dateLabel(range.start)} – {dateLabel(range.end)} {range.partial ? "(partial)" : ""} ·
      America/Denver
    </span>
  );
}
export function Metric({
  title,
  value,
  trend,
  icon,
  accent = false,
}: {
  title: string;
  value: string | number;
  trend: string;
  icon: ReactNode;
  accent?: boolean;
}) {
  return (
    <div className={`metric ${accent ? "metric-accent" : ""}`}>
      <div className="metric-label">
        {title}
        <span>{icon}</span>
      </div>
      <strong>{value}</strong>
      <div className="metric-trend">
        <ArrowUpRight size={12} />
        {trend}
      </div>
    </div>
  );
}
export function Empty({ text = "No results for this range." }: { text?: string }) {
  return (
    <div className="empty-state">
      <div className="empty-icon" aria-hidden="true">
        <Inbox size={20} />
      </div>
      <h3>{text}</h3>
      <p>Try another view or adjust your filters.</p>
    </div>
  );
}
export function ChartData({ rows }: { rows: { name: string; value: number }[] }) {
  return (
    <details className="chart-data">
      <summary>View chart data</summary>
      <table>
        <thead>
          <tr>
            <th>Period / category</th>
            <th>Value</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.name}>
              <td>{r.name}</td>
              <td>{r.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
/** The page's section name, set as the brand-blue eyebrow above its title. */
export function Eyebrow({ text }: { text?: string | undefined }) {
  const pathname = usePath();
  return <div className="eyebrow">{text ?? sectionFor(pathname)}</div>;
}
export function PageHeading({
  title,
  subtitle,
  eyebrow,
  children,
}: {
  title: string;
  subtitle: string;
  eyebrow?: string;
  children?: ReactNode;
}) {
  return (
    <div className="page-heading" data-enter>
      <div>
        <Eyebrow text={eyebrow} />
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
      <div className="heading-actions">{children}</div>
    </div>
  );
}
export type BannerStat = {
  label: string;
  value: string | number;
  note?: string | undefined;
  onClick?: (() => void) | undefined;
};
/**
 * The dashboard band: navy hero and stat row. Eyebrow, title and actions on navy, then
 * light brand-blue numerals with uppercase labels. Numbers carry `data-count` for the motion layer.
 */
export function Banner({
  title,
  subtitle,
  eyebrow,
  meta,
  actions,
  stats,
  children,
}: {
  title: string;
  subtitle: string;
  eyebrow?: string | undefined;
  meta?: ReactNode;
  actions?: ReactNode;
  stats: BannerStat[];
  children?: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  useCountUp(ref);
  return (
    <section className="banner" data-enter aria-label={`${title} summary`} ref={ref}>
      <div className="banner-top">
        <div className="banner-copy">
          <Eyebrow text={eyebrow} />
          <h1>{title}</h1>
          <p>{subtitle}</p>
          {meta && <div className="banner-meta">{meta}</div>}
        </div>
        {actions && <div className="heading-actions">{actions}</div>}
      </div>
      {children}
      <div className="banner-stats" data-count-cols={Math.min(stats.length, 6)}>
        {stats.map((s) => {
          const body = (
            <>
              <strong data-count={String(s.value)}>{s.value}</strong>
              <span>{s.label}</span>
              {s.note && <small>{s.note}</small>}
            </>
          );
          return s.onClick ? (
            <button key={s.label} className="banner-stat" onClick={s.onClick}>
              {body}
            </button>
          ) : (
            <div key={s.label} className="banner-stat">
              {body}
            </div>
          );
        })}
      </div>
    </section>
  );
}
export function ExportIcon() {
  return <Download size={15} />;
}
