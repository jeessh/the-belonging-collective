"use client";

import type { ReactNode } from "react";
import {
  Bookmark,
  BookmarkCheck,
  CalendarCheck,
  ClipboardPen,
  Clock,
  DoorOpen,
  ExternalLink,
  Hourglass,
  Lock,
  Ticket,
  UserX,
} from "lucide-react";
import type { Event, Me } from "@/lib/api";
import { hostnameOf } from "@/lib/share";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { accessStateOf } from "@/components/member/AccessAction";
import { waitlistState } from "@/components/member/WaitlistAction";

/**
 * Experiment (the event as a page): one box that says how you take part in
 * this event — drop in and save it, or register (here or on the
 * organizer's site), join a waitlist, ask for access — and what has
 * happened so far, with the one button that does the next step.
 *
 * Saving and registering are told apart by the box's heading, its icon and
 * colour, and the words: saving is "keep it in your list", registering is
 * "sign up with the organizer".
 */

type Tone = "save" | "register" | "wait" | "done" | "blocked";

const TONE: Record<Tone, string> = {
  // Drop-in / save: the free green. Register: the paid blue. Waiting:
  // the drop-in yellow. Done: the accent. Blocked: grey.
  save: "bg-tag-free-bg text-tag-free-fg",
  register: "bg-tag-paid-bg text-tag-paid-fg",
  wait: "bg-tag-dropin-bg text-tag-dropin-fg",
  done: "bg-primary-light text-fg",
  blocked: "bg-surface-subtle text-fg-muted",
};

type State = {
  heading: string;
  tone: Tone;
  icon: ReactNode;
  title: string;
  detail: ReactNode;
  /** The line over the member's name ("Welcome, Sam! …"). */
  welcome?: string;
};

function stateOf(event: Event, saved: boolean, first: string | null): State {
  const org = event.host_name;
  const site = hostnameOf(event.registration_url);
  const external =
    event.requires_signup && event.registration_mode === "external" && !!event.registration_url;
  const access = accessStateOf(event);
  const wait = waitlistState(event);
  const hi = first ? `Welcome, ${first}! ` : "";

  if (access && access !== "approved") {
    const group = event.access_group?.name ?? "a group";
    if (access === "requested")
      return {
        heading: "Special access",
        tone: "wait",
        icon: <Hourglass />,
        title: "Request sent",
        detail: `${org} will let you know once they've looked at it.`,
      };
    if (access === "declined" || access === "revoked")
      return {
        heading: "Special access",
        tone: "blocked",
        icon: <UserX />,
        title: "Access not approved",
        detail: `This event is for members of ${group}.`,
      };
    return {
      heading: "Special access",
      tone: "blocked",
      icon: <Lock />,
      title: `For members of ${group}`,
      detail: `Ask ${org} to let you in. Once they approve you, you can save it.`,
      welcome: `${hi}To take part, ask for access below.`,
    };
  }

  if (wait === "waiting")
    return {
      heading: "Waitlist",
      tone: "wait",
      icon: <Hourglass />,
      title: "You're on the waitlist",
      detail: `${org} will email you if a spot opens up.`,
    };
  if (wait === "declined")
    return {
      heading: "Waitlist",
      tone: "blocked",
      icon: <UserX />,
      title: "Not able to join",
      detail: `${org} couldn't offer you a spot this time.`,
    };
  if (wait === "join")
    return {
      heading: "Waitlist",
      tone: "wait",
      icon: <Clock />,
      title: "This event is full",
      detail: `Join the waitlist and ${org} will email you if a spot opens up.`,
      welcome: `${hi}To be considered, join the waitlist below.`,
    };

  if (saved && external)
    return {
      heading: "Registration",
      tone: "done",
      icon: <BookmarkCheck />,
      title: "Saved — have you registered?",
      detail: (
        <>
          Saving keeps it in your list but doesn&apos;t sign you up. Registration
          happens on <span className="font-medium text-fg">{site}</span>.
        </>
      ),
    };
  if (saved && event.requires_signup)
    return {
      heading: "Registration",
      tone: "done",
      icon: <CalendarCheck />,
      title: "You're registered",
      detail: "It's in your saved events. We'll email you a reminder the day before.",
    };
  if (saved)
    return {
      heading: "Attending",
      tone: "done",
      icon: <BookmarkCheck />,
      title: "Saved to your list",
      detail: "No need to register — just show up. We'll email you a reminder the day before.",
    };

  if (external)
    return {
      heading: "Registration",
      tone: "register",
      icon: <Ticket />,
      title: "Registration required",
      detail: (
        <>
          {org} takes sign-ups on <span className="font-medium text-fg">{site}</span>.
          You&apos;ll register there, then we&apos;ll ask if you want to save it here.
        </>
      ),
      welcome: `${hi}To join this event, register below.`,
    };
  if (event.requires_signup)
    return {
      heading: "Registration",
      tone: "register",
      icon: <ClipboardPen />,
      title: "Registration required",
      detail:
        event.capacity
          ? "Spots are limited. Registering saves it to your list and holds your spot for an hour."
          : "Registering adds it to your saved events, so you get a reminder the day before.",
      welcome: `${hi}To join this event, register below.`,
    };
  return {
    heading: "Attending",
    tone: "save",
    icon: <DoorOpen />,
    title: "Drop in — no registration needed",
    detail: "Just show up. Save it to keep it in your list and get a reminder the day before.",
    welcome: `${hi}Want a reminder? Save it below.`,
  };
}

export function AttendCard({
  event,
  saved,
  me,
  busy = false,
  onSave,
  onUnsave,
  onRegister,
  onJoinWaitlist,
  onLeaveWaitlist,
  onRequestAccess,
  hideActionOnPhone = false,
}: {
  event: Event;
  saved: boolean;
  me: Me | null;
  busy?: boolean;
  onSave: () => void;
  onUnsave: () => void;
  onRegister: () => void;
  onJoinWaitlist: () => void;
  onLeaveWaitlist: () => void;
  onRequestAccess: () => void;
  /** A phone has the buttons in its pinned bar instead. */
  hideActionOnPhone?: boolean;
}) {
  const s = stateOf(event, saved, me?.first_name ?? null);
  const name = me ? `${me.first_name} ${me.last_name}`.trim() : null;
  const site = hostnameOf(event.registration_url);
  const external =
    event.requires_signup && event.registration_mode === "external" && !!event.registration_url;
  const access = accessStateOf(event);
  const wait = waitlistState(event);
  const showSpots =
    typeof event.spots_left === "number" && !!event.capacity && !event.is_full && !saved;

  // The one main button, by state.
  let action: ReactNode = null;
  let secondary: ReactNode = null;
  if (access && access !== "approved") {
    action =
      access === "none" ? (
        <Button variant="primary" size="lg" disabled={busy} onClick={onRequestAccess} trailingIcon={<Lock />}>
          Request access
        </Button>
      ) : null;
  } else if (wait === "join") {
    action = (
      <Button variant="primary" size="lg" onClick={onJoinWaitlist} trailingIcon={<Clock />}>
        Join waitlist
      </Button>
    );
  } else if (wait === "waiting") {
    secondary = (
      <button type="button" onClick={onLeaveWaitlist} className={QUIET}>
        Leave the waitlist
      </button>
    );
  } else if (saved) {
    if (external)
      action = (
        <Button size="lg" onClick={onRegister} trailingIcon={<ExternalLink />}>
          Register on {site}
        </Button>
      );
    secondary = (
      <button type="button" onClick={onUnsave} className={`${QUIET} !text-danger-fg`}>
        Remove from saved events
      </button>
    );
  } else if (event.requires_signup) {
    action = (
      <Button
        variant="primary"
        size="lg"
        onClick={onRegister}
        trailingIcon={external ? <ExternalLink /> : <ClipboardPen />}
      >
        {external ? `Register on ${site}` : "Register"}
      </Button>
    );
  } else {
    action = (
      <Button variant="primary" size="lg" onClick={onSave} trailingIcon={<Bookmark />}>
        Save event
      </Button>
    );
  }

  return (
    <section
      aria-labelledby="attend-heading"
      className="overflow-hidden rounded-card border border-line-card bg-surface"
    >
      <h2
        id="attend-heading"
        className="border-b border-line-card bg-surface-subtle px-5 py-3 text-lg font-medium text-fg-muted"
      >
        {s.heading}
      </h2>

      <div className="flex items-start gap-4 px-5 py-5">
        <span
          aria-hidden="true"
          className={`grid size-12 shrink-0 place-items-center rounded-control [&>svg]:size-6 ${TONE[s.tone]}`}
        >
          {s.icon}
        </span>
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-xl font-medium leading-snug text-fg">{s.title}</p>
          <p className="text-lg leading-[1.4] text-fg-muted">{s.detail}</p>
          {showSpots && (
            <p className="mt-1 text-lg font-medium text-tag-paid-fg">
              {event.spots_left} of {event.capacity} spots left
            </p>
          )}
        </div>
      </div>

      {(action || secondary || s.welcome) && (
        <div
          className={`flex flex-col gap-4 border-t border-line-card px-5 py-5 ${
            hideActionOnPhone && !secondary ? "max-sm:hidden" : ""
          }`}
        >
          {s.welcome && (
            <p className={`text-lg text-fg ${hideActionOnPhone ? "max-sm:hidden" : ""}`}>
              {me ? s.welcome : "Log in or create an account to continue."}
            </p>
          )}
          {me && s.welcome && (
            <div className={`flex min-w-0 items-center gap-3 ${hideActionOnPhone ? "max-sm:hidden" : ""}`}>
              <Avatar name={name} src={me.avatar_url} emblem={me.avatar_emblem} size={32} />
              <p className="min-w-0 truncate text-lg">
                <span className="font-medium text-fg">{name}</span>
                {me.email && <span className="ml-2 text-fg-muted">{me.email}</span>}
              </p>
            </div>
          )}
          {action && (
            <div className={`flex flex-col [&>*]:w-full ${hideActionOnPhone ? "max-sm:hidden" : ""}`}>
              {action}
            </div>
          )}
          {secondary}
        </div>
      )}
    </section>
  );
}

const QUIET =
  "w-fit rounded-control text-lg font-medium text-fg underline decoration-line underline-offset-4 hover:decoration-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-border";
