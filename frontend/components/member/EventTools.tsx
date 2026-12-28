"use client";

import { useState, type ReactNode } from "react";
import { Printer, Send } from "lucide-react";
import type { Event } from "@/lib/api";
import { publicEventUrl } from "@/lib/share";
import { Button } from "@/components/ui/Button";
import { GoingCount } from "@/components/ui/GoingCount";
import { EventDetails } from "@/components/member/EventDetails";
import { ShareModal } from "@/components/member/ShareModal";
import { PrintPreview } from "@/components/member/PrintPreview";

/** Share and Print for one program (no per-event calendar button: saving
    syncs the member's calendar) — the dialog's and the page's bottom right. */
export function EventTools({
  event,
  lead = false,
  printLeads = false,
  before,
  onShare,
  printOnPhone = true,
  outlined = false,
}: {
  /** Share and Print as outlined (secondary) buttons — the event page. */
  outlined?: boolean;
  /** False: no Print on a phone (the event page's bottom bar is Share and
      the main button). */
  printOnPhone?: boolean;
  /** Share handled by the caller (the event dialog swaps to its share
      view) instead of opening the sheet over it. */
  onShare?: () => void;
  /** Drawn first in the row, before Share (the dialog's Un-Save, always
      the leftmost button). */
  before?: ReactNode;
  event: Event;
  /** A shared list's dialog, where nothing can be saved: Print is the
      primary button at the very right, Share secondary beside it. */
  printLeads?: boolean;
  /** Once the event is saved, Share and Print lead (primary, secondary)
      and Un-save drops to tertiary; otherwise they are quiet ghosts. */
  lead?: boolean;
}) {
  const [open, setOpen] = useState<"share" | "print" | null>(null);
  const big = lead || printLeads;
  const url = typeof window === "undefined" ? "" : publicEventUrl(event.id);

  return (
    <>
      {/* Saved (`lead`): Print, then Share at the very right, each its own
          width. Otherwise two quiet ghosts. */}
      <div
        // On a phone the row has the width to itself: the two share it.
        className={`flex max-sm:w-full max-sm:[&>*]:flex-1 ${big ? "w-full flex-row-reverse gap-3" : outlined ? "flex-wrap gap-4 max-sm:flex-nowrap" : "flex-wrap gap-1 max-sm:flex-nowrap"} ${
          printLeads ? "[&>*:first-child]:order-2" : ""
        }`}
      >
        {before}
        <Button
          variant={lead ? "primary" : printLeads || outlined ? "secondary" : "ghost"}
          // Save Event's size, ghost or not.
          size="lg"
          // The event page's phone bar: outlined, like a secondary button,
          // beside the main one.
          onClick={() => (onShare ? onShare() : setOpen("share"))}
          trailingIcon={<Send />}
        >
          Share
        </Button>
        <Button
          variant={printLeads ? "primary" : lead || outlined ? "secondary" : "ghost"}
          // Save Event's size, ghost or not.
          size="lg"
          className={`${printLeads ? "order-1" : ""} ${printOnPhone ? "" : "max-sm:!hidden"}`}
          onClick={() => setOpen("print")}
          trailingIcon={<Printer />}
        >
          Print
        </Button>
      </div>

      {open === "share" && (
        <ShareModal
          title="Share this event?"
          eventIds={[event.id]}
          link={{ getUrl: async () => url }}
          onClose={() => setOpen(null)}
        />
      )}
      {open === "print" && (
        <PrintPreview
          title={event.title}
          printLabel="Print Event"
          titleOnPaper={false}
          onClose={() => setOpen(null)}
        >
          <EventDetails
            event={event}
            titleAs="h3"
            fixedDates
            // On paper only a number means anything; the anonymous
            // "See who else is going" has nothing to open.
            going={
              typeof event.saved_count === "number" ? (
                <GoingCount capacity={event.capacity} count={event.saved_count} />
              ) : undefined
            }
          />
        </PrintPreview>
      )}
    </>
  );
}
