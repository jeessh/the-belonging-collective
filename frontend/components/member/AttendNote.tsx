import type { ReactNode } from "react";
import {
  BookmarkCheck,
  CalendarCheck,
  ClipboardPen,
  Clock,
  DoorOpen,
  Hourglass,
  Lock,
  Ticket,
  UserX,
} from "lucide-react";
import type { Event } from "@/lib/api";
import { hostnameOf } from "@/lib/share";
import { accessStateOf } from "@/components/member/AccessAction";
import { waitlistState } from "@/components/member/WaitlistAction";

/**
 * Experiment (the event as a page): a short label over the Save / Register
 * button saying how you take part — drop in and save it, or register (here
 * or on the organizer's site), a waitlist, special access — and, once you
 * have, what that did. Saving and registering are told apart by the icon,
 * its colour and the words.
 */

type Tone = "save" | "register" | "wait" | "done" | "blocked";

const TONE: Record<Tone, string> = {
  // Drop-in / save: the Free green. Register: the Paid blue. Waiting: the
  // drop-in yellow. Done: the accent. Blocked: grey.
  save: "bg-tag-free-bg text-tag-free-fg",
  register: "bg-tag-paid-bg text-tag-paid-fg",
  wait: "bg-tag-dropin-bg text-tag-dropin-fg",
  done: "bg-primary-light text-fg",
  blocked: "bg-surface-subtle text-fg-muted",
};

type Note = { tone: Tone; icon: ReactNode; title: string; detail: ReactNode };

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
      return { tone: "wait", icon: <Hourglass />, title: "Request sent", detail: `${org} will let you know once they've looked at it.` };
    if (access === "declined" || access === "revoked")
      return { tone: "blocked", icon: <UserX />, title: "Access not approved", detail: `This event is for members of ${group}.` };
    return { tone: "blocked", icon: <Lock />, title: `For members of ${group}`, detail: `Ask ${org} to let you in. Once they approve you, you can save it.` };
  }
  if (wait === "waiting")
    return { tone: "wait", icon: <Hourglass />, title: "You're on the waitlist", detail: `${org} will email you if a spot opens up.` };
  if (wait === "declined")
    return { tone: "blocked", icon: <UserX />, title: "Not able to join", detail: `${org} couldn't offer you a spot this time.` };
  if (wait === "join")
    return { tone: "wait", icon: <Clock />, title: "This event is full", detail: `Join the waitlist and ${org} will email you if a spot opens up.` };

  if (saved && external)
    return {
      tone: "done",
      icon: <BookmarkCheck />,
      title: "Saved — have you registered?",
      detail: <>Saving keeps it in your list but doesn&apos;t sign you up. Registration happens on {site}.</>,
    };
  if (saved && event.requires_signup)
    return { tone: "done", icon: <CalendarCheck />, title: "You're registered", detail: "We'll email you a reminder the day before." };
  if (saved)
    return { tone: "done", icon: <BookmarkCheck />, title: "Saved to your list", detail: "No need to register — just show up. We'll email you a reminder the day before." };

  if (external)
    return {
      tone: "register",
      icon: <Ticket />,
      title: "Registration required",
      detail: <>{org} takes sign-ups on {site}. You&apos;ll register there, then we&apos;ll ask if you want to save it here.</>,
    };
  if (event.requires_signup)
    return {
      tone: "register",
      icon: <ClipboardPen />,
      title: "Registration required",
      detail: event.capacity
        ? "Spots are limited. Registering saves it to your list and holds your spot for an hour."
        : "Registering adds it to your saved events, with a reminder the day before.",
    };
  return {
    tone: "save",
    icon: <DoorOpen />,
    title: "Drop in — no registration needed",
    detail: "Just show up. Save it to keep it in your list and get a reminder the day before.",
  };
}

export function AttendNote({ event, saved }: { event: Event; saved: boolean }) {
  const n = noteOf(event, saved);
  return (
    <div className="flex items-start gap-3">
      <span
        aria-hidden="true"
        className={`grid size-10 shrink-0 place-items-center rounded-control [&>svg]:size-5 ${TONE[n.tone]}`}
      >
        {n.icon}
      </span>
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="text-lg font-medium leading-snug text-fg">{n.title}</p>
        <p className="text-base leading-[1.4] text-fg-muted">{n.detail}</p>
      </div>
    </div>
  );
}
