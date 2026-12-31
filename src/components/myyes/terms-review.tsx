"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Star } from "lucide-react";
import { toast } from "sonner";
import { headcountKey, setFavorite } from "@/api/headcount";
import { reviewsOptions, saveReview, termsKey } from "@/api/terms";
import {
  ENDING_TYPES,
  REHIRE,
  tenure,
  type Ending,
  type EndingReview,
  type Rehire,
} from "@/domain/client-terms";
import { dateLabel } from "@/domain/myyes";
import { Button, Modal } from "./primitives";
import { Loaded, stamp } from "./use-orders";

/** One ending with everything the row leaves out, and the client's reviews of the associate. */
export function EndingDialog({
  ending,
  email,
  access,
  onClose,
}: {
  ending: Ending;
  email: string;
  access: { review: boolean; favorite: boolean };
  onClose: () => void;
}) {
  const reviews = useQuery(reviewsOptions(email, ending.id));
  const facts = [
    ["Position", ending.position],
    ["Location", ending.location],
    ["Bold ID", ending.id],
    ["TimeRack ID", ending.timerackId],
    ["Start date", ending.startDate && dateLabel(ending.startDate)],
    ["End date", dateLabel(ending.endDate)],
    ["Tenure", tenure(ending.tenureDays)],
    ["Type", ENDING_TYPES[ending.category][0]],
    ["Reason", ending.reason],
    [
      "Rehire answer on release",
      ending.eligibleForRehire === null
        ? null
        : ending.eligibleForRehire
          ? "Eligible for rehire"
          : "Not eligible for rehire",
    ],
  ] as const;
  return (
    <Modal open onClose={onClose} title={ending.name}>
      <div className="info-grid">
        {facts.map(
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
      {ending.others.length > 0 && (
        <section aria-label="Other endings in this period">
          <h3 className="ending-heading">Other endings in this period</h3>
          <ul className="ending-others">
            {ending.others.map((o, i) => (
              <li key={i}>
                {dateLabel(o.endDate)}: {o.reason} ({ENDING_TYPES[o.category][0]})
              </li>
            ))}
          </ul>
        </section>
      )}
      {/* The form waits for the reviews, so it never replaces one the person has not seen. */}
      <Loaded query={reviews}>
        {(list) => (
          <>
            {access.review && (
              <ReviewForm
                ending={ending}
                email={email}
                mine={list.find((r) => r.isMine)}
                mayFavorite={access.favorite}
                onClose={onClose}
              />
            )}
            <section aria-label="Reviews">
              <h3 className="ending-heading">Reviews ({list.length})</h3>
              {list.length === 0 && (
                <p className="muted">No one has reviewed this associate yet.</p>
              )}
              {list.map((r, i) => (
                <Review key={i} review={r} />
              ))}
            </section>
          </>
        )}
      </Loaded>
    </Modal>
  );
}

const Review = ({ review: r }: { review: EndingReview }) => (
  <div className="note">
    <strong>
      {r.isMine ? "You" : r.by} · {stamp(r.at)}
    </strong>
    <p>
      <span className="ending-stars" role="img" aria-label={`${r.rating} of 5 stars`}>
        {"★".repeat(r.rating)}
        {"☆".repeat(5 - r.rating)}
      </span>
      {r.wouldRehire && ` Would rehire: ${REHIRE[r.wouldRehire]}`}
    </p>
    {r.comment && <p style={{ whiteSpace: "pre-line" }}>{r.comment}</p>}
    <small className="muted">
      {r.position} · ended {dateLabel(r.endDate)} · {r.endReason}
    </small>
  </div>
);

function ReviewForm({
  ending,
  email,
  mine,
  mayFavorite,
  onClose,
}: {
  ending: Ending;
  email: string;
  mine: EndingReview | undefined;
  mayFavorite: boolean;
  onClose: () => void;
}) {
  const cache = useQueryClient();
  const [rating, setRating] = useState(mine?.rating ?? 0);
  const [rehire, setRehire] = useState<Rehire | null>(mine?.wouldRehire ?? null);
  const [comment, setComment] = useState(mine?.comment ?? "");
  const [asked, setAsked] = useState(false);
  const favorite = () =>
    setFavorite(ending.id, true).then(
      () => {
        toast.success(`${ending.name} is in your favorites`);
        void cache.invalidateQueries({ queryKey: headcountKey(email) });
        void cache.invalidateQueries({ queryKey: [...termsKey(email), "list"] });
      },
      (error: Error) => toast.error(error.message),
    );
  const save = useMutation({
    mutationFn: () =>
      saveReview(ending.id, { rating, wouldRehire: rehire, comment: comment.trim() }),
    onSuccess: (reviews) => {
      cache.setQueryData(reviewsOptions(email, ending.id).queryKey, reviews);
      void cache.invalidateQueries({ queryKey: [...termsKey(email), "list"] });
      onClose();
      if (rehire === "yes" && mayFavorite && !ending.isFavorite)
        toast.success("Review saved", {
          description: `Add ${ending.name} to your favorites?`,
          duration: 15_000,
          action: { label: "Add", onClick: () => void favorite() },
        });
      else toast.success("Review saved");
    },
  });
  return (
    <form
      className="rating-form associate-rating"
      onSubmit={(e) => {
        e.preventDefault();
        setAsked(true);
        if (rating && !save.isPending) save.mutate();
      }}
    >
      <h3 className="ending-heading">{mine ? "Change your review" : "Review this associate"}</h3>
      <div className="rating-category" role="group" aria-label="Overall rating">
        <strong>Overall rating</strong>
        <div>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              aria-label={`${n} of 5 stars`}
              aria-pressed={rating === n}
              className={rating >= n ? "star-filled" : ""}
              onClick={() => setRating(n)}
            >
              <Star size={22} fill={rating >= n ? "currentColor" : "none"} />
            </button>
          ))}
        </div>
      </div>
      <div className="rating-category" role="group" aria-label="Would you rehire this person?">
        <strong>Would you rehire this person?</strong>
        <div className="ending-rehire">
          {(Object.keys(REHIRE) as Rehire[]).map((answer) => (
            <button
              key={answer}
              type="button"
              className="action"
              aria-pressed={rehire === answer}
              onClick={() => setRehire(rehire === answer ? null : answer)}
            >
              {REHIRE[answer]}
            </button>
          ))}
        </div>
      </div>
      <label>
        Comment (optional)
        <textarea
          maxLength={2000}
          placeholder="Share your experience with this associate"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
        />
      </label>
      {(save.error || (asked && !rating)) && (
        <p className="form-error" role="alert">
          {save.error?.message ?? "Choose a rating from 1 to 5 stars."}
        </p>
      )}
      <div className="form-actions">
        <Button onClick={onClose}>Cancel</Button>
        <Button primary type="submit" disabled={save.isPending}>
          {save.isPending ? "Saving…" : "Save review"}
        </Button>
      </div>
    </form>
  );
}
