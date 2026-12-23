import type { z } from "zod";
import { searchSchema } from "@/domain/myyes";

/** Every filter, tab and open record the portal keeps in the URL. */
export type Search = z.infer<typeof searchSchema>;
/** A patch or a whole search object; empty (undefined) keys are left out of the URL. */
export type SearchInput = { [K in keyof Search]?: Search[K] | undefined } & Record<string, unknown>;

const NUMBERS = new Set(["page"]);
/** Keys that may hold JSON: an invoice reference, or a number the pages compare as one. */
const JSON_KEYS = new Set(["context_ref", "new_request"]);

function read(key: string, raw: string): unknown {
  let value: unknown = raw;
  try {
    value = JSON.parse(raw);
  } catch {
    // Plain text, the usual case.
  }
  if (NUMBERS.has(key)) return typeof value === "number" ? value : undefined;
  if (JSON_KEYS.has(key)) return value;
  // Text that looks like a number or JSON (?q=4021) stays text.
  return typeof value === "string" ? value : raw;
}

export function parseSearch(query: string): Search {
  const raw: Record<string, unknown> = {};
  for (const [key, text] of new URLSearchParams(query)) {
    const value = read(key, text);
    if (value !== undefined) raw[key] = value;
  }
  const known = searchSchema.safeParse(raw);
  return { ...raw, ...(known.success ? known.data : {}) } as Search;
}

/** Same URL format as the TanStack version of the app, so links work in both. */
export function formatSearch(search: Record<string, unknown> | undefined): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(search ?? {})) {
    if (value === undefined) continue;
    params.set(key, typeof value === "string" ? quoteIfAmbiguous(value) : JSON.stringify(value));
  }
  const text = params.toString();
  return text ? `?${text}` : "";
}

function quoteIfAmbiguous(text: string) {
  try {
    JSON.parse(text);
    return JSON.stringify(text);
  } catch {
    return text;
  }
}

/** Fills `/portal/orders/$id` style paths. */
export function fillPath(path: string, params: Record<string, string> = {}) {
  return path.replace(/\$(\w+)/g, (_, key: string) => encodeURIComponent(params[key] ?? ""));
}

/** A link is active on its own page and the pages below it, when its search is part of the URL's. */
export function isActive(
  here: { pathname: string; search: Search },
  path: string,
  search: Record<string, unknown> = {},
) {
  const under = here.pathname === path || here.pathname.startsWith(`${path}/`);
  const current = here.search as Record<string, unknown>;
  return (
    under &&
    Object.entries(search).every(
      ([k, v]) => v === undefined || JSON.stringify(current[k]) === JSON.stringify(v),
    )
  );
}
