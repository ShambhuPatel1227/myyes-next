"use client";

/**
 * myYES motion layer (GSAP + @gsap/react).
 *
 * Rules: motion plays once when a page, panel or popover opens, never on scroll, typing, filter
 * changes or data refresh. Durations stay within 0.2-0.6s with eased curves. Every effect
 * runs inside gsap.matchMedia("(prefers-reduced-motion: no-preference)"), so with reduced motion
 * nothing moves and nothing is left hidden. Server-rendered markup is never hidden ahead of time:
 * animations start from the final state with gsap.from() in a layout effect.
 */
import { useLayoutEffect, useRef, type RefObject } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { SplitText } from "gsap/SplitText";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";

if (typeof window !== "undefined") {
  gsap.registerPlugin(useGSAP, SplitText, DrawSVGPlugin);
  gsap.defaults({ ease: "power3.out", duration: 0.45 });
}

export const MOTION_OK = "(prefers-reduced-motion: no-preference)";

/** Runs `fn` only when the user allows motion; reverted with the surrounding context. */
function whenMotion(fn: () => void | (() => void)) {
  const mm = gsap.matchMedia();
  mm.add(MOTION_OK, fn);
  return mm;
}

/**
 * Page entrance: the first blocks of the work area rise 10px and fade in, 40ms apart, each time
 * the route changes. Blocks past the first ten appear at once.
 */
export function usePageEnter(scope: RefObject<HTMLElement | null>, key: string) {
  useGSAP(
    () => {
      const root = scope.current;
      if (!root) return;
      whenMotion(() => {
        const blocks = Array.from(root.children).slice(0, 10);
        gsap.from(blocks, {
          autoAlpha: 0,
          y: 10,
          duration: 0.45,
          stagger: 0.04,
          clearProps: "opacity,visibility,transform",
        });
      });
    },
    { scope, dependencies: [key], revertOnUpdate: true },
  );
}

const NUMBER = /-?[\d,]*\.?\d+/;

/**
 * Count-up for stat numerals marked `data-count="<final text>"`. Plays once on mount; tweens the
 * existing text node's value (the node React owns), and always lands on the latest attribute
 * value, so a filter change during or after the tween shows the right figure.
 */
export function useCountUp(scope: RefObject<HTMLElement | null>) {
  useGSAP(
    () => {
      const root = scope.current;
      if (!root) return;
      whenMotion(() => {
        // Always land on the real figure, even if the tween is reverted part way.
        const restore: (() => void)[] = [];
        root.querySelectorAll<HTMLElement>("[data-count]").forEach((el, i) => {
          const node = el.firstChild;
          const target = el.dataset["count"] ?? "";
          const match = target.match(NUMBER);
          if (!node || node.nodeType !== Node.TEXT_NODE || el.childNodes.length !== 1 || !match)
            return;
          const raw = match[0];
          const end = Number(raw.replace(/,/g, ""));
          if (!Number.isFinite(end) || end === 0) return;
          const decimals = raw.includes(".") ? raw.split(".")[1]!.length : 0;
          const commas = raw.includes(",");
          const [before, after] = [
            target.slice(0, match.index),
            target.slice(match.index! + raw.length),
          ];
          const fmt = (n: number) => {
            const fixed = n.toFixed(decimals);
            return commas
              ? Number(fixed).toLocaleString("en-US", { minimumFractionDigits: decimals })
              : fixed;
          };
          const state = { n: 0 };
          const land = () => {
            node.nodeValue = el.dataset["count"] ?? target;
          };
          restore.push(land);
          node.nodeValue = `${before}${fmt(0)}${after}`;
          gsap.to(state, {
            n: end,
            duration: 0.9,
            delay: 0.15 + i * 0.05,
            ease: "power2.out",
            onUpdate: () => {
              if (el.dataset["count"] !== target) {
                land();
                gsap.killTweensOf(state);
                return;
              }
              node.nodeValue = `${before}${fmt(state.n)}${after}`;
            },
            onComplete: land,
            onInterrupt: land,
          });
        });
        return () => restore.forEach((f) => f());
      });
    },
    { scope },
  );
}

/**
 * The sidebar's cyan marker glides to the active item. Without JS (or before it runs) each
 * active item draws its own marker with CSS.
 */
export function useNavMarker(
  nav: RefObject<HTMLElement | null>,
  marker: RefObject<HTMLElement | null>,
  deps: unknown[],
) {
  const placed = useRef(false);
  useGSAP(
    () => {
      const root = nav.current;
      const dot = marker.current;
      if (!root || !dot) return;
      root.classList.add("has-nav-marker");
      const active = root.querySelector<HTMLElement>(".nav-item.active");
      if (!active) {
        gsap.set(dot, { autoAlpha: 0 });
        return;
      }
      const to = { y: active.offsetTop + 7, height: active.offsetHeight - 14, autoAlpha: 1 };
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (!placed.current || reduce) gsap.set(dot, to);
      else gsap.to(dot, { ...to, duration: 0.45, ease: "power3.inOut" });
      placed.current = true;
    },
    { dependencies: deps },
  );
}

/** A popover or menu that scales in from its trigger each time it opens. */
export function usePopIn(
  ref: RefObject<HTMLElement | null>,
  open: boolean,
  from: "top" | "bottom" = "top",
) {
  useGSAP(
    () => {
      if (!open || !ref.current) return;
      const el = ref.current;
      whenMotion(() => {
        gsap.from(el, {
          autoAlpha: 0,
          y: from === "top" ? -6 : 6,
          scale: 0.98,
          duration: 0.22,
          ease: "power2.out",
          clearProps: "opacity,visibility,transform",
        });
      });
    },
    { dependencies: [open] },
  );
}

/**
 * Cards keyed by `data-flip-id` glide from where they were to where they are when `signature`
 * changes (an order moving stage or group). Positions are read relative to the container after
 * every commit, so scrolling between renders never skews the glide. New cards fade in.
 */
export function useFlipList(scope: RefObject<HTMLElement | null>, signature: string) {
  const prev = useRef<Map<string, { x: number; y: number }>>(new Map());
  const last = useRef(signature);
  useLayoutEffect(() => {
    const root = scope.current;
    if (!root) {
      prev.current = new Map();
      last.current = signature;
      return;
    }
    const base = root.getBoundingClientRect();
    const els = Array.from(root.querySelectorAll<HTMLElement>("[data-flip-id]"));
    const now = new Map<string, { x: number; y: number }>();
    for (const el of els) {
      // Ignore a transform still running from the previous glide.
      const t = gsap.getProperty(el, "x") as number;
      const u = gsap.getProperty(el, "y") as number;
      const r = el.getBoundingClientRect();
      now.set(el.dataset["flipId"]!, {
        x: r.left - base.left + root.scrollLeft - (t || 0),
        y: r.top - base.top + root.scrollTop - (u || 0),
      });
    }
    const changed = last.current !== signature && prev.current.size > 0;
    if (changed && window.matchMedia(MOTION_OK).matches) {
      for (const el of els) {
        const id = el.dataset["flipId"]!;
        const old = prev.current.get(id);
        const pos = now.get(id)!;
        if (!old) {
          gsap.from(el, {
            autoAlpha: 0,
            scale: 0.97,
            duration: 0.3,
            clearProps: "opacity,visibility,transform",
          });
        } else if (Math.abs(old.x - pos.x) > 1 || Math.abs(old.y - pos.y) > 1) {
          gsap.fromTo(
            el,
            { x: old.x - pos.x, y: old.y - pos.y, zIndex: 5 },
            { x: 0, y: 0, duration: 0.5, ease: "power3.inOut", clearProps: "transform,zIndex" },
          );
        }
      }
    }
    prev.current = now;
    last.current = signature;
  });
}

/** Order stepper: completed stage rules draw left to right once. */
export function useStepperDraw(scope: RefObject<HTMLElement | null>) {
  useGSAP(
    () => {
      const root = scope.current;
      if (!root) return;
      whenMotion(() => {
        const steps = root.querySelectorAll("li.done, li.current");
        gsap.fromTo(
          steps,
          { "--s": 0 },
          { "--s": 1, duration: 0.35, stagger: 0.07, ease: "power2.inOut", delay: 0.1 },
        );
      });
    },
    { scope },
  );
}

/**
 * Sign-in hero: the logo slides in, the headline reveals line by line, then the copy and the
 * numbered steps rise. Plays once per visit.
 */
export function useSignInMotion(scope: RefObject<HTMLElement | null>) {
  useGSAP(
    () => {
      const root = scope.current;
      if (!root) return;
      whenMotion(() => {
        const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
        const logo = root.querySelector(".login-marketing .wordmark");
        if (logo) tl.from(logo, { autoAlpha: 0, x: -8, duration: 0.5 }, 0);
        const h1 = root.querySelector<HTMLElement>("[data-split]");
        if (h1) {
          const split = SplitText.create(h1, {
            type: "lines",
            mask: "lines",
            linesClass: "split-line",
          });
          tl.from(split.lines, { yPercent: 105, duration: 0.7, stagger: 0.09 }, 0.15);
        }
        tl.from(
          root.querySelectorAll(".login-copy .eyebrow, .login-copy p"),
          { autoAlpha: 0, y: 10, duration: 0.5, stagger: 0.08 },
          0.35,
        );
        tl.from(
          root.querySelectorAll(".login-steps li"),
          { autoAlpha: 0, y: 14, duration: 0.5, stagger: 0.08 },
          0.55,
        );
        tl.from(
          root.querySelectorAll(".login-form-wrap > *"),
          { autoAlpha: 0, y: 12, duration: 0.5, stagger: 0.05 },
          0.2,
        );
      });
    },
    { scope },
  );
}
