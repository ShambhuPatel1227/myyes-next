"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { CircleCheck } from "lucide-react";
import { toast } from "sonner";
import { NOW } from "@/api/mock";
import { orderActions, ownersFor, type OrderView } from "@/domain/orders";
import { useDemo } from "./context";
import { Badge, Button, Modal } from "./primitives";
import { useFilters } from "./admin-ui";
import { READ_ONLY, Rel, useOrderOps } from "./orders-shared";

/** Runs a write with the version the screen loaded; a successful write moves to the next one. */
export type Run = (fn: (expected: number) => boolean) => void;

type Mode = "reply" | "info" | "note";
const MODES: [Mode, string][] = [
  ["reply", "Public reply"],
  ["info", "Request information"],
  ["note", "Internal note"],
];
const MODE: Record<Mode, { label: string; hint: string; foot: string; send: string }> = {
  reply: {
    label: "Public reply to the client",
    hint: "Write a reply the client will see…",
    foot: "Visible to the client",
    send: "Send reply",
  },
  info: {
    label: "Question for the client",
    hint: "What do you need from the client?",
    foot: "Visible to the client · moves to Needs client reply",
    send: "Request information",
  },
  note: {
    label: "Internal note",
    hint: "Write a note only YES staff can see…",
    foot: "Only visible to YES",
    send: "Save note",
  },
};
const orderReplies: [string, string][] = [
  [
    "Order received, entering today",
    "Thanks, we have your order and are entering it in our system today. You will see it under Open Orders once it is entered.",
  ],
  [
    "Need pay rate confirmation",
    "Before we enter this order, please confirm the pay rate for this role.",
  ],
  [
    "Start date confirmation",
    "Please confirm the start date and the first-day reporting time for these positions.",
  ],
];

/** Client conversation with staff-only notes mixed in, and one composer with three modes. */
export function Conversation({ o, run, off }: { o: OrderView; run: Run; off: boolean }) {
  const ops = useOrderOps();
  const [f, set] = useFilters();
  const t = o.ticket;
  const can_ = orderActions(o);
  const [mode, setMode] = useState<Mode>("reply");
  const [text, setText] = useState("");
  const [confirm, setConfirm] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (f.action !== "reply" && f.action !== "note") return;
    setMode(f.action);
    set({ action: undefined });
    const id = window.setTimeout(() => box.current?.focus(), 60);
    return () => window.clearTimeout(id);
    // respond once to a keyboard shortcut or deep link
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f.action]);
  if (!t)
    return (
      <p className="order-empty">
        This order has no portal request, so there is no client conversation.
      </p>
    );
  const shown: Mode =
    (mode === "reply" && !can_.reply) || (mode === "info" && !can_.requestInfo) ? "note" : mode;
  const thread = [
    {
      at: t.opened ?? NOW,
      by: t.author,
      staff: false,
      public: true,
      type: o.request === "New order" ? "Order submitted" : "Submitted",
      text: t.message,
    },
    ...(t.events ?? []),
  ];
  const write = (fn: (body: string, expected: number) => boolean, done: string) =>
    run((v) => {
      const ok = fn(text.trim(), v);
      if (ok) {
        if (done) toast.success(done);
        setText("");
      }
      return ok;
    });
  const why = off ? READ_ONLY : undefined;
  return (
    <div className="order-conversation">
      <ol className="thread" aria-label="Conversation">
        {thread.map((e, i) => (
          <li key={i} className={e.public ? (e.staff ? "from-yes" : "") : "staff-note"}>
            <div>
              <strong>{e.by}</strong>
              <span>{e.type}</span>
              {!e.public && <Badge tone="amber">Staff only</Badge>}
              <Rel at={e.at} />
            </div>
            <p>{e.text}</p>
          </li>
        ))}
      </ol>
      {can_.note && (
        <form
          className="composer"
          onSubmit={(e) => {
            e.preventDefault();
            if (!text.trim()) return;
            if (shown === "reply") setConfirm(true);
            else if (shown === "info") write((body, v) => ops.requestInfo(o, body, v), "");
            else write((body, v) => ops.note(o, body, v), "Internal note saved");
          }}
        >
          <div className="composer-top">
            <div className="segmented" role="group" aria-label="Message type">
              {MODES.map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={shown === id ? "active" : ""}
                  aria-pressed={shown === id}
                  disabled={(id === "reply" && !can_.reply) || (id === "info" && !can_.requestInfo)}
                  onClick={() => setMode(id)}
                >
                  {label}
                </button>
              ))}
            </div>
            {shown === "reply" && o.request === "New order" && (
              <select
                aria-label="Saved replies"
                value=""
                disabled={off}
                onChange={(e) => {
                  const found = orderReplies.find((x) => x[0] === e.target.value);
                  if (found) setText(found[1]);
                }}
              >
                <option value="">Saved replies</option>
                {orderReplies.map(([name]) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            )}
          </div>
          <textarea
            ref={box}
            aria-label={MODE[shown].label}
            className={shown === "note" ? "note-mode" : ""}
            placeholder={MODE[shown].hint}
            maxLength={2000}
            disabled={off}
            title={why}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <div className="composer-foot">
            <small>
              {text.length} / 2000 · {MODE[shown].foot}
            </small>
            <Button primary type="submit" disabled={off || !text.trim()}>
              <span title={why}>{MODE[shown].send}</span>
            </Button>
          </div>
        </form>
      )}
      <Modal
        title="Send this reply to the client?"
        open={confirm}
        onClose={() => setConfirm(false)}
      >
        <div className="form-grid">
          <p>
            {o.client} will see this in Requests &amp; Questions under {o.id} and in their
            notification bell.
          </p>
          <blockquote className="reply-preview">{text.trim()}</blockquote>
          <div className="form-actions">
            <Button onClick={() => setConfirm(false)}>Keep editing</Button>
            <Button
              primary
              onClick={() => {
                setConfirm(false);
                write((body, v) => ops.reply(o, body, v), "Reply sent to the client");
              }}
            >
              Send to client
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

/** Owner dropdown with the client's branch staff, and "Assign to me". */
export function OwnerSelect({ o, run, off }: { o: OrderView; run: Run; off: boolean }) {
  const demo = useDemo();
  const ops = useOrderOps();
  const me = demo.staff?.name ?? "";
  const client = demo.db.clients.find((c) => c.name === o.client);
  const people = ownersFor(demo.db.staff, demo.db.assignments, client, me).map((s) => s.name);
  const options = o.assignee && !people.includes(o.assignee) ? [o.assignee, ...people] : people;
  const disabled = off || !orderActions(o).assign;
  return (
    <div className={`owner-select ${o.assignee ? "" : "unowned"}`}>
      <label>
        Owner
        <select
          value={o.assignee}
          disabled={disabled}
          onChange={(e) => run((v) => ops.assign(o, e.target.value, "", v))}
        >
          <option value="" disabled>
            Unassigned
          </option>
          {options.map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      {!disabled && o.assignee !== me && people.includes(me) && (
        <button
          type="button"
          className="table-text-button"
          onClick={() => run((v) => ops.assign(o, me, "", v))}
        >
          Assign to me
        </button>
      )}
    </div>
  );
}

/** Steps staff tick off before a request can be completed. `auto` steps are done by the system. */
export function Checklist({
  o,
  steps,
  run,
  off,
}: {
  o: OrderView;
  steps: { label: string; auto?: boolean; note?: ReactNode }[];
  run: Run;
  off: boolean;
}) {
  const ops = useOrderOps();
  const done = o.ticket?.checks ?? [];
  const closed = !orderActions(o).assign;
  return (
    <ul className="work-checklist">
      {steps.map((s) => (
        <li key={s.label} className={s.auto || done.includes(s.label) ? "is-done" : ""}>
          {s.auto ? (
            <span className="auto-step">
              <CircleCheck size={17} aria-hidden="true" />
              {s.label}
              <span className="sr-only"> (done)</span>
            </span>
          ) : (
            <label>
              <input
                type="checkbox"
                checked={done.includes(s.label)}
                disabled={off || closed}
                onChange={(e) => run((v) => ops.check(o, s.label, e.target.checked, v))}
              />
              {s.label}
            </label>
          )}
          {s.note && <small>{s.note}</small>}
        </li>
      ))}
    </ul>
  );
}
