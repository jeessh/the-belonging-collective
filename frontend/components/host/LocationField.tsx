"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Info, Link2, MapPin, Video } from "lucide-react";
import { mapEmbedUrl } from "@/lib/share";
import { searchPlaces, type PlaceSuggestion } from "@/lib/placeSearch";
import { meetingApp, meetingUrl, shortUrl } from "@/lib/place";
import { RequiredMark } from "@/components/AdminTable";
import { Modal } from "@/components/Modal";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";

/** A meeting link or a word like "online": the event is virtual. */
const VIRTUAL =
  /(https?:\/\/|meet\.google|zoom\.us|teams\.(microsoft|live)\.com|webex\.com|\b(online|virtual|zoom|teams|google meet|webex|skype)\b)/i;

export function looksVirtual(text: string): boolean {
  return VIRTUAL.test(text);
}

/** "South Campus Hall, Waterloo, Canada" → ["South Campus Hall", "Waterloo, Canada"]. */
function splitPlace(place: string): [string, string] {
  // The first comma, so "Library - Main, 85 Queen St" keeps its whole name;
  // a dash or colon only when there's no comma.
  const m = /^(.+?),\s*(.+)$/.exec(place) ?? /^(.+?)\s*[-–:]\s+(.+)$/.exec(place);
  return m ? [m[1], m[2]] : [place, ""];
}

/**
 * Where an event is, as one box (like a calendar app): a street address or
 * building, or a meeting link — "Enter location or virtual link". Focused, it
 * offers the organization's recent locations and a note about pasting a
 * meeting link. What's typed decides the venue: a link (or "online") makes
 * it virtual (`onChange(text, virtual)`). An in-person place shows a map of
 * it under the box; a meeting link says what members will see.
 *
 * At rest it's a card, not a box to type in (after Luma's): the pin, "Add
 * event location" and "In-person location or virtual link" under it — or,
 * once set, the place (name over the rest of the address) or the meeting
 * ("Join with Google Meet" over its address). Pressing it turns the card
 * into the box, focused; leaving the box turns it back.
 */
export function LocationField({
  value,
  virtual,
  onChange,
  recent,
  error,
  flush = false,
}: {
  value: string;
  virtual: boolean;
  onChange: (text: string, virtual: boolean) => void;
  /** The organization's earlier in-person locations, newest first. */
  recent: string[];
  error?: string | null;
  /** A row of a box (the event form's Date + Location box): no edge or
   *  corners of its own; the map and notes sit inside it, padded. */
  flush?: boolean;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const input = useRef<HTMLInputElement>(null);
  const card = useRef<HTMLButtonElement>(null);
  // The card, or the box being typed in.
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    if (editing) input.current?.focus();
  }, [editing]);
  // "Add a virtual meeting link": a dialog to paste it into.
  const [linkOpen, setLinkOpen] = useState(false);

  const typed = value.trim().toLowerCase();
  const matches = recent
    .filter((p) => p.toLowerCase() !== typed && (!typed || p.toLowerCase().includes(typed)))
    .slice(0, 5);

  // Places near what's typed (lib/placeSearch), while the panel is open
  // and it isn't a meeting link; a pause in typing, not every key.
  const [suggested, setSuggested] = useState<PlaceSuggestion[]>([]);
  useEffect(() => {
    if (!editing || virtual || value.trim().length < 3) {
      setSuggested([]);
      return;
    }
    const ctl = new AbortController();
    const t = window.setTimeout(() => {
      void searchPlaces(value, ctl.signal).then((found) => {
        if (!ctl.signal.aborted)
          setSuggested(found.filter((f) => f.full.toLowerCase() !== typed));
      });
    }, 300);
    return () => {
      window.clearTimeout(t);
      ctl.abort();
    };
  }, [value, editing, virtual, typed]);
  // Every choice in the panel, in order: suggestions, then recent places
  // (the virtual-link row comes after them, at index places.length).
  const places = [...suggested.map((p) => p.full), ...matches];

  // The map shows the place last settled on: it stays put while the panel
  // is open (typing doesn't blank or move it) and follows once it closes —
  // at once for a picked place (`choose`), after a pause otherwise.
  const [mapFor, setMapFor] = useState(virtual ? "" : value.trim());
  useEffect(() => {
    if (editing) return;
    const t = window.setTimeout(() => setMapFor(virtual ? "" : value.trim()), 700);
    return () => window.clearTimeout(t);
  }, [value, virtual, editing]);

  const link = virtual ? meetingUrl({ is_virtual: true, location: value }) : null;

  function set(text: string) {
    onChange(text, looksVirtual(text));
  }
  function choose(place: string) {
    set(place);
    setMapFor(place);
    setOpen(false);
    setActive(-1);
    setEditing(false);
  }
  function openLink() {
    setOpen(false);
    setActive(-1);
    setLinkOpen(true);
  }
  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(places.length, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(-1, i - 1));
    } else if (e.key === "Enter" && open && active >= 0) {
      e.preventDefault();
      if (places[active]) choose(places[active]);
      else openLink();
    } else if (e.key === "Escape") {
      setOpen(false);
      setEditing(false);
      window.setTimeout(() => card.current?.focus(), 0);
    }
  }

  const showMenu = editing;
  // Kept while editing (the panel opens over it).
  const map = mapFor ? mapEmbedUrl(mapFor) : null;

  return (
    // Flush: the edge goes on the card alone (the form's wrapper would put
    // it round everything), so the map sits below it, outside.
    <div className={`field relative flex flex-col gap-2 ${flush ? "!gap-y-3 !rounded-none !border-0" : ""}`}>
      {/* Named for screen readers; the card says it on screen. */}
      <label htmlFor={`${id}-input`} className="sr-only">
        Location (required)
      </label>
      {/* The card, and under it — while it's pressed — a panel (after
          Luma's): the box to type in on top, then recent locations, the
          virtual option and a note about pasting a link. */}
      <div
        className={
          flush ? `relative rounded-card border ${error ? "border-danger-border" : "border-line-card"}` : "relative"
        }
      >
        <button
          ref={card}
          type="button"
          aria-label={`Location (required): ${value.trim() || "not set"}`}
          aria-invalid={error ? true : undefined}
          aria-expanded={editing}
          // While open, a press on the card mustn't blur the box (which
          // closes it) before the click toggles it.
          onPointerDown={(e) => editing && e.preventDefault()}
          onClick={() => setEditing((v) => !v)}
          className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-subtle focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[#5b5bd6] ${
            flush ? "bg-transparent" : `rounded-card border bg-surface ${error ? "border-danger-border" : "border-line-card"}`
          }`}
        >
          <span aria-hidden="true" className="mt-0.5 shrink-0 text-fg-muted [&>svg]:size-5">
            {virtual ? <Video /> : <MapPin />}
          </span>
          <span className="flex min-w-0 flex-col gap-0.5">
            {(() => {
              const v = value.trim();
              if (!v)
                return (
                  <>
                    <span className="text-lg font-medium text-fg">
                      Add event location
                      <RequiredMark />
                    </span>
                    <span className="text-base text-fg-muted">In-person location or virtual link</span>
                  </>
                );
              if (virtual) {
                const app = link ? meetingApp(link) : null;
                return (
                  <>
                    <span className="truncate text-lg font-medium text-fg">
                      {link ? (app ? `Join with ${app}` : "Join online") : v}
                    </span>
                    <span className="truncate text-base text-fg-muted">
                      {link ? shortUrl(link) : "Virtual event"}
                    </span>
                  </>
                );
              }
              const [name, rest] = splitPlace(v);
              return (
                <>
                  <span className="truncate text-lg font-medium text-fg">{name}</span>
                  {/* Typed, not picked from the suggestions: no address line. */}
                  <span className="truncate text-base text-fg-muted">{rest || "Custom address"}</span>
                </>
              );
            })()}
          </span>
        </button>
        {editing && (
          <div
            id={`${id}-menu`}
            // Clicks inside don't blur the box first (the box itself aside).
            onPointerDown={(e) => {
              if (e.target !== input.current) e.preventDefault();
            }}
            className="absolute left-0 right-0 top-full z-40 mt-2 overflow-hidden rounded-card border border-line-card bg-surface shadow-lift"
          >
            <div className="border-b border-line-card">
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
                onBlur={() => {
                  setOpen(false);
                  setEditing(false);
                }}
                onChange={(e) => {
                  set(e.target.value);
                  setOpen(true);
                  setActive(-1);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !(open && active >= 0)) {
                    // Done typing: back to the card (and never submit the form).
                    e.preventDefault();
                    setEditing(false);
                    window.setTimeout(() => card.current?.focus(), 0);
                    return;
                  }
                  onKey(e);
                }}
                className="w-full bg-transparent px-4 py-3 text-lg text-fg placeholder:text-fg-muted focus-visible:outline-none"
              />
            </div>
            <div className="py-2">
              {suggested.length > 0 && (
                <>
                  <p className="px-4 pb-1 pt-1 text-sm text-fg-muted">Suggestions</p>
                  <ul role="listbox" aria-label="Suggested places">
                    {suggested.map((place, i) => (
                      <li
                        key={place.full}
                        id={`${id}-opt-${i}`}
                        role="option"
                        aria-selected={i === active}
                        onPointerEnter={() => setActive(i)}
                        onClick={() => choose(place.full)}
                        className={`flex cursor-pointer items-start gap-3 px-4 py-2 ${
                          i === active ? "bg-surface-subtle" : ""
                        }`}
                      >
                        <MapPin aria-hidden="true" className="mt-0.5 shrink-0 text-fg-muted" />
                        <span className="flex min-w-0 flex-col">
                          <span className="truncate text-base text-fg">{place.name}</span>
                          {place.address && (
                            <span className="truncate text-sm text-fg-muted">{place.address}</span>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {matches.length > 0 && (
                <>
                  <p className="px-4 pb-1 pt-1 text-sm text-fg-muted">Recent locations</p>
                  <ul role="listbox" aria-label="Recent locations">
                    {matches.map((place, j) => {
                      const [name, rest] = splitPlace(place);
                      // After the suggestions, in the keyboard's order.
                      const i = suggested.length + j;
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
              <p className="px-4 pb-1 pt-2 text-sm text-fg-muted">Virtual options</p>
              <button
                type="button"
                id={`${id}-opt-${places.length}`}
                onPointerEnter={() => setActive(places.length)}
                onClick={openLink}
                className={`flex w-full items-center gap-3 px-4 py-2 text-left text-base text-fg ${
                  active === places.length ? "bg-surface-subtle" : ""
                }`}
              >
                <Video aria-hidden="true" className="shrink-0 text-fg-muted" />
                Add a virtual meeting link
              </button>
            </div>
            <p className="flex items-center gap-2 px-4 pb-3 pt-1 text-sm text-fg-muted">
              <Info aria-hidden="true" className="shrink-0" />
              If you have a virtual event link, you can enter or paste it above.
            </p>
          </div>
        )}
      </div>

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
      {linkOpen && (
        <MeetingLinkModal
          initial={virtual ? value : ""}
          onClose={() => {
            setLinkOpen(false);
            card.current?.focus();
          }}
          onSave={(link) => {
            onChange(link, true);
            setLinkOpen(false);
          }}
        />
      )}
    </div>
  );
}

/** Paste a meeting link: Zoom, Google Meet, Teams… The event becomes virtual. */
function MeetingLinkModal({
  initial,
  onSave,
  onClose,
}: {
  initial: string;
  onSave: (link: string) => void;
  onClose: () => void;
}) {
  const [link, setLink] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  function save() {
    const v = link.trim();
    // A web address: something.something, with or without https://.
    if (!/^(https?:\/\/)?[\w-]+(\.[\w-]+)+(\/\S*)?$/i.test(v)) {
      setError("Paste the full meeting link, like https://meet.google.com/abc-defg-hij.");
      return;
    }
    onSave(/^https?:\/\//i.test(v) ? v : `https://${v}`);
  }
  return (
    <Modal title="Virtual event link" size="md" snug onClose={onClose}>
      {/* Not a <form>: this renders inside the event form, and a nested
          form's Enter would publish the event. */}
      <div
        onKeyDown={(e) => {
          if (e.key === "Enter" && e.target instanceof HTMLInputElement) {
            e.preventDefault();
            save();
          }
        }}
        className="mt-2 flex flex-col gap-5"
      >
        <p className="text-base text-fg-muted">
          Paste the link to your Zoom, Google Meet or Teams meeting. Members will see a
          &ldquo;Join&rdquo; link on the event.
        </p>
        <TextField
          label="Meeting link"
          autoFocus
          inputMode="url"
          autoComplete="off"
          icon={<Link2 />}
          placeholder="https://meet.google.com/…"
          value={link}
          error={error}
          onChange={(e) => {
            setLink(e.target.value);
            setError(null);
          }}
        />
        <div className="modal-footer flex gap-3 [&>*]:flex-1">
          <Button variant="primary" onClick={save}>
            Add link
          </Button>
          <Button onClick={onClose}>Cancel</Button>
        </div>
      </div>
    </Modal>
  );
}
