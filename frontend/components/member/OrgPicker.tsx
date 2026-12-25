"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";

export type OrgOption = { id: string; name: string; logo?: string | null };

/**
 * The feed's heading, as a menu: "All events" by default, or one
 * non-profit's events. The heading says which is showing, so the member
 * always knows whose events they're looking at.
 */
export function OrgPicker({
  orgs,
  selected,
  onSelect,
  headingClassName,
}: {
  orgs: OrgOption[];
  /** Null: every organization. */
  selected: OrgOption | null;
  onSelect: (org: OrgOption | null) => void;
  headingClassName: string;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // "KW Hab's Events" — "Families' Events" for a name ending in s.
  const label = selected
    ? `${selected.name}${/s$/i.test(selected.name) ? "’" : "’s"} Events`
    : "All Events";
  // A long name steps the heading down a size so it fits on a line or two.
  const long = label.length > 26;
  const choose = (org: OrgOption | null) => {
    onSelect(org);
    setOpen(false);
    buttonRef.current?.focus();
  };
  const item =
    "flex min-h-12 w-full items-center gap-3 px-4 text-left text-lg text-fg transition-colors hover:bg-surface-subtle focus-visible:bg-surface-subtle focus-visible:outline-none";

  return (
    <div ref={wrapRef} className="relative min-w-0 max-w-full">
      <h1
        className={`${headingClassName} ${
          long
            ? "!text-2xl max-sm:!text-[calc(1.25rem*var(--text-scale,1))] lg:!text-[calc(1.625rem*var(--text-scale,1))]"
            : ""
        }`}
      >
        <button
          ref={buttonRef}
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label={`${label}. Choose which non-profit's events to show`}
          title={label}
          // -mx-2 / px-2 give the hover fill room around the words without moving
          // them; the max width adds those 16px back, or they came out of the
          // label and "All Events" was cut short.
          className="-mx-2 flex max-w-[calc(100%+1rem)] items-center gap-2 rounded-control px-2 text-left transition-colors hover:bg-surface-subtle"
        >
          {/* Always one line: a long name first steps the text down a size,
              then is cut off with "…" (the full name is the button's title
              and its accessible name). */}
          <span className="min-w-0 truncate">{label}</span>
          <ChevronDown aria-hidden="true" className="size-7 shrink-0 text-fg-icon" />
        </button>
      </h1>

      {open && (
        <div
          role="menu"
          aria-label="Show events from"
          className="absolute left-0 top-full z-40 mt-2 max-h-[60vh] w-max min-w-[16rem] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-card border border-line bg-surface py-2 shadow-lift"
        >
          <button
            type="button"
            role="menuitemradio"
            aria-checked={!selected}
            autoFocus
            onClick={() => choose(null)}
            className={item}
          >
            <span className="flex-1">All non-profits</span>
            {!selected && <Check aria-hidden="true" className="size-5 text-fg-icon" />}
          </button>
          {orgs.map((org) => (
            <button
              key={org.id}
              type="button"
              role="menuitemradio"
              aria-checked={selected?.id === org.id}
              onClick={() => choose(org)}
              className={item}
            >
              {org.logo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={org.logo} alt="" className="size-6 shrink-0 rounded-full object-cover" />
              ) : (
                <span aria-hidden="true" className="size-6 shrink-0" />
              )}
              <span className="flex-1">{org.name}</span>
              {selected?.id === org.id && <Check aria-hidden="true" className="size-5 text-fg-icon" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
