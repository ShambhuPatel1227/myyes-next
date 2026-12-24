"use client";

import { useCallback, useSyncExternalStore } from "react";

/** One key per person, so people sharing a browser each get their own tour. */
export const tourKey = (userId: number) => `product_tour_completed_${userId}`;

const listeners = new Set<() => void>();
/** Stands in until the next refresh when the browser refuses localStorage. */
const closed = new Set<string>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Fires when another tab saves the status.
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function isDone(key: string) {
  if (closed.has(key)) return true;
  try {
    return window.localStorage.getItem(key) !== null;
  } catch {
    return false;
  }
}

/**
 * Whether this person has finished or skipped the product tour in this browser, and a way to save
 * that they have. Until the status can be read the answer is yes, so the tour never opens too soon.
 */
export function useTourStatus(userId: number | undefined) {
  const key = userId === undefined ? null : tourKey(userId);
  const done = useSyncExternalStore(
    subscribe,
    () => key === null || isDone(key),
    () => true,
  );
  const finish = useCallback(() => {
    if (key === null) return;
    try {
      window.localStorage.setItem(key, "true");
    } catch {
      closed.add(key);
    }
    listeners.forEach((listener) => listener());
  }, [key]);
  return { done, finish };
}
