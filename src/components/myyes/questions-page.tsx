"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearch } from "@/lib/navigation";
import { FileText, Plus, Send, TriangleAlert, X } from "lucide-react";
import { toast } from "sonner";
import { NOW, type Invoice } from "@/api/mock";
import { accounts, can, dateLabel } from "@/domain/myyes";
import {
  QUESTION_CATEGORIES,
  QUESTION_HELD,
  QUESTION_SENT,
  contextPrefill,
  emptyQuestion,
  invoiceLines,
  latestResponse,
  submitQuestion,
  type QuestionFields,
} from "@/domain/questions";
import { useWorkspace } from "./use-data";
import { useDemo } from "./context";
import { Field } from "./order-form";
import { Badge, Button, Empty, PageHeading, Section } from "./primitives";
import { useLeaveGuard } from "./use-leave-guard";
import { useLocationView } from "./use-location";

const newKey = () =>
  `q_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`.padEnd(16, "0");

type Errors = Partial<Record<"subject" | "category" | "message", string>>;

/**
 * The "Submit a Question" form: subject, category, message, and the invoice reference banner
 * when the URL carries one. On success it opens the new request.
 */
export function QuestionForm({
  onCancel,
  guardKeys = [],
  autoFocus = false,
}: {
  onCancel?: () => void;
  guardKeys?: string[];
  autoFocus?: boolean;
}) {
  const data = useWorkspace();
  const demo = useDemo();
  const search = useSearch();
  const navigate = useNavigate();
  const view = useLocationView();
  const user = demo.client ?? accounts[0]!;
  const client = demo.db.clients.find((c) => c.name === demo.company);
  const canInvoices = (!client || client.features.includes("invoices")) && can(user, "invoices");
  const lines = useMemo(() => {
    const cache = new Map<string, ReturnType<typeof invoiceLines>>();
    return (inv: Invoice) => {
      if (!cache.has(inv.id)) cache.set(inv.id, invoiceLines(inv, data.associates));
      return cache.get(inv.id)!;
    };
  }, [data.associates]);
  const prefill = contextPrefill(search.context_type, search.context_ref, {
    invoices: data.invoices,
    lines,
  });
  const fromUrl = (): QuestionFields => ({
    ...emptyQuestion(),
    ...(search.subject
      ? {
          subject: search.subject,
          category: search.subject.toLowerCase().includes("invoice") ? "Billing" : "",
        }
      : {}),
    ...(prefill
      ? {
          subject: prefill.subject,
          category: prefill.category,
          contextType: search.context_type ?? "",
          contextRef:
            typeof search.context_ref === "string"
              ? search.context_ref
              : JSON.stringify(search.context_ref),
        }
      : {}),
  });
  const [start, setStart] = useState<QuestionFields>(fromUrl);
  const [f, setF] = useState<QuestionFields>(fromUrl);
  const [errors, setErrors] = useState<Errors>({});
  const [problem, setProblem] = useState("");
  const key = useRef(newKey());
  const sending = useRef(false);
  const subjectRef = useRef<HTMLInputElement>(null);
  const contextKey = `${search.subject ?? ""}|${search.context_type ?? ""}|${JSON.stringify(search.context_ref ?? "")}`;
  useEffect(() => {
    const v = fromUrl();
    setStart(v);
    setF(v);
    // Only when the URL's prefill changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contextKey]);
  useEffect(() => {
    if (!autoFocus && !search.new_request) return;
    // After the route has settled its own focus and scroll.
    const id = window.setTimeout(() => subjectRef.current?.focus(), 250);
    return () => window.clearTimeout(id);
  }, [autoFocus, search.new_request]);
  const guard = useLeaveGuard(JSON.stringify(f) !== JSON.stringify(start), guardKeys);
  const held =
    view.selected &&
    demo.db.locations.some((l) => l.name === view.selected && (l.hold || !l.owner));
  const set = (k: keyof QuestionFields) => (e: { target: { value: string } }) => {
    const value = e.target.value;
    setF((x) => ({ ...x, [k]: value }));
    if (k in errors) setErrors((x) => ({ ...x, [k]: undefined }));
  };
  const removeReference = () => {
    setF((x) => ({ ...x, contextType: "", contextRef: "", subject: "", category: "" }));
    navigate({
      to: ".",
      search: (prev) => ({
        ...prev,
        context_type: undefined,
        context_ref: undefined,
        subject: undefined,
      }),
      replace: true,
    });
  };
  if (held)
    return (
      <p className="form-status" role="status">
        {QUESTION_HELD}
      </p>
    );
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (sending.current) return;
    const missing: Errors = {
      ...(f.subject.trim() ? {} : { subject: "Enter a subject." }),
      ...(f.category ? {} : { category: "Choose a category." }),
      ...(f.message.trim() ? {} : { message: "Enter your question." }),
    };
    if (Object.keys(missing).length) {
      setErrors(missing);
      setProblem("");
      document.getElementById(`question-${Object.keys(missing)[0]}`)?.focus();
      return;
    }
    sending.current = true;
    const r = submitQuestion(f, {
      tickets: demo.tickets,
      company: demo.company,
      author: user.name,
      location: view.selected,
      key: key.current,
      now: NOW,
      date: dateLabel(NOW),
      verify: {
        canInvoices,
        allLocations: !view.selected,
        invoices: data.invoices,
        lines,
      },
    });
    sending.current = false;
    if (r.problem !== null) {
      setProblem(r.problem);
      return;
    }
    if (demo.preview) {
      toast.info("Preview only: this question was not sent.");
      setStart(emptyQuestion());
      setF(emptyQuestion());
      key.current = newKey();
      return;
    }
    if (!r.existing) {
      demo.setTickets([r.value, ...demo.tickets]);
      demo.notify(
        "staff",
        demo.company,
        `New question ${r.value.id}: ${r.value.subject}`,
        r.value.id,
      );
      demo.log("client", "ticket.create", r.value.id, {
        kind: "Question",
        category: r.value.category ?? "General",
      });
      toast.success(QUESTION_SENT);
    }
    guard.release();
    navigate({ to: "/portal/requests", search: { ticket: r.value.id } });
  };
  const described = (k: keyof Errors) => (errors[k] ? `question-${k}-error` : undefined);
  return (
    <form className="question-form" noValidate onSubmit={submit}>
      {prefill && f.contextType && (
        <div className="question-context" role="note">
          <FileText size={18} />
          <div>
            <strong>{prefill.title}</strong>
            <small>{prefill.details}</small>
          </div>
          <button type="button" className="table-text-button" onClick={removeReference}>
            <X size={14} />
            Remove Reference
          </button>
        </div>
      )}
      <input type="hidden" name="context_type" value={f.contextType} />
      <input type="hidden" name="context_ref" value={f.contextRef} />
      <Field id="question-subject" label="Subject" required error={errors.subject}>
        <input
          ref={subjectRef}
          id="question-subject"
          name="subject"
          required
          placeholder="Brief summary of your question"
          value={f.subject}
          onChange={set("subject")}
          aria-invalid={Boolean(errors.subject)}
          aria-describedby={described("subject")}
        />
      </Field>
      <Field id="question-category" label="Category" required error={errors.category}>
        <select
          id="question-category"
          name="category"
          required
          value={f.category}
          onChange={set("category")}
          aria-invalid={Boolean(errors.category)}
          aria-describedby={described("category")}
        >
          <option value="">Select a category...</option>
          {QUESTION_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </Field>
      <Field id="question-message" label="Message" required error={errors.message}>
        <textarea
          id="question-message"
          name="message"
          required
          rows={6}
          placeholder="Describe your question or issue in detail..."
          value={f.message}
          onChange={set("message")}
          aria-invalid={Boolean(errors.message)}
          aria-describedby={described("message")}
        />
      </Field>
      {problem && (
        <p className="form-error" role="alert">
          <TriangleAlert size={15} />
          {problem}
        </p>
      )}
      <div className="question-actions">
        {onCancel && (
          <Button type="button" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button primary type="submit">
          <Send size={14} />
          Submit Question
        </Button>
      </div>
      {guard.dialog}
    </form>
  );
}

/** Ask a question: the inline "Submit a Question" form and the user's own questions. */
export function Questions() {
  const demo = useDemo();
  const view = useLocationView();
  const user = demo.client ?? accounts[0]!;
  const client = demo.db.clients.find((c) => c.name === demo.company);
  const canInvoices = (!client || client.features.includes("invoices")) && can(user, "invoices");
  const held =
    view.selected &&
    demo.db.locations.some((l) => l.name === view.selected && (l.hold || !l.owner));
  const mine = demo.tickets.filter(
    (t) =>
      t.kind === "Question" &&
      t.author === user.name &&
      (t.client ?? demo.company) === demo.company &&
      (!t.location || view.names === null || view.names.includes(t.location)),
  );
  return (
    <>
      <PageHeading title="Ask a question" subtitle="Get answers from your YES team.">
        {!held && (
          <Button onClick={() => document.getElementById("question-subject")?.focus()}>
            <Plus size={16} />
            Ask a question
          </Button>
        )}
      </PageHeading>
      <div className="questions-layout">
        <Section title="Submit a Question">
          <QuestionForm />
        </Section>
        <Section title="My Questions">
          {mine.length ? (
            <div className="question-list">
              {mine.map((t) => {
                const response = latestResponse(t);
                return (
                  <article className="question-card" key={t.id}>
                    <div>
                      <h3>
                        {demo.preview ? (
                          t.subject
                        ) : (
                          <Link to="/portal/requests" search={{ ticket: t.id }}>
                            {t.subject}
                          </Link>
                        )}
                      </h3>
                      <span className="question-badges">
                        {t.context?.invoice && canInvoices && <Badge tone="blue">Invoice</Badge>}
                        <Badge tone={t.status === "Needs your reply" ? "amber" : "neutral"}>
                          {t.status}
                        </Badge>
                      </span>
                    </div>
                    <small>
                      {t.id} · {t.category ?? "General"} · {t.date}
                    </small>
                    <p>{t.message}</p>
                    {response && (
                      <div className="question-response">
                        <strong>Response from YES</strong>
                        <p>{response}</p>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          ) : (
            <Empty text="You have not asked any questions yet." />
          )}
        </Section>
      </div>
    </>
  );
}
