import type { Event } from "@/lib/api";

/**
 * Where the viewer stands with a full program's waitlist: "join" (full, not
 * saved), "waiting", "declined" — or null when there's nothing to say.
 * A plain module (no "use client"), so server-rendered pages — the public
 * event page's AttendNote — can call it too.
 */
export function waitlistState(event: Event): "join" | "waiting" | "declined" | null {
  if (event.viewer_status === "waitlisted") return "waiting";
  if (event.viewer_status === "declined") return "declined";
  if (event.is_full && event.viewer_status !== "saved") return "join";
  return null;
}
