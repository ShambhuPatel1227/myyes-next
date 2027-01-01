"use client";

import { Fragment, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { staffNpsOptions } from "@/api/nps";
import {
  FEED,
  npsText,
  npsTone,
  STAFF_FILTERS,
  staffRows,
  type StaffFilter,
  type StaffNps,
  type StaffSort,
} from "@/domain/client-nps";
import { dateLabel, type User } from "@/domain/myyes";
import { DataTable, Kpis } from "./admin-ui";
import { NpsSplit, NpsTrend } from "./nps-parts";
import { Badge, Modal } from "./primitives";
import { Loaded } from "./use-orders";

export type NpsModal = "company" | "client";

/** The two NPS tiles of the staff dashboard and the reports behind them. */
export function useStaffNps(staff: User | null, allowed: boolean) {
  const report = useQuery({
    ...staffNpsOptions(staff ?? ({ email: "" } as User)),
    enabled: !!staff && allowed,
  });
  const { data, error } = report;
  const waiting = error ? "Unavailable" : "…";
  const tiles = (open: (which: NpsModal) => void) =>
    allowed
      ? [
          {
            label: "Company NPS",
            value: data ? npsText(data.score.nps) : waiting,
            note: data ? `${data.score.answers} scores from your clients` : "Survey results",
            onClick: () => open("company"),
          },
          {
            label: "Client NPS",
            value: data ? data.coverage.withScores : waiting,
            note: data ? `Of ${data.coverage.clients} clients have scores` : "Survey results",
            onClick: () => open("client"),
          },
        ]
      : [];
  return { report, tiles };
}

export function StaffNpsModals({
  report,
  open,
  onClose,
}: {
  report: ReturnType<typeof useStaffNps>["report"];
  open: string | null;
  onClose: () => void;
}) {
  return (
    <>
      <Modal wide title="Company NPS" open={open === "company"} onClose={onClose}>
        <Loaded query={report}>{(data) => <Company data={data} />}</Loaded>
      </Modal>
      <Modal wide title="Client NPS" open={open === "client"} onClose={onClose}>
        <Loaded query={report}>{(data) => <Clients data={data} />}</Loaded>
      </Modal>
    </>
  );
}

const Notes = ({ data }: { data: StaffNps }) => (
  <p className="panel-note">
    Every stored score of the clients in your scope, whatever the date.
    {data.syncOnHold && " New survey updates from Whippy are on hold."}
    {data.coverage.unavailable > 0 &&
      ` Clients that need a check are left out of the totals: ${data.coverage.unavailable}.`}
  </p>
);

function Company({ data }: { data: StaffNps }) {
  const { score, aboutYes, aboutClient } = data;
  return (
    <>
      <Kpis
        items={[
          { label: "Overall", value: npsText(score.nps), note: `${score.answers} scores` },
          {
            label: "YES NPS",
            value: npsText(aboutYes.nps),
            note: `How associates rate YES · ${aboutYes.answers} scores`,
          },
          {
            label: "Client NPS",
            value: npsText(aboutClient.nps),
            note: `How associates rate the worksite · ${aboutClient.answers} scores`,
          },
        ]}
      />
      <Notes data={data} />
      {score.answers > 0 && <NpsSplit score={score} />}
      <DataTable
        label="NPS by campaign"
        empty="No survey has been answered yet."
        head={["Campaign", "NPS", "Scores", "Average score"]}
        rows={data.campaigns.map((c) => ({
          key: c.name,
          cells: [c.name, npsText(c.nps), c.answers, c.average ?? "N/A"],
        }))}
      />
      <h3 className="modal-subhead">Monthly trend</h3>
      <NpsTrend months={data.trend} />
    </>
  );
}

const COLUMNS: [StaffSort | null, string][] = [
  ["name", "Client"],
  ["nps", "NPS"],
  [null, "About YES"],
  [null, "About client"],
  ["answers", "Scores"],
  [null, "Promoters"],
  [null, "Detractors"],
  ["last", "Last survey"],
  [null, "Updates"],
];

function Clients({ data }: { data: StaffNps }) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<StaffFilter>("");
  const [order, setOrder] = useState<{ sort: StaffSort; up: boolean }>({
    sort: "answers",
    up: false,
  });
  const [open, setOpen] = useState<number | null>(null);
  const rows = staffRows(data.clients, { q, filter, ...order });
  return (
    <>
      <div className="nps-filters">
        <label className="filter-field">
          <span>Search</span>
          <input
            type="search"
            value={q}
            placeholder="Client name"
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <label className="filter-field">
          <span>Show</span>
          <select value={filter} onChange={(e) => setFilter(e.target.value as StaffFilter)}>
            {Object.entries(STAFF_FILTERS).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Notes data={data} />
      <div className="table-scroll">
        <table className="data-table" aria-label="Client NPS">
          <thead>
            <tr>
              {COLUMNS.map(([id, label]) => (
                <th
                  key={label}
                  aria-sort={
                    id && order.sort === id ? (order.up ? "ascending" : "descending") : undefined
                  }
                >
                  {id ? (
                    <button
                      type="button"
                      className="sort-button"
                      onClick={() =>
                        setOrder({ sort: id, up: order.sort === id ? !order.up : id === "name" })
                      }
                    >
                      {label}
                      {order.sort === id && (order.up ? " ↑" : " ↓")}
                    </button>
                  ) : (
                    label
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ id, name, results, feed }) => (
              <Fragment key={id}>
                <tr>
                  <td>
                    {results?.locations.length ? (
                      <button
                        type="button"
                        className="table-text-button"
                        aria-expanded={open === id}
                        onClick={() => setOpen(open === id ? null : id)}
                      >
                        {name}
                      </button>
                    ) : (
                      name
                    )}
                  </td>
                  <td>
                    {results ? (
                      <Badge tone={npsTone(results.score.nps)}>{npsText(results.score.nps)}</Badge>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>{results ? npsText(results.aboutYes.nps) : "—"}</td>
                  <td>{results ? npsText(results.aboutClient.nps) : "—"}</td>
                  <td>{results?.score.answers ?? "—"}</td>
                  <td>{results?.score.answers ? `${results.score.promoterPercent}%` : "—"}</td>
                  <td>{results?.score.answers ? `${results.score.detractorPercent}%` : "—"}</td>
                  <td>{results?.lastSurveyOn ? dateLabel(results.lastSurveyOn) : "—"}</td>
                  <td>
                    <Badge tone={FEED[feed.state][1]}>{FEED[feed.state][0]}</Badge>
                  </td>
                </tr>
                {open === id && results && (
                  <>
                    {results.locations.map((l) => (
                      <tr key={l.id} className="nps-location-row">
                        <td>{l.name}</td>
                        <td>{npsText(l.nps)}</td>
                        <td />
                        <td />
                        <td>{l.answers}</td>
                        <td>{l.answers ? `${l.promoterPercent}%` : "—"}</td>
                        <td>{l.answers ? `${l.detractorPercent}%` : "—"}</td>
                        <td />
                        <td />
                      </tr>
                    ))}
                    {results.unconfirmedAnswers > 0 && (
                      <tr className="nps-location-row">
                        <td colSpan={COLUMNS.length}>
                          Answers of any kind whose location is not yet confirmed:{" "}
                          {results.unconfirmedAnswers}
                        </td>
                      </tr>
                    )}
                  </>
                )}
              </Fragment>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={COLUMNS.length} className="table-empty">
                  No clients match these filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
