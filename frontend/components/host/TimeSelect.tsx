"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { ChevronDown, Clock } from "lucide-react";

/** Minutes between the choices. */
const STEP = 15;

/** "HH:MM" (24-hour) → minutes since midnight, or null. */
function toMinutes(value: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(value);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

function toValue(mins: number): string {
  const day = ((mins % 1440) + 1440) % 1440;
  return `${String(Math.floor(day / 60)).padStart(2, "0")}:${String(day % 60).padStart(2, "0")}`;
}

/** 870 → "2:30pm". */
export function timeLabel(mins: number): string {
  const day = ((mins % 1440) + 1440) % 1440;
  const h = Math.floor(day / 60);
  const m = day % 60;
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")}${h < 12 ? "am" : "pm"}`;
}

/** 45 → "45 mins", 60 → "1 hr", 90 → "1 hr 30 mins" — no decimals. */
function durationLabel(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const hrs = h ? `${h} ${h === 1 ? "hr" : "hrs"}` : "";
  const min = m ? `${m} ${m === 1 ? "min" : "mins"}` : "";
  return [hrs, min].filter(Boolean).join(" ") || "0 mins";
}

/**
 * A time as one menu, every 15 minutes (as a calendar app does): a button
 * showing "2:30pm" that opens a scrolling list, the chosen time scrolled
 * into view. `value` is "HH:MM" (24-hour) or "" for none.
 *
 * With `from` (the end time, given the start), the list starts at the
 * start time and each choice says how long that makes the event —
 * "4:15pm (15 mins)", "5:00pm (1 hr)". A time already saved off the
 * 15-minute grid stays in the list, so opening the form never changes it.
 */
export function TimeSelect({
  label,
  value,
  onChange,
  required = false,
  error,
  from,
  placeholder = "Choose a time",
  inline = false,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  required?: boolean;
  error?: string | null;
  /** The start time, for an end time: the list starts there, with durations. */
  from?: string;
  placeholder?: string;
  /** A row's control (the event form's Time box): just the time and a
   *  chevron, no box, the list opening to the left; the row shows the
   *  label and any error. */
  inline?: boolean;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const wrap = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement | null>(null);
  const button = useRef<HTMLButtonElement>(null);

  const current = toMinutes(value);
  const start = from ? toMinutes(from) : null;

  // The choices, as minutes (an end time's may run past midnight).
  const base = start ?? 0;
  const choices: number[] = [];
  for (let t = start != null ? Math.ceil(base / STEP) * STEP : 0; t < base + 1440; t += STEP)
    choices.push(t);
  if (start != null && choices[0] !== start) choices.unshift(start);
  if (current != null) {
    // Where the saved time falls in this list (after the start for an end).
    const at = start != null && current < start ? current + 1440 : current;
    if (!choices.includes(at)) {
      choices.push(at);
      choices.sort((a, b) => a - b);
    }
  }
  const options = [
    ...(!required ? [{ mins: null as number | null, text: from ? "No end time" : "No time" }] : []),
    ...choices.map((t) => ({
      mins: t as number | null,
      text: start != null ? `${timeLabel(t)} (${durationLabel(t - start)})` : timeLabel(t),
    })),
  ];
  const selectedIndex = options.findIndex(
    (o) => o.mins != null && current != null && o.mins % 1440 === current,
  );

  // Opening: highlight the chosen time (or about 9am, or an hour after the
  // start) and scroll it to the middle — done as the list mounts (its ref),
  // so it's in place on the first frame rather than a frame later.
  function initialIndex() {
    if (selectedIndex >= 0) return selectedIndex;
    const target = start != null ? start + 60 : 9 * 60;
    return Math.max(0, options.findIndex((o) => o.mins != null && o.mins >= target));
  }
  function listMounted(el: HTMLUListElement | null) {
    list.current = el;
    if (!el) return;
    const i = initialIndex();
    const li = el.children[i] as HTMLElement | undefined;
    if (li) el.scrollTop = li.offsetTop - el.clientHeight / 2 + li.clientHeight / 2;
  }
  useEffect(() => {
    if (open) setActive(initialIndex());
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // A click outside closes it.
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("pointerdown", down);
    return () => window.removeEventListener("pointerdown", down);
  }, [open]);

  function choose(i: number) {
    const o = options[i];
    onChange(o.mins == null ? "" : toValue(o.mins));
    setOpen(false);
    button.current?.focus();
  }

  function onKey(e: KeyboardEvent) {
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }
    const move = (to: number) => {
      const i = Math.max(0, Math.min(options.length - 1, to));
      setActive(i);
      (list.current?.children[i] as HTMLElement | undefined)?.scrollIntoView({ block: "nearest" });
    };
    if (e.key === "ArrowDown") (e.preventDefault(), move(active + 1));
    else if (e.key === "ArrowUp") (e.preventDefault(), move(active - 1));
    else if (e.key === "PageDown") (e.preventDefault(), move(active + 4));
    else if (e.key === "PageUp") (e.preventDefault(), move(active - 4));
    else if (e.key === "Home") (e.preventDefault(), move(0));
    else if (e.key === "End") (e.preventDefault(), move(options.length - 1));
    else if (e.key === "Enter" || e.key === " ") (e.preventDefault(), choose(active));
    else if (e.key === "Escape" || e.key === "Tab") setOpen(false);
  }

  const shown = current != null ? timeLabel(current) : null;

  return (
    <div ref={wrap} className={inline ? "relative" : "field relative flex min-w-0 flex-1 flex-col gap-2"}>
      <button
        ref={button}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-label={`${label}${required ? " (required)" : ""}: ${shown ?? "none"}`}
        aria-invalid={error ? true : undefined}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={onKey}
        className={
          inline
            ? `-my-1 -mr-2 inline-flex items-center gap-2 rounded px-2 py-1 text-base hover:bg-surface-subtle focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-border ${
                error ? "text-danger-fg" : ""
              }`
            : `field-box has-icon flex min-h-12 w-full items-center gap-3 rounded border bg-surface px-4 text-left text-lg focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[#5b5bd6] ${
                error ? "border-danger-border" : "border-line"
              }`
        }
      >
        {!inline && (
          <span aria-hidden="true" className="field-icon shrink-0 text-fg-icon [&>svg]:size-6">
            <Clock />
          </span>
        )}
        <span className={shown ? "text-fg" : "text-fg-muted"}>{shown ?? placeholder}</span>
        {inline && <ChevronDown aria-hidden="true" className="shrink-0 text-fg-muted" />}
      </button>
      {open && (
        <ul
          ref={listMounted}
          id={`${id}-list`}
          role="listbox"
          aria-label={label}
          aria-activedescendant={`${id}-opt-${active}`}
          tabIndex={-1}
          className={`absolute ${inline ? "right-0" : "left-0"} top-full z-40 mt-1 max-h-60 w-max min-w-full overflow-y-auto rounded-card border border-line bg-surface py-1 shadow-lift`}
        >
          {options.map((o, i) => (
            <li
              key={`${o.mins ?? "none"}`}
              id={`${id}-opt-${i}`}
              role="option"
              aria-selected={i === selectedIndex}
              onPointerEnter={() => setActive(i)}
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => choose(i)}
              className={`cursor-pointer whitespace-nowrap px-4 py-2 text-base ${
                i === active ? "bg-surface-subtle" : ""
              } ${i === selectedIndex ? "font-medium text-fg" : "text-fg"}`}
            >
              {o.text}
            </li>
          ))}
        </ul>
      )}
      {error && !inline && <p className="text-base text-danger-fg">{error}</p>}
    </div>
  );
}
