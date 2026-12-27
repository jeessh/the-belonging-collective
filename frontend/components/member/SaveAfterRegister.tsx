"use client";

import { Bookmark, Check } from "lucide-react";
import { hostnameOf } from "@/lib/share";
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
  signUp = false,
}: {
  event: Event;
  onSave: () => void;
  onClose: () => void;
  /** Prototype (the event page): ask whether they signed up, and "yes"
      marks them going. */
  signUp?: boolean;
}) {
  if (signUp)
    return (
      <div className="relative z-[70]">
        <Modal title={`Did you sign up on ${hostnameOf(event.registration_url)}?`} onClose={onClose}>
          <p className="mt-2 text-xl leading-[1.4] text-fg-muted">
            If you finished signing up for <span className="font-medium text-fg">{event.title}</span>,
            we&apos;ll mark you as going and add it to your saved events.
          </p>
          <div className="mt-8 flex flex-col gap-4 sm:flex-row [&>*]:flex-1">
            <Button size="lg" onClick={onClose}>
              Not yet
            </Button>
            <Button variant="primary" size="lg" onClick={onSave} trailingIcon={<Check />}>
              Yes, I signed up
            </Button>
          </div>
        </Modal>
      </div>
    );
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
