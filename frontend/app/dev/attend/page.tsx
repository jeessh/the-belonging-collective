"use client";

import { notFound } from "next/navigation";
import type { Event, Me } from "@/lib/api";
import { AttendCard } from "@/components/member/AttendCard";

/**
 * Dev only: every state of the event page's registration box, side by side
 * (the event-as-page experiment). Mock events; the buttons do nothing.
 */
const base = {
  id: "demo",
  title: "Games at the Hangout",
  host_name: "KW Hab",
  requires_signup: false,
  registration_mode: "internal",
  registration_url: null,
  capacity: null,
  spots_left: null,
  is_full: false,
  viewer_status: null,
  access_group: null,
  access_status: null,
} as unknown as Event;

const ext = { requires_signup: true, registration_mode: "external", registration_url: "https://www.eventbrite.ca/e/123" };
const group = { access_group: { id: "g", name: "LEG Up! participants" } };

const STATES: { label: string; event: Partial<Event>; saved?: boolean; signedOut?: boolean }[] = [
  { label: "Drop-in, not saved", event: {} },
  { label: "Drop-in, saved", event: {}, saved: true },
  { label: "Drop-in, signed out", event: {}, signedOut: true },
  { label: "Register on organizer's site", event: ext as Partial<Event> },
  { label: "Organizer's site, saved", event: ext as Partial<Event>, saved: true },
  { label: "Register here, limited spots", event: { requires_signup: true, capacity: 20, spots_left: 5 } },
  { label: "Registered here", event: { requires_signup: true }, saved: true },
  { label: "Full — join waitlist", event: { capacity: 20, spots_left: 0, is_full: true } },
  { label: "On the waitlist", event: { capacity: 20, is_full: true, viewer_status: "waitlisted" } },
  { label: "Special access, not asked", event: { ...group, access_status: "none" } as Partial<Event> },
  { label: "Special access, requested", event: { ...group, access_status: "requested" } as Partial<Event> },
];

const me = {
  first_name: "Sam",
  last_name: "Rivera",
  email: "sam@example.com",
} as unknown as Me;

const noop = () => {};

export default function AttendPreview() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <main className="min-h-dvh bg-surface px-4 py-10 sm:px-10">
      <h1 className="mb-2 text-3xl font-medium">Registration box — every state</h1>
      <p className="mb-10 text-lg text-fg-muted">
        Event-as-page experiment. Mock events; the buttons do nothing.
      </p>
      <div className="grid gap-10 md:grid-cols-2 xl:grid-cols-3">
        {STATES.map((s) => (
          <div key={s.label} className="flex flex-col gap-3">
            <p className="text-base font-medium uppercase tracking-wide text-fg-muted">{s.label}</p>
            <AttendCard
              event={{ ...base, ...s.event } as Event}
              saved={!!s.saved}
              me={s.signedOut ? null : me}
              onSave={noop}
              onUnsave={noop}
              onRegister={noop}
              onJoinWaitlist={noop}
              onLeaveWaitlist={noop}
              onRequestAccess={noop}
            />
          </div>
        ))}
      </div>
    </main>
  );
}
