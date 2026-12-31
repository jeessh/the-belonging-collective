import { Suspense } from "react";
import type { Metadata } from "next";
import { BackButton } from "@/components/ui/BackButton";
import { PublicHeader } from "@/components/PublicHeader";
import { notFound } from "next/navigation";
import { EventActions } from "@/components/EventActions";
import { EventDetails } from "@/components/member/EventDetails";
import { EventTools } from "@/components/member/EventTools";
import { longDate } from "@/lib/time";
import { LiveGoingCount } from "@/components/member/LiveGoingCount";
import { fetchEvent, siteUrl } from "@/lib/serverApi";
import { hostnameOf } from "@/lib/share";
import type { Event } from "@/lib/api";

// Server-rendered on purpose. This is the page nonprofits paste into a Facebook
// post and the only thing a search engine can index — both need the content in
// the HTML, not behind a client fetch that runs after a cookie check.
//
// A short window because archiving a program has to take it off member-facing
// surfaces promptly: while a page is cached its outbound registration button
// still works, since that opens a URL the browser already holds rather than
// asking the backend. A minute of that is tolerable; five was not.
export const revalidate = 60;

type Params = { params: Promise<{ id: string }> };

function summarize(event: Event): string {
  // In Toronto: the server runs in UTC, where an evening program is
  // already tomorrow.
  const when = longDate(event.starts_at) || null;
  const facts = [when, event.location, event.host_name].filter(Boolean);
  const lead = event.description?.trim();
  return lead
    ? `${facts.join(" · ")} — ${lead}`.slice(0, 300)
    : facts.join(" · ");
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  const event = await fetchEvent(id);
  if (!event) return { title: "Program not found" };

  const description = summarize(event);
  const url = `${siteUrl()}/events/${event.id}`;
  // No cover → the branded card drawn by ./og/route.tsx.
  const images = [event.cover_image_url ?? `${url}/og`];

  return {
    title: event.title,
    description,
    // A restricted program opens from its link, but it is not for the open
    // web to list.
    robots: event.access_group ? { index: false, follow: false } : undefined,
    alternates: { canonical: url },
    openGraph: {
      title: event.title,
      description,
      url,
      type: "article",
      images,
    },
    twitter: {
      card: "summary_large_image",
      title: event.title,
      description,
      images,
    },
  };
}

export default async function EventPage({ params }: Params) {
  const { id } = await params;
  const event = await fetchEvent(id);
  if (!event) notFound();

  const external =
    event.requires_signup &&
    event.registration_mode === "external" &&
    !!event.registration_url;

  // Search engines get the structured version; people get the page below.
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Event",
    name: event.title,
    description: event.description || undefined,
    startDate: event.starts_at ?? undefined,
    endDate: event.ends_at ?? undefined,
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    location: event.location
      ? { "@type": "Place", name: event.location }
      : undefined,
    image: event.cover_image_url ?? undefined,
    organizer: event.host_name
      ? { "@type": "Organization", name: event.host_name }
      : undefined,
    isAccessibleForFree: event.is_free,
    url: `${siteUrl()}/events/${event.id}`,
  };

  return (
    // The event as a page, the way it opens inside the platform (the feed's
    // event page): white, full width with the feed's margins, "← Back to
    // events" with Share / Print on its row, the picture on the right and
    // the buttons in the header — just without the saved panel.
    <div className="min-h-dvh bg-surface text-fg">
      <PublicHeader />
      <main className="mx-auto flex w-full max-w-[calc(1012px+12rem)] flex-col gap-6 px-4 pb-12 pt-4 sm:px-6 sm:pt-6 lg:px-16 lg:pt-9 xl:px-24">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <div className="flex items-center justify-between gap-3">
          <BackButton label="Back to events" href="/" />
          <div className="[&_button]:!min-h-10 [&_button]:!px-4 [&_button]:!py-1.5 [&_button]:!text-lg [&_button_svg]:!size-5">
            <EventTools event={event} outlined printOnPhone={false} />
          </div>
        </div>
        <article>
          <EventDetails
            event={event}
            titleAs="h1"
            pictureRight
            actionsInHeader
            going={
              <LiveGoingCount
                eventId={event.id}
                signInHref={`/signup?next=${encodeURIComponent(`/events/${event.id}`)}`}
              />
            }
            hint={external ? hostnameOf(event.registration_url) : undefined}
            actions={
              <Suspense fallback={null}>
                <EventActions event={event} />
              </Suspense>
            }
          />
        </article>
      </main>
    </div>
  );
}
