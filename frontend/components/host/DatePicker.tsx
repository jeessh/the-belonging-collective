"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { RequiredMark } from "@/components/AdminTable";

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

/** "2026-12-28" → a local Date (noon, so no time zone shifts the day). */
function parse(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12) : null;
}
function iso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12);
}
function addMonths(d: Date, n: number): Date {
  const target = new Date(d.getFullYear(), d.getMonth() + n, 1, 12);
  const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  return new Date(target.getFullYear(), target.getMonth(), Math.min(d.getDate(), last), 12);
}
const same = (a: Date | null, b: Date | null) => !!a && !!b && iso(a) === iso(b);

/**
 * A date, the platform's way: a box showing "Mon, Dec 28, 2026" that opens
 * a month calendar under it (8px corners, the cyan for the chosen day, a
 * ring for today). Keyboard: arrows move a day / week, Page Up / Down a
 * month, Home / End the week, Enter picks, Escape closes. `value` is
 * "YYYY-MM-DD" or "".
 */
export function DatePicker({
  label,
  value,
  onChange,
  required = false,
  error,
  placeholder = "Choose a date",
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  required?: boolean;
  error?: string | null;
  placeholder?: string;
}) {
  const id = useId();
  const selected = parse(value);
  const today = new Date();
  const [open, setOpen] = useState(false);
  // The day the keyboard is on, and so the month showing.
  const [focus, setFocus] = useState<Date>(selected ?? today);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const grid = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) setFocus(parse(value) ?? new Date());
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // The focused day takes keyboard focus as it moves.
  useEffect(() => {
    if (!open) return;
    grid.current?.querySelector<HTMLButtonElement>(`[data-day="${iso(focus)}"]`)?.focus();
  }, [open, focus]);

  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("pointerdown", down);
    return () => window.removeEventListener("pointerdown", down);
  }, [open]);

  function pick(d: Date) {
    onChange(iso(d));
    setOpen(false);
    button.current?.focus();
  }

  function onGridKey(e: KeyboardEvent) {
    const moves: Record<string, () => Date> = {
      ArrowLeft: () => addDays(focus, -1),
      ArrowRight: () => addDays(focus, 1),
      ArrowUp: () => addDays(focus, -7),
      ArrowDown: () => addDays(focus, 7),
      PageUp: () => addMonths(focus, -1),
      PageDown: () => addMonths(focus, 1),
      Home: () => addDays(focus, -focus.getDay()),
      End: () => addDays(focus, 6 - focus.getDay()),
    };
    if (moves[e.key]) {
      e.preventDefault();
      setFocus(moves[e.key]());
    } else if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
      button.current?.focus();
    }
  }

  // The month's weeks, Sunday first, padded with the neighbouring months.
  const first = new Date(focus.getFullYear(), focus.getMonth(), 1, 12);
  const start = addDays(first, -first.getDay());
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const weeks = days[35].getMonth() !== focus.getMonth() ? 5 : 6;

  const shown = selected
    ? selected.toLocaleDateString("en-CA", {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : null;
  const monthTitle = focus.toLocaleDateString("en-CA", { month: "long", year: "numeric" });

  return (
    <div ref={wrap} className="field relative flex min-w-0 flex-col gap-2">
      <label htmlFor={`${id}-button`} className="field-label text-lg font-medium text-fg">
        {label}
        {required && <RequiredMark />}
      </label>
      <button
        ref={button}
        id={`${id}-button`}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-invalid={error ? true : undefined}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setOpen(true);
          }
        }}
        className={`field-box has-icon flex min-h-12 w-full items-center gap-3 rounded border bg-surface px-4 text-left text-lg focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[#5b5bd6] ${
          error ? "border-danger-border" : "border-line"
        }`}
      >
        <span aria-hidden="true" className="field-icon shrink-0 text-fg-icon [&>svg]:size-6">
          <CalendarDays />
        </span>
        <span className={shown ? "text-fg" : "text-fg-muted"}>{shown ?? placeholder}</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={`Choose ${label.toLowerCase()}`}
          className="absolute left-0 top-full z-40 mt-1 w-[19rem] rounded-card border border-line bg-surface p-3 shadow-lift"
        >
          <div className="mb-2 flex items-center justify-between">
            <button
              type="button"
              aria-label="Previous month"
              onClick={() => setFocus(addMonths(focus, -1))}
              className="grid size-8 place-items-center rounded-control text-fg-icon hover:bg-surface-subtle"
            >
              <ChevronLeft aria-hidden="true" />
            </button>
            <p aria-live="polite" className="text-base font-medium text-fg">
              {monthTitle}
            </p>
            <button
              type="button"
              aria-label="Next month"
              onClick={() => setFocus(addMonths(focus, 1))}
              className="grid size-8 place-items-center rounded-control text-fg-icon hover:bg-surface-subtle"
            >
              <ChevronRight aria-hidden="true" />
            </button>
          </div>
          <div ref={grid} role="grid" aria-label={monthTitle} onKeyDown={onGridKey}>
            <div role="row" className="grid grid-cols-7">
              {WEEKDAYS.map((w) => (
                <span
                  key={w}
                  role="columnheader"
                  className="grid h-8 place-items-center text-sm text-fg-muted"
                >
                  {w}
                </span>
              ))}
            </div>
            {Array.from({ length: weeks }, (_, w) => (
              <div key={w} role="row" className="grid grid-cols-7">
                {days.slice(w * 7, w * 7 + 7).map((d) => {
                  const outside = d.getMonth() !== focus.getMonth();
                  const isSel = same(d, selected);
                  const isToday = same(d, today);
                  const isFocus = same(d, focus);
                  return (
                    <span key={iso(d)} role="gridcell" aria-selected={isSel} className="p-0.5">
                      <button
                        type="button"
                        data-day={iso(d)}
                        tabIndex={isFocus ? 0 : -1}
                        aria-label={d.toLocaleDateString("en-CA", {
                          weekday: "long",
                          month: "long",
                          day: "numeric",
                          year: "numeric",
                        })}
                        aria-current={isToday ? "date" : undefined}
                        onClick={() => pick(d)}
                        className={`grid h-9 w-full place-items-center rounded-control text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-border ${
                          isSel
                            ? "border border-primary-border bg-primary-light font-medium text-fg"
                            : isToday
                              ? "border border-line font-medium text-fg hover:bg-surface-subtle"
                              : outside
                                ? "text-fg-muted/60 hover:bg-surface-subtle"
                                : "text-fg hover:bg-surface-subtle"
                        }`}
                      >
                        {d.getDate()}
                      </button>
                    </span>
                  );
                })}
              </div>
            ))}
          </div>
          <div className="mt-2 flex justify-between border-t border-line-card pt-2">
            <button
              type="button"
              onClick={() => pick(new Date())}
              className="rounded-control px-2 py-1 text-sm font-medium text-fg hover:bg-surface-subtle"
            >
              Today
            </button>
            {!required && value && (
              <button
                type="button"
                onClick={() => {
                  onChange("");
                  setOpen(false);
                }}
                className="rounded-control px-2 py-1 text-sm text-fg-muted hover:bg-surface-subtle"
              >
                Clear
              </button>
            )}
          </div>
        </div>
      )}
      {error && <p className="text-base text-danger-fg">{error}</p>}
    </div>
  );
}
