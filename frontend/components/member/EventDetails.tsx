import type { ReactNode } from "react";
import { ExternalLink, FileText } from "lucide-react";
import { isDerivedTag, tagIcon, tagLabel } from "@/lib/accessibility";
import type { Event } from "@/lib/api";
import { hostnameOf, mapEmbedUrl } from "@/lib/share";
import { EventSummary } from "@/components/ui/EventSummary";
import { AttendNote } from "@/components/member/AttendNote";
import { Glyph } from "@/components/ui/Glyph";

// The design's LINKS box: one bordered frame, a row per link, the paperclip
// (or the file's own icon) at the row's end.
const LINK_BOX =
  "divide-y divide-line overflow-hidden rounded-control border border-line";
const LINK_ROW =
  "flex min-h-14 items-center justify-between gap-4 px-4 py-3 text-lg text-blue-700 underline underline-offset-4 hover:bg-surface-subtle";
const HEADING = "text-base font-medium uppercase tracking-wide text-fg-muted";

/** The agency's flyer: a thumbnail when it is a picture, a file icon for a PDF. */
function Poster({ url }: { url: string }) {
  const pdf = /\.pdf(\?|#|$)/i.test(url);
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className={LINK_ROW}>
      <span className="flex min-w-0 items-center gap-4">
        {pdf ? (
          <FileText aria-hidden="true" className="size-6 shrink-0 text-fg-icon" />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={url}
            alt=""
            className="size-16 shrink-0 rounded-control border border-line-card object-cover"
          />
        )}
        <span>{pdf ? "Poster (PDF)" : "Poster"}</span>
      </span>
      <ExternalLink aria-hidden="true" className="size-6 shrink-0 text-fg-icon" />
    </a>
  );
}

/**
 * The full listing, drawn as the design's Expanded Card: the summary, the
 * tools (Share / Print) at the bottom right, beside the actions, then
 * DETAILS, POSTER and LINKS. No hooks, so the
 * server-rendered public page, the dialog over the feed and the print
 * preview all draw the same thing; each hands in its own `tools`, `going`
 * and bottom `actions`.
 */
export function EventDetails({
  event,
  going,
  tools,
  toolsFill = false,
  actions,
  hint,
  titleAs = "h2",
  titleId,
  fixedDates = false,
  insetForClose = false,
  pictureRight = false,
  actionsInHeader = false,
  isGoing = false,
  stickyActions = false,
  start,
  saved = false,
}: {
  /** On the member's saved list: a "Saved" tag beside the title. */
  saved?: boolean;
  /** Pin the bottom buttons to the foot of the scrolling panel (the event
      panel), so they stay on screen however long the details are. */
  stickyActions?: boolean;
  /** Alone at the left of the button row, from `sm` (the dialog's Un-Save);
      Share, Print and the actions sit together at the right. */
  start?: ReactNode;
  event: Event;
  going?: ReactNode;
  /** Google Calendar / Share / Print, under the title and facts. */
  tools?: ReactNode;
  /** The tools take the row's room (Share filling it) and the actions keep
      their own width — a saved event's dialog. */
  toolsFill?: boolean;
  /** The bottom row; each child stretches to share the width. */
  actions?: ReactNode;
  /** A line under the actions, e.g. the host you are about to leave for. */
  hint?: string;
  titleAs?: "h1" | "h2" | "h3";
  titleId?: string;
  /** For paper: "Monday", not "Tomorrow". */
  fixedDates?: boolean;
  /**
   * Inside a dialog whose × sits in the top-right corner (until `xl`, where
   * it moves outside): keep the top row clear of it. On a phone the tags
   * are what sit there, so the room goes on the row, not on the tools.
   */
  insetForClose?: boolean;
  /** The picture column on the right (the event as a page). */
  pictureRight?: boolean;
  /** The buttons under the facts (title, date, place) instead of along the
      bottom (the event as a page; a phone keeps them pinned at the bottom): the main button first, then Share and
      Print, then Un-Save. */
  actionsInHeader?: boolean;
  /** Prototype (the page): signed up ("going"), not only saved. */
  isGoing?: boolean;
}) {
  const map = event.is_virtual ? null : mapEmbedUrl(event.location);
  const links = [
    // (A virtual event's meeting link is the "where" row now, not a link here.)
    ...(event.links ?? []),
    // The organizer's own posting, where there is one.
    ...(event.registration_url
      ? [
          {
            label: event.requires_signup
              ? `Sign up on ${hostnameOf(event.registration_url)}`
              : `Event posting on ${hostnameOf(event.registration_url)}`,
            url: event.registration_url,
          },
        ]
      : []),
  ];

  // The same vocabulary as the member's "What you need": what this program
  // offers, so someone who needs it can see it on the listing itself. Cost
  // and drop-in are already the tags on top, so the derived ones stay off.
  const access = (event.accessibility_tags ?? []).filter((t) => !isDerivedTag(t));


  return (
    // `modal-own-footer`: in a dialog its button row pins itself
    // (`stickyActions`); the rest of the details is not a footer.
    // `flex-1` + the footer's `mt-auto`: in a fixed-height dialog the button
    // row sits at the foot even when the details are short.
    <div className="modal-own-footer flex flex-1 flex-col gap-8">
      <EventSummary
        event={event}
        layout="detail"
        saved={saved}
        headingInset={insetForClose}
        pictureRight={pictureRight}
        // The page puts the count under its buttons instead.
        going={actionsInHeader ? undefined : going}
        titleAs={titleAs}
        titleId={titleId}
        fixedDates={fixedDates}
        body={
          // The rest of the listing runs down the left column, beside the
          // picture, rather than under the whole row.
          <div className="mt-4 flex flex-col gap-8">
      {actionsInHeader && (actions || tools) && (
        // The label (how you take part, and what saving or registering
        // did), the buttons — on a phone pinned along the bottom instead
        // (below) — then the saved count.
        // In a box of its own, like a card (the box sets it apart from the
        // details, so no divider under it).
        <div className="flex flex-col gap-4 rounded-card border border-line-card bg-surface p-5 sm:p-6">
          {/* The label says how you take part; it stays the same as you save,
              and says so once you're marked going / signed up. */}
          {actions && <AttendNote event={event} saved={false} going={isGoing} />}
          {/* The main button fills the column (Un-Save beside it once saved). */}
          <div className="flex flex-col gap-4 max-sm:hidden sm:flex-row sm:items-center">
            {actions && (
              // The box's own text size (18px, as its label) on the button.
              // The first (Save / Un-save) fills the row; the second (Mark
              // as going / Sign up) is as wide as its words.
              <div className="flex min-w-0 flex-1 flex-col gap-4 sm:flex-row [&>*:first-child]:flex-1 sm:[&>*:not(:first-child)]:shrink-0 [&_button]:!text-lg [&_button_svg]:!size-5">{actions}</div>
            )}
            {start && <div className="max-sm:hidden">{start}</div>}
          </div>
          {/* The count, with Share and Print on the same row at the right
              (the box's 18px button text; Print not on a phone). */}
          {(going || tools) && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              {going && <div className="text-base leading-[1.4] [&_svg]:!size-5">{going}</div>}
              {tools && (
                <div className="ml-auto flex gap-2 [&_button]:!min-h-11 [&_button]:!px-4 [&_button]:!py-2 [&_button]:!text-lg [&_button_svg]:!size-5">
                  {tools}
                </div>
              )}
            </div>
          )}
        </div>
      )}
      {(event.description || event.notes) && (
        <section className="flex flex-col gap-3">
          <h3 className={HEADING}>Details</h3>
          {event.description && (
            <p className="whitespace-pre-line text-lg leading-relaxed text-fg-muted">
              {event.description}
            </p>
          )}
          {event.notes && (
            <p className="whitespace-pre-line text-lg leading-relaxed text-fg-muted">
              {event.notes}
            </p>
          )}
        </section>
      )}

      {map && (
        // Where it is, on a map, under the description (the address above
        // is plain text). Not on paper: an iframe doesn't print.
        <section className="flex flex-col gap-3 print:hidden">
          <h3 className={HEADING}>Location</h3>
          <iframe
            src={map}
            title={`Map of ${event.location}`}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            className="h-64 w-full rounded-card border border-line-card"
          />
        </section>
      )}

      {event.poster_url && (
        <section className="flex flex-col gap-3">
          <h3 className={HEADING}>Poster</h3>
          <div className={LINK_BOX}>
            <Poster url={event.poster_url} />
          </div>
        </section>
      )}

          </div>
        }
        side={
          <div className="mt-2 flex flex-col gap-6">
      {links.length > 0 && (
        <section className="flex flex-col gap-3">
          <h3 className={HEADING}>Links</h3>
          {/* Plain rows, not boxed cards: the label on the left (no site
              name), the external-link icon at the end, one thin line between rows.
              The whole row is the link. */}
          <ul className="flex flex-col divide-y divide-line-card">
            {links.map((link, i) => (
              <li key={`${link.url}-${i}`} className="min-w-0">
                <a
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-center justify-between gap-4 py-3 first:pt-1"
                >
                  <span className="flex min-w-0 flex-col">
                    {/* Two lines at most; the full label is its title. */}
                    <span
                      title={link.label}
                      className="line-clamp-2 break-words text-base font-medium leading-snug text-fg underline decoration-transparent underline-offset-4 transition-colors group-hover:text-link group-hover:decoration-current"
                    >
                      {link.label}
                    </span>
                  </span>
                  <ExternalLink
                    aria-hidden="true"
                    className="size-5 shrink-0 text-fg-muted transition-colors group-hover:text-link"
                  />
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      {access.length > 0 && (
        <section className="flex flex-col gap-3">
          <h3 className={HEADING}>Accessibility</h3>
          <ul className="flex flex-wrap gap-3">
            {access.map((slug) => (
              <li
                key={slug}
                className="inline-flex items-center gap-2 rounded-control border border-line bg-surface-subtle px-3 py-1.5 text-lg text-fg"
              >
                <Glyph icon={tagIcon(slug)} className="text-fg-icon" />
                {tagLabel(slug)}
              </li>
            ))}
          </ul>
        </section>
      )}
          </div>
        }
      />

      {(actions || tools) && (
        <div
          className={`flex flex-col gap-2 ${
            actionsInHeader
              ? // The page: under the facts from `sm` (above); on a phone
                // pinned to the bottom of the screen, on white with a line.
                "sticky bottom-0 z-10 -mx-4 mt-auto border-t border-line-card bg-surface px-4 py-4 sm:hidden"
              : stickyActions
              ? // Out to the panel's sides (16 / 32px), on white with a line
                // above, stuck to the very bottom: the panel has no bottom
                // padding of its own (sticky stops above padding, and the
                // details showed through underneath), so this is its foot.
                "modal-footer mt-auto"
              : ""
          }`}
        >
          {/* Not saved yet: Share and Print on the left (their words in line
              with the text above), Save / Register at the bottom right.
              Saved (`toolsFill`): Un-Save on the left, Print and Share at
              the right. */}
          <div
            className={`flex gap-4 sm:flex-row sm:items-center ${
              // The page's phone bar: Share and the main button side by side.
              actionsInHeader ? "flex-row [&>*]:flex-1" : "flex-col"
            }`}
          >
            {/* In the DOM as on screen, so Tab follows the row: `start`
                (Un-Save, alone at the left, from `sm`), then Share and Print
                beside the main button at the right. */}
            {start && <div className="max-sm:hidden sm:mr-auto">{start}</div>}
            {tools && (
              <div
                className={`flex items-center gap-1 ${actionsInHeader ? "max-sm:hidden" : ""} ${
                  toolsFill ? "min-w-0 flex-1" : "shrink-0 flex-wrap max-sm:w-full sm:ml-auto"
                }`}
              >
                {tools}
              </div>
            )}
            {actions && (
              <div
                className={`flex gap-4 sm:flex-row ${
                  // The page's phone bar: the two buttons side by side.
                  actionsInHeader ? "flex-row" : "flex-col"
                } ${toolsFill ? "" : "[&>*]:max-sm:flex-1"}`}
              >
                {actions}
              </div>
            )}
          </div>
          {/* The destination itself is the "you are leaving" cue. */}
          {hint && <p className="text-center text-base text-fg-muted">{hint}</p>}
        </div>
      )}
    </div>
  );
}
