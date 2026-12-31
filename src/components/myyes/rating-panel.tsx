"use client";

import { useCallback, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Star } from "lucide-react";
import { toast } from "sonner";
import { headcountKey, saveRating } from "@/api/headcount";
import { ratingsKey } from "@/api/ratings";
import { requestsKey } from "@/api/requests";
import { termsKey } from "@/api/terms";
import type { AssociateNote, AssociateRating } from "@/domain/client-headcount";
import { SENTIMENT, tierLabel } from "@/domain/client-ratings";
import { Badge, Button } from "./primitives";
import { stamp } from "./use-orders";

/** Reads again every list that shows a score or a favorite. */
export function useRefreshRatings(email: string) {
  const cache = useQueryClient();
  return useCallback(() => {
    for (const queryKey of [
      ratingsKey(email),
      headcountKey(email),
      [...termsKey(email), "list"],
      [...requestsKey(email), "past-workers"],
    ])
      void cache.invalidateQueries({ queryKey });
  }, [cache, email]);
}

export const Said = ({ note, children }: { note: AssociateNote; children?: React.ReactNode }) => (
  <div className="note">
    <strong>
      {note.by} · {stamp(note.at)} {children}
    </strong>
    <p style={{ whiteSpace: "pre-line" }}>{note.body}</p>
  </div>
);

/** What the client thinks of an associate, with the form for the person's own stars. */
export function RatingPanel({
  id,
  email,
  rating,
  canRate,
  onSaved,
  startOpen = false,
}: {
  id: number;
  email: string;
  rating: AssociateRating;
  canRate: boolean;
  onSaved: (rating: AssociateRating) => void;
  startOpen?: boolean;
}) {
  const refresh = useRefreshRatings(email);
  const [open, setOpen] = useState(startOpen && canRate);
  const [given, setGiven] = useState<Record<number, number>>({});
  const [feedback, setFeedback] = useState("");
  const [asked, setAsked] = useState(false);
  const mine = (category: number, saved: number | null) => given[category] ?? saved ?? 0;
  const ratings = rating.categories.flatMap((c) => {
    const stars = mine(c.id, c.mine);
    return stars ? [{ categoryId: c.id, rating: stars }] : [];
  });
  const close = () => {
    setOpen(false);
    setGiven({});
    setFeedback("");
    setAsked(false);
  };
  const save = useMutation({
    mutationFn: () =>
      saveRating(id, { ratings, ...(feedback.trim() ? { feedback: feedback.trim() } : {}) }),
    onSuccess: (next) => {
      onSaved(next);
      refresh();
      close();
      toast.success("Rating saved");
    },
  });
  const problem =
    save.error?.message ?? (asked && !ratings.length ? "Choose at least one rating." : "");
  return (
    <section aria-label="Client Rating">
      <h3>Client Rating</h3>
      <div className="rating-placeholder">
        <div className="rating-description">
          <span className="rating-symbol" aria-hidden="true">
            <Star size={18} fill={rating.score === null ? "none" : "currentColor"} />
          </span>
          <div>
            <strong>
              {rating.score === null
                ? "No rating yet"
                : `${rating.score.toFixed(1)} of 5${rating.tier ? ` · ${tierLabel(rating.tier)}` : ""}`}
            </strong>
            {rating.raters > 0 && (
              <small>
                From {rating.raters} {rating.raters === 1 ? "person" : "people"} at your company
                {rating.raters === 1 && ". A second rating confirms the tier."}
              </small>
            )}
          </div>
        </div>
        {canRate && !open && (
          <Button primary small onClick={() => setOpen(true)}>
            {rating.categories.some((c) => c.mine) ? "Change your rating" : "Rate this associate"}
          </Button>
        )}
      </div>
      {open ? (
        <form
          className="rating-form associate-rating"
          onSubmit={(e) => {
            e.preventDefault();
            setAsked(true);
            if (ratings.length && !save.isPending) save.mutate();
          }}
        >
          {rating.categories.map((c) => (
            <div className="rating-category" key={c.id} role="group" aria-label={c.name}>
              <span>
                <strong>
                  {c.name} {c.weight > 1 && <Badge>{c.weight}x weight</Badge>}
                </strong>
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
          {problem && (
            <p className="form-error" role="alert">
              {problem}
            </p>
          )}
          <div className="form-actions">
            <Button onClick={close}>Cancel</Button>
            <Button primary type="submit" busy={save.isPending}>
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
        <Said key={f.id} note={f}>
          <Badge tone={SENTIMENT[f.sentiment][1]}>{SENTIMENT[f.sentiment][0]}</Badge>
        </Said>
      ))}
    </section>
  );
}
