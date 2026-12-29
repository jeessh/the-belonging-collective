"use client";

import { useEffect, useRef, useState } from "react";
import { Clock } from "lucide-react";
import { RequiredMark } from "@/components/AdminTable";
import { TimeSelect, timeLabel } from "@/components/host/TimeSelect";

function minutes(v: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(v);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** 75 → "1 hr 15 mins", 120 → "2 hrs", 45 → "45 mins" — no decimals. */
function duration(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const hrs = h ? `${h} ${h === 1 ? "hr" : "hrs"}` : "";
  const min = m ? `${m} ${m === 1 ? "min" : "mins"}` : "";
  return [hrs, min].filter(Boolean).join(" ") || "0 mins";
}

/**
 * The event form's time, as a card beside the Date card (same look, no
 * edge of its own — the form's wrapper draws it): "Add time *" over
 * "Start and end time", then "2:30pm – 4:00pm" over how long. Pressed, a
 * panel under it holds the start and end menus (every 15 minutes; the
 * end's list starts at the start, with durations) and Done.
 */
export function TimeCard({
  start,
  end,
  onStart,
  onEnd,
  startError,
  endError,
}: {
  start: string;
  end: string;
  onStart: (v: string) => void;
  onEnd: (v: string) => void;
  startError?: string | null;
  endError?: string | null;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      // A time menu open inside answers Escape itself first.
      if (e.key === "Escape" && !wrap.current?.querySelector('[role="listbox"]')) {
        setOpen(false);
        button.current?.focus();
      }
    };
    window.addEventListener("pointerdown", down);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("keydown", key);
    };
  }, [open]);

  const a = minutes(start);
  const b = minutes(end);
  const title = a == null ? null : b == null ? timeLabel(a) : `${timeLabel(a)} – ${timeLabel(b)}`;
  const sub =
    a == null
      ? "Start and end time"
      : b == null
        ? "No end time"
        : duration((b - a + 1440) % 1440 || 1440);

  return (
    <div ref={wrap} className="relative">
      <button
        ref={button}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Time (required): ${title ?? "not set"}`}
        aria-invalid={startError || endError ? true : undefined}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-start gap-3 rounded-card px-4 py-3 text-left transition-colors hover:bg-surface-subtle focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-[#5b5bd6]"
      >
        <Clock aria-hidden="true" className="mt-0.5 shrink-0 text-fg-muted" />
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="truncate text-lg font-medium text-fg">
            {title ?? (
              <>
                Add time
                <RequiredMark />
              </>
            )}
          </span>
          <span className="truncate text-base text-fg-muted">{sub}</span>
        </span>
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="Choose the time"
          className="absolute left-0 top-full z-40 mt-1 flex w-[19rem] flex-col gap-2 rounded-card border border-line bg-surface p-3 shadow-lift"
        >
          {(
            [
              { key: "start", label: "Start time", required: true, value: start, from: undefined, onChange: onStart, error: startError },
              { key: "end", label: "End time", required: false, value: end, from: start || undefined, onChange: onEnd, error: endError },
            ] as const
          ).map((row) => (
            <div key={row.key} className="flex items-center justify-between gap-3 px-1">
              <span className="flex shrink-0 items-center gap-2 text-sm text-fg">
                <Clock aria-hidden="true" className="shrink-0 text-fg-muted" />
                <span>
                  {row.label}
                  {row.required && <RequiredMark />}
                </span>
              </span>
              <TimeSelect
                inline
                label={row.label}
                placeholder="Choose"
                required={row.required}
                from={row.from}
                value={row.value}
                error={row.error}
                onChange={row.onChange}
              />
            </div>
          ))}
          <div className="mt-1 flex justify-end border-t border-line-card pt-2">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                button.current?.focus();
              }}
              className="rounded-control px-3 py-1 text-sm font-medium text-fg hover:bg-surface-subtle"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
