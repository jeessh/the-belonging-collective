import type { Event } from "@/lib/api";

/**
 * A virtual event's location is its meeting link when the organizer gave
 * one (the console's "Meeting link" box). Anything else in it — "Online",
 * "Zoom — link sent after sign-up" — is words, and is shown as they are.
 */
export function meetingUrl(event: Pick<Event, "is_virtual" | "location">): string | null {
  const loc = event.location?.trim();
  if (!event.is_virtual || !loc) return null;
  if (/^https?:\/\/\S+$/i.test(loc)) return loc;
  // "meet.google.com/abc-defg-hij" typed without the https://.
  if (/^[\w-]+(\.[\w-]+)+\/\S*$/.test(loc)) return `https://${loc}`;
  // A calendar invite pasted whole ("… Video call link:
  // https://meet.google.com/…"): the first link in it.
  const found = loc.match(/https?:\/\/[^\s<>"')]+/i);
  if (found) return found[0].replace(/[.,;:]+$/, "");
  return null;
}

/** The meeting app a link is for, by its address — "Google Meet", "Zoom"… */
export function meetingApp(url: string): string | null {
  let host = "";
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
  if (host === "meet.google.com") return "Google Meet";
  if (host === "zoom.us" || host.endsWith(".zoom.us")) return "Zoom";
  if (host === "teams.microsoft.com" || host === "teams.live.com") return "Microsoft Teams";
  if (host.endsWith("webex.com")) return "Webex";
  return null;
}

/** "meet.google.com/pcx-gibx-mxy": the link without its https:// or a
    trailing slash, for showing under "Join with …". */
export function shortUrl(url: string): string {
  return url.replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/\/$/, "");
}

/** What an event's "where" line says: a link reads as "Online". */
export function placeLabel(event: Pick<Event, "is_virtual" | "location">): string {
  if (meetingUrl(event)) return "Online";
  return event.location || (event.is_virtual ? "Online" : "Location to be announced");
}
