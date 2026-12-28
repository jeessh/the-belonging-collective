"use client";

import { useId } from "react";
import { Clock } from "lucide-react";

/**
 * A time as three dropdowns — hour, minute, AM / PM — inside one box, so
 * minutes can only be 00, 05, 10 … 55 (the browser's time box let any
 * minute be typed, whatever its `step`). `value` is "HH:MM" (24-hour) or
 * "" for none. A time already saved off the 5-minute grid (an import's
 * 9:22) keeps its minute as an extra choice, so opening the form never
 * changes it.
 */
export function TimeSelect({
  label,
  value,
  onChange,
  required = false,
  error,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  required?: boolean;
  error?: string | null;
}) {
  const id = useId();
  const [h24, m] = value ? value.split(":").map(Number) : [NaN, NaN];
  const has = !Number.isNaN(h24);
  const hour12 = has ? ((h24 + 11) % 12) + 1 : "";
  const minute = has ? m : "";
  const pm = has ? h24 >= 12 : false;

  const minutes = Array.from({ length: 12 }, (_, i) => i * 5);
  if (has && m % 5 !== 0) minutes.push(m), minutes.sort((a, b) => a - b);

  // Any change fills the rest from what's there (or a sensible default),
  // so picking just an hour gives a whole time.
  function update(part: { hour?: number; minute?: number; pm?: boolean }) {
    const h = part.hour ?? (has ? (hour12 as number) : 9);
    const mm = part.minute ?? (has ? (minute as number) : 0);
    const p = part.pm ?? (has ? pm : h < 8 || h === 12);
    const out = (h % 12) + (p ? 12 : 0);
    onChange(`${String(out).padStart(2, "0")}:${String(mm).padStart(2, "0")}`);
  }

  const sel =
    "min-w-0 appearance-none bg-transparent text-lg text-fg focus-visible:outline-none cursor-pointer";

  return (
    <div className="field flex min-w-0 flex-1 flex-col gap-2">
      <span id={`${id}-label`} className="sr-only">
        {label}
        {required ? " (required)" : ""}
      </span>
      <div
        role="group"
        aria-labelledby={`${id}-label`}
        aria-invalid={error ? true : undefined}
        className={`field-box has-icon flex min-h-12 items-center gap-2 rounded border bg-surface px-4 focus-within:outline focus-within:outline-[3px] focus-within:outline-offset-2 focus-within:outline-[#5b5bd6] ${
          error ? "border-danger-border" : "border-line"
        }`}
      >
        <span aria-hidden="true" className="field-icon shrink-0 text-fg-icon [&>svg]:size-6">
          <Clock />
        </span>
        <select
          aria-label={`${label}: hour`}
          className={sel}
          value={hour12}
          onChange={(e) =>
            e.target.value === "" ? onChange("") : update({ hour: Number(e.target.value) })
          }
        >
          <option value="">--</option>
          {Array.from({ length: 12 }, (_, i) => i + 1).map((h) => (
            <option key={h} value={h}>
              {String(h).padStart(2, "0")}
            </option>
          ))}
        </select>
        <span aria-hidden="true" className="text-fg-muted">
          :
        </span>
        <select
          aria-label={`${label}: minutes`}
          className={sel}
          value={minute}
          onChange={(e) => update({ minute: Number(e.target.value) })}
        >
          {!has && <option value="">--</option>}
          {minutes.map((mm) => (
            <option key={mm} value={mm}>
              {String(mm).padStart(2, "0")}
            </option>
          ))}
        </select>
        <select
          aria-label={`${label}: AM or PM`}
          className={sel}
          value={has ? (pm ? "pm" : "am") : ""}
          onChange={(e) => update({ pm: e.target.value === "pm" })}
        >
          {!has && <option value="">--</option>}
          <option value="am">AM</option>
          <option value="pm">PM</option>
        </select>
      </div>
      {error && <p className="text-base text-danger-fg">{error}</p>}
    </div>
  );
}
