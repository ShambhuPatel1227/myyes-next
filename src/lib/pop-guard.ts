/**
 * Back and forward presses, before Next handles them. Listeners on `window` run in the order they
 * were added, so this one is added in instrumentation-client.ts, ahead of hydration.
 */
let handler: ((e: PopStateEvent) => void) | null = null;

export function setPopHandler(next: typeof handler) {
  handler = next;
}
export function listenForPops() {
  window.addEventListener("popstate", (e) => handler?.(e));
}
