"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ordersKey, setKeepFilled } from "@/api/orders";
import type { OrderDetail } from "@/domain/client-orders";
import { SHIFT_CHOICES, type OrderChanges } from "@/domain/order-changes";
import { useOrderUser } from "./use-orders";

/** The client's standing instruction to replace anyone who leaves. */
export function KeepFilled({ o, changes }: { o: OrderDetail; changes: OrderChanges }) {
  const { email } = useOrderUser();
  const cache = useQueryClient();
  const { isOn, shift } = changes.keepFilled;
  const [chosen, setChosen] = useState("");
  const save = useMutation({
    mutationFn: (on: boolean) => setKeepFilled(o.key, on, shift ? undefined : chosen || undefined),
    onSuccess: (_next, on) =>
      toast.success(
        on ? `${o.key} will be kept filled` : `${o.key} is no longer kept filled automatically`,
      ),
    onSettled: () => cache.invalidateQueries({ queryKey: ordersKey(email) }),
  });
  // A job entered in Avionté does not say its shift, and a replacement needs one.
  const needsShift = !isOn && !shift && !chosen;
  const off = !changes.canChange || save.isPending || needsShift;
  return (
    <section className="panel tracker-card keep-filled" aria-label="Keep this order filled">
      <label className={`switch-row ${off ? "is-disabled" : ""}`}>
        Keep this order filled
        <input
          type="checkbox"
          role="switch"
          checked={save.isPending ? save.variables : isOn}
          disabled={off}
          aria-describedby="keep-filled-help"
          onChange={(e) => save.mutate(e.target.checked)}
        />
      </label>
      <p id="keep-filled-help">
        When an associate&apos;s assignment ends, YES automatically gets a replacement request.
        People you hired, or released without a replacement, are not replaced.
      </p>
      {changes.canChange && !isOn && !shift && (
        <label className="keep-filled-shift">
          Shift for replacements
          <select value={chosen} onChange={(e) => setChosen(e.target.value)}>
            <option value="">Choose a shift first</option>
            {SHIFT_CHOICES.map((s) => (
              <option key={s} value={s}>
                {s} shift
              </option>
            ))}
          </select>
        </label>
      )}
      {save.error && (
        <p className="form-error" role="alert">
          {save.error.message}
        </p>
      )}
    </section>
  );
}
