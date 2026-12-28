"use client";

import { useState } from "react";
import { Bookmark, ClipboardPen } from "lucide-react";
import type { Event } from "@/lib/api";
import { Modal } from "@/components/Modal";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";

const KEY = "tbc.skip_signup_reminder";

/** Has this browser asked not to be reminded? */
export function skipSignUpReminder(): boolean {
  try {
    return window.localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

function setSkip(on: boolean) {
  try {
    if (on) window.localStorage.setItem(KEY, "1");
    else window.localStorage.removeItem(KEY);
  } catch {
    // Storage refused: it asks again next time.
  }
}

/**
 * Saving an event that needs registering: a reminder first, every time,
 * that saving doesn't tell the organizer you're coming — Sign up does.
 * "Don't remind me again" (this browser) stops it.
 */
export function SignUpReminder({
  event,
  onSignUp,
  onSave,
  onClose,
}: {
  event: Event;
  onSignUp: () => void;
  onSave: () => void;
  onClose: () => void;
}) {
  const [dontRemind, setDontRemind] = useState(false);
  const done = (then: () => void) => {
    if (dontRemind) setSkip(true);
    then();
  };
  return (
    // Over the event page / dialog (z-[60]).
    <div className="relative z-[70]">
      <Modal title="Sign up too?" size="form" onClose={onClose}>
        <div className="mt-2 flex flex-col gap-6">
          <p className="text-lg leading-[1.4] text-fg-muted">
            <span className="font-medium text-fg">{event.host_name}</span> asks people to sign up
            for <span className="font-medium text-fg">{event.title}</span>, so they know
            you&rsquo;re coming. Saving only adds it to your list.
          </p>
          <Checkbox
            label="Don't remind me again"
            checked={dontRemind}
            onChange={(e) => setDontRemind(e.target.checked)}
          />
          {/* Sign up leads (primary, left); Just save beside it. */}
          <div className="modal-footer flex gap-4 [&>*]:flex-1">
            <Button variant="primary" size="lg" onClick={() => done(onSignUp)} trailingIcon={<ClipboardPen />}>
              Sign up
            </Button>
            <Button size="lg" onClick={() => done(onSave)} trailingIcon={<Bookmark />}>
              Just save
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
