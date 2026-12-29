import type { Event } from "@/lib/api";

/**
 * Whether an event that needs signing up has stopped taking sign-ups:
 * "past" once it's over (its end, or its start without one), "full" once
 * its sign-ups reach the attendee limit (`signups_full`, from the server).
 * null for an event still open — or one that needs no sign-up. The API
 * refuses both (routes/registrations); this is what hides the buttons.
 */
export type SignUpClosed = "past" | "full" | null;

export function signUpClosed(event: Event, now: Date = new Date()): SignUpClosed {
  if (!event.requires_signup) return null;
  const last = event.ends_at ?? event.starts_at;
  if (last && new Date(last).getTime() <= now.getTime()) return "past";
  if (event.signups_full) return "full";
  return null;
}

/** What a closed Sign up button says instead. */
export const CLOSED_LABEL: Record<Exclude<SignUpClosed, null>, string> = {
  past: "Sign-ups closed",
  full: "No spots left",
};
