"use client";

import { toast } from "sonner";
import { NOW } from "@/api/mock";
import type { Requisition } from "@/api/orders-mock";
import { jobNo } from "@/domain/job-orders";
import { endAssignments, onOrder, pendingReleases } from "@/domain/release";
import { useDemo } from "./context";
import { useBackfill } from "./use-backfill";

/** The client's standing instruction to replace anyone who leaves, with a way to show it. */
export function KeepFilled({ req, canWrite }: { req: Requisition; canWrite: boolean }) {
  const demo = useDemo();
  const backfill = useBackfill();
  const on = Boolean(req.keepFilled);
  const leaving = pendingReleases(demo.tickets, req.id).flatMap((t) => t.release!.associates);
  const next = onOrder(demo.db.associates, req.id).find((a) => !leaving.includes(a.id));
  const toggle = (value: boolean) => {
    if (demo.preview) return void toast.info("Preview only: nothing was changed.");
    const name = demo.client?.name ?? "";
    demo.setDb((d) => ({
      ...d,
      reqs: d.reqs.map((r) => {
        if (r.id !== req.id) return r;
        const { keepFilled: _was, ...rest } = r;
        return value ? { ...rest, keepFilled: name } : rest;
      }),
    }));
    demo.log("client", "order.keep_filled", jobNo(req.id), { on: value });
    demo.notify(
      "staff",
      req.client,
      `${name} turned ${value ? "on" : "off"} Keep this order filled for ${jobNo(req.id)}`,
      demo.tickets.find((t) => t.orderNumber === req.id && t.kind === "New order")?.id ??
        `REQ-${req.id}`,
    );
    toast.success(
      value
        ? `${jobNo(req.id)} will be kept filled`
        : `${jobNo(req.id)} is no longer kept filled automatically`,
    );
  };
  const simulate = () => {
    if (!next || demo.preview) return;
    const t = backfill(req, [next.name]);
    if (!t) return;
    demo.setDb((d) => ({ ...d, ...endAssignments(d, req.id, [next.id], 1, NOW) }));
    toast.success(`${next.name}'s assignment ended`, {
      description: `Replacement ${t.id} was sent to YES automatically.`,
    });
  };
  return (
    <section className="panel tracker-card keep-filled" aria-label="Keep this order filled">
      <label className={`switch-row ${canWrite ? "" : "is-disabled"}`}>
        Keep this order filled
        <input
          type="checkbox"
          role="switch"
          checked={on}
          disabled={!canWrite}
          aria-describedby="keep-filled-help"
          onChange={(e) => toggle(e.target.checked)}
        />
      </label>
      <p id="keep-filled-help">
        When an associate's assignment ends, YES automatically gets a replacement request.
      </p>
      {on && canWrite && next && (
        <button type="button" className="text-link demo-hint" onClick={simulate}>
          Demo: simulate an associate ending
        </button>
      )}
    </section>
  );
}
