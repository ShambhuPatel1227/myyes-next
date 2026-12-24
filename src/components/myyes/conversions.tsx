"use client";

import { useRef, useState } from "react";
import { Link, useNavigate, useSearch } from "@/lib/navigation";
import { Info, Send, TimerReset } from "lucide-react";
import { toast } from "sonner";
import { NOW } from "@/api/mock";
import {
  CONVERSION_HOURS,
  NEAR_HOURS,
  SOON_HOURS,
  conversionTicket,
  watchlist,
  within,
  type WatchRow,
} from "@/domain/conversions";
import { sessionUser, can, dateLabel } from "@/domain/myyes";
import { dueText } from "@/domain/response-time";
import { Drawer } from "./admin-ui";
import { useDemo } from "./context";
import { Badge, Button, Empty, PageHeading } from "./primitives";
import { useWorkspace } from "./use-data";
import { useLocationView } from "./use-location";

/** `/portal/conversions`: who is close to 480 billed hours, and asking YES to convert them. */
export function ConversionWatchlist() {
  const demo = useDemo();
  const { associates } = useWorkspace();
  const view = useLocationView();
  const search = useSearch();
  const navigate = useNavigate();
  const [asking, setAsking] = useState<WatchRow | null>(null);
  const canWrite = can(demo.client, "edit-headcount", { preview: demo.preview });
  const all = watchlist(associates, demo.tickets, NOW).filter(
    (r) => !view.names || view.names.includes(r.associate.location),
  );
  const soon = search.view === "soon";
  const rows = soon ? within(all, SOON_HOURS) : all;
  return (
    <>
      <PageHeading
        title="Conversion Watchlist"
        subtitle={`Associates close to ${CONVERSION_HOURS} billed hours.`}
      />
      <p className="watch-note">
        <Info size={16} aria-hidden="true" />
        Billed hours update daily from timekeeping. Most contracts allow conversion with no fee
        after {CONVERSION_HOURS} hours. Check your agreement.
      </p>
      <div className="watch-filters">
        {view.allowed.length > 1 && (
          <label>
            Site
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
                <option key={l.id}>{l.name}</option>
              ))}
            </select>
          </label>
        )}
        <div className="watch-toggle" role="group" aria-label="Hours remaining">
          {(
            [
              [false, `All (${all.length})`],
              [true, `Within ${SOON_HOURS} hours (${within(all, SOON_HOURS).length})`],
            ] as const
          ).map(([value, label]) => (
            <button
              key={label}
              type="button"
              aria-pressed={soon === value}
              onClick={() =>
                navigate({
                  to: ".",
                  search: (prev) => ({ ...prev, view: value ? "soon" : undefined }),
                })
              }
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <section className="panel">
        {rows.length === 0 ? (
          <Empty
            text={
              soon
                ? `No one is within ${SOON_HOURS} hours of ${CONVERSION_HOURS} right now.`
                : `No one is close to ${CONVERSION_HOURS} billed hours right now.`
            }
          />
        ) : (
          <table className="data-table watch-table" aria-label="Conversion watchlist">
            <thead>
              <tr>
                <th>Associate</th>
                <th>Site and position</th>
                <th>Billed hours</th>
                <th>Progress to {CONVERSION_HOURS}</th>
                <th>Remaining</th>
                <th>Days on assignment</th>
                <th>Reaches {CONVERSION_HOURS}</th>
                <th>
                  <span className="sr-only">Action</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.associate.id}>
                  <th scope="row">{r.associate.name}</th>
                  <td data-label="Site and position">
                    <span>
                      {r.associate.position}
                      <small>{r.associate.location}</small>
                    </span>
                  </td>
                  <td data-label="Billed hours">{r.billed} h</td>
                  <td data-label={`Progress to ${CONVERSION_HOURS}`}>
                    <i
                      className="watch-bar"
                      role="progressbar"
                      aria-label={`${r.associate.name}, progress to ${CONVERSION_HOURS} hours`}
                      aria-valuemin={0}
                      aria-valuemax={CONVERSION_HOURS}
                      aria-valuenow={r.billed}
                    >
                      <b style={{ width: `${r.percent}%` }} />
                    </i>
                  </td>
                  <td data-label="Remaining">
                    {r.left <= NEAR_HOURS ? (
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
                  <td data-label="Days on assignment">{r.days}</td>
                  <td data-label={`Reaches ${CONVERSION_HOURS}`}>
                    <span>
                      {r.projected ? dateLabel(r.projected) : "Not enough hours yet"}
                      <small>at {r.associate.weekly} h a week</small>
                    </span>
                  </td>
                  <td className="watch-action">
                    {r.pending ? (
                      can(demo.client, "requests") ? (
                        <Link
                          className="text-link"
                          to="/portal/requests"
                          search={{ ticket: r.pending.id }}
                        >
                          {r.pending.id} is with YES
                        </Link>
                      ) : (
                        `${r.pending.id} is with YES`
                      )
                    ) : (
                      canWrite && (
                        <Button
                          onClick={() => setAsking(r)}
                          aria-label={`Request conversion to hire for ${r.associate.name}`}
                        >
                          Request conversion to hire
                        </Button>
                      )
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
          asking
            ? `${asking.associate.name}, ${asking.associate.position} at ${asking.associate.location}`
            : ""
        }
      >
        {asking && (
          <ConversionForm key={asking.associate.id} row={asking} onDone={() => setAsking(null)} />
        )}
      </Drawer>
    </>
  );
}

function ConversionForm({ row, onDone }: { row: WatchRow; onDone: () => void }) {
  const demo = useDemo();
  const user = sessionUser(demo.client);
  const key = useRef(
    `conv_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`.padEnd(16, "0"),
  );
  const [effective, setEffective] = useState(row.projected ?? "");
  const [pay, setPay] = useState("");
  const [position, setPosition] = useState("");
  const [problem, setProblem] = useState("");
  const early = row.projected && effective && effective < row.projected;
  return (
    <form
      className="form-grid"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const r = conversionTicket({ effective, pay, position }, row.associate, {
          tickets: demo.tickets,
          company: demo.company,
          author: user.name,
          key: key.current,
          now: NOW,
          date: dateLabel(NOW),
        });
        if (r.problem !== null) return setProblem(r.problem);
        const t = r.value;
        if (!r.existing) {
          demo.setTickets((list) => [t, ...list]);
          demo.notify("staff", demo.company, `New request ${t.id}: ${t.subject}`, t.id);
          demo.log("client", "ticket.create", t.id, { kind: "Conversion to hire" });
        }
        toast.success(`${t.id} sent to YES`, {
          description: t.due ? `YES will review it by ${dueText(t.due)}.` : undefined,
        });
        onDone();
      }}
    >
      <label>
        Effective date
        <input
          type="date"
          required
          min={NOW.slice(0, 10)}
          value={effective}
          aria-describedby="conversion-date-help"
          onChange={(e) => {
            setEffective(e.target.value);
            setProblem("");
          }}
        />
        <small id="conversion-date-help" className="field-help" aria-live="polite">
          {early
            ? `This is before ${CONVERSION_HOURS} hours. A fee may apply.`
            : row.projected
              ? `${row.associate.name} should reach ${CONVERSION_HOURS} hours on ${dateLabel(row.projected)}.`
              : ""}
        </small>
      </label>
      <label>
        Proposed rate or salary (optional)
        <input
          placeholder="e.g. $21/hr or $46,000/yr"
          maxLength={80}
          value={pay}
          onChange={(e) => setPay(e.target.value)}
        />
      </label>
      <label>
        New position (optional)
        <input
          placeholder={row.associate.position}
          maxLength={80}
          value={position}
          onChange={(e) => setPosition(e.target.value)}
        />
      </label>
      <label>
        Days on assignment
        <input readOnly value={`${row.days} days, ${row.billed} hours billed`} />
      </label>
      {problem && (
        <p className="form-error" role="alert">
          {problem}
        </p>
      )}
      <div className="form-actions">
        <Button onClick={onDone}>Cancel</Button>
        <Button primary type="submit">
          <Send size={14} />
          Send to YES
        </Button>
      </div>
    </form>
  );
}
