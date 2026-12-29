import type { ReactNode } from "react";
import type { Event } from "@/lib/api";
import { accessStateOf } from "@/components/member/AccessAction";
import { waitlistState } from "@/components/member/WaitlistAction";

/**
 * Experiment (the event as a page): a short label over the Save / Register
 * button saying how you take part — drop in and save it, or register (here
 * here on the platform), a waitlist, special access — and, once you
 * have, what that did. Saving and registering are told apart by the words.
 */

type Note = { title: string; detail: ReactNode };

function noteOf(event: Event, saved: boolean, going: boolean): Note {
  const org = event.host_name;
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

  // Signed up (here, on the platform) or marked going — either one saves
  // the event, so it reaches the member's calendar — or only saved.
  if (going)
    return { title: "Marked as going", detail: "You've successfully signed up for this event" };
  if (saved && event.requires_signup)
    return { title: "Saved for later", detail: "You haven't signed up yet. Sign up when you're ready." };
  if (saved)
    return { title: "Saved for later", detail: "Mark as going when you're sure you'll be there." };
  if (event.requires_signup && event.registration_mode === "external" && event.registration_url) {
    let site = event.registration_url;
    try {
      site = new URL(/^https?:\/\//i.test(site) ? site : `https://${site}`).hostname.replace(/^www\./, "");
    } catch {
      /* shown as typed */
    }
    return {
      title: "Registration required",
      detail: `${org} takes sign-ups on their own site, ${site}.`,
    };
  }
  if (event.requires_signup)
    return {
      title: "Registration required",
      detail: `Sign up here to save your place with ${org}. It takes a minute.`,
    };
  return {
    title: "Drop-in Event",
    detail: "No event registration is required",
  };
}

export function AttendNote({
  event,
  saved,
  going = false,
}: {
  event: Event;
  saved: boolean;
  /** Prototype: signed up, not only saved for later. */
  going?: boolean;
}) {
  const n = noteOf(event, saved, going);
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <p className="text-lg font-medium leading-snug text-fg">{n.title}</p>
      <p className="text-base leading-[1.4] text-fg-muted">{n.detail}</p>
    </div>
  );
}
