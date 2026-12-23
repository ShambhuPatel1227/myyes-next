"use client";

import type { ReactNode } from "react";
import { useNavigate } from "@/lib/navigation";
import type { Associate } from "@/api/mock";
import { dateLabel } from "@/domain/myyes";
import { widgetDef } from "@/domain/dashboard-layout";
import { Empty } from "./primitives";

const initials = (name: string) =>
  name
    .split(" ")
    .map((s) => s[0])
    .join("");

export function Kpi({ id, value, note }: { id: string; value: ReactNode; note: string }) {
  return (
    <div className="widget-kpi">
      <span>{widgetDef(id)?.title}</span>
      <strong>{value}</strong>
      <small>{note}</small>
    </div>
  );
}

export function PeopleTable({
  rows,
  dateOf,
}: {
  rows: Associate[];
  dateOf: (a: Associate) => string;
}) {
  const navigate = useNavigate();
  if (!rows.length) return <Empty text="No associates in this view." />;
  return (
    <div className="table-scroll">
      <table className="data-table compact">
        <thead>
          <tr>
            <th>Associate</th>
            <th>Position</th>
            <th>Date</th>
            <th>Location</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((a, i) => (
            <tr
              key={a.id}
              onClick={() => navigate({ to: "/portal/headcount", search: { associate: a.id } })}
            >
              <td>
                <div className="person-cell">
                  <span className={`initials initials-${i % 3}`}>{initials(a.name)}</span>
                  <div>
                    <strong>{a.name}</strong>
                    <small>{a.id}</small>
                  </div>
                </div>
              </td>
              <td>{a.position}</td>
              <td>{dateLabel(dateOf(a))}</td>
              <td>
                <span className="location-short">{a.location}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
