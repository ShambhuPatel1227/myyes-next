"use client";

import { useRef } from "react";
import { useBlocker } from "@/lib/navigation";
import { Button, Modal } from "./primitives";

/** Asks before leaving a form with unsaved entries (links, back button, tab close). */
export function useLeaveGuard(dirty: boolean, keys: string[] = []) {
  // Read at navigation time, so a submit can release the guard before it moves on.
  const live = useRef(dirty);
  live.current = dirty;
  const blocker = useBlocker({
    shouldBlock: (current, next) =>
      live.current &&
      (current.pathname !== next.pathname ||
        keys.some(
          (k) =>
            (current.search as Record<string, unknown>)[k] !==
            (next.search as Record<string, unknown>)[k],
        )),
    blockUnload: () => live.current,
  });
  return {
    /** Call before navigating away after a successful submit. */
    release: () => {
      live.current = false;
    },
    dialog: (
      <Modal title="Discard your entries?" open={blocker.blocked} onClose={() => blocker.reset()}>
        <p>You have entries that have not been submitted. Leaving this page discards them.</p>
        <div className="form-actions">
          <Button onClick={() => blocker.reset()}>Keep editing</Button>
          <Button primary onClick={() => blocker.proceed()}>
            Discard and leave
          </Button>
        </div>
      </Modal>
    ),
  };
}
