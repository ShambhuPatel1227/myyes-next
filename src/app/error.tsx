"use client";

import { useEffect } from "react";
import { MessagePage } from "./message-page";

export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <MessagePage
      title="This page didn't load"
      text="Something went wrong on our end. You can try again or head back home."
    >
      <button className="action action-primary" onClick={reset}>
        Try again
      </button>
      {/* A full reload, so the app starts clean. */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a className="action" href="/">
        Go home
      </a>
    </MessagePage>
  );
}
