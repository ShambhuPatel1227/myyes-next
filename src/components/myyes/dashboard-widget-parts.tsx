"use client";

import type { ReactNode } from "react";
import { Link } from "@/lib/navigation";
import type { DashboardPerson } from "@/domain/client-dashboard";
import { dateLabel } from "@/domain/myyes";
import { widgetDef } from "@/domain/dashboard-layout";
import { Empty } from "./primitives";
import { initials } from "./use-orders";

export function Kpi({ id, value, note }: { id: string; value: ReactNode; note: string }) {
  return (
    <div className="widget-kpi">
      <span>{widgetDef(id)?.title}</span>
      <strong>{value}</strong>
      <small>{note}</small>
    </div>
  );
}

/** `opens` is the Headcount search for someone still at work; people who left have no page there. */
export function PeopleTable({
  rows,
  dateName,
  opens,
}: {
  rows: DashboardPerson[];
  dateName: string;
  opens?: ((person: DashboardPerson) => Record<string, string>) | undefined;
}) {
  if (!rows.length) return <Empty text="No associates in this view." hint="" />;
  return (
    <div className="table-scroll">
      <table className="data-table compact">
        <thead>
          <tr>
            <th>Associate</th>
            <th>Position</th>
            <th>{dateName}</th>
            <th>Location</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((p, i) => (
            <tr key={p.id}>
              <td>
                <div className="person-cell">
                  <span className={`initials initials-${i % 3}`} aria-hidden="true">
                    {initials(p.name)}
                  </span>
                  <div>
                    <strong>
                      {opens ? (
                        <Link to="/portal/headcount" search={opens(p)} className="text-link">
                          {p.name}
                        </Link>
                      ) : (
                        p.name
                      )}
                    </strong>
                    {p.reason && <small>{p.reason}</small>}
                  </div>
                </div>
              </td>
              <td>{p.position}</td>
              <td>{dateLabel(p.date)}</td>
              <td>
                <span className="location-short">{p.location ?? "—"}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
