"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Info, MapPin, Video } from "lucide-react";
import { mapEmbedUrl } from "@/lib/share";
import { meetingApp, meetingUrl } from "@/lib/place";
import { RequiredMark } from "@/components/AdminTable";

/** A meeting link or a word like "online": the event is virtual. */
const VIRTUAL =
  /(https?:\/\/|meet\.google|zoom\.us|teams\.(microsoft|live)\.com|webex\.com|\b(online|virtual|zoom|teams|google meet|webex|skype)\b)/i;

export function looksVirtual(text: string): boolean {
  return VIRTUAL.test(text);
}

/** "South Campus Hall, Waterloo, Canada" → ["South Campus Hall", "Waterloo, Canada"]. */
function splitPlace(place: string): [string, string] {
  const m = /^(.+?)(?:\s*[-–:]\s+|,\s*)(.+)$/.exec(place);
  return m ? [m[1], m[2]] : [place, ""];
}

/**
 * Where an event is, as one box (like a calendar app): a street address or
 * building, or a meeting link — "Enter location or virtual link". Focused, it
 * offers the organization's recent locations and a note about pasting a
 * meeting link. What's typed decides the venue: a link (or "online") makes
 * it virtual (`onChange(text, virtual)`). An in-person place shows a map of
 * it under the box; a meeting link says what members will see.
 */
export function LocationField({
  value,
  virtual,
  onChange,
  recent,
  error,
}: {
  value: string;
  virtual: boolean;
  onChange: (text: string, virtual: boolean) => void;
  /** The organization's earlier in-person locations, newest first. */
  recent: string[];
  error?: string | null;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const input = useRef<HTMLInputElement>(null);

  const typed = value.trim().toLowerCase();
  const matches = recent
    .filter((p) => p.toLowerCase() !== typed && (!typed || p.toLowerCase().includes(typed)))
    .slice(0, 5);

  // The map follows the address once typing pauses, not on every key.
  const [mapFor, setMapFor] = useState(virtual ? "" : value.trim());
  useEffect(() => {
    const t = window.setTimeout(() => setMapFor(virtual ? "" : value.trim()), 700);
    return () => window.clearTimeout(t);
  }, [value, virtual]);

  const link = virtual ? meetingUrl({ is_virtual: true, location: value }) : null;

  function set(text: string) {
    onChange(text, looksVirtual(text));
  }
  function choose(place: string) {
    set(place);
    setMapFor(place);
    setOpen(false);
    setActive(-1);
  }
  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(matches.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(-1, i - 1));
    } else if (e.key === "Enter" && open && active >= 0 && matches[active]) {
      e.preventDefault();
      choose(matches[active]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  const showMenu = open && (matches.length > 0 || !value.trim());
  // Hidden only while the menu is actually over it.
  const map = mapFor && !showMenu ? mapEmbedUrl(mapFor) : null;

  return (
    <div className="field relative flex flex-col gap-2">
      <label htmlFor={`${id}-input`} className="field-label text-lg font-medium text-fg">
        Location
        <RequiredMark />
      </label>
      <div
        className={`field-box has-icon flex min-h-12 items-center gap-3 rounded border bg-surface px-4 focus-within:outline focus-within:outline-[3px] focus-within:outline-offset-2 focus-within:outline-[#5b5bd6] ${
          error ? "border-danger-border" : "border-line"
        }`}
      >
        <span aria-hidden="true" className="field-icon shrink-0 text-fg-icon [&>svg]:size-6">
          {virtual ? <Video /> : <MapPin />}
        </span>
        <input
          ref={input}
          id={`${id}-input`}
          role="combobox"
          aria-expanded={showMenu}
          aria-controls={`${id}-menu`}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${id}-opt-${active}` : undefined}
          aria-invalid={error ? true : undefined}
          autoComplete="off"
          required
          value={value}
          placeholder="Enter location or virtual link"
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onChange={(e) => {
            set(e.target.value);
            setOpen(true);
            setActive(-1);
          }}
          onKeyDown={onKey}
          className="min-w-0 flex-1 bg-transparent text-lg text-fg placeholder:text-fg-muted focus-visible:outline-none"
        />
      </div>

      {showMenu && (
        <div
          id={`${id}-menu`}
          // Clicks inside don't blur the box first.
          onPointerDown={(e) => e.preventDefault()}
          className="absolute left-0 right-0 top-full z-40 mt-1 overflow-hidden rounded-card border border-line bg-surface py-2 shadow-lift"
        >
          {matches.length > 0 && (
            <>
              <p className="px-4 pb-1 pt-1 text-sm text-fg-muted">Recent locations</p>
              <ul role="listbox" aria-label="Recent locations">
                {matches.map((place, i) => {
                  const [name, rest] = splitPlace(place);
                  return (
                    <li
                      key={place}
                      id={`${id}-opt-${i}`}
                      role="option"
                      aria-selected={i === active}
                      onPointerEnter={() => setActive(i)}
                      onClick={() => choose(place)}
                      className={`flex cursor-pointer items-start gap-3 px-4 py-2 ${
                        i === active ? "bg-surface-subtle" : ""
                      }`}
                    >
                      <MapPin aria-hidden="true" className="mt-0.5 shrink-0 text-fg-muted" />
                      <span className="flex min-w-0 flex-col">
                        <span className="truncate text-base text-fg">{name}</span>
                        {rest && <span className="truncate text-sm text-fg-muted">{rest}</span>}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
          <p className="px-4 pb-1 pt-2 text-sm text-fg-muted">Virtual events</p>
          <p className="flex items-start gap-3 px-4 py-1 text-sm text-fg-muted">
            <Info aria-hidden="true" className="mt-0.5 shrink-0" />
            Have a meeting link (Zoom, Google Meet, Teams)? Paste it above.
          </p>
        </div>
      )}

      {error && <p className="text-base text-danger-fg">{error}</p>}

      {/* What members will see: a map of the place, or the meeting. */}
      {map && (
        <iframe
          src={map}
          title={`Map of ${mapFor}`}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          className="h-48 w-full rounded-card border border-line-card"
        />
      )}
      {virtual && (
        <p className="flex items-center gap-2 text-base text-fg-muted">
          <Video aria-hidden="true" className="shrink-0" />
          {link
            ? `Virtual event — members will see "${meetingApp(link) ? `Join with ${meetingApp(link)}` : "Join online"}".`
            : "Virtual event. Paste the meeting link when you have it."}
        </p>
      )}
    </div>
  );
}
