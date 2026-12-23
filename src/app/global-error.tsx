"use client";

import "../styles.css";
import ErrorPage from "./error";
import { nunitoSans, roboto } from "./fonts";

/** Shown when the root layout itself fails, so it brings its own document. */
export default function GlobalError(props: { error: Error; reset: () => void }) {
  return (
    <html lang="en" className={`${roboto.variable} ${nunitoSans.variable}`}>
      <body>
        <title>This page didn&apos;t load</title>
        <ErrorPage {...props} />
      </body>
    </html>
  );
}
