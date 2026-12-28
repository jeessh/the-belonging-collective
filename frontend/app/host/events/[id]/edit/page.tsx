"use client";

import { useEffect, useState, type MouseEvent } from "react";
import { useParams, useRouter } from "next/navigation";
import { ApiError, api, apiMessage, type Event } from "@/lib/api";
import { restoreEvent } from "@/components/host/UnpublishModal";
import { AdminShell, loginAgainHref, type ConsoleContext } from "@/components/AdminShell";
import { useToast } from "@/components/ui/Toast";
import { PageHeader } from "@/components/host/PageHeader";
import { PostedBy } from "@/components/host/PostedBy";
import { EventStatus } from "@/components/host/EventStatus";
import { eventImage } from "@/lib/eventImage";
import {
  EventForm,
  payloadFrom,
  useLeaveGuard,
  valuesFromEvent,
  type EventFormValues,
} from "@/components/host/EventForm";

/**
 * Editing is the create form, prefilled. One form for both is what keeps
 * the listing format standard: two forms with different ideas of what a
 * program needs is how it stops being.
 */
export default function EditEventPage() {
  const { id } = useParams<{ id: string }>();
  return <AdminShell>{(ctx) => <EditEvent id={id} ctx={ctx} />}</AdminShell>;
}

const FORM_ID = "edit-event";

function EditEvent({ id, ctx }: { id: string; ctx: ConsoleContext }) {
  const router = useRouter();
  const { show } = useToast();
  const [event, setEvent] = useState<Event | null | undefined>(undefined);
  const [missing, setMissing] = useState("");
  const [values, setValues] = useState<EventFormValues | null>(null);
  const [busy, setBusy] = useState(false);
  // Un-published to be edited (Edit asks first): saving puts it back.
  const [archived, setArchived] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { onBack, dialog } = useLeaveGuard(
    !!event &&
      !!values &&
      JSON.stringify(values) !== JSON.stringify(valuesFromEvent(event)),
  );

  useEffect(() => {
    // A published event, or one un-published to be edited.
    api<Event>(`/events/${id}`)
      .catch((e) => {
        if (!(e instanceof ApiError && e.status === 404)) throw e;
        return api<Event>(`/events/archived/${id}`).then((ev) => {
          setArchived(true);
          return ev;
        });
      })
      .then((ev) => {
        // Admins manage their own programming; superadmins manage anyone's.
        // The API enforces it — this keeps a read-only viewer off a form
        // whose save would be refused.
        if (!ctx.isSuper && ev.host_id !== ctx.org.id) {
          router.replace(`/host/events/${id}`);
          return;
        }
        setEvent(ev);
        setValues(valuesFromEvent(ev));
      })
      .catch((e) => {
        if (e instanceof ApiError && e.status === 401) router.replace(loginAgainHref());
        else {
          // The API says which: "That event isn't published any more." for
          // an archived one, "We couldn't find that event." for a bad link
          // (a non-UUID id is a 422 with no sentence to show).
          setMissing(
            e instanceof ApiError && e.status === 404
              ? apiMessage(e, "We couldn't find that event.")
              : e instanceof ApiError && e.status === 422
                ? "We couldn't find that event."
                : "Couldn't load that event. Please refresh and try again.",
          );
          setEvent(null);
        }
      });
  }, [id, ctx, router]);

  async function save() {
    if (!event || !values) return;
    setBusy(true);
    setError(null);
    try {
      // Un-published for the edit: put it back first, so the changes land
      // on the live dates (a repeating event's later ones too).
      if (archived) await restoreEvent(event.id);
      const saved = await api<Event>(`/events/${event.id}`, {
        method: "PATCH",
        body: JSON.stringify(payloadFrom(values)),
      });
      show({
        title: saved.title,
        description: archived ? "was edited and published again" : "was successfully edited",
      });
      router.push(`/host/events/${event.id}`);
    } catch (e) {
      setError(apiMessage(e, "Couldn't save this event. Please try again."));
      setBusy(false);
    }
  }

  async function cancelEdit(e: MouseEvent<HTMLElement>) {
    e.preventDefault();
    if (!event) return;
    try {
      await restoreEvent(event.id);
    } catch {
      // Still un-published; the details page offers Restore.
    }
    router.push(`/host/events/${event.id}`);
  }

  if (event === null) {
    return (
      <>
        <PageHeader title="Edit Event Details" backHref="/host/events" />
        <p className="mt-6 text-xl text-fg-muted">
          {missing}
        </p>
      </>
    );
  }
  if (!event || !values) {
    return <p className="text-lg text-fg-muted">Loading…</p>;
  }

  return (
    // Wider margins than other console pages, centred: the form (1200px at
    // most) sits in the middle of the page.
    <div className="mx-auto flex w-full max-w-[1296px] flex-col sm:px-8 sm:py-2 lg:px-20 lg:py-4 xl:px-32">
      {archived && (
        <p role="status" className="mb-4 rounded-control bg-tag-dropin-bg px-4 py-3 text-base text-tag-dropin-fg">
          This event is un-published while you edit it. Save &amp; publish puts it back with
          your changes; Cancel puts it back as it was.
        </p>
      )}
      <EventForm
        id={FORM_ID}
        mode="edit"
        hostId={event.host_id}
        inSeries={(event.series_total ?? 1) > 1}
        values={values}
        onChange={(update) => setValues((v) => (v ? update(v) : v))}
        submitting={busy}
        onSubmit={() => void save()}
        error={error}
        submitLabel={archived ? "Save & publish" : "Save Edits"}
        submittingLabel="Saving…"
        imageFallback={eventImage(event)}
        header={{
          backHref: `/host/events/${event.id}`,
          backLabel: "Back to event details",
          // Cancel on an event un-published for this edit puts it back as
          // it was.
          onBack: archived ? cancelEdit : onBack,
          subtitle: <PostedBy event={event} showPublished />,
          status: <EventStatus state={archived ? "unpublished" : "published"} />,
          // No Un-publish here: that's done from the event's details page
          // or the list, not mid-edit. Just Cancel and Save Edits.
        }}
      />
      {dialog}
    </div>
  );
}
