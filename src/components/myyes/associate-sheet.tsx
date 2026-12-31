"use client";

import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Heart, Plus, UserRoundMinus } from "lucide-react";
import { toast } from "sonner";
import { addNote, associateOptions, headcountKey, setFavorite } from "@/api/headcount";
import { ApiError } from "@/api/platform";
import {
  associateId,
  fullName,
  hourly,
  RELIABILITY,
  type AssociateDetail,
  type Placement,
} from "@/domain/client-headcount";
import { dateLabel } from "@/domain/myyes";
import { clientStatus, subtypeLabel, TYPE_LABEL } from "@/domain/request-contract";
import { Link, useNavigate, useSearch } from "@/lib/navigation";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { useDemo } from "./context";
import { Badge, Button, Empty } from "./primitives";
import { RatingPanel, Said, useRefreshRatings } from "./rating-panel";
import { RosterFreshness, useRosterUser } from "./use-headcount";
import { initials, Loaded, useOrderSites } from "./use-orders";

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
          <Empty text="This associate is not in the headcount you can see." hint="" />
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
  const refresh = useRefreshRatings(email);
  const active = a.placements.filter((p) => p.isActive);
  const past = a.placements.filter((p) => !p.isActive);
  const favorite = useMutation({
    mutationFn: () => setFavorite(a.id, !a.isFavorite),
    onSuccess: (answer) => {
      changed(answer);
      refresh();
    },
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
      {a.rating && (
        <RatingPanel
          id={a.id}
          email={email}
          rating={a.rating}
          canRate={a.canRate}
          onSaved={(rating) => changed({ rating })}
        />
      )}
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
          <Button type="submit" disabled={!note.trim()} busy={save.isPending}>
            {save.isPending ? "Saving…" : "Save Note"}
          </Button>
        </form>
      ) : (
        a.notes.length === 0 && <p className="muted">No notes yet.</p>
      )}
    </section>
  );
}
