"use client";

import { Hourglass, Users } from "lucide-react";
import type { Event } from "@/lib/api";
import { Button } from "@/components/ui/Button";

/**
 * Stands in for Save / Register once a program's attendee limit is reached
 * (`is_full`), or while the member is waiting on it: "Join waitlist", then
 * "Leave waitlist"; declined, a disabled "Not able to join". Returns null
 * when the usual Save / Register applies — the caller draws those.
 */
// Lives in lib/waitlist (callable from server components); re-exported here.
import { waitlistState } from "@/lib/waitlist";
export { waitlistState };

export function WaitlistAction({
  event,
  onJoin,
  onLeave,
  className = "",
  size = "lg",
  onPointerDown,
}: {
  event: Event;
  onJoin: () => void;
  onLeave: () => void;
  className?: string;
  size?: "md" | "lg";
  onPointerDown?: (e: React.PointerEvent) => void;
}) {
  const state = waitlistState(event);
  if (state === "join")
    return (
      <Button
        variant="primary"
        size={size}
        className={className}
        onClick={onJoin}
        onPointerDown={onPointerDown}
        trailingIcon={<Users />}
        aria-label={`${event.title} is full. Join the waitlist`}
      >
        Join waitlist
      </Button>
    );
  if (state === "waiting")
    return (
      <Button
        size={size}
        className={className}
        onClick={onLeave}
        onPointerDown={onPointerDown}
        trailingIcon={<Hourglass />}
        aria-label={`On the waitlist for ${event.title}. Leave the waitlist`}
      >
        Leave waitlist
      </Button>
    );
  if (state === "declined")
    return (
      <Button size={size} className={className} disabled>
        Not able to join
      </Button>
    );
  return null;
}
