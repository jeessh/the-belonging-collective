"use client";

import { useState } from "react";
import { Modal } from "@/components/Modal";
import { TextArea } from "@/components/AdminTable";
import { Button } from "@/components/ui/Button";

/**
 * The event form's description, written in a dialog (the form shows it as
 * a row of the When & where box). Optional; up to `max` characters — an
 * older description already past it can stay as it is. Not a <form>: it
 * renders inside the event form.
 */
export function DescriptionModal({
  value,
  max,
  onSave,
  onClose,
}: {
  value: string;
  max: number;
  onSave: (next: string) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(value);
  // An older description longer than the limit isn't cut off.
  const limit = Math.max(max, value.length);
  return (
    <Modal title="Description" size="md" snug onClose={onClose}>
      <div className="mt-2 flex flex-col gap-5">
        <div className="relative">
          <TextArea
            rows={8}
            autoFocus
            aria-label="Description"
            maxLength={limit}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="What should members know about this event?"
            className="pb-8"
          />
          <span
            aria-live="polite"
            className={`pointer-events-none absolute bottom-3 right-7 text-base ${
              draft.length >= max ? "text-danger-fg" : "text-fg-muted"
            }`}
          >
            {draft.length}/{max}
          </span>
        </div>
        <div className="modal-footer flex gap-3 [&>*]:flex-1">
          <Button variant="primary" onClick={() => onSave(draft.trim())}>
            Save
          </Button>
          <Button onClick={onClose}>Cancel</Button>
        </div>
      </div>
    </Modal>
  );
}
