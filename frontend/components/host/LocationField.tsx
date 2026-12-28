"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Link2, MapPin, Video } from "lucide-react";
import { mapEmbedUrl } from "@/lib/share";
import { meetingApp, meetingUrl } from "@/lib/place";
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
  // "Add a virtual meeting link": a dialog to paste it into.
  const [linkOpen, setLinkOpen] = useState(false);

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
  function openLink() {
    setOpen(false);
    setActive(-1);
    setLinkOpen(true);
  }
  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(matches.length, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(-1, i - 1));
    } else if (e.key === "Enter" && open && active >= 0) {
      e.preventDefault();
      if (matches[active]) choose(matches[active]);
      else openLink();
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  const showMenu = open;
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
          <button
            type="button"
            id={`${id}-opt-${matches.length}`}
            onPointerEnter={() => setActive(matches.length)}
            onClick={openLink}
            className={`flex w-full items-center gap-3 px-4 py-2 text-left text-base text-fg ${
              active === matches.length ? "bg-surface-subtle" : ""
            }`}
          >
            <Video aria-hidden="true" className="shrink-0 text-fg-muted" />
            Add a virtual meeting link
          </button>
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
      {linkOpen && (
        <MeetingLinkModal
          initial={virtual ? value : ""}
          onClose={() => {
            setLinkOpen(false);
            input.current?.focus();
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
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          save();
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
          <Button type="submit" variant="primary">
            Add link
          </Button>
          <Button onClick={onClose}>Cancel</Button>
        </div>
      </form>
    </Modal>
  );
}
