import type { ReactNode } from "react";
import type { Event } from "@/lib/api";
import { hostnameOf } from "@/lib/share";
import { accessStateOf } from "@/components/member/AccessAction";
import { waitlistState } from "@/components/member/WaitlistAction";

/**
 * Experiment (the event as a page): a short label over the Save / Register
 * button saying how you take part — drop in and save it, or register (here
 * or on the organizer's site), a waitlist, special access — and, once you
 * have, what that did. Saving and registering are told apart by the words.
 */

type Note = { title: string; detail: ReactNode };

function noteOf(event: Event, saved: boolean): Note {
  const org = event.host_name;
  const site = <span className="font-medium text-fg">{hostnameOf(event.registration_url)}</span>;
  const external =
    event.requires_signup && event.registration_mode === "external" && !!event.registration_url;
  const access = accessStateOf(event);
  const wait = waitlistState(event);

  if (access && access !== "approved") {
    const group = event.access_group?.name ?? "a group";
    if (access === "requested")
      return { title: "Request sent", detail: `${org} will let you know once they've looked at it.` };
    if (access === "declined" || access === "revoked")
      return { title: "Access not approved", detail: `This event is for members of ${group}.` };
    return { title: `For members of ${group}`, detail: `Ask ${org} to let you in. Once they approve you, you can save it.` };
  }
  if (wait === "waiting")
    return { title: "You're on the waitlist", detail: `${org} will email you if a spot opens up.` };
  if (wait === "declined")
    return { title: "Not able to join", detail: `${org} couldn't offer you a spot this time.` };
  if (wait === "join")
    return { title: "This event is full", detail: `Join the waitlist and ${org} will email you if a spot opens up.` };

  if (saved && external)
    return {
      title: "Saved — have you registered?",
      detail: <>Saving keeps it in your list but doesn&apos;t sign you up. Registration happens on {site}.</>,
    };
  if (saved && event.requires_signup)
    return { title: "You're registered", detail: "We'll email you a reminder the day before." };
  if (saved)
    return { title: "Saved to your list", detail: "No need to register — just show up. We'll email you a reminder the day before." };

  if (external)
    return {
      title: "Registration required",
      detail: <>{org} takes sign-ups on {site}. You&apos;ll register there, then we&apos;ll ask if you want to save it here.</>,
    };
  if (event.requires_signup)
    return {
      title: "Registration required",
      detail: event.capacity
        ? "Spots are limited. Registering saves it to your list and holds your spot for an hour."
        : "Registering adds it to your saved events, with a reminder the day before.",
    };
  return {
    title: "Drop in — no registration needed",
    detail: "Just show up. Save it to keep it in your list and get a reminder the day before.",
  };
}

export function AttendNote({ event, saved }: { event: Event; saved: boolean }) {
  const n = noteOf(event, saved);
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <p className="text-lg font-medium leading-snug text-fg">{n.title}</p>
      <p className="text-base leading-[1.4] text-fg-muted">{n.detail}</p>
    </div>
  );
}
