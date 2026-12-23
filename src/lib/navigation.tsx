"use client";
/**
 * The app's routing layer over next/navigation. Screens use it instead of Next's hooks because
 * the portal keeps filters, tabs and open records in the URL as typed search params, and because
 * unsaved forms must be able to hold a navigation back.
 *
 * Moves within a page (filters, tabs) use the History API, which Next supports, so typing in a
 * filter updates at once and makes no server request. Moves between pages use the Next router.
 */
import NextLink from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type AnchorHTMLAttributes,
  type ComponentProps,
  type MouseEvent,
  type ReactNode,
} from "react";
import { setPopHandler } from "./pop-guard";
import {
  fillPath,
  formatSearch,
  isActive,
  parseSearch,
  type Search,
  type SearchInput,
} from "./search";

export interface NavigateOptions {
  /** A path such as "/portal/orders/$id", or "." for the current page. */
  to: string;
  params?: Record<string, string> | undefined;
  search?: SearchInput | ((prev: Search) => SearchInput) | undefined;
  replace?: boolean | undefined;
}
interface Place {
  pathname: string;
  search: Search;
}

/* The search of an in-page move, shown until Next's own (deferred) state catches up. */
let moved: { pathname: string; query: string } | null = null;
const listeners = new Set<() => void>();
function setMoved(next: typeof moved) {
  if (moved === next) return;
  moved = next;
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
const sameQuery = (a: string, b: string) =>
  new URLSearchParams(a).toString() === new URLSearchParams(b).toString();

function useQuery() {
  const pathname = usePathname();
  const params = useSearchParams().toString();
  const ahead = useSyncExternalStore(
    subscribe,
    () => moved,
    () => null,
  );
  return ahead && ahead.pathname === pathname ? ahead.query : params ? `?${params}` : "";
}

/** The page's search params, typed by `searchSchema`. */
export function useSearch(): Search {
  const query = useQuery();
  return useMemo(() => parseSearch(query), [query]);
}
export const usePath = usePathname;
/** Path and search of the current page, as one string. */
export function useHref() {
  return usePathname() + useQuery();
}

const noSubscription = () => () => {};
/** False on the server and during hydration, true after. */
export function useHydrated() {
  return useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  );
}
export function ClientOnly({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  return useHydrated() ? children : fallback;
}

/* Forms with unsaved entries. A blocker answers true to hold a move and is given its retry. */
type Blocker = (current: Place, next: Place, retry: () => void) => boolean;
const blockers = new Set<Blocker>();
const placeOf = (url: URL): Place => ({
  pathname: url.pathname,
  search: parseSearch(url.search),
});
const held = (current: Place, next: Place, retry: () => void) =>
  [...blockers].some((b) => b(current, next, retry));

type Router = ReturnType<typeof useRouter>;
function go(router: Router, href: string, replace = false, force = false) {
  const here = new URL(window.location.href);
  const next = new URL(href, here);
  if (!force && held(placeOf(here), placeOf(next), () => go(router, href, replace, true))) return;
  if (next.pathname !== here.pathname) {
    if (replace) router.replace(href);
    else router.push(href);
    return;
  }
  if (next.href === here.href) return;
  window.history[replace ? "replaceState" : "pushState"](null, "", next);
  setMoved({ pathname: next.pathname, query: next.search });
}

/** Opens an address that is already complete, such as the page asked for before sign-in. */
export function useOpenHref() {
  const router = useRouter();
  return useCallback((href: string) => go(router, href), [router]);
}
export function useNavigate() {
  const router = useRouter();
  return useCallback(
    ({ to, params, search, replace }: NavigateOptions) => {
      const path = to === "." ? window.location.pathname : fillPath(to, params);
      const query =
        typeof search === "function" ? search(parseSearch(window.location.search)) : search;
      go(router, path + formatSearch(query), replace);
    },
    [router],
  );
}

type LinkProps = Omit<NavigateOptions, "search"> & {
  search?: SearchInput | undefined;
  children?: ReactNode;
} & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href">;
export function Link({
  to,
  params,
  search,
  replace,
  className,
  onClick,
  children,
  ...rest
}: LinkProps) {
  const router = useRouter();
  const pathname = usePathname();
  const current = useSearch();
  const path = to === "." ? pathname : fillPath(to, params);
  const href = path + formatSearch(search);
  const active = isActive({ pathname, search: current }, path, search);
  const follow = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    const newTab = e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0;
    if (e.defaultPrevented || newTab || (rest.target && rest.target !== "_self")) return;
    e.preventDefault();
    go(router, href, replace);
  };
  return (
    <NextLink
      {...(rest as Omit<ComponentProps<typeof NextLink>, "href">)}
      href={href}
      onClick={follow}
      className={[className, active && "active"].filter(Boolean).join(" ") || undefined}
      {...(active ? { "aria-current": "page" as const, "data-status": "active" } : {})}
    >
      {children}
    </NextLink>
  );
}

/** Holds back links, the back button and closing the tab while `shouldBlock` says so. */
export function useBlocker({
  shouldBlock,
  blockUnload,
}: {
  shouldBlock: (current: Place, next: Place) => boolean;
  blockUnload: () => boolean;
}) {
  const [retry, setRetry] = useState<(() => void) | null>(null);
  const live = useRef({ shouldBlock, blockUnload });
  useEffect(() => {
    live.current = { shouldBlock, blockUnload };
  });
  useEffect(() => {
    const blocker: Blocker = (current, next, again) => {
      if (!live.current.shouldBlock(current, next)) return false;
      setRetry(() => again);
      return true;
    };
    const unload = (e: BeforeUnloadEvent) => {
      if (live.current.blockUnload()) e.preventDefault();
    };
    blockers.add(blocker);
    window.addEventListener("beforeunload", unload);
    return () => {
      blockers.delete(blocker);
      window.removeEventListener("beforeunload", unload);
    };
  }, []);
  return {
    blocked: retry !== null,
    reset: () => setRetry(null),
    proceed: () => {
      setRetry(null);
      retry?.();
    },
  };
}

/** Position in the tab's history, where the browser tells us (0 where it does not). */
const index = () =>
  (window as { navigation?: { currentEntry?: { index: number } | null } }).navigation?.currentEntry
    ?.index ?? 0;

/** Mounted once in the root layout: keeps the layer in step with Next and the back button. */
export function NavigationSync() {
  const pathname = usePathname();
  const params = useSearchParams().toString();
  const here = useRef<{ href: string; index: number } | null>(null);
  const note = useCallback(() => {
    here.current = { href: window.location.href, index: index() };
  }, []);
  useEffect(() => {
    if (moved && (moved.pathname !== pathname || sameQuery(moved.query, params))) setMoved(null);
  }, [pathname, params]);
  useEffect(() => {
    // "pass": a move the person confirmed. "undo": our own step back to the form.
    let expected: "pass" | "undo" | null = null;
    const onPop = (e: PopStateEvent) => {
      const kind = expected;
      expected = null;
      if (kind === "undo") {
        e.stopImmediatePropagation();
        return;
      }
      const from = here.current;
      if (kind !== "pass" && from) {
        const delta = index() - from.index || -1;
        const again = () => {
          expected = "pass";
          window.history.go(delta);
        };
        if (held(placeOf(new URL(from.href)), placeOf(new URL(window.location.href)), again)) {
          // The browser has already moved: return to the form before Next sees the change.
          e.stopImmediatePropagation();
          expected = "undo";
          window.history.go(-delta);
          return;
        }
      }
      setMoved(null);
      note();
    };
    note();
    setPopHandler(onPop);
    const stop = subscribe(note);
    return () => {
      setPopHandler(null);
      stop();
    };
  }, [note]);
  // The address is final once Next has rendered the page.
  useEffect(note, [note, pathname, params]);
  return null;
}
