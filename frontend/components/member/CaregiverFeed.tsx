"use client";

import { CLOSED_LABEL, signUpClosed } from "@/lib/signups";
import {
  memo,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import {
  Bookmark,
  BookmarkCheck,
  X,
  AlertCircle,
  Check,
  CalendarDays,
  ClipboardPen,
  MoreHorizontal,
  ChevronDown,
  MapPin,
  Printer,
  Send,
  Trash2,
  SlidersHorizontal,
} from "lucide-react";
import type { Event } from "@/lib/api";
import { publicEventUrl } from "@/lib/share";
import { eventImage } from "@/lib/eventImage";
import { whenLine } from "@/lib/time";
import { useMediaQuery } from "@/lib/useMediaQuery";
import { Button } from "@/components/ui/Button";
import { Tooltip } from "@/components/ui/Tooltip";
import { GoingCount } from "@/components/ui/GoingCount";
import { EventTags } from "@/components/ui/EventSummary";
import { PostedBy } from "@/components/host/PostedBy";
import { SearchField } from "@/components/AdminTable";
import { ShareModal } from "@/components/member/ShareModal";
import { PrintPreview } from "@/components/member/PrintPreview";
import { EventDetails } from "@/components/member/EventDetails";
import {
  BOARD_CARD_W,
  DragHint,
  MINI_CARD,
  MiniCardFace,
  useDragHint,
} from "@/components/member/SavedSidebar";
import {
  FilterPanel,
  NO_HOST_FILTERS,
  applyHostFilters,
  type HostFilters,
} from "@/components/host/PostedEvents";
import { placeLabel } from "@/lib/place";
import { EventImg } from "@/components/ui/EventImg";

/**
 * The feed's List view (for everyone): search and Filter (a dropdown
 * holding the console's filter panel) on one row, over one card per event (the
 * console's card, restricted to what a member can do).
 * Nothing here edits a program: the card opens its details, its icons
 * shares it or adds it to Google Calendar, and Save / Unsave saves for
 * whoever "Saving for" names. A special-access program the member isn't
 * approved for has no Save here; its details offer Request access.
 */
export const CaregiverFeed = memo(function CaregiverFeed({
  events,
  saved,
  onOpen,
  onSave,
  onUnsave,
  onRegister,
  dropTarget,
  removeIcon = false,
  printIcon = false,
  saveIcon = false,
  savedTag = true,
  group,
  tools,
  going,
  onGoing,
  needsSignUp,
  onSignUp,
  isSignedUp,
  onCancelSignUp,
}: {
  /** The saved page: events the member signed up for (their button reads
      Cancel registration). */
  isSignedUp?: (event: Event) => boolean;
  onCancelSignUp?: (event: Event) => void;
  /** The saved page: a saved event the member hasn't signed up for yet,
      which needs it — a warning icon on its card. */
  needsSignUp?: (event: Event) => boolean;
  /** That icon's click: the sign-up form. */
  onSignUp?: (event: Event) => void;
  /** Drop-ins marked as going (the list view's "Mark as going"). */
  going?: Set<string>;
  /** Mark a drop-in as going, or not (it saves it too). */
  onGoing?: (event: Event, on: boolean) => void;
  /** In place of Filter, beside the search box (the saved page:
      Share and Print). */
  tools?: ReactNode;
  /** Split what's shown (after search and Filter) into titled
      sections; a `collapsed` one starts folded. Flat without it. */
  group?: (shown: Event[]) => FeedSection[];
  /** The grey "Saved" tag on saved cards — off on the saved page, where
      every card is saved. */
  savedTag?: boolean;
  /** The saved page: a Print icon on each card, for that event. */
  printIcon?: boolean;
  /** A blue Save (or Register) icon after Share and Print on a card that
      isn't saved yet. The feed's list view only. */
  saveIcon?: boolean;
  /** A saved card: a red delete icon at each card's top right takes it
      off the list, in place of the Unsave button. */
  removeIcon?: boolean;
  events: Event[];
  saved: Set<string>;
  onOpen: (event: Event) => void;
  onSave: (event: Event) => void;
  onUnsave: (event: Event) => void;
  /** An event that needs registering: ask to confirm, then register. */
  onRegister: (event: Event) => void;
  /** The saved panel: dropping a dragged card on it saves the event. */
  dropTarget?: RefObject<HTMLDivElement>;
}) {
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<HostFilters>(NO_HOST_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filterRef = useRef<HTMLDivElement>(null);
  const filterId = useId();
  // The dropdown closes on Escape or a click anywhere outside it.
  useEffect(() => {
    if (!filtersOpen) return;
    const onDown = (e: PointerEvent) => {
      if (!filterRef.current?.contains(e.target as Node)) setFiltersOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFiltersOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [filtersOpen]);
  // The feed's own order (personalized, then the server's); no Sort.
  const shown = useMemo(
    () => applyHostFilters(events, filters, query),
    [events, filters, query],
  );
  const chosen = Object.values(filters).reduce((n, ids) => n + (ids?.length ?? 0), 0);

  return (
    <div className="flex w-full min-w-0 flex-col gap-6">
      {/* Search, then Filter, on one row (stacked on a phone). */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <SearchField
          label="Search for event"
          placeholder="Search for event"
          value={query}
          onChange={setQuery}
          plain
          className="w-full min-w-0 sm:flex-1"
        />
        {tools ?? (
        <div className="flex gap-3">
          {/* A dropdown of every filter group, under the button. */}
          <div ref={filterRef} className="relative max-sm:flex-1">
            <Button
              size="lg"
              className={`w-full ${chosen > 0 ? "!border-primary-border !bg-primary-soft" : ""}`}
              leadingIcon={<SlidersHorizontal />}
              trailingIcon={
                <ChevronDown
                  className={`transition-transform ${filtersOpen ? "rotate-180" : ""}`}
                />
              }
              aria-expanded={filtersOpen}
              aria-controls={filterId}
              onClick={() => setFiltersOpen((o) => !o)}
            >
              Filter{chosen > 0 && ` (${chosen})`}
            </Button>
            {filtersOpen && (
              <div
                id={filterId}
                className="absolute right-0 top-full z-40 mt-2 max-h-[min(70vh,640px)] w-[min(280px,calc(100vw-2rem))] overflow-y-auto rounded-control bg-surface shadow-lift [&>aside]:w-full"
              >
                <FilterPanel
                  events={events}
                  filters={filters}
                  onChange={setFilters}
                  memberView
                />
              </div>
            )}
          </div>
        </div>
        )}
      </div>

      <p role="status" aria-live="polite" className="sr-only">
        {`${shown.length} of ${events.length} events shown`}
      </p>

      {shown.length === 0 ? (
        <p className="py-16 text-center text-2xl text-fg-muted">
          No events match these filters.
        </p>
      ) : (
        (() => {
          const cards = (list: Event[]) => (
            // A card lays its picture beside the text on every screen wider
            // than a phone (`sm`); on a phone the picture sits on top.
            <div className="flex flex-col gap-6 [container-type:inline-size]">
              {list.map((ev) => (
                <MemberEventCard
                  key={ev.id}
                  event={ev}
                  saved={saved.has(ev.id)}
                  onOpen={() => onOpen(ev)}
                  onSave={() => onSave(ev)}
                  onUnsave={() => onUnsave(ev)}
                  onRegister={() => onRegister(ev)}
                  dropTarget={dropTarget}
                  removeIcon={removeIcon}
              printIcon={printIcon}
              saveIcon={saveIcon}
              savedTag={savedTag}
                  going={going?.has(ev.id) ?? false}
                  onGoing={onGoing ? (on) => onGoing(ev, on) : undefined}
                  needsSignUp={needsSignUp?.(ev) ?? false}
                  onSignUp={onSignUp ? () => onSignUp(ev) : undefined}
                  signedUp={isSignedUp?.(ev) ?? false}
                  onCancelSignUp={onCancelSignUp ? () => onCancelSignUp(ev) : undefined}
                />
              ))}
            </div>
          );
          if (!group) return cards(shown);
          return (
            <div className="flex flex-col gap-10">
              {group(shown)
                .filter((g) => g.events.length > 0)
                .map((g) =>
                  g.collapsed ? (
                    // Folded until opened: a summary row with the count.
                    <details key={g.key} className="group flex flex-col">
                      <summary className="flex cursor-pointer list-none items-center gap-3 rounded-control py-1 text-2xl font-medium text-fg [&::-webkit-details-marker]:hidden">
                        <ChevronDown
                          aria-hidden="true"
                          className="size-6 -rotate-90 text-fg-icon transition-transform group-open:rotate-0"
                        />
                        {g.title}
                        <span className="text-xl font-normal text-fg-muted">({g.events.length})</span>
                      </summary>
                      {g.note && <p className="mt-2 text-lg text-fg-muted">{g.note}</p>}
                      <div className="mt-6">{cards(g.events)}</div>
                    </details>
                  ) : (
                    <section key={g.key} aria-label={g.title} className="flex flex-col gap-4">
                      <div>
                        <h2 className="text-2xl font-medium text-fg">
                          {g.title}{" "}
                          <span className="text-xl font-normal text-fg-muted">({g.events.length})</span>
                        </h2>
                        {g.note && <p className="text-lg text-fg-muted">{g.note}</p>}
                      </div>
                      {cards(g.events)}
                    </section>
                  ),
                )}
            </div>
          );
        })()
      )}

    </div>
  );
});

export type FeedSection = {
  key: string;
  title: string;
  events: Event[];
  note?: string;
  collapsed?: boolean;
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** List view's sections: this week (starts within 7 days, or is on now),
    the rest of this calendar month, next calendar month, then anything
    later. Each keeps the order Search / Filter / Sort gave it. */
export function byWhen(shown: Event[]): FeedSection[] {
  const now = new Date();
  const at = (e: Event) => (e.starts_at ? new Date(e.starts_at).getTime() : now.getTime());
  const week = now.getTime() + 7 * DAY_MS;
  const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1).getTime();
  const monthAfter = new Date(now.getFullYear(), now.getMonth() + 2, 1).getTime();
  const name = (d: number) => new Date(d).toLocaleString("en-CA", { month: "long" });
  return [
    { key: "week", title: "This week", events: shown.filter((e) => at(e) <= week) },
    {
      key: "month",
      title: `This month · ${name(now.getTime())}`,
      events: shown.filter((e) => at(e) > week && at(e) < nextMonth),
    },
    {
      key: "next",
      title: `Next month · ${name(nextMonth)}`,
      events: shown.filter((e) => at(e) > week && at(e) >= nextMonth && at(e) < monthAfter),
    },
    { key: "later", title: "Later", events: shown.filter((e) => at(e) > week && at(e) >= monthAfter) },
  ];
}

/** The console's event card, with a member's actions. */
function MemberEventCard({
  event,
  saved,
  onOpen,
  onSave,
  onUnsave,
  onRegister,
  dropTarget,
  removeIcon = false,
  printIcon = false,
  saveIcon = false,
  savedTag = true,
  going = false,
  onGoing,
  needsSignUp = false,
  onSignUp,
  signedUp = false,
  onCancelSignUp,
}: {
  signedUp?: boolean;
  onCancelSignUp?: () => void;
  needsSignUp?: boolean;
  onSignUp?: () => void;
  going?: boolean;
  onGoing?: (on: boolean) => void;
  removeIcon?: boolean;
  printIcon?: boolean;
  saveIcon?: boolean;
  savedTag?: boolean;
  event: Event;
  saved: boolean;
  onOpen: () => void;
  onSave: () => void;
  onUnsave: () => void;
  onRegister: () => void;
  dropTarget?: RefObject<HTMLDivElement>;
}) {
  const when = whenLine(event);
  const [sharing, setSharing] = useState(false);
  const [printing, setPrinting] = useState(false);

  // Drag the card onto the saved panel to save it, as in card view: a mini
  // card follows the pointer while the card itself stays put (the list
  // scrolls, so it would be clipped at the column's edge, and it would
  // slide over the filter panel).
  // Not on a phone, where a finger on the list is scrolling.
  const canDragQuery = useMediaQuery("(min-width: 640px)");
  const [ghost, setGhost] = useState<{ x: number; y: number } | null>(null);
  const dragged = useRef(false);
  const hint = useDragHint();

  // A special-access program needs approval before it can be saved; its
  // details say how to ask.
  const canSave = !event.access_group || event.access_status === "approved";
  const draggable = !!dropTarget && canDragQuery && canSave && !saved;
  const clientPoint = (e: MouseEvent | TouchEvent | PointerEvent) =>
    "clientX" in e
      ? { x: e.clientX, y: e.clientY }
      : { x: e.changedTouches[0]?.clientX ?? 0, y: e.changedTouches[0]?.clientY ?? 0 };
  const tool =
    "grid size-11 place-items-center rounded-control bg-surface-subtle text-fg-icon transition-colors hover:bg-line-active";

  return (
    <motion.article
      aria-label={event.title}
      // The card never moves: zero constraints and no elasticity keep it in
      // place (it would slide over the filter panel), while the drag events
      // still drive the mini card that follows the pointer.
      drag={draggable}
      dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
      dragElastic={0}
      dragMomentum={false}
      whileDrag={{ opacity: 0.6 }}
      onDragStart={() => {
        dragged.current = true;
      }}
      onDrag={(e) => setGhost(clientPoint(e))}
      onDragEnd={(e) => {
        const p = clientPoint(e);
        setGhost(null);
        hint.seen();
        const zone = dropTarget?.current?.getBoundingClientRect();
        const over =
          !!zone && p.x >= zone.left && p.x <= zone.right && p.y >= zone.top && p.y <= zone.bottom;
        if (over) {
          if (event.requires_signup) onRegister();
          else onSave();
        }
        // The click that ends a drag mustn't also open the details.
        setTimeout(() => {
          dragged.current = false;
        }, 0);
      }}
      data-tour="card"
      className={`relative grid ${draggable ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"} grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-4 rounded-card border border-line-card bg-surface p-4 transition-[border-color,box-shadow,background-color] hover:border-line hover:bg-surface-subtle/40 hover:shadow-[0_4px_16px_rgba(0,0,0,0.08)] focus-within:border-fg-icon-muted sm:grid-cols-[180px_minmax(0,1fr)_auto] sm:gap-x-6 sm:p-5`}
    >
      <div className="relative col-span-2 aspect-[2/1] w-full self-start overflow-hidden rounded-control bg-surface-subtle sm:col-span-1 sm:aspect-square sm:w-[180px]">
        <EventImg event={event} className="absolute inset-0 h-full w-full object-cover" />
        {/* The tags over the picture, top left, as on the feed card and the
            event's details (a soft shadow lifts them off any photo). */}
        <div className="absolute left-2 right-2 top-2 flex flex-wrap items-start gap-1.5">
          <EventTags
            event={event}
            saved={saved && savedTag}
            className="shadow-[0_1px_4px_rgba(0,0,0,0.18)]"
          />
        </div>
      </div>

      <div className="col-span-2 flex min-w-0 flex-col gap-3 sm:col-span-1">
        <h3 className="text-2xl font-medium leading-tight text-fg">
          {/* The whole card opens the details: this button's ::after covers
              the card; the icons and Save sit above it. */}
          <button
            type="button"
            onClick={() => {
              if (!dragged.current) onOpen();
            }}
            className="text-left after:absolute after:inset-0 after:rounded-card after:content-[''] focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-border"
          >
            {event.title}
          </button>
          {/* Saved but not signed up, on an event that needs it: an amber
              warning icon right after the title (no box); its tooltip says
              why, and it opens the sign-up form. Above the card's ::after. */}
          {needsSignUp && (
            <span className="relative z-10 ml-2 inline-flex align-middle">
              <Tooltip text="You haven't signed up yet. Sign up for this event to attend it.">
                {(tip) => (
                  <button
                    type="button"
                    aria-label={`You haven't signed up for ${event.title} yet. Sign up`}
                    aria-describedby={tip}
                    onClick={onSignUp}
                    className="grid size-8 place-items-center rounded-control text-[#B07A00] transition-colors hover:text-tag-dropin-fg focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-border"
                  >
                    <AlertCircle aria-hidden="true" className="size-6" />
                  </button>
                )}
              </Tooltip>
            </span>
          )}
        </h3>
        {/* Who posted it, right under the title (the saved count isn't on
            the card — it's in the details). */}
        {event.host_name && (
          <p className="-mt-1 text-base text-fg-muted">
            <PostedBy event={event} />
          </p>
        )}

        <div className="flex flex-col gap-2 text-lg text-fg">
          <p className="flex items-start gap-3">
            <CalendarDays aria-hidden="true" className="mt-0.5 size-6 shrink-0 text-fg-muted max-sm:size-7" />
            <span>
              {when.rel}
              {when.date && ` · ${when.date}`}
              {when.time && <span className="block text-fg-muted">{when.time}</span>}
            </span>
          </p>
          <p className="flex items-start gap-3">
            <MapPin aria-hidden="true" className="mt-0.5 size-6 shrink-0 text-fg-muted max-sm:size-7" />
            {placeLabel(event)}
          </p>
        </div>
      </div>

      <div
        onPointerDownCapture={(e) => e.stopPropagation()}
        className="relative z-10 col-span-2 flex items-center justify-between gap-3 sm:col-span-1 sm:flex-col sm:items-end sm:justify-between"
      >
        {saveIcon ? (
          // The feed's list view: the main action as a real button (Save
          // event / Register, or a disabled "Event saved"), and everything
          // else — Share, Print, un-save — in a ⋯ menu beside it.
          <div className="flex w-full items-center justify-end gap-2 sm:w-auto">
            {/* ⋯ first, the main button at the very right. */}
            <CardMenu
              title={event.title}
              onShare={() => setSharing(true)}
              onPrint={() => setPrinting(true)}
              onUnsave={saved ? onUnsave : undefined}
            />
            {/* Save leads (primary, at the very right); the second step
                is secondary beside it — Mark as going for a drop-in, Sign up
                for an event that needs it. */}
            {canSave && onGoing && !going && signUpClosed(event) ? (
              <Button size="md" disabled className="max-sm:flex-1 sm:w-44">
                {CLOSED_LABEL[signUpClosed(event)!]}
              </Button>
            ) : canSave && onGoing && (
              <Button
                size="md"
                onClick={() =>
                  going ? onGoing(false) : event.requires_signup ? onRegister() : onGoing(true)
                }
                aria-pressed={going}
                trailingIcon={going ? <Check /> : event.requires_signup ? <ClipboardPen /> : <Check />}
                aria-label={
                  going
                    ? `${event.requires_signup ? "Signed up for" : "Going to"} ${event.title}. Press to undo`
                    : `${event.requires_signup ? "Sign up for" : "Mark as going to"} ${event.title}`
                }
                className="max-sm:flex-1 sm:w-44"
              >
                {going
                  ? event.requires_signup
                    ? "Signed up"
                    : "Going"
                  : event.requires_signup
                    ? "Sign up"
                    : "Mark as going"}
              </Button>
            )}
            {canSave &&
              (saved ? (
                <Button size="md" disabled trailingIcon={<BookmarkCheck />} className="max-sm:flex-1 sm:w-44">
                  Event saved
                </Button>
              ) : (
                <Button
                  variant="primary"
                  size="md"
                  onClick={onSave}
                  trailingIcon={<Bookmark />}
                  aria-label={`Save ${event.title}`}
                  className="max-sm:flex-1 sm:w-44"
                >
                  Save event
                </Button>
              ))}

          </div>
        ) : removeIcon && saved ? (
          // The saved page, like the list view: Share and Print in the ⋯
          // menu, and one worded button at the very right — Cancel
          // registration for an event they signed up for, else Un-save event.
          <div className="flex w-full items-center justify-end gap-2 sm:w-auto">
            <CardMenu
              title={event.title}
              onShare={() => setSharing(true)}
              onPrint={() => setPrinting(true)}
            />
            {signedUp && onCancelSignUp ? (
              <Button
                variant="danger"
                size="md"
                onClick={onCancelSignUp}
                trailingIcon={<X />}
                aria-label={`Cancel your registration for ${event.title}`}
                className="max-sm:flex-1 sm:w-52"
              >
                Cancel registration
              </Button>
            ) : (
              <Button
                variant="danger"
                size="md"
                onClick={onUnsave}
                trailingIcon={<Trash2 />}
                aria-label={`Un-save ${event.title}`}
                className="max-sm:flex-1 sm:w-52"
              >
                Un-save event
              </Button>
            )}
          </div>
        ) : (
        <div className="flex items-center gap-2 max-sm:order-2">
          <Tooltip text="Share by email or link" align="end">
            {(tip) => (
              <button
                type="button"
                aria-label={`Share ${event.title}`}
                aria-describedby={tip}
                onClick={() => setSharing(true)}
                className={tool}
              >
                <Send aria-hidden="true" className="size-6" />
              </button>
            )}
          </Tooltip>
          {/* The saved page: Print too, for this one event. */}
          {printIcon && (
            <Tooltip text="Print" align="end">
              {(tip) => (
                <button
                  type="button"
                  aria-label={`Print ${event.title}`}
                  aria-describedby={tip}
                  onClick={() => setPrinting(true)}
                  className={tool}
                >
                  <Printer aria-hidden="true" className="size-6" />
                </button>
              )}
            </Tooltip>
          )}
          {/* Save is an icon beside Share and Print, in the primary blue (the
              list card has no drag any more). An event that needs registering
              asks first (its name and tooltip say Register). */}
          {saveIcon && !saved && canSave && !signUpClosed(event) && (
            <Tooltip text={event.requires_signup ? "Sign up" : "Save event"} align="end">
              {(tip) => (
                <button
                  type="button"
                  aria-label={
                    event.requires_signup
                      ? `Sign up for ${event.title}`
                      : `Save ${event.title}`
                  }
                  aria-describedby={tip}
                  onClick={() => (event.requires_signup ? onRegister() : onSave())}
                  className="grid size-11 place-items-center rounded-control border border-primary-border bg-primary-light text-fg transition-colors hover:bg-primary"
                >
                  <Bookmark aria-hidden="true" className="size-6" />
                </button>
              )}
            </Tooltip>
          )}
          {removeIcon && saved && (
            <Tooltip text="Remove from saved" align="end">
              {(tip) => (
                <button
                  type="button"
                  aria-label={`Remove ${event.title} from saved`}
                  aria-describedby={tip}
                  onClick={onUnsave}
                  className="grid size-11 place-items-center rounded-control border border-danger-border bg-danger text-danger-fg transition-colors hover:bg-danger-hover"
                >
                  <Trash2 aria-hidden="true" className="size-6" />
                </button>
              )}
            </Tooltip>
          )}
        </div>
        )}
      </div>

      {ghost &&
        createPortal(
          <div
            aria-hidden="true"
            style={{
              position: "fixed",
              left: ghost.x - BOARD_CARD_W / 2,
              top: ghost.y - 60,
              width: BOARD_CARD_W,
              zIndex: 60,
              rotate: "-2deg",
            }}
            className={`pointer-events-none ${MINI_CARD}`}
          >
            {hint.show && <DragHint />}
            <MiniCardFace event={event} />
          </div>,
          document.body,
        )}
      {sharing && (
        <ShareModal
          title="Share this event?"
          eventIds={[event.id]}
          link={{ getUrl: async () => publicEventUrl(event.id) }}
          onClose={() => setSharing(false)}
        />
      )}
      {printing && (
        <PrintPreview
          title={event.title}
          printLabel="Print Event"
          titleOnPaper={false}
          onClose={() => setPrinting(false)}
        >
          <EventDetails
            event={event}
            titleAs="h3"
            fixedDates
            going={
              typeof event.saved_count === "number" ? (
                <GoingCount capacity={event.capacity} count={event.saved_count} />
              ) : undefined
            }
          />
        </PrintPreview>
      )}
    </motion.article>
  );
}

/** The list card's ⋯ menu: Share, Print and, once saved, Remove from saved. */
function CardMenu({
  title,
  onShare,
  onPrint,
  onUnsave,
}: {
  title: string;
  onShare: () => void;
  onPrint: () => void;
  onUnsave?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);
  const pick = (fn: () => void) => () => {
    setOpen(false);
    fn();
  };
  const item =
    "flex min-h-12 w-full items-center gap-3 px-4 text-left text-lg transition-colors hover:bg-surface-subtle focus-visible:bg-surface-subtle focus-visible:outline-none";
  return (
    <div ref={wrap} className="relative">
      <Tooltip text="More options" align="end">
        {(tip) => (
          <button
            ref={button}
            type="button"
            aria-label={`More options for ${title}`}
            aria-describedby={tip}
            aria-haspopup="menu"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className="grid size-11 place-items-center rounded-control border border-line bg-surface text-fg-icon transition-colors hover:bg-surface-subtle"
          >
            <MoreHorizontal aria-hidden="true" className="size-6" />
          </button>
        )}
      </Tooltip>
      {open && (
        <div
          role="menu"
          aria-label={`Options for ${title}`}
          className="absolute right-0 top-full z-30 mt-2 w-max min-w-[13rem] rounded-card border border-line bg-surface py-2 shadow-lift"
        >
          <button type="button" role="menuitem" autoFocus onClick={pick(onShare)} className={`${item} text-fg`}>
            <Send aria-hidden="true" className="size-5 text-fg-icon" />
            Share
          </button>
          <button type="button" role="menuitem" onClick={pick(onPrint)} className={`${item} text-fg`}>
            <Printer aria-hidden="true" className="size-5 text-fg-icon" />
            Print
          </button>
          {onUnsave && (
            <button type="button" role="menuitem" onClick={pick(onUnsave)} className={`${item} text-danger-fg`}>
              <Trash2 aria-hidden="true" className="size-5" />
              Remove from saved
            </button>
          )}
        </div>
      )}
    </div>
  );
}
