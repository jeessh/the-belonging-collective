"use client";

import { Bookmark } from "lucide-react";
import type { Event } from "@/lib/api";
import { Modal } from "@/components/Modal";
import { Button } from "@/components/ui/Button";

/**
 * Asked when the member comes back from the organizer's registration page:
 * registering happened over there, so saving is offered here, not assumed.
 * Not now leaves the event unsaved.
 */
export function SaveAfterRegister({
  event,
  onSave,
  onClose,
}: {
  event: Event;
  onSave: () => void;
  onClose: () => void;
}) {
  return (
    // Above the event dialog (z-[60]) when it was opened from there.
    <div className="relative z-[70]">
      <Modal title="Would you like to save this event too?" onClose={onClose}>
        <p className="mt-2 text-xl leading-[1.4] text-fg-muted">
          Save <span className="font-medium text-fg">{event.title}</span> to keep it in your
          Saved Events, so it&apos;s easy to find again.
        </p>
        <div className="mt-8 flex flex-col gap-4 sm:flex-row [&>*]:flex-1">
          <Button size="lg" onClick={onClose}>
            Not now
          </Button>
          <Button variant="primary" size="lg" onClick={onSave} trailingIcon={<Bookmark />}>
            Save event
          </Button>
        </div>
      </Modal>
    </div>
  );
}
