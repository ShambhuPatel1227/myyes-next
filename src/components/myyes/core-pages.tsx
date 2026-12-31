"use client";

import { responseDue } from "@/domain/response-time";
import { useState } from "react";
import { useNavigate, useSearch } from "@/lib/navigation";
import { Send } from "lucide-react";
import { NOW } from "@/api/mock";
import { can } from "@/domain/myyes";
import { requestCapability } from "@/domain/requests";
import { useDemo } from "./context";
import { Button, Modal } from "./primitives";
import { toast } from "sonner";
import { DateInput } from "./controls";
/** Opens the request form when a page is reached from "New request" (`?new_request=1`). */
export function LinkedRequest({ kind, title }: { kind: string; title: string }) {
  const search = useSearch();
  const navigate = useNavigate();
  const demo = useDemo();
  return (
    <RequestModal
      open={
        Boolean(search.new_request) &&
        !demo.preview &&
        (demo.operational || can(demo.client, requestCapability(kind)))
      }
      kind={kind}
      title={title}
      onClose={() =>
        navigate({
          to: ".",
          search: (prev) => ({ ...prev, new_request: undefined }),
          replace: true,
        })
      }
    />
  );
}
export function RequestModal({
  open,
  onClose,
  title,
  kind = "Question",
  associate = "",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  kind?: string;
  associate?: string;
}) {
  const demo = useDemo();
  const navigate = useNavigate();
  const canOrder = can(demo.client, "write", { preview: demo.preview });
  const kinds = ["Question", "Associate request", "Named workers"].filter(
    (k) => demo.preview || demo.operational || can(demo.client, requestCapability(k)),
  );
  const [picked, setType] = useState(kind);
  const type = kinds.includes(picked) ? picked : (kinds[0] ?? picked);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  return (
    <Modal title={title} open={open} onClose={onClose}>
      <form
        className="form-grid"
        onSubmit={(e) => {
          e.preventDefault();
          if (!kinds.includes(type)) return;
          const id = `${type === "Associate request" ? "AR" : type === "Named workers" ? "WR" : "Q"}-${1062 + demo.tickets.length}`;
          demo.setTickets([
            {
              id,
              subject: subject || `${associate} — ${type}`,
              kind: type,
              status: "Received",
              date: "Dec 10, 2026",
              message,
              author: demo.client?.name ?? "Dana Whitfield",
              client: demo.company,
              priority: "normal",
              assignee: "",
              opened: NOW,
              due: responseDue(NOW),
              version: 1,
              events: [],
              ...(type === "Named workers" ? { workers: [{ name: associate || "River S." }] } : {}),
            },
            ...demo.tickets,
          ]);
          demo.notify(
            "staff",
            demo.company,
            `New ${type.toLowerCase()} ${id}: ${subject || type}`,
            id,
          );
          demo.log("client", "ticket.create", id, { kind: type });
          toast.success(`Request submitted · ${id} (demo session)`);
          setSubject("");
          setMessage("");
          onClose();
        }}
      >
        <label>
          Request type
          <select
            value={type}
            onChange={(e) => {
              if (e.target.value === "New order") {
                onClose();
                navigate({ to: "/portal/orders/new" });
                return;
              }
              setType(e.target.value);
            }}
          >
            {kinds.includes("Question") && <option>Question</option>}
            {canOrder && <option>New order</option>}
            {kinds.includes("Associate request") && <option>Associate request</option>}
            {kinds.includes("Named workers") && <option>Named workers</option>}
          </select>
        </label>
        <label>
          <span>
            Subject{" "}
            <span className="req" aria-hidden="true">
              *
            </span>
          </span>
          <input
            required
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder={associate ? `${associate} — schedule change` : "How can we help?"}
          />
        </label>
        {type === "Associate request" && (
          <>
            <label>
              Change type
              <select>
                <option>Schedule Change</option>
                <option>Shift Transfer</option>
                <option>Performance Issue</option>
                <option>Attendance Issue</option>
                <option>Removal Request</option>
                <option>Rate Adjustment</option>
                <option>Extension</option>
                <option>Conversion to Hire</option>
                <option>Other</option>
              </select>
            </label>
            <label>
              <span>
                Effective date{" "}
                <span className="req" aria-hidden="true">
                  *
                </span>
              </span>
              <DateInput required />
            </label>
          </>
        )}
        <label>
          {type === "Question" ? "Category" : "Priority"}
          <select>
            {(type === "Question"
              ? ["General", "Billing", "Headcount", "Orders", "Staffing Request", "Wages"]
              : ["Normal", "High", "Urgent"]
            ).map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          <span>
            Details{" "}
            <span className="req" aria-hidden="true">
              *
            </span>
          </span>
          <textarea
            required
            maxLength={2000}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Share the details your YES team should know."
          />
        </label>
        <p className="muted">This demo adds the request to your inbox. No email is sent.</p>
        <div className="form-actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button primary type="submit">
            <Send size={15} />
            Submit request
          </Button>
        </div>
      </form>
    </Modal>
  );
}
