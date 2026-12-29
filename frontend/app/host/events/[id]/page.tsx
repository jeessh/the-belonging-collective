"use client";

import { meetingApp, meetingUrl, shortUrl } from "@/lib/place";
import { mapEmbedUrl } from "@/lib/share";
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  Accessibility,
  AlignLeft,
  ArchiveX,
  CalendarDays,
  ClipboardPen,
  Tag,
  Video,
  Clock,
  MapPin,
  Pencil,
  Printer,
  RotateCcw,
  Link2,
  Send,
  type LucideIcon,
} from "lucide-react";
import { ApiError, api, apiMessage, type Event } from "@/lib/api";
import { useCategories } from "@/lib/useCategories";
import { timeLabel } from "@/components/host/TimeSelect";
import { repeatLabel } from "@/lib/recurrence";
import { isDerivedTag, tagIcon, tagLabel } from "@/lib/accessibility";
import { categoryStyle } from "@/lib/categories";
import { eventImage } from "@/lib/eventImage";
import { AdminShell, loginAgainHref, type ConsoleContext } from "@/components/AdminShell";
import { Button, buttonClass } from "@/components/ui/Button";
import { ConsoleCounts } from "@/components/host/ConsoleCounts";
import { Glyph } from "@/components/ui/Glyph";
import { Group } from "@/components/host/EventForm";
import { useToast } from "@/components/ui/Toast";
import { eventUrl } from "@/components/CopyLinkButton";
import { ShareModal } from "@/components/member/ShareModal";
import { PageHeader } from "@/components/host/PageHeader";
import { PostedBy } from "@/components/host/PostedBy";
import { EventAnalyticsPanel } from "@/components/host/EventAnalyticsPanel";
import { WaitlistPanel } from "@/components/host/WaitlistPanel";
import { UnpublishToEdit } from "@/components/host/UnpublishToEdit";
import { SignupsPanel } from "@/components/host/SignupsPanel";
import { EventStatus } from "@/components/host/EventStatus";
import { PosterSection } from "@/components/host/PosterSection";
import {
  UnpublishModal,
  restoreEvent,
  unpublishedToast,
} from "@/components/host/UnpublishModal";
import { EventImg } from "@/components/ui/EventImg";

/**
 * The read-only view of one program. Its own organization (or a superadmin)
 * can edit and un-publish it from here; anyone else can read it in full and
 * share it, which the old list never allowed.
 *
 * An un-published one opens too, for its organization (or a superadmin) to
 * look over before restoring it: a notice and Restore stand in for the tools,
 * and the link and poster are left out, since its public page is gone.
 */
export default function EventDetailsPage() {
  const { id } = useParams<{ id: string }>();
  return <AdminShell>{(ctx) => <EventDetails id={id} ctx={ctx} />}</AdminShell>;
}

function EventDetails({ id, ctx }: { id: string; ctx: ConsoleContext }) {
  const router = useRouter();
  const { show } = useToast();
  const [event, setEvent] = useState<Event | null | undefined>(undefined);
  const [missing, setMissing] = useState("");
  const [unpublishing, setUnpublishing] = useState(false);
  // Un-published: read from /events/archived/{id}, shown with Restore.
  const [archived, setArchived] = useState(false);
  const [sharing, setSharing] = useState(false);
  // Edit asks to un-publish first (UnpublishToEdit).
  const [editing, setEditing] = useState(false);
  // Details | Analytics. ?tab=analytics opens on the numbers, so the tab
  // survives a reload and can be linked to.
  // Details | Waitlist (an event with an attendee limit) | Analytics.
  const [tab, setTab] = useState<"details" | "signups" | "waitlist" | "analytics">("details");
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("tab");
    if (t === "analytics" || t === "waitlist" || t === "signups") setTab(t);
  }, []);
  function chooseTab(next: "details" | "signups" | "waitlist" | "analytics") {
    setTab(next);
    const url = new URL(window.location.href);
    if (next === "details") url.searchParams.delete("tab");
    else url.searchParams.set("tab", next);
    window.history.replaceState(window.history.state, "", url);
  }
  const [restoring, setRestoring] = useState(false);
  const { label: topicLabel } = useCategories();

  useEffect(() => {
    api<Event>(`/events/${id}`)
      .then((ev) => {
        setEvent(ev);
        setArchived(false);
      })
      .catch(async (e) => {
        if (e instanceof ApiError && e.status === 401) router.replace(loginAgainHref());
        else {
          // Un-published, and ours to restore? Then show it, marked as such.
          if (e instanceof ApiError && e.status === 404) {
            try {
              setEvent(await api<Event>(`/events/archived/${id}`));
              setArchived(true);
              return;
            } catch {
              // Not one we can see: fall through to the API's own sentence.
            }
          }
          // The API says which: "That event isn't published any more." for
          // an archived one, "We couldn't find that event." for a bad link
          // (a non-UUID id is a 422 with no sentence to show).
          setMissing(
            e instanceof ApiError && e.status === 404
              ? apiMessage(e, "We couldn't find that event.")
              : e instanceof ApiError && e.status === 422
                ? "We couldn't find that event."
                : "Couldn't load that event. Please refresh and try again.",
          );
          setEvent(null);
        }
      });
  }, [id, router]);

  if (event === null) {
    return (
      <>
        <PageHeader title="Event Details" backHref="/host/events" />
        <p className="mt-6 text-xl text-fg-muted">
          {missing}
        </p>
      </>
    );
  }
  if (!event) return <p className="text-lg text-fg-muted">Loading…</p>;

  const owns = ctx.isSuper || event.host_id === ctx.org.id;
  const canManage = !archived && owns;
  // The numbers are the organization's own (and a superadmin's); another
  // agency's event shows its details only.
  const showAnalytics = owns && tab === "analytics";
  // The waitlist: an event with an attendee limit, for its organization.
  const hasWaitlist = owns && event.capacity != null;
  const showWaitlist = hasWaitlist && tab === "waitlist";
  // Sign-ups: an event that needs registering (signed up on the platform).
  // Only when people sign up here; an outside site keeps its own list.
  const hasSignups =
    owns && event.requires_signup && !(event.registration_mode === "external" && event.registration_url);
  const showSignups = hasSignups && tab === "signups";
  const tabs = [
    ["details", "Details"],
    ...(hasSignups ? [["signups", "Sign-ups"]] : []),
    ...(hasWaitlist
      ? [["waitlist", `Waitlist${event.waitlist_count ? ` (${event.waitlist_count})` : ""}`]]
      : []),
    ["analytics", "Analytics"],
  ] as ["details" | "signups" | "waitlist" | "analytics", string][];
  const current = showAnalytics
    ? "analytics"
    : showSignups
      ? "signups"
      : showWaitlist
        ? "waitlist"
        : "details";

  async function restore() {
    if (!event) return;
    setRestoring(true);
    try {
      await restoreEvent(event.id);
      setEvent(await api<Event>(`/events/${event.id}`));
      setArchived(false);
      show({ title: event.title, description: "was successfully restored" });
    } catch (e) {
      show({
        title: "Couldn't put that back.",
        description: apiMessage(e, "Please refresh and try again."),
        tone: "alert",
      });
    } finally {
      setRestoring(false);
    }
  }

  function print() {
    // Mark just the event, print, then put the page back — the global print
    // rules hide everything outside `.print-target`.
    const el = document.getElementById("event-details");
    el?.classList.add("print-target");
    window.print();
    el?.classList.remove("print-target");
  }

  return (
    // Centred with wide margins, like the create / edit pages it mirrors.
    <div className="mx-auto flex w-full max-w-[1296px] flex-col gap-8 sm:px-8 sm:py-2 lg:px-20 lg:py-4 xl:px-32">
      <PageHeader
        title={event.title}
        titleClassName="event-title"
        // Who posted it, then how many saved it, under the title.
        subtitle={
          <span className="flex flex-col items-start gap-2">
            <PostedBy event={event} showPublished />
            <ConsoleCounts event={event} />
            {/* Share and Print under the count, with their words. */}
            <span className="mt-1 flex items-center gap-2">
              {!archived && (
                <Button onClick={() => setSharing(true)} leadingIcon={<Send />}>
                  Share
                </Button>
              )}
              <Button onClick={print} leadingIcon={<Printer />}>
                Print
              </Button>
            </span>
          </span>
        }
        status={<EventStatus state={archived ? "unpublished" : "published"} />}
        backHref={archived ? "/host/events?scope=unpublished" : "/host/events"}
        actions={
          <>
            {archived && (
              <Button
                variant="primary"
                leadingIcon={<RotateCcw />}
                disabled={restoring}
                onClick={() => void restore()}
              >
                {restoring ? "Restoring…" : "Restore"}
              </Button>
            )}
            {canManage && (
              <>
                {/* Un-published first (it asks), then the edit form. */}
                <Button leadingIcon={<Pencil />} onClick={() => setEditing(true)}>
                  Edit
                </Button>
                <Button
                  variant="danger"
                  trailingIcon={<ArchiveX />}
                  onClick={() => setUnpublishing(true)}
                >
                  Un-publish
                </Button>
              </>
            )}
          </>
        }
      />

      {owns && (
        <div
          role="tablist"
          aria-label="Event"
          className="-mt-2 flex max-w-[1200px] gap-6 border-b border-line"
        >
          {tabs.map(([key, label], i) => {
            const on = key === current;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                id={`tab-${key}`}
                aria-selected={on}
                aria-controls={`panel-${key}`}
                tabIndex={on ? 0 : -1}
                onClick={() => chooseTab(key)}
                onKeyDown={(e) => {
                  if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
                  const step = e.key === "ArrowRight" ? 1 : -1;
                  const next = tabs[(i + step + tabs.length) % tabs.length][0];
                  chooseTab(next);
                  document.getElementById(`tab-${next}`)?.focus();
                }}
                className={`-mb-px border-b-2 pb-3 pt-1 text-base ${
                  on
                    ? "border-fg font-medium text-fg"
                    : "border-transparent text-fg-muted hover:text-fg"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      )}

      {showAnalytics ? (
        <div role="tabpanel" id="panel-analytics" aria-labelledby="tab-analytics">
          <EventAnalyticsPanel eventId={event.id} />
        </div>
      ) : showSignups ? (
        <div role="tabpanel" id="panel-signups" aria-labelledby="tab-signups">
          <SignupsPanel eventId={event.id} />
        </div>
      ) : showWaitlist ? (
        <div role="tabpanel" id="panel-waitlist" aria-labelledby="tab-waitlist">
          <WaitlistPanel
            eventId={event.id}
            capacity={event.capacity ?? 0}
            going={event.saved_count ?? 0}
          />
        </div>
      ) : (
      <div
        role={owns ? "tabpanel" : undefined}
        id="panel-details"
        aria-labelledby={owns ? "tab-details" : undefined}
        className="flex flex-col gap-8"
      >
      {archived && (
        <p
          role="status"
          className="rounded-control border border-line bg-surface-subtle px-4 py-3 text-base text-fg"
        >
          This event is un-published, so members can&apos;t see it. Restore it
          to put every date of it back in the member feed.
        </p>
      )}

      <article
        id="event-details"
        // The event form's layout, group for group and in its words, so an
        // event reads back exactly as it was entered — every field, with
        // what an empty one means ("None", "No limit", "Any age").
        className="grid max-w-[1200px] items-start gap-x-16 gap-y-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,3fr)]"
      >
        {/* The form's picture: 30% on the right from lg, square, scrolling
            with the page (as in the edit view); first in one column. */}
        <div className="aspect-square w-full overflow-hidden rounded-control bg-surface-subtle lg:order-2">
          <EventImg event={event} className="h-full w-full object-cover" />
        </div>

        {/* The edit form's cards, read back (no buttons): Date | Time,
            Location (and its map), Topics, Description, Registration, then
            the Paid event / Special access box. */}
        <div className="flex min-w-0 flex-col gap-3 lg:order-1">
          <div className="grid gap-3 sm:grid-cols-2">
            <ReadCard
              icon={CalendarDays}
              title={cardDate(event.starts_at) || "Date to be announced"}
              detail={repeatLabel(event.recurrence) || "Does not repeat"}
            />
            <ReadCard
              icon={Clock}
              title={cardTime(event.starts_at, event.ends_at) || "No time set"}
              detail={lengthOf(event.starts_at, event.ends_at) ?? (event.ends_at ? null : "No end time")}
            />
          </div>
          {(() => {
            const link = meetingUrl(event);
            if (event.is_virtual)
              return (
                <ReadCard
                  icon={Video}
                  title={link ? (meetingApp(link) ? `Join with ${meetingApp(link)}` : "Join online") : "Virtual event"}
                  detail={
                    link ? (
                      <a href={link} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                        {shortUrl(link)}
                      </a>
                    ) : (
                      "No meeting link yet"
                    )
                  }
                />
              );
            const place = event.location?.trim() ?? "";
            const comma = place.indexOf(",");
            return (
              <>
                <ReadCard
                  icon={MapPin}
                  title={place ? (comma > 0 ? place.slice(0, comma) : place) : "Location to be announced"}
                  detail={place ? (comma > 0 ? place.slice(comma + 1).trim() : "Custom address") : null}
                />
                {place && (
                  <iframe
                    src={mapEmbedUrl(place) ?? undefined}
                    title={`Map of ${place}`}
                    loading="lazy"
                    referrerPolicy="no-referrer-when-downgrade"
                    className="h-48 w-full rounded-card border border-line-card"
                  />
                )}
              </>
            );
          })()}
          <ReadCard
            icon={Tag}
            title="Topics"
            detail={
              (event.categories?.length ? event.categories : [event.category])
                .filter((slug): slug is string => !!slug)
                .map(topicLabel)
                .join(", ") || "None"
            }
          />
          <ReadCard
            icon={AlignLeft}
            title="Description"
            detail={<span className="whitespace-pre-line">{event.description?.trim() || "None"}</span>}
          />
          <ReadCard
            icon={ClipboardPen}
            title={event.requires_signup ? "Registration required" : "No registration"}
            detail={
              event.requires_signup ? (
                <>
                  {event.registration_mode === "external" && event.registration_url ? (
                    <>
                      Sign up on{" "}
                      <a
                        href={event.registration_url}
                        target="_blank"
                        rel="noreferrer"
                        className="underline underline-offset-2"
                      >
                        {siteOf(event.registration_url)}
                      </a>
                    </>
                  ) : (
                    "Sign up on The Belonging Collective"
                  )}
                  {" · "}
                  {event.capacity != null ? `${event.capacity} spots` : "No limit"}
                </>
              ) : (
                "This event is drop-in only"
              )
            }
          />
          <div className="mt-3 flex flex-col divide-y divide-line-card rounded-card border border-line-card">
            <ReadRow label="Paid event">
              {event.is_free
                ? "No"
                : event.price_label && event.price_label !== "Paid"
                  ? event.price_label
                  : "Yes"}
            </ReadRow>
            <ReadRow label="Special access">
              {event.access_group ? event.access_group.name : "No"}
            </ReadRow>
          </div>
          {/* Older events can still carry links and access tags (the form
              no longer asks); shown when there are any. */}
          {!!event.links?.length && (
            <ReadCard
              icon={Link2}
              title="Links"
              detail={
                <span className="flex flex-col gap-0.5">
                  {(event.links ?? []).map((l) => (
                    <a key={l.url} href={l.url} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                      {l.label}
                    </a>
                  ))}
                </span>
              }
            />
          )}
          {event.accessibility_tags.filter((t) => !isDerivedTag(t)).length > 0 && (
            <ReadCard
              icon={Accessibility}
              title="What it offers"
              detail={event.accessibility_tags
                .filter((t) => !isDerivedTag(t))
                .map(tagLabel)
                .join(", ")}
            />
          )}
        </div>
      </article>

      {!archived && event.poster_url && <PosterSection event={event} />}
      </div>
      )}

      {sharing && (
        <ShareModal
          title="Share this event?"
          eventIds={[event.id]}
          organizer
          link={{ getUrl: async () => eventUrl(event.id) }}
          onClose={() => setSharing(false)}
        />
      )}
      {editing && <UnpublishToEdit event={event} onClose={() => setEditing(false)} />}
      {unpublishing && (
        <UnpublishModal
          event={event}
          onClose={() => setUnpublishing(false)}
          onDone={() => {
            setUnpublishing(false);
            unpublishedToast(show, event, () =>
              router.push(`/host/events/${event.id}`),
            );
            router.push("/host/events");
          }}
        />
      )}
    </div>
  );
}

/** "12–18", "12 and up", "Up to 18", or nothing for any age. */
function agesLabel(min: number | null | undefined, max: number | null | undefined) {
  if (min != null && max != null) return `${min}–${max}`;
  if (min != null) return `${min} and up`;
  if (max != null) return `Up to ${max}`;
  return null;
}

/** One of the edit form's cards, read back: its icon, a title, and what's
 *  set under it — the same look, but not a button. */
function ReadCard({
  icon: Icon,
  title,
  detail,
}: {
  icon: LucideIcon;
  title: ReactNode;
  detail?: ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 rounded-card border border-line-card px-4 py-3">
      <Icon aria-hidden="true" className="mt-0.5 shrink-0 text-fg-muted" />
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="text-lg font-medium text-fg">{title}</p>
        {detail != null && detail !== "" && <div className="text-base text-fg-muted">{detail}</div>}
      </div>
    </div>
  );
}

/** A row of the form's switch box, read back: the words, and the answer at the right. */
function ReadRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3">
      <p className="text-lg text-fg">{label}</p>
      <p className="text-base text-fg-muted">{children}</p>
    </div>
  );
}

/** "Fri, Dec 18, 2026" — as the form's Date card reads. */
function cardDate(iso?: string | null): string | null {
  if (!iso) return null;
  return new Date(iso).toLocaleDateString("en-CA", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/** "8:45am – 10:00am" — as the form's Time card reads. */
function cardTime(start?: string | null, end?: string | null): string | null {
  if (!start) return null;
  const at = (iso: string) => {
    const d = new Date(iso);
    return timeLabel(d.getHours() * 60 + d.getMinutes());
  };
  return end ? `${at(start)} – ${at(end)}` : at(start);
}

/** "1 hr 15 mins" between two ISO times, or null. */
function lengthOf(start?: string | null, end?: string | null): string | null {
  if (!start || !end) return null;
  const mins = Math.round((new Date(end).getTime() - new Date(start).getTime()) / 60000);
  if (!(mins > 0)) return null;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return [h ? `${h} ${h === 1 ? "hr" : "hrs"}` : "", m ? `${m} ${m === 1 ? "min" : "mins"}` : ""]
    .filter(Boolean)
    .join(" ");
}

/** "yourorg.ca" from a sign-up link. */
function siteOf(url: string): string {
  try {
    return new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}
