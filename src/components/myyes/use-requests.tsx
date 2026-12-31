"use client";

import { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ApiError } from "@/api/platform";
import { requestOptions, requestsKey } from "@/api/requests";
import { sessionUser } from "@/domain/myyes";
import { requestAccess, type RequestDetail } from "@/domain/request-contract";
import { useNavigate } from "@/lib/navigation";
import { useDemo } from "./context";
import { Empty } from "./primitives";
import { useOrderSites } from "./use-orders";

/** The signed-in person and what they may do with requests. */
export function useRequestUser() {
  const demo = useDemo();
  const user = sessionUser(demo.client);
  const previewing = demo.preview || demo.operational;
  return { user, email: user.email, previewing, access: requestAccess(user, previewing) };
}

export const RequestPreviewNotice = () => (
  <Empty
    text="Requests are only shown to the client's own users, not in a staff preview."
    hint=""
  />
);

const newKey = () => `req_${crypto.randomUUID()}`;

/**
 * Sends a new request once, then opens it. The key stays the same until the platform answers, so a
 * double click or a retry after a lost answer never saves a second request.
 */
export function useSendRequest<Body>(
  send: (body: Body, key: string) => Promise<RequestDetail>,
  release: () => void,
) {
  const { email } = useRequestUser();
  const { keep } = useOrderSites();
  const cache = useQueryClient();
  const navigate = useNavigate();
  const key = useRef(newKey());
  // Set at once, unlike isPending, so the second click of a double click is ignored.
  const busy = useRef(false);
  const [problem, setProblem] = useState("");
  const sending = useMutation({
    mutationFn: (body: Body) => send(body, key.current),
    onSuccess: (request) => {
      cache.setQueryData(requestOptions(email, request.key).queryKey, request);
      void cache.invalidateQueries({ queryKey: requestsKey(email) });
      toast.success(`${request.key} was sent to YES.`);
      release();
      navigate({ to: "/portal/requests", search: { ticket: request.key, ...keep } });
    },
    onError: (error) => {
      busy.current = false;
      if (error instanceof ApiError && error.status === 409) {
        // The first try was saved although its answer never arrived, and the form changed since.
        setProblem(
          "An earlier version of this request was already saved. Check Requests & Questions before you send it again.",
        );
        key.current = newKey();
        void cache.invalidateQueries({ queryKey: requestsKey(email) });
      } else setProblem(error.message);
    },
  });
  return {
    problem,
    setProblem,
    pending: sending.isPending,
    submit: (body: Body) => {
      if (busy.current) return;
      busy.current = true;
      setProblem("");
      sending.mutate(body);
    },
  };
}
