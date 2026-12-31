"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Search,
  X,
} from "lucide-react";
import {
  addDays,
  addMonths,
  clampDay,
  inLimits,
  isDay,
  maskDay,
  monthDays,
  parseDay,
  typedDay,
  weekday,
} from "@/domain/calendar";
import { dateLabel } from "@/domain/myyes";
import { businessToday } from "@/domain/order-form";

/** The search box of every list: icon, text and a clear button. */
export function SearchInput({
  label,
  placeholder,
  value,
  onChange,
  className = "",
  id,
  maxLength,
  autoFocus,
  inputRef,
  describedBy,
}: {
  label: string;
  placeholder?: string | undefined;
  value: string;
  onChange: (value: string) => void;
  className?: string;
  id?: string | undefined;
  maxLength?: number | undefined;
  autoFocus?: boolean | undefined;
  inputRef?: RefObject<HTMLInputElement | null> | undefined;
  describedBy?: string | undefined;
}) {
  const own = useRef<HTMLInputElement>(null);
  const box = inputRef ?? own;
  return (
    <span className={`search-field ${className}`}>
      <Search size={16} aria-hidden="true" onClick={() => box.current?.focus()} />
      <input
        ref={box}
        id={id}
        type="search"
        aria-label={label}
        aria-describedby={describedBy}
        placeholder={placeholder}
        maxLength={maxLength}
        autoFocus={autoFocus}
        autoComplete="off"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {value && (
        <button
          type="button"
          className="search-clear"
          aria-label="Clear search"
          onClick={() => {
            onChange("");
            box.current?.focus();
          }}
        >
          <X size={14} aria-hidden="true" />
        </button>
      )}
    </span>
  );
}

const GAP = 4;
const EDGE = 8;

/**
 * Places a popup next to its field, in the browser's top layer, so no table, card or dialog can cut
 * it off. It stays inside its parent in the page, which keeps a dialog's focus trap working.
 */
function usePopup(open: boolean, close: (refocus: boolean) => void) {
  const anchor = useRef<HTMLDivElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const closing = useRef(close);
  useEffect(() => {
    closing.current = close;
  });
  useLayoutEffect(() => {
    const field = anchor.current;
    const box = popup.current;
    if (!open || !field || !box) return;
    box.showPopover?.();
    const place = () => {
      const at = field.getBoundingClientRect();
      const width = document.documentElement.clientWidth;
      const height = window.innerHeight;
      box.style.maxHeight = "";
      box.style.minWidth = `${Math.min(at.width, width - 2 * EDGE)}px`;
      const below = height - at.bottom - GAP - EDGE;
      const above = at.top - GAP - EDGE;
      const under = box.offsetHeight <= below || below >= above;
      box.style.maxHeight = `${Math.max(under ? below : above, 160)}px`;
      const top = under ? at.bottom + GAP : at.top - GAP - box.offsetHeight;
      box.style.top = `${Math.max(EDGE, Math.min(top, height - EDGE - box.offsetHeight))}px`;
      box.style.left = `${Math.max(EDGE, Math.min(at.left, width - EDGE - box.offsetWidth))}px`;
    };
    place();
    const outside = (e: Event) => {
      if (!field.contains(e.target as Node)) closing.current(false);
    };
    // Heard before the dialog around it, so Escape closes the popup and not the dialog too.
    const escape = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      closing.current(true);
    };
    const moved = (e: Event) => {
      if (!(e.target instanceof Node) || !box.contains(e.target)) place();
    };
    window.addEventListener("pointerdown", outside, true);
    window.addEventListener("focusin", outside, true);
    window.addEventListener("keydown", escape, true);
    window.addEventListener("scroll", moved, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("focusin", outside, true);
      window.removeEventListener("keydown", escape, true);
      window.removeEventListener("scroll", moved, true);
      window.removeEventListener("resize", place);
    };
  }, [open]);
  return { anchor, popup };
}

/** Clicks in a popup must not reach the label or the table row it opened from. */
const contained = {
  popover: "manual" as const,
  onClick: (e: { preventDefault: () => void; stopPropagation: () => void }) => {
    e.preventDefault();
    e.stopPropagation();
  },
};

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = Array.from({ length: 12 }, (_, i) =>
  new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "UTC" }).format(
    new Date(Date.UTC(2026, i, 1)),
  ),
);

function limitText(min?: string | null, max?: string | null) {
  if (min && max) return `Choose a date from ${dateLabel(min)} to ${dateLabel(max)}.`;
  return min ? `Choose ${dateLabel(min)} or later.` : `Choose ${dateLabel(max ?? "")} or earlier.`;
}

/**
 * A date typed as MM/DD/YYYY or picked from a calendar. Like the browser's own date field, it gives
 * and takes YYYY-MM-DD, and gives "" while the date is not complete.
 */
export function DateInput({
  value,
  defaultValue = "",
  onChange,
  min,
  max,
  id,
  name,
  label,
  required = false,
  disabled = false,
  invalid = false,
  describedBy,
  range,
}: {
  value?: string | undefined;
  /** For a form that reads the field itself. */
  defaultValue?: string | undefined;
  onChange?: ((day: string) => void) | undefined;
  min?: string | undefined;
  max?: string | undefined;
  id?: string | undefined;
  name?: string | undefined;
  /** Only where there is no visible label. */
  label?: string | undefined;
  required?: boolean | undefined;
  disabled?: boolean | undefined;
  /** The form already shows what is wrong with this date. */
  invalid?: boolean | undefined;
  describedBy?: string | undefined;
  /** The other end of a From and To pair, to shade the days between. */
  range?: { from?: string | undefined; to?: string | undefined } | undefined;
}) {
  const [own, setOwn] = useState(defaultValue);
  const day = value ?? own;
  const [text, setText] = useState(typedDay(day));
  const [shown, setShown] = useState(day);
  const [left, setLeft] = useState(false);
  const [open, setOpen] = useState(false);
  // A new date from outside replaces the text; "" sent back while typing does not.
  if (shown !== day) {
    setShown(day);
    if ((parseDay(text) ?? "") !== day) setText(typedDay(day));
  }
  const input = useRef<HTMLInputElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const hint = useId();
  const { anchor, popup } = usePopup(open, (refocus) => {
    setOpen(false);
    if (refocus) button.current?.focus();
  });
  const send = (next: string) => {
    if (next === day) return;
    setOwn(next);
    setShown(next);
    onChange?.(next);
  };
  const unfinished = text !== "" && !day;
  const outside = isDay(day) && !inLimits(day, min, max);
  const problem = unfinished ? "Enter the date as MM/DD/YYYY." : outside ? limitText(min, max) : "";
  useEffect(() => {
    input.current?.setCustomValidity(problem);
  }, [problem]);
  const showProblem = problem && !invalid && (outside || left);
  return (
    <div className="date-input" ref={anchor}>
      <span className="date-input-box">
        <input
          ref={input}
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder="MM/DD/YYYY"
          aria-label={label}
          aria-invalid={invalid || Boolean(showProblem) || undefined}
          aria-describedby={
            [describedBy, showProblem ? hint : ""].filter(Boolean).join(" ") || undefined
          }
          required={required}
          disabled={disabled}
          value={text}
          onChange={(e) => {
            const next = maskDay(e.target.value, text);
            const full = parseDay(next);
            // Eight digits or a pasted date take the usual form at once.
            setText(full && !next.includes("/") ? typedDay(full) : next);
            setLeft(false);
            send(full ?? "");
          }}
          onBlur={() => {
            setLeft(true);
            const full = parseDay(text, true);
            if (!full) return;
            setText(typedDay(full));
            send(full);
          }}
          onKeyDown={(e) => {
            if (e.key !== "ArrowDown" || !e.altKey) return;
            e.preventDefault();
            setOpen(true);
          }}
        />
        <button
          ref={button}
          type="button"
          className="date-input-button"
          aria-label="Open calendar"
          aria-haspopup="dialog"
          aria-expanded={open}
          disabled={disabled}
          onClick={() => setOpen(!open)}
        >
          <CalendarDays size={16} aria-hidden="true" />
        </button>
      </span>
      {name && <input type="hidden" name={name} value={day} />}
      {showProblem && (
        <small className="field-error" id={hint}>
          {problem}
        </small>
      )}
      {open && (
        <div
          className="control-popup calendar"
          role="dialog"
          aria-label="Choose a date"
          ref={popup}
          {...contained}
        >
          <Calendar
            day={day}
            min={min}
            max={max}
            range={range}
            clearable={!required && text !== ""}
            onPick={(next) => {
              setText(typedDay(next));
              setLeft(false);
              send(next);
              setOpen(false);
              button.current?.focus();
            }}
          />
        </div>
      )}
    </div>
  );
}

function Calendar({
  day,
  min,
  max,
  range,
  clearable,
  onPick,
}: {
  day: string;
  min: string | undefined;
  max: string | undefined;
  range: { from?: string | undefined; to?: string | undefined } | undefined;
  clearable: boolean;
  onPick: (day: string) => void;
}) {
  const today = businessToday();
  const [at, setAt] = useState(clampDay(isDay(day) ? day : today, min, max));
  const grid = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  useEffect(() => {
    if (follow.current) grid.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus();
  }, [at]);
  /** `focus` moves the keyboard to the day; the month buttons keep it where it is. */
  const go = (next: string, focus: boolean) => {
    follow.current = focus;
    setAt(clampDay(next, min, max));
  };
  const month = at.slice(0, 7);
  const year = Number(at.slice(0, 4));
  const first = min ? Number(min.slice(0, 4)) : Math.min(year, Number(today.slice(0, 4)) - 10);
  const last = max ? Number(max.slice(0, 4)) : Math.max(year, Number(today.slice(0, 4)) + 10);
  const years = Array.from({ length: Math.max(1, last - first + 1) }, (_, i) => first + i);
  const from = isDay(range?.from) ? range.from : "";
  const to = isDay(range?.to) ? range.to : "";
  const keys = (e: KeyboardEvent) => {
    const next =
      e.key === "ArrowLeft"
        ? addDays(at, -1)
        : e.key === "ArrowRight"
          ? addDays(at, 1)
          : e.key === "ArrowUp"
            ? addDays(at, -7)
            : e.key === "ArrowDown"
              ? addDays(at, 7)
              : e.key === "Home"
                ? addDays(at, -weekday(at))
                : e.key === "End"
                  ? addDays(at, 6 - weekday(at))
                  : e.key === "PageUp"
                    ? addMonths(at, e.shiftKey ? -12 : -1)
                    : e.key === "PageDown"
                      ? addMonths(at, e.shiftKey ? 12 : 1)
                      : null;
    if (!next) return;
    e.preventDefault();
    go(next, true);
  };
  const days = monthDays(at);
  return (
    <>
      <div className="calendar-head">
        <button
          type="button"
          className="icon-button"
          aria-label="Previous month"
          disabled={Boolean(min) && month <= (min ?? "").slice(0, 7)}
          onClick={() => go(addMonths(at, -1), false)}
        >
          <ChevronLeft size={16} aria-hidden="true" />
        </button>
        <select
          aria-label="Month"
          value={Number(at.slice(5, 7))}
          onChange={(e) =>
            go(addMonths(at, Number(e.target.value) - Number(at.slice(5, 7))), false)
          }
        >
          {MONTHS.map((name, i) => (
            <option key={name} value={i + 1}>
              {name}
            </option>
          ))}
        </select>
        <select
          aria-label="Year"
          value={year}
          onChange={(e) => go(addMonths(at, (Number(e.target.value) - year) * 12), false)}
        >
          {years.map((y) => (
            <option key={y}>{y}</option>
          ))}
        </select>
        <button
          type="button"
          className="icon-button"
          aria-label="Next month"
          disabled={Boolean(max) && month >= (max ?? "").slice(0, 7)}
          onClick={() => go(addMonths(at, 1), false)}
        >
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      </div>
      <div
        className="calendar-grid"
        role="grid"
        aria-label={`${MONTHS[Number(at.slice(5, 7)) - 1]} ${year}`}
        ref={grid}
        onKeyDown={keys}
      >
        <div role="row">
          {WEEKDAYS.map((name) => (
            <span key={name} role="columnheader" aria-label={name}>
              {name.slice(0, 2)}
            </span>
          ))}
        </div>
        {[0, 1, 2, 3, 4, 5].map((week) => (
          <div role="row" key={week}>
            {days.slice(week * 7, week * 7 + 7).map((d) => (
              <span role="gridcell" key={d} aria-selected={d === day}>
                <button
                  type="button"
                  tabIndex={d === at ? 0 : -1}
                  className={[
                    d.slice(0, 7) === month ? "" : "other",
                    d === today ? "today" : "",
                    d === day ? "selected" : "",
                    from && to && d >= from && d <= to ? "between" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  aria-label={`${WEEKDAYS[weekday(d)]}, ${dateLabel(d)}`}
                  aria-current={d === today ? "date" : undefined}
                  disabled={!inLimits(d, min, max)}
                  onClick={() => onPick(d)}
                >
                  {Number(d.slice(8))}
                </button>
              </span>
            ))}
          </div>
        ))}
      </div>
      <div className="calendar-foot">
        <button
          type="button"
          className="action action-small"
          disabled={!inLimits(today, min, max)}
          onClick={() => onPick(today)}
        >
          Today
        </button>
        {clearable && (
          <button type="button" className="action action-small" onClick={() => onPick("")}>
            Clear
          </button>
        )}
      </div>
    </>
  );
}

/** From and To side by side, for filter bars. */
export function DateRange({
  from,
  to,
  onFrom,
  onTo,
  labels = ["From", "To"],
}: {
  from: string | undefined;
  to: string | undefined;
  onFrom: (day: string) => void;
  onTo: (day: string) => void;
  labels?: readonly [string, string];
}) {
  const range = { from, to };
  return (
    <div className="date-range">
      <label className="filter-field">
        <span>{labels[0]}</span>
        <DateInput value={from ?? ""} onChange={onFrom} range={range} />
      </label>
      <label className="filter-field">
        <span>{labels[1]}</span>
        <DateInput value={to ?? ""} onChange={onTo} range={range} />
      </label>
    </div>
  );
}

export interface PickerOption {
  value: string;
  label: string;
  /** A second, quieter line that tells similar options apart. */
  note?: string | undefined;
}
/** From this many options on, the list can be searched. */
const SEARCH_FROM = 9;

/** A list to choose one option from, with a search box when the list is long. */
export function Picker({
  options,
  value,
  defaultValue = "",
  onChange,
  label,
  placeholder = "Choose…",
  id,
  name,
  required = false,
  disabled = false,
  invalid = false,
  describedBy,
  empty = "No matches.",
}: {
  options: readonly PickerOption[];
  value?: string | undefined;
  /** For a form that reads the field itself, through `name`. */
  defaultValue?: string | undefined;
  onChange?: ((value: string) => void) | undefined;
  /** Only where no <label> names the field. */
  label?: string | undefined;
  placeholder?: ReactNode;
  id?: string | undefined;
  name?: string | undefined;
  required?: boolean | undefined;
  disabled?: boolean | undefined;
  invalid?: boolean | undefined;
  describedBy?: string | undefined;
  empty?: string | undefined;
}) {
  const [own, setOwn] = useState(defaultValue);
  const chosen = value ?? own;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const trigger = useRef<HTMLButtonElement>(null);
  const focused = useRef<HTMLElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const typed = useRef({ text: "", at: 0 });
  const listId = useId();
  const searchable = options.length >= SEARCH_FROM;
  const shown = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const phrase = words.join(" ");
    const found = options.filter((o) => {
      const text = `${o.label} ${o.note ?? ""}`.toLowerCase();
      return words.every((w) => text.includes(w));
    });
    // Names that hold the text as typed come first, so Enter chooses what was asked for.
    const named = (o: PickerOption) => o.label.toLowerCase().includes(phrase);
    return phrase ? [...found.filter(named), ...found.filter((o) => !named(o))] : found;
  }, [options, query]);
  const current = options.find((o) => o.value === chosen);
  const close = useCallback((refocus: boolean) => {
    setOpen(false);
    setQuery("");
    if (refocus) trigger.current?.focus();
  }, []);
  const { anchor, popup } = usePopup(open, close);
  const show = () => {
    if (disabled) return;
    setActive(
      Math.max(
        0,
        options.findIndex((o) => o.value === chosen),
      ),
    );
    setOpen(true);
  };
  useEffect(() => {
    if (open) focused.current?.focus();
  }, [open]);
  useEffect(() => {
    if (open) list.current?.children[active]?.scrollIntoView?.({ block: "nearest" });
  }, [open, active, shown]);
  const pick = (option: PickerOption | undefined) => {
    if (!option) return;
    setOwn(option.value);
    if (option.value !== chosen) onChange?.(option.value);
    close(true);
  };
  const keys = (e: KeyboardEvent) => {
    const last = shown.length - 1;
    const move = (to: number) => {
      e.preventDefault();
      setActive(Math.max(0, Math.min(to, last)));
    };
    if (e.key === "ArrowDown") move(active + 1);
    else if (e.key === "ArrowUp") move(active - 1);
    else if (e.key === "PageDown") move(active + 8);
    else if (e.key === "PageUp") move(active - 8);
    else if (e.key === "Home" && !searchable) move(0);
    else if (e.key === "End" && !searchable) move(last);
    else if (e.key === "Enter" || (e.key === " " && !searchable)) {
      e.preventDefault();
      pick(shown[active]);
    } else if (!searchable && e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
      const now = Date.now();
      const text = (now - typed.current.at < 700 ? typed.current.text : "") + e.key.toLowerCase();
      typed.current = { text, at: now };
      const found = shown.findIndex((o) => o.label.toLowerCase().startsWith(text));
      if (found >= 0) move(found);
    }
  };
  const activeId = shown[active] ? `${listId}-${active}` : undefined;
  return (
    <div className="picker-control" ref={anchor}>
      <button
        ref={trigger}
        id={id}
        type="button"
        role="combobox"
        className="picker-button"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-invalid={invalid || undefined}
        aria-required={required || undefined}
        aria-describedby={describedBy}
        disabled={disabled}
        onClick={() => (open ? close(false) : show())}
        onKeyDown={(e) => {
          if (open || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
          e.preventDefault();
          show();
        }}
      >
        <span className={current ? "" : "picker-placeholder"} title={current?.label}>
          {current?.label ?? (chosen || placeholder)}
        </span>
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      {(name || required) && (
        // Gives the form its value, and lets the browser ask for a required choice.
        <input
          className="picker-native"
          tabIndex={-1}
          aria-hidden="true"
          autoComplete="off"
          name={name}
          required={required}
          disabled={disabled}
          value={chosen}
          onChange={() => undefined}
          onFocus={() => trigger.current?.focus()}
        />
      )}
      {open && (
        <div className="control-popup picker-popup" ref={popup} onKeyDown={keys} {...contained}>
          {searchable && (
            <span className="picker-find">
              <Search size={15} aria-hidden="true" />
              <input
                ref={(el) => {
                  focused.current = el;
                }}
                type="text"
                role="combobox"
                aria-label={label ? `Search ${label.toLowerCase()}` : "Search the list"}
                aria-expanded="true"
                aria-controls={listId}
                aria-autocomplete="list"
                aria-activedescendant={activeId}
                placeholder="Type to search"
                autoComplete="off"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActive(0);
                }}
              />
            </span>
          )}
          <ul
            id={listId}
            role="listbox"
            aria-label={label ?? "Options"}
            ref={(el) => {
              list.current = el;
              if (!searchable) focused.current = el;
            }}
            tabIndex={-1}
            aria-activedescendant={searchable ? undefined : activeId}
          >
            {shown.map((o, i) => (
              <li
                key={o.value}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={o.value === chosen}
                className={i === active ? "active" : ""}
                onPointerMove={() => i !== active && setActive(i)}
                onClick={() => pick(o)}
              >
                <span>
                  {o.label}
                  {o.note && <small>{o.note}</small>}
                </span>
                {o.value === chosen && <Check size={15} aria-hidden="true" />}
              </li>
            ))}
          </ul>
          {shown.length === 0 && <p className="picker-none">{empty}</p>}
        </div>
      )}
    </div>
  );
}

/** Page numbers with their two buttons, the same under every table. */
export function PageControls({
  page,
  last,
  onPage,
  busy = false,
}: {
  page: number;
  last: number;
  onPage: (page: number) => void;
  busy?: boolean;
}) {
  return (
    <>
      <span className="page-of">
        Page {page} of {last}
      </span>
      <button
        type="button"
        className="icon-button"
        aria-label="Previous page"
        disabled={busy || page <= 1}
        onClick={() => onPage(Math.min(page - 1, last))}
      >
        <ChevronLeft size={16} aria-hidden="true" />
      </button>
      <button
        type="button"
        className="icon-button"
        aria-label="Next page"
        disabled={busy || page >= last}
        onClick={() => onPage(page + 1)}
      >
        <ChevronRight size={16} aria-hidden="true" />
      </button>
    </>
  );
}
