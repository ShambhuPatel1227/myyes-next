"use client";

import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus, Send, TriangleAlert } from "lucide-react";
import { askQuestion, requestListOptions } from "@/api/requests";
import { QUESTION_CATEGORIES } from "@/domain/questions";
import { clientStatus } from "@/domain/request-contract";
import { Link, useSearch } from "@/lib/navigation";
import type { Search } from "@/lib/search";
import { Field } from "./order-form";
import { Badge, Button, Empty, PageHeading, Section } from "./primitives";
import { useLeaveGuard } from "./use-leave-guard";
import { Loaded, stamp, useOrderSites } from "./use-orders";
import { RequestPreviewNotice, useRequestUser, useSendRequest } from "./use-requests";
import { Picker } from "./controls";

type Fields = { subject: string; category: string; message: string };

const invoiceNumberOf = ({ context_type, context_ref }: Search) => {
  const invoice =
    context_type?.startsWith("invoice") && context_ref && typeof context_ref === "object"
      ? (context_ref as { invoice_number?: unknown }).invoice_number
      : undefined;
  return typeof invoice === "string" ? invoice : "";
};

/** What a link from another page fills in. "Ask about this invoice" names the invoice. */
function prefilled(search: Search): Fields {
  const invoice = invoiceNumberOf(search);
  const about = search.subject ?? (invoice ? `Question about invoice ${invoice}` : "");
  return {
    subject: about.slice(0, 200),
    category: about.toLowerCase().includes("invoice") ? "Billing" : "",
    message: "",
  };
}

/** The "Submit a Question" form. On success it opens the new question. */
export function QuestionForm({
  onCancel,
  guardKeys = [],
  autoFocus = false,
}: {
  onCancel?: () => void;
  guardKeys?: string[];
  autoFocus?: boolean;
}) {
  const search = useSearch();
  const { access } = useRequestUser();
  const { sites, selected } = useOrderSites();
  const invoiceNumber = invoiceNumberOf(search);
  const [start] = useState(() => prefilled(search));
  const [f, setF] = useState(start);
  const [picked, setPicked] = useState<string | null>(null);
  const [errors, setErrors] = useState<Partial<Fields>>({});
  const subjectRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!autoFocus && !search.new_request) return;
    // After the route has settled its own focus and scroll.
    const id = window.setTimeout(() => subjectRef.current?.focus(), 250);
    return () => window.clearTimeout(id);
  }, [autoFocus, search.new_request]);
  const guard = useLeaveGuard(JSON.stringify(f) !== JSON.stringify(start), guardKeys);
  const sending = useSendRequest(askQuestion, guard.release);
  if (!access.question)
    return (
      <Empty
        text="Your access does not include asking questions. Ask your administrator."
        hint=""
      />
    );
  const site = picked ?? String((selected ?? (sites.length === 1 ? sites[0] : null))?.id ?? "");
  const set = (k: keyof Fields) => (e: { target: { value: string } }) => {
    const { value } = e.target;
    setF((x) => ({ ...x, [k]: value }));
    if (errors[k]) setErrors(({ [k]: _, ...rest }) => rest);
  };
  const submit = () => {
    const missing: Partial<Fields> = {
      ...(f.subject.trim() ? {} : { subject: "Enter a subject." }),
      ...(f.category ? {} : { category: "Choose a category." }),
      ...(f.message.trim() ? {} : { message: "Enter your question." }),
    };
    setErrors(missing);
    const first = Object.keys(missing)[0];
    if (first) {
      sending.setProblem("");
      document.getElementById(`question-${first}`)?.focus();
      return;
    }
    sending.submit({
      subject: f.subject.trim(),
      category: f.category,
      message: f.message.trim(),
      siteId: Number(site) || undefined,
      invoiceNumber: invoiceNumber || undefined,
    });
  };
  const control = (k: keyof Fields) => ({
    id: `question-${k}`,
    name: k,
    required: true,
    value: f[k],
    onChange: set(k),
    "aria-invalid": Boolean(errors[k]),
    "aria-describedby": errors[k] ? `question-${k}-error` : undefined,
  });
  return (
    <form
      className="question-form"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      {invoiceNumber && <p className="muted">This question will carry invoice {invoiceNumber}.</p>}
      <Field id="question-subject" label="Subject" required error={errors.subject}>
        <input
          ref={subjectRef}
          maxLength={200}
          placeholder="Brief summary of your question"
          {...control("subject")}
        />
      </Field>
      <Field id="question-category" label="Category" required error={errors.category}>
        <select {...control("category")}>
          <option value="">Select a category...</option>
          {QUESTION_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </Field>
      {sites.length > 1 && (
        <Field id="question-site" label="Location">
          <Picker
            id="question-site"
            value={String(site)}
            onChange={setPicked}
            options={[
              { value: "", label: "Not about one location" },
              ...sites.map((s) => ({ value: String(s.id), label: s.name })),
            ]}
          />
        </Field>
      )}
      <Field id="question-message" label="Message" required error={errors.message}>
        <textarea
          rows={6}
          maxLength={2000}
          placeholder="Describe your question or issue in detail..."
          {...control("message")}
        />
      </Field>
      {sending.problem && (
        <p className="form-error" role="alert">
          <TriangleAlert size={15} />
          {sending.problem}
        </p>
      )}
      <div className="question-actions">
        {onCancel && (
          <Button type="button" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button primary type="submit" busy={sending.pending}>
          <Send size={14} />
          {sending.pending ? "Sending…" : "Submit Question"}
        </Button>
      </div>
      {guard.dialog}
    </form>
  );
}

/** Ask a question: the form and this person's latest questions. */
export function Questions() {
  const { email, previewing, access } = useRequestUser();
  const { selected } = useOrderSites();
  const mine = useQuery({
    ...requestListOptions(email, { type: "question", siteId: selected?.id }),
    enabled: !previewing,
  });
  return (
    <>
      <PageHeading title="Ask a question" subtitle="Get answers from your YES team.">
        {access.question && (
          <Button onClick={() => document.getElementById("question-subject")?.focus()}>
            <Plus size={16} />
            Ask a question
          </Button>
        )}
      </PageHeading>
      {previewing ? (
        <RequestPreviewNotice />
      ) : (
        <div className="questions-layout">
          <Section title="Submit a Question">
            <QuestionForm />
          </Section>
          <Section title="My Questions">
            <Loaded query={mine}>
              {({ items, total }) =>
                items.length ? (
                  <div className="question-list">
                    {items.map((q) => {
                      const [label, tone] = clientStatus(q);
                      return (
                        <article className="question-card" key={q.key}>
                          <div>
                            <h3>
                              <Link
                                to="/portal/requests"
                                search={{ ticket: q.key, tab: "conversation" }}
                              >
                                {q.subject}
                              </Link>
                            </h3>
                            <span className="question-badges">
                              <Badge tone={tone}>{label}</Badge>
                            </span>
                          </div>
                          <small>
                            {[q.key, q.category ?? "General", q.order?.key, stamp(q.sentAt)]
                              .filter(Boolean)
                              .join(" · ")}
                          </small>
                        </article>
                      );
                    })}
                    {total > items.length && (
                      <Link to="/portal/requests" className="text-link">
                        View all {total} questions
                      </Link>
                    )}
                  </div>
                ) : (
                  <Empty text="You have not asked any questions yet." hint="" />
                )
              }
            </Loaded>
          </Section>
        </div>
      )}
    </>
  );
}
