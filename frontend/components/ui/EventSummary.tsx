import { meetingApp, meetingUrl, placeLabel, shortUrl } from "@/lib/place";
import { PostedBy } from "@/components/host/PostedBy";
import type { ReactNode } from "react";
import {
  CalendarDays,
  MapPin,
  Video,
} from "lucide-react";
import type { Event } from "@/lib/api";
import { whenLine } from "@/lib/time";
import { Tag, eventTags } from "@/components/ui/Tag";
import { EventImg } from "@/components/ui/EventImg";

/**
 * "Ages 18+", "Ages 12–17", "Up to 12"; null when the program sets no ages.
 * 99 means "no upper limit", so it reads as open. The youth flag alone draws
 * nothing on a card — it stays a console filter, not a line members read.
 */
export function ageLabel(ev: {
  min_age?: number | null;
  max_age?: number | null;
}): string | null {
  const min = ev.min_age ?? null;
  const max = ev.max_age != null && ev.max_age < 99 ? ev.max_age : null;
  if (min != null && max != null) return `Ages ${min}–${max}`;
  if (min != null) return `Ages ${min}+`;
  if (max != null) return `Up to ${max}`;
  return null;
}

/**
 * Who a program is for, as its card says it: "Youth · Ages 12–18", "For
 * youth", "Ages 18+", or nothing for everyone of any age. The console's
 * "Who it's for" answers (Everyone / Youth, youngest and oldest age), read
 * back to members.
 */
export function audienceLabel(ev: {
  is_youth?: boolean | null;
  min_age?: number | null;
  max_age?: number | null;
}): string | null {
  const ages = ageLabel(ev);
  if (ev.is_youth) return ages ? `Youth · ${ages}` : "For youth";
  return ages;
}

/**
 * The tag pills every surface shows for a program, in the design's order:
 * cost, registration, venue, then the special-access notice. Drawn by
 * `EventSummary`, except in the `detail` layout, where the listing puts them
 * on its own top row beside Share / Print.
 */
export function EventTags({
  event,
  recommended = false,
  saved = false,
  className = "",
}: {
  event: Event;
  recommended?: boolean;
  /** On the member's saved list: a grey "Saved" tag after the cost tags. */
  saved?: boolean;
  /** Passed to every pill, e.g. the feed card's larger type. */
  className?: string;
}) {
  return (
    <>
      {recommended && <Tag kind="foryou" className={className} />}
      {eventTags(event).map((kind) => (
        <Tag key={kind} kind={kind} className={className} />
      ))}
      {/* No "Saved" tag any more: the disabled "Event saved" button says it
          (the `saved` prop is kept so callers don't change). */}
      {event.access_group && (
        <Tag
          kind="access"
          detail={event.access_group.name}
          className={className}
        />
      )}
    </>
  );
}

/**
 * The body every event surface shares: image, tags, title, when, where, and
 * whoever is going. It draws no container — the feed card, list row, saved
 * card and console card each wrap it in their own box.
 *
 * `card` is the feed's Main Card (square image beside big type). `detail` is
 * the Expanded Card — the same shape with a smaller image and no tags, since
 * the listing draws those on its top row. `row` is the Listed Event: a
 * square image that fills the row's height beside the text, stacking on top
 * of it where the row is narrow — by the row's own width, not the viewport,
 * since the same row sits in a full column and in a two-up grid. `tile` is
 * the Saved Event tile on All Saved Events: a 240px square picture beside
 * the text, no buttons.
 *
 * Every image box is a stretched flex or grid item with an aspect ratio, so
 * it is never shorter than the text beside it, and the picture fills it.
 */
export function EventSummary({
  event,
  layout = "row",
  going,
  actions,
  titleAs: Title = "h3",
  titleId,
  recommended = false,
  saved = false,
  fixedDates = false,
  className = "",
  aboveTitle,
  headingInset = false,
  pictureRight = false,
  body: detailBody,
  side,
}: {
  /** Above the title in the text column (the event dialog's Google
      Calendar / Share / Print). */
  aboveTitle?: ReactNode;
  event: Event;
  layout?: "card" | "detail" | "row" | "tile";
  /** The going slot — usually a `GoingCount`. */
  going?: ReactNode;
  /** Buttons, placed where the layout puts them. */
  actions?: ReactNode;
  /** Keep the title row clear of a dialog's top-right ×. */
  headingInset?: boolean;
  /** `detail` only: the picture column on the right instead of the left
      (the event as a page). */
  pictureRight?: boolean;
  /** `detail` only: what follows the facts in the left column (the
      description, poster, links), so it runs beside the picture column. */
  body?: ReactNode;
  /** `detail` only: under the picture and its tags, in the right column
      (the event's other details at a glance). */
  side?: ReactNode;
  /** The page's own heading where the summary is the page (or the dialog). */
  titleAs?: "h1" | "h2" | "h3";
  titleId?: string;
  /** "Monday" for "Tomorrow": paper and shared lists outlive today. */
  fixedDates?: boolean;
  /** In this week's picks — adds the "For you" pill. */
  recommended?: boolean;
  /** On the member's saved list — adds the grey "Saved" pill. */
  saved?: boolean;
  className?: string;
}) {
  const card = layout === "card" || layout === "detail";
  // The feed's one card, sized to the Figma frame; `short` tightens it on a
  // window too short for the frame (see tailwind.config.ts).
  const feed = layout === "card";
  const detail = layout === "detail";
  const tile = layout === "tile";
  const when = whenLine(event, { fixed: fixedDates });
  const where = placeLabel(event);
  // A virtual event's meeting link: in the details it is the "where" row,
  // as a card that opens the meeting.
  const meeting = meetingUrl(event);
  // Ages and spots left are no longer shown to members (the data stays).

  // The type scale, as drawn: the card's 24/32 over 20/24, the row's 24 over
  // 18, the saved tile's 24 over 20.
  // The feed card's facts are 20px at every size, on a 1.4 line.
  // The event's dialog and page (`detail`) use the feed card's facts too:
  // 20px text, 28px icons, so the icons match across the member app.
  // (On a phone the card's facts are 18px.)
  const meta = feed
    ? "text-xl max-sm:text-lg leading-[1.4]"
    : card
    ? "text-xl leading-[1.4]"
    : tile
      ? "text-xl"
      : "text-lg";
  // The fact icons (when, where, ages, spots) are a neutral grey: they mark
  // the facts, the words carry them.
  const icon = feed || card ? "size-7" : "size-6";

  // Any frame baked into the picture is cut off (lib/trimBorder). EventImg
  // is a client component: this summary is also drawn on the server (the
  // public event page), where a hook here crashed the whole page.
  const img = <EventImg event={event} className="absolute inset-0 h-full w-full object-cover" />;

  const tags = (
    <EventTags
      event={event}
      recommended={recommended}
      saved={saved}
      // On the feed card and the details they sit over the picture: a soft
      // shadow lifts them off any photo.
      className={
        feed
          ? "shadow-[0_1px_4px_rgba(0,0,0,0.18)] lg:text-xl short:!text-lg"
          : detail
            ? "shadow-[0_1px_4px_rgba(0,0,0,0.18)]"
            : ""
      }
    />
  );

  const title = (
    <Title
      id={titleId}
      className={`font-medium leading-tight text-fg ${
        feed
          ? "text-2xl sm:text-3xl lg:text-[calc(2rem*var(--text-scale,1))] short:!text-[calc(1.75rem*var(--text-scale,1))]"
          : card
            ? "text-2xl sm:text-3xl"
            : "text-2xl"
      }`}
    >
      {event.title}
    </Title>
  );

  // The title, and its tags (Free / Paid, Registration required, special
  // access, For you) always on the line under it — never beside a short
  // title — so every card reads the same way: title, then tags.
  const heading = (
    <div className="flex flex-col gap-2">
      {/* In a dialog, the title row keeps clear of the × in its corner. */}
      <div
        className={`flex flex-col items-start gap-2 ${
          headingInset ? "pr-12 sm:pr-14" : ""
        }`}
      >
        {title}
        {/* The feed card and the details show their tags over the picture. */}
        {!(feed || detail) && (
          // Always one row under the title, never wrapped or stacked; on a
          // screen too narrow for them, the row scrolls sideways.
          <div className="no-scrollbar -my-1 flex max-w-full flex-nowrap items-center gap-2 overflow-x-auto py-1 [&>*]:shrink-0 [&>*]:whitespace-nowrap">{tags}</div>
        )}
      </div>
      {/* Who posted it, as the console shows it: the organization and its
          logo (members never see which person on a team posted it). */}
      {event.host_name && (
        <p className="text-lg text-fg-muted max-sm:text-base">
          <PostedBy event={event} />
        </p>
      )}
    </div>
  );

  const facts = (
    // On the feed card: 16px between facts, the date and its time 4px apart.
    <div className={`flex flex-col ${feed ? "gap-4 max-sm:gap-3" : "gap-3"} ${meta}`}>
      <div className="flex items-start gap-3">
        <CalendarDays
          aria-hidden="true"
          className={`mt-0.5 shrink-0 text-fg-muted ${icon}`}
        />
        <div className={`min-w-0 ${feed ? "flex flex-col gap-1" : ""}`}>
          {/* Each part stays whole, so a narrow column breaks between
              "In 52 weeks" and "· September 24, 2027", never around
              the dot. */}
          <p className="text-fg">
            <span className="whitespace-nowrap">{when.rel}</span>
            {when.date && (
              <>
                {" "}
                <span className="whitespace-nowrap">· {when.date}</span>
              </>
            )}
          </p>
          {when.time && <p className="text-fg-muted">{when.time}</p>}
        </div>
      </div>
      {detail && meeting ? (
        // A virtual event with a meeting link (details only): the whole row
        // opens the meeting — "Join with Google Meet" over its address.
        <a
          href={meeting}
          target="_blank"
          rel="noopener noreferrer"
          className="group -mx-3 flex items-center gap-3 rounded-control px-3 py-2 transition-colors hover:bg-surface-subtle focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-border"
        >
          <Video aria-hidden="true" className={`shrink-0 text-fg-muted ${icon}`} />
          <span className="flex min-w-0 flex-col">
            <span className="font-medium text-link underline-offset-4 group-hover:underline">
              {meetingApp(meeting) ? `Join with ${meetingApp(meeting)}` : "Join online"}
            </span>
            <span className="truncate text-base text-fg-muted">{shortUrl(meeting)}</span>
          </span>
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      ) : (
        <div className="flex items-start gap-3">
          {event.is_virtual ? (
            <Video aria-hidden="true" className={`mt-0.5 shrink-0 text-fg-muted ${icon}`} />
          ) : (
            <MapPin
              aria-hidden="true"
              className={`mt-0.5 shrink-0 text-fg-muted ${icon}`}
            />
          )}
          {/* Plain text everywhere: the event's dialog and page show a map
              of it under the description instead (EventDetails). */}
          <p className="min-w-0 text-fg">{where}</p>
        </div>
      )}
      {/* Only three facts on any summary: when, where and the saved
          count. Cost and registration are the tags beside the title. */}
      {/* The details put the count under the picture instead (below). */}
      {going && !detail && <div className={meta}>{going}</div>}
    </div>
  );

  if (tile) {
    // The Saved Event tile (All Saved Events): a square picture
    // beside the tags, title and facts, no buttons — the whole tile opens
    // the listing. The picture goes on top where the tile is narrow.
    return (
      <div className={`[container-type:inline-size] ${className}`}>
        <div className="grid gap-6 cq-md:grid-cols-[15rem_1fr]">
          <div className="relative aspect-[2/1] w-full self-start overflow-hidden rounded-control bg-surface-subtle cq-md:aspect-square">
            {img}
          </div>
          <div className="flex min-w-0 flex-col gap-3">
            {heading}
            {facts}
          </div>
        </div>
      </div>
    );
  }

  if (card) {
    const detail = layout === "detail";
    const body = (
      <div
        className={`flex flex-col ${feed ? "gap-4 sm:gap-6 lg:gap-8 short:!gap-5" : "gap-6"} ${className}`}
      >
        {/* Image beside the text from `sm` (every screen wider than a phone,
            the saved panel open or not); on a phone it sits on top. The box
            keeps its shape (the feed card's is the frame's 324:292), and
            stretches taller when the text beside it is. */}
        <div
          className={`flex flex-col ${
            feed
              ? "sm:flex-row gap-4 sm:gap-6"
              : detail
                ? // The details (dialog, event page, print): the picture on
                  // the left, the text and facts on the right. The text stays
                  // first in the DOM (Tab and screen readers start with the
                  // title); a phone stacks the picture on top.
                  // (On the event-as-page experiment the picture is on the
                  // right: `pictureRight`.)
                  pictureRight
                  ? "sm:flex-row gap-6 lg:gap-12"
                  : "sm:flex-row-reverse gap-6"
                : "sm:flex-row gap-6"
          }`}
        >
          {detail ? (
            <>
          <div className={`flex min-w-0 flex-1 flex-col ${feed ? "gap-5 max-sm:gap-4" : "gap-4"}`}>
            {aboveTitle}
            {heading}
            {facts}
            {detail && detailBody}
          </div>
          {/* The details: the picture (its tags over it, top left) with the
              links under it, in a column of their own. */}
          <div
            className={`flex shrink-0 flex-col gap-3 ${
              detail
                ? // In a dialog the × sits in the top right corner, now over
                  // the picture: start the picture below it.
                  // From `sm` the left column; on a phone it comes first. The
                  // links always sit right under the picture.
                  "w-full max-sm:order-first sm:w-[30%]"
                : "contents"
            }`}
          >
            <div
              className={`relative w-full shrink-0 overflow-hidden rounded-control bg-surface-subtle ${
                // A wider, shorter picture on a phone feed card keeps its
                // buttons on the first screen.
                // (On a phone the picture keeps 88px so its two tags, stacked,
                // are not cut off.)
                feed ? "aspect-[7/2] max-sm:min-h-[88px]" : "aspect-[2/1]"
              } ${detail ? "sm:aspect-square" : "sm:aspect-[324/292] sm:w-[43%]"}`}
            >
              {img}
              {/* The feed card's and the details' tags hover over the
                  picture, top left. */}
              {(feed || detail) && (
                <div className="absolute left-3 top-3 right-3 flex flex-wrap items-start gap-2">
                  {tags}
                </div>
              )}
            </div>
            {/* The details: the saved count right under the picture, then
                the links. */}
            {detail && going && <div className="text-lg leading-[1.4]">{going}</div>}
            {detail && side}
          </div>
            </>
          ) : (
            <>
          {/* The details: the picture (its tags over it, top left) with the
              links under it, in a column of their own. */}
          <div
            className={`flex shrink-0 flex-col gap-3 ${
              detail
                ? // In a dialog the × sits in the top right corner, now over
                  // the picture: start the picture below it.
                  // On a phone it comes first (above the text); from `sm`
                  // it is the right column. The text comes first in the DOM,
                  // so Tab goes title → address → description → links.
                  `w-full max-sm:order-first sm:w-[30%] ${headingInset ? "sm:mt-12" : ""}`
                : "contents"
            }`}
          >
            <div
              className={`relative w-full shrink-0 overflow-hidden rounded-control bg-surface-subtle ${
                // A wider, shorter picture on a phone feed card keeps its
                // buttons on the first screen.
                // (On a phone the picture keeps 88px so its two tags, stacked,
                // are not cut off.)
                feed ? "aspect-[7/2] max-sm:min-h-[88px]" : "aspect-[2/1]"
              } ${detail ? "sm:aspect-square" : "sm:aspect-[324/292] sm:w-[43%]"}`}
            >
              {img}
              {/* The feed card's and the details' tags hover over the
                  picture, top left. */}
              {(feed || detail) && (
                <div className="absolute left-3 top-3 right-3 flex flex-wrap items-start gap-2">
                  {tags}
                </div>
              )}
            </div>
            {detail && side}
          </div>
          <div className={`flex min-w-0 flex-1 flex-col ${feed ? "gap-5 max-sm:gap-4" : "gap-4"}`}>
            {aboveTitle}
            {heading}
            {facts}
            {detail && detailBody}
          </div>
            </>
          )}
        </div>
        {actions && (
          // The feed card's two buttons share a row on a phone too: stacked,
          // Save started below the first screen, behind the saved bar.
          <div
            // (On a phone the two buttons are 12px apart — the card's own
            // padding.)
            className={`flex [&>*]:flex-1 ${feed ? "flex-row flex-wrap gap-3 sm:gap-4" : "flex-col gap-4 sm:flex-row sm:flex-wrap"}`}
          >
            {actions}
          </div>
        )}
      </div>
    );
    // The feed card is its own query container (see above).
    return feed ? <div className="[container-type:inline-size]">{body}</div> : body;
  }

  return (
    // The query container is the wrapper: an element can't measure itself.
    <div className={`[container-type:inline-size] ${className}`}>
      {/* One column when narrow; image beside the text from `cq-sm`, with
          the buttons under both; from `cq-lg` the buttons take a third
          column at the foot of the text, so the text stays as tall as the
          image and the image — as tall as the row — comes out square. */}
      <div className="grid gap-x-6 gap-y-4 cq-sm:grid-cols-[auto_1fr] cq-lg:grid-cols-[auto_1fr_auto]">
        <div className="relative aspect-[2/1] w-full overflow-hidden rounded-control bg-surface-subtle cq-sm:aspect-auto cq-sm:min-h-44 cq-sm:w-44 cq-lg:min-h-60 cq-lg:w-60">
          {img}
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          {heading}
          {facts}
        </div>
        {actions && (
          <div className="flex flex-wrap justify-end gap-3 cq-sm:col-span-2 cq-lg:col-span-1 cq-lg:self-end">
            {actions}
          </div>
        )}
      </div>
    </div>
  );
}
