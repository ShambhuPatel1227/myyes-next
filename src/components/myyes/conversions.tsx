"use client";

import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Info, Send, TimerReset } from "lucide-react";
import { toast } from "sonner";
import { conversionOptions, headcountKey } from "@/api/headcount";
import { ApiError } from "@/api/platform";
import { requestChange, requestsKey } from "@/api/requests";
import {
  CONVERSION_VIEWS,
  conversionRow,
  inConversionView,
  type ConversionRow,
  type ConversionView,
} from "@/domain/client-headcount";
import { NEAR_HOURS, SOON_HOURS } from "@/domain/conversions";
import { dateLabel } from "@/domain/myyes";
import { businessToday } from "@/domain/order-form";
import { dueText } from "@/domain/response-time";
import { Link, useNavigate, useSearch } from "@/lib/navigation";
import { Drawer } from "./admin-ui";
import { Badge, Button, Empty, PageHeading } from "./primitives";
import { RosterFreshness, RosterPreviewNotice, useRosterUser } from "./use-headcount";
import { Loaded, useOrderSites } from "./use-orders";
import { DateInput } from "./controls";

/** `/portal/conversions`: who is close to the hours after which hiring them is free. */
export function ConversionWatchlist() {
  const { email, previewing } = useRosterUser();
  const { query: sites, selected } = useOrderSites();
  const { location } = useSearch();
  const list = useQuery({
    ...conversionOptions(email, selected?.id),
    enabled: !previewing && (!location || sites.isSuccess),
  });
  const limit = list.data?.limit;
  return (
    <>
      <PageHeading
        title="Conversion Watchlist"
        subtitle={
          limit ? `Associates close to ${limit} billed hours.` : "Associates you could hire soon."
        }
      />
      {previewing ? (
        <RosterPreviewNotice />
      ) : (
        <Loaded query={list}>
          {(data) => (
            <>
              <RosterFreshness at={data.lastUpdated} failed={data.updateFailed} />
              {data.limit === null ? (
                <Empty
                  text="Your agreement does not set hours after which hiring an associate is free. Ask YES about converting someone."
                  hint=""
                />
              ) : (
                <Watchlist
                  limit={data.limit}
                  all={data.items.map((p) => conversionRow(p, data.limit!, businessToday()))}
                />
              )}
            </>
          )}
        </Loaded>
      )}
    </>
  );
}

function Watchlist({ limit, all }: { limit: number; all: ConversionRow[] }) {
  const { access } = useRosterUser();
  const { sites, selected, keep } = useOrderSites();
  const search = useSearch();
  const navigate = useNavigate();
  const [asking, setAsking] = useState<ConversionRow | null>(null);
  const view = CONVERSION_VIEWS.find((v) => v === search.view) ?? "all";
  const rows = all.filter((r) => inConversionView(r, view));
  const count = (v: ConversionView) => all.filter((r) => inConversionView(r, v)).length;
  const labels: Record<ConversionView, string> = {
    all: "All",
    soon: `Within ${SOON_HOURS} hours`,
    reached: `Reached ${limit}`,
  };
  return (
    <>
      <p className="watch-note">
        <Info size={16} aria-hidden="true" />
        Billed hours include overtime and every assignment at your company. Hiring is free after{" "}
        {limit} hours. Check your agreement.
      </p>
      <div className="watch-filters">
        {sites.length > 1 && (
          <label>
            Site
            <select
              value={selected?.name ?? ""}
              onChange={(e) =>
                navigate({
                  to: ".",
                  search: (prev) => ({ ...prev, location: e.target.value || undefined }),
                })
              }
            >
              <option value="">All my sites</option>
              {sites.map((s) => (
                <option key={s.id}>{s.name}</option>
              ))}
            </select>
          </label>
        )}
        <div className="watch-toggle" role="group" aria-label="Hours remaining">
          {CONVERSION_VIEWS.map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() =>
                navigate({
                  to: ".",
                  search: (prev) => ({ ...prev, view: v === "all" ? undefined : v }),
                })
              }
            >
              {labels[v]} ({count(v)})
            </button>
          ))}
        </div>
      </div>
      <section className="panel">
        {rows.length === 0 ? (
          <Empty
            text={
              view === "reached"
                ? `No one has reached ${limit} billed hours.`
                : view === "soon"
                  ? `No one is within ${SOON_HOURS} hours of ${limit} right now.`
                  : `No one is close to ${limit} billed hours right now.`
            }
          />
        ) : (
          <table className="data-table watch-table" aria-label="Conversion watchlist">
            <thead>
              <tr>
                <th>Associate</th>
                <th>Site and position</th>
                <th>Billed hours</th>
                <th>Progress to {limit}</th>
                <th>Remaining</th>
                <th>Days on assignment</th>
                <th>Reaches {limit}</th>
                <th>
                  <span className="sr-only">Action</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <th scope="row">
                    <Link
                      to="/portal/headcount"
                      search={{ associate: String(r.id), ...keep }}
                      className="text-link"
                    >
                      {r.name}
                    </Link>
                  </th>
                  <td data-label="Site and position">
                    <span>
                      {r.position}
                      <small>{r.site?.name}</small>
                    </span>
                  </td>
                  <td data-label="Billed hours">{r.billedHours} h</td>
                  <td data-label={`Progress to ${limit}`}>
                    <i
                      className="watch-bar"
                      role="progressbar"
                      aria-label={`${r.name}, progress to ${limit} hours`}
                      aria-valuemin={0}
                      aria-valuemax={limit}
                      aria-valuenow={Math.min(limit, r.billedHours)}
                    >
                      <b style={{ width: `${r.percent}%` }} />
                    </i>
                  </td>
                  <td data-label="Remaining">
                    {r.left === 0 ? (
                      <Badge tone="green">Reached</Badge>
                    ) : r.left <= NEAR_HOURS ? (
                      <Badge tone="amber">
                        <span className="chip-icon">
                          <TimerReset size={12} aria-hidden="true" />
                          {r.left} h
                        </span>
                      </Badge>
                    ) : (
                      `${r.left} h`
                    )}
                  </td>
                  <td data-label="Days on assignment">{r.days ?? "—"}</td>
                  <td data-label={`Reaches ${limit}`}>
                    <span>
                      {r.left === 0
                        ? "Already reached"
                        : r.projected
                          ? dateLabel(r.projected)
                          : "Not enough hours yet"}
                      <small>at {r.weeklyHours} h a week</small>
                    </span>
                  </td>
                  <td className="watch-action">
                    {r.pending
                      ? `${r.pending} is with YES`
                      : access.request && (
                          <Button onClick={() => setAsking(r)}>
                            Request conversion to hire
                            <span className="sr-only"> for {r.name}</span>
                          </Button>
                        )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <Drawer
        open={Boolean(asking)}
        onClose={() => setAsking(null)}
        title="Request conversion to hire"
        subtitle={
          asking ? [asking.name, asking.position, asking.site?.name].filter(Boolean).join(", ") : ""
        }
      >
        {asking && (
          <ConversionForm
            key={asking.id}
            row={asking}
            limit={limit}
            onDone={() => setAsking(null)}
          />
        )}
      </Drawer>
    </>
  );
}

function ConversionForm({
  row,
  limit,
  onDone,
}: {
  row: ConversionRow;
  limit: number;
  onDone: () => void;
}) {
  const { email } = useRosterUser();
  const cache = useQueryClient();
  const today = businessToday();
  const [effective, setEffective] = useState(row.projected ?? "");
  const [pay, setPay] = useState("");
  const [position, setPosition] = useState("");
  const key = useRef(`conv_${crypto.randomUUID()}`);
  const busy = useRef(false);
  const sending = useMutation({
    mutationFn: () =>
      requestChange(
        {
          subtype: "conversion_to_hire",
          person: { associateId: row.id },
          message: `Please convert ${row.name} to our direct hire${effective ? ` from ${dateLabel(effective)}` : ""}. ${row.billedHours} hours billed so far.`,
          details: {
            ...(effective ? { effectiveDate: effective } : {}),
            ...(pay.trim() ? { proposedSalary: pay.trim() } : {}),
            ...(position.trim() ? { newPosition: position.trim() } : {}),
          },
          priority: "normal",
        },
        key.current,
      ),
    onSuccess: (sent) => {
      toast.success(`${sent.key} sent to YES`, {
        description: `YES will review it by ${dueText(sent.respondBy)}.`,
      });
      onDone();
    },
    onError: (error) => {
      // The first try was saved although its answer never arrived, and the form changed since.
      if (error instanceof ApiError && error.status === 409)
        key.current = `conv_${crypto.randomUUID()}`;
    },
    onSettled: () => {
      busy.current = false;
      void cache.invalidateQueries({ queryKey: requestsKey(email) });
      return cache.invalidateQueries({ queryKey: headcountKey(email) });
    },
  });
  const past = Boolean(effective) && effective < today;
  const early = row.projected && effective && effective < row.projected;
  return (
    <form
      className="form-grid"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (busy.current || past) return;
        busy.current = true;
        sending.mutate();
      }}
    >
      <label>
        Effective date
        <DateInput
          min={today}
          value={effective}
          invalid={past}
          describedBy="conversion-date-help"
          onChange={setEffective}
        />
        <small id="conversion-date-help" className="field-help" aria-live="polite">
          {past
            ? "Choose an effective date from today on."
            : early
              ? `This is before ${limit} hours. A fee may apply.`
              : row.projected
                ? `${row.name} should reach ${limit} hours on ${dateLabel(row.projected)}.`
                : row.left === 0
                  ? `${row.name} has reached ${limit} hours.`
                  : ""}
        </small>
      </label>
      <label>
        Proposed rate or salary (optional)
        <input
          placeholder="e.g. $21/hr or $46,000/yr"
          maxLength={200}
          value={pay}
          onChange={(e) => setPay(e.target.value)}
        />
      </label>
      <label>
        New position (optional)
        <input
          placeholder={row.position}
          maxLength={200}
          value={position}
          onChange={(e) => setPosition(e.target.value)}
        />
      </label>
      <label>
        Days on assignment
        <input readOnly value={`${row.days ?? 0} days, ${row.billedHours} hours billed`} />
      </label>
      {sending.error && (
        <p className="form-error" role="alert">
          {sending.error.message}
        </p>
      )}
      <div className="form-actions">
        <Button onClick={onDone}>Cancel</Button>
        <Button primary type="submit" disabled={past} busy={sending.isPending}>
          <Send size={14} />
          {sending.isPending ? "Sending…" : "Send to YES"}
        </Button>
      </div>
    </form>
  );
}
