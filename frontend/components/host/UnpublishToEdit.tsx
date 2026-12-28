"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil } from "lucide-react";
import { api, apiMessage, type Event } from "@/lib/api";
import { Modal } from "@/components/Modal";
import { Button } from "@/components/ui/Button";

/**
 * Edit on a published event: it's taken off the member feed first, so
 * members never see it half-edited. Confirming un-publishes it (the whole
 * series, like Un-publish) and opens the edit form, whose "Save & publish"
 * puts it back with the changes; Cancel there puts it back as it was.
 */
export function UnpublishToEdit({ event, onClose }: { event: Event; onClose: () => void }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const series = (event.series_total ?? 1) > 1;

  async function go() {
    setBusy(true);
    setError(null);
    try {
      await api(`/events/${event.id}?series=true`, { method: "DELETE" });
      router.push(`/host/events/${event.id}/edit`);
    } catch (e) {
      setBusy(false);
      setError(apiMessage(e, "Couldn't un-publish this event. Please try again."));
    }
  }

  return (
    <Modal title="Un-publish to edit?" size="md" snug onClose={onClose}>
      <div className="mt-2 flex flex-col gap-5">
        <p className="text-base text-fg-muted">
          Members won&rsquo;t see <span className="font-medium text-fg">{event.title}</span>
          {series ? " (every date in this series)" : ""} while you edit it. Saving your
          changes publishes it again.
        </p>
        {error && (
          <p role="alert" className="text-base text-danger-fg">
            {error}
          </p>
        )}
        <div className="modal-footer flex gap-3 [&>*]:flex-1">
          <Button variant="primary" disabled={busy} onClick={() => void go()} trailingIcon={<Pencil />}>
            {busy ? "Un-publishing…" : "Un-publish and edit"}
          </Button>
          <Button disabled={busy} onClick={onClose}>
            Cancel
          </Button>
        </div>
      </div>
    </Modal>
  );
}
