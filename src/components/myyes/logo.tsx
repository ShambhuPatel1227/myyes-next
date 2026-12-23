"use client";

import type { CSSProperties } from "react";

/**
 * The YES logo (the "yes" oval from the 2024 brand tool kit), drawn as a CSS mask over
 * `public/images/yes-mark.png` so it takes the colour of `--logo-ink`: brand blue on light
 * surfaces, white on navy. `size` is the mark's height in pixels.
 */
export function LogoMark({ size = 24, className = "" }: { size?: number; className?: string }) {
  return (
    <span
      className={`logo-mark ${className}`}
      style={{ "--mark-size": `${size}px` } as CSSProperties}
      aria-hidden="true"
    />
  );
}

/** The YES mark followed by the product name, "myYES", and "Admin" in the staff console. */
export function Wordmark({ admin = false, size = 24 }: { admin?: boolean; size?: number }) {
  return (
    <div className="wordmark" role="img" aria-label={admin ? "YES myYES Admin" : "YES myYES"}>
      <LogoMark size={size} />
      <span className="wordmark-text" aria-hidden="true">
        <span className="wordmark-my">my</span>
        <span className="wordmark-yes">YES</span>
      </span>
      {admin && (
        <small className="wordmark-tag" aria-hidden="true">
          Admin
        </small>
      )}
    </div>
  );
}
