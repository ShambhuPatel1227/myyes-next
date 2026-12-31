"use client";

import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Heart, Plus, Star, UserRoundMinus } from "lucide-react";
import { toast } from "sonner";
import { addNote, associateOptions, headcountKey, saveRating, setFavorite } from "@/api/headcount";
import { ApiError } from "@/api/platform";
import {
  associateId,
  fullName,
  hourly,
  RELIABILITY,
  type AssociateDetail,
  type AssociateNote,
  type AssociateRating,
  type Placement,
} from "@/domain/client-headcount";
import { dateLabel } from "@/domain/myyes";
import { clientStatus, subtypeLabel, TYPE_LABEL } from "@/domain/request-contract";
import { Link, useNavigate, useSearch } from "@/lib/navigation";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { useDemo } from "./context";
import { Badge, Button, Empty } from "./primitives";
import { RosterFreshness, useRosterUser } from "./use-headcount";
import { initials, Loaded, stamp, useOrderSites } from "./use-orders";

/** One associate, opened by `?associate=` so that a link can point at them. */
export function AssociateSheet() {
  const { email } = useRosterUser();
  const { dark } = useDemo();
  const { associate } = useSearch();
  const navigate = useNavigate();
  const id = associateId(associate);
  const person = useQuery({ ...associateOptions(email, id ?? 0), enabled: id !== null });
  // The platform answers the same for someone who is missing and someone at another site.
  const missing = id === null || (person.error instanceof ApiError && person.error.status === 404);
  const name = person.data && !missing ? fullName(person.data) : "Associate";
  const first = person.data?.placements[0];
  return (
    <Sheet
      open={Boolean(associate)}
      onOpenChange={(open) =>
        !open && navigate({ to: ".", search: (prev) => ({ ...prev, associate: undefined }) })
      }
    >
      <SheetContent className={`associate-sheet myyes ${dark ? "dark" : ""}`}>
        <SheetTitle>{name}</SheetTitle>
        <SheetDescription>
          {(!missing && [first?.position, first?.location].filter(Boolean).join(" — ")) ||
            "Associate details"}
        </SheetDescription>
        {missing ? (
          <Empty text="This associate is not in the headcount you can see." />
        ) : (
          <Loaded query={person}>{(a) => <Details key={a.id} a={a} email={email} />}</Loaded>
        )}
      </SheetContent>
    </Sheet>
  );
}

/** The newest details in the cache after a change, and the list read again. */
function useChanged(a: AssociateDetail, email: string) {
  const cache = useQueryClient();
  return (change: Partial<AssociateDetail>) => {
    cache.setQueryData(associateOptions(email, a.id).queryKey, (old) =>
      old ? { ...old, ...change } : old,
    );
    void cache.invalidateQueries({ queryKey: [...headcountKey(email), "list"] });
  };
}

function Details({ a, email }: { a: AssociateDetail; email: string }) {
  const { access } = useRosterUser();
  const { keep } = useOrderSites();
  const changed = useChanged(a, email);
  const active = a.placements.filter((p) => p.isActive);
  const past = a.placements.filter((p) => !p.isActive);
  const favorite = useMutation({
    mutationFn: () => setFavorite(a.id, !a.isFavorite),
    onSuccess: changed,
    onError: (error) => toast.error(error.message),
  });
  return (
    <>
      <div className="associate-profile">
        <span className="avatar large-avatar" aria-hidden="true">
          {initials(fullName(a))}
        </span>
        <Badge tone={a.isActive ? "green" : "neutral"}>
          {a.isActive ? "Active" : "Not on assignment"}
        </Badge>
      </div>
      <Facts
        of={[
          ["Bold ID", a.id],
          ["TimeRack ID", a.timerackId],
          ["VMS ID", a.vmsId],
          ["Billed hours", a.hours],
        ]}
      />
      {active.map((p) => (
        <section key={p.placementId} aria-label={`Assignment: ${p.position}`}>
          <h3>{active.length > 1 ? p.position : "Current assignment"}</h3>
          <Facts
            of={[
              ["Position", p.position],
              ["Department", p.department],
              ["Shift", p.shift],
              ["Location", p.location],
              ["Start date", p.startDate && dateLabel(p.startDate)],
              ...(active.length > 1 ? [["Hours here", p.hours] as const] : []),
              ...(a.columns.pay
                ? ([
                    ["Pay / hr", hourly(p.payRate)],
                    ["Bill / hr", hourly(p.billRate)],
                  ] as const)
                : []),
              [
                "Order",
                p.orderKey && (
                  <Link to="/portal/orders/$id" params={{ id: p.orderKey }} search={keep}>
                    {p.orderKey}
                  </Link>
                ),
              ],
            ]}
          />
        </section>
      ))}
      {access.favorite && (
        <Button disabled={favorite.isPending} onClick={() => favorite.mutate()}>
          <Heart size={16} fill={a.isFavorite ? "currentColor" : "none"} />
          {a.isFavorite ? "Favorited" : "Add to Favorites"}
        </Button>
      )}
      <Hours a={a} />
      <details className="profile-details" open={!a.isActive}>
        <summary>Assignment History ({a.placements.length})</summary>
        {[...active, ...past].map((p) => (
          <PastPlacement key={p.placementId} p={p} />
        ))}
      </details>
      {a.rating && <Rating a={a} rating={a.rating} changed={changed} />}
      <Notes a={a} changed={changed} />
      {(access.request || a.requests.length > 0) && (
        <>
          <h3>Requests</h3>
          {a.requests.length > 0 && (
            <ul className="associate-requests">
              {a.requests.map((r) => {
                const [label, tone] = clientStatus(r);
                return (
                  <li key={r.key}>
                    <Link to="/portal/requests" search={{ ticket: r.key, ...keep }}>
                      {r.key} · {r.type === "associate" ? subtypeLabel(r) : TYPE_LABEL[r.type]}
                    </Link>
                    <Badge tone={tone}>{label}</Badge>
                  </li>
                );
              })}
            </ul>
          )}
          {access.request && (
            <div className="associate-actions">
              <Link
                className="action"
                to="/portal/requests/new"
                search={{ type: "associate", associate: String(a.id), ...keep }}
              >
                <Plus size={15} />
                New Request
              </Link>
              {a.isActive && (
                <Link
                  className="action"
                  to="/portal/headcount/release"
                  search={{ associate: String(a.id), ...keep }}
                >
                  <UserRoundMinus size={15} />
                  Release &amp; replace
                </Link>
              )}
            </div>
          )}
        </>
      )}
      <div className="associate-updated">
        <RosterFreshness at={a.lastUpdated} failed={a.updateFailed} />
      </div>
    </>
  );
}

/** Labels and values. One without a value is left out. */
const Facts = ({ of }: { of: readonly (readonly [string, ReactNode])[] }) => (
  <div className="info-grid">
    {of.map(
      ([label, value]) =>
        value !== null &&
        value !== "" && (
          <div key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ),
    )}
  </div>
);

const PastPlacement = ({ p }: { p: Placement }) => (
  <div className="placement">
    <p>
      <strong>{p.position}</strong> {p.isActive && <Badge tone="green">Active assignment</Badge>}
      <small>
        {[
          p.location,
          `${p.startDate ? dateLabel(p.startDate) : "Start not recorded"} → ${
            p.isActive ? "Current" : p.endDate ? dateLabel(p.endDate) : "Ended"
          }`,
          `${p.hours} hours`,
          p.endReason,
        ]
          .filter(Boolean)
          .join(" · ")}
      </small>
    </p>
  </div>
);

function Hours({ a }: { a: AssociateDetail }) {
  if (!a.isActive) return null;
  const level = a.reliability && RELIABILITY[a.reliability.level];
  return (
    <section aria-label="Weekly hours">
      <h3>Weekly hours {level && <Badge tone={level[1]}>Reliability: {level[0]}</Badge>}</h3>
      {a.weeks.length ? (
        <dl className="week-hours">
          {a.weeks.map((w) => (
            <div key={w.weekStart}>
              <dt>Week of {dateLabel(w.weekStart)}</dt>
              <dd>{w.hours} h</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="muted">No billed hours in the last weeks.</p>
      )}
      {a.reliability && (
        <p className="roster-note">
          Hours billed in {a.reliability.weeksWorked} of the last 4 weeks.
        </p>
      )}
    </section>
  );
}

function Rating({
  a,
  rating,
  changed,
}: {
  a: AssociateDetail;
  rating: AssociateRating;
  changed: (change: Partial<AssociateDetail>) => void;
}) {
  const [open, setOpen] = useState(false);
  const [given, setGiven] = useState<Record<number, number>>({});
  const [feedback, setFeedback] = useState("");
  const mine = (id: number, saved: number | null) => given[id] ?? saved ?? 0;
  const save = useMutation({
    mutationFn: () =>
      saveRating(a.id, {
        ratings: rating.categories.flatMap((c) => {
          const stars = mine(c.id, c.mine);
          return stars ? [{ categoryId: c.id, rating: stars }] : [];
        }),
        ...(feedback.trim() ? { feedback: feedback.trim() } : {}),
      }),
    onSuccess: (next) => {
      changed({ rating: next });
      setOpen(false);
      setGiven({});
      setFeedback("");
      toast.success("Rating saved");
    },
  });
  const complete = rating.categories.every((c) => mine(c.id, c.mine) > 0);
  return (
    <section aria-label="Client Rating">
      <h3>Client Rating</h3>
      <div className="rating-placeholder">
        <Star size={20} fill={rating.score === null ? "none" : "currentColor"} />
        <div>
          <strong>
            {rating.score === null
              ? "No rating yet"
              : `${rating.score.toFixed(1)} of 5${rating.tier ? ` · ${rating.tier}` : ""}`}
          </strong>
          {rating.raters > 0 && (
            <small>
              From {rating.raters} {rating.raters === 1 ? "person" : "people"} at your company
            </small>
          )}
          {a.canRate && !open && (
            <button type="button" className="text-link" onClick={() => setOpen(true)}>
              {rating.categories.some((c) => c.mine) ? "Change your rating" : "Rate this associate"}
            </button>
          )}
        </div>
      </div>
      {open ? (
        <form
          className="rating-form associate-rating"
          onSubmit={(e) => {
            e.preventDefault();
            if (complete && !save.isPending) save.mutate();
          }}
        >
          {rating.categories.map((c) => (
            <div className="rating-category" key={c.id} role="group" aria-label={c.name}>
              <span>
                <strong>{c.name}</strong>
                <small>{c.description}</small>
              </span>
              <div>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-label={`${c.name}: ${n} of 5`}
                    aria-pressed={mine(c.id, c.mine) === n}
                    className={mine(c.id, c.mine) >= n ? "star-filled" : ""}
                    onClick={() => setGiven((x) => ({ ...x, [c.id]: n }))}
                  >
                    <Star size={18} fill={mine(c.id, c.mine) >= n ? "currentColor" : "none"} />
                  </button>
                ))}
              </div>
            </div>
          ))}
          <label>
            Feedback (optional)
            <textarea
              maxLength={2000}
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
            />
          </label>
          {save.error && (
            <p className="form-error" role="alert">
              {save.error.message}
            </p>
          )}
          <div className="form-actions">
            <Button onClick={() => setOpen(false)}>Cancel</Button>
            <Button primary type="submit" disabled={!complete || save.isPending}>
              {save.isPending ? "Saving…" : "Save rating"}
            </Button>
          </div>
        </form>
      ) : (
        rating.score !== null && (
          <dl className="week-hours">
            {rating.categories.map((c) => (
              <div key={c.id}>
                <dt>{c.name}</dt>
                <dd>{c.average ?? "—"}</dd>
              </div>
            ))}
          </dl>
        )
      )}
      {rating.feedback.map((f) => (
        <Said key={f.id} note={f} />
      ))}
    </section>
  );
}

const Said = ({ note }: { note: AssociateNote }) => (
  <div className="note">
    <strong>
      {note.by} · {stamp(note.at)}
    </strong>
    <p style={{ whiteSpace: "pre-line" }}>{note.body}</p>
  </div>
);

function Notes({
  a,
  changed,
}: {
  a: AssociateDetail;
  changed: (change: Partial<AssociateDetail>) => void;
}) {
  const { access } = useRosterUser();
  const [note, setNote] = useState("");
  const save = useMutation({
    mutationFn: () => addNote(a.id, note.trim()),
    onSuccess: (notes) => {
      changed({ notes });
      setNote("");
      toast.success("Note saved");
    },
  });
  return (
    <section aria-label="Notes">
      <h3>Notes</h3>
      {a.notes.map((n) => (
        <Said key={n.id} note={n} />
      ))}
      {a.canAddNote && access.note ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (note.trim() && !save.isPending) save.mutate();
          }}
        >
          <textarea
            aria-label="New note"
            placeholder="Add an associate note"
            maxLength={2000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          {save.error && (
            <p className="form-error" role="alert">
              {save.error.message}
            </p>
          )}
          <Button type="submit" disabled={!note.trim() || save.isPending}>
            {save.isPending ? "Saving…" : "Save Note"}
          </Button>
        </form>
      ) : (
        a.notes.length === 0 && <p className="muted">No notes yet.</p>
      )}
    </section>
  );
}
