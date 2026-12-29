"use client";

import { CLOSED_LABEL, signUpClosed } from "@/lib/signups";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Bookmark, BookmarkCheck, Check, ClipboardPen, ExternalLink, Trash2, Users, X } from "lucide-react";
import type { Event } from "@/lib/api";
import { Modal } from "@/components/Modal";
import { Button } from "@/components/ui/Button";
import { GoingCount } from "@/components/ui/GoingCount";
import { EventDetails } from "@/components/member/EventDetails";
import { WaitlistAction, waitlistState } from "@/components/member/WaitlistAction";
import { EventTools } from "@/components/member/EventTools";
import { ShareModal, SharePanel } from "@/components/member/ShareModal";
import { BackButton } from "@/components/ui/BackButton";
import { publicEventUrl } from "@/lib/share";
import { AccessAction, accessStateOf } from "@/components/member/AccessAction";

const TITLE_ID = "event-detail-title";

/**
 * "More information", over the feed. The listing stays put behind it, so
 * there is nothing to find again afterwards. Saving here flips the button to
 * Un-Save rather than closing — the member may want the map or the links next.
 */
export function EventDetailModal({
  event,
  saved,
  onClose,
  onSave,
  onUnsave,
  onRegister,
  onJoinWaitlist,
  onLeaveWaitlist,
  onRequestAccess,
  onSignIn,
  readOnly = false,
  asPage = false,
  going = false,
  onSignUp,
  onCancelGoing,
}: {
  /** Prototype (the page): this member signed up, not only saved it. */
  going?: boolean;
  /** Sign up — the form for an event that needs it, otherwise a save.
      Without it the page keeps the dialog's buttons. */
  onSignUp?: (event: Event) => void;
  /** Cancel the sign-up (the event stays saved). */
  onCancelGoing?: (event: Event) => void;
  /** Experiment: a full page over the feed column (Back to events above the
      title) instead of a dialog. */
  asPage?: boolean;
  /** A shared list's dialog: nothing to save, only Print (primary) and
      Share at the bottom right. */
  readOnly?: boolean;
  /** A full program: join, or leave, its waitlist. */
  onJoinWaitlist: (event: Event) => void;
  onLeaveWaitlist: (event: Event) => void;
  event: Event;
  saved: boolean;
  onClose: () => void;
  onSave: (event: Event) => void;
  onUnsave: (event: Event) => void;
  /** An event that needs registering: ask to confirm, then register. */
  onRegister: (event: Event) => void;
  /** A restricted program the member is not yet approved for. */
  onRequestAccess: (event: Event) => Promise<void>;
  /** For "See who else is going" when nobody is signed in. */
  onSignIn: () => void;
}) {
  // The Modal re-runs its focus setup whenever `onClose` changes identity, and
  // the feed passes a fresh arrow each render — so it gets one stable function.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const close = useCallback(() => onCloseRef.current(), []);

  // A virtual event's "location" is a meeting app, not a place to map.
  // Save is for approved members only; everyone else gets the access control.
  const access = accessStateOf(event);
  const canSave = access === null || access === "approved";
  const [requesting, setRequesting] = useState(false);
  // Share swaps the dialog's content (details ⇄ share) rather than opening a
  // second dialog over this one.
  const [view, setView] = useState<"details" | "share">("details");
  // Back from the share view returns keyboard focus to the Share button
  // it came from (that button was gone while the share view showed).
  const backFromShare = useRef(false);
  useEffect(() => {
    if (view !== "details" || !backFromShare.current) return;
    backFromShare.current = false;
    const share = [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find(
      (b) => b.textContent?.trim() === "Share",
    );
    share?.focus();
  }, [view]);
  const savedHere = !readOnly && saved && canSave && !waitlistState(event);
  // "Cancel registration" asks first: it un-saves the event too.
  const [confirmCancel, setConfirmCancel] = useState(false);
  const cancelDialog = confirmCancel && (
    <div className="relative z-[70]">
      <Modal title="Are you sure you want to cancel?" size="md" snug onClose={() => setConfirmCancel(false)}>
        <p className="mt-2 text-lg leading-[1.4] text-fg-muted">
          Cancelling will remove this event from your saved list.
        </p>
        <div className="modal-footer mt-6 flex gap-3 [&>*]:flex-1">
          <Button
            variant="primary"
            size="lg"
            onClick={() => {
              setConfirmCancel(false);
              onCancelGoing?.(event);
              onUnsave(event);
            }}
          >
            Continue
          </Button>
          <Button size="lg" onClick={() => setConfirmCancel(false)}>
            Cancel
          </Button>
        </div>
      </Modal>
    </div>
  );

  // Prototype (the page): Sign up (going) and Save for later (only saved),
  // on every event the member can save.
  const pageActions =
    asPage && onSignUp && !readOnly && canSave && !waitlistState(event) ? (
      going ? (
        // Going or signed up: one full-width button that undoes it (the
        // event stays saved).
        <Button variant="danger" size="lg" onClick={() => setConfirmCancel(true)} trailingIcon={<X />}>
          Cancel registration
        </Button>
      ) : (
      <>
        {/* Save leads (primary, left; Un-save once saved); the second step
            is secondary: Mark as going for a drop-in, Sign up (the form,
            here on the platform) for an event that needs it. Either one
            saves it too, so it reaches the member's calendar. Pressing one
            changes only that button ("Going" / "Signed up", pressed again to
            undo); the box around them stays as it is. */}
        {saved ? (
          // The danger style: pink fill, red edge (as Un-publish).
          <Button variant="danger" size="lg" onClick={() => onUnsave(event)} trailingIcon={<Trash2 />}>
            Un-save
          </Button>
        ) : (
          <Button variant="primary" size="lg" onClick={() => onSave(event)} trailingIcon={<Bookmark />}>
            Save event
          </Button>
        )}
        {!going && signUpClosed(event) ? (
          // Over or sold out: no sign-up, just saying so.
          <Button size="lg" disabled className="sm:w-52">
            {CLOSED_LABEL[signUpClosed(event)!]}
          </Button>
        ) : (
        <Button
          size="lg"
          aria-pressed={going}
          onClick={() => (going ? onCancelGoing?.(event) : onSignUp(event))}
          // Pressed: a green check before the word, and on hover / keyboard
          // focus it says what a press does now.
          className="group sm:w-52"
          // Not pressed: its icon after the word (a check, or the clipboard
          // for Sign up). Pressed: the green check before the word instead.
          trailingIcon={going ? undefined : event.requires_signup ? <ClipboardPen /> : <Check />}
        >
          {going ? (
            <>
              <span className="inline-flex items-center gap-3 group-hover:hidden group-focus-visible:hidden">
                <Check aria-hidden="true" className="size-5 shrink-0 !text-tag-free-fg" />
                {event.requires_signup ? "Signed up" : "Going"}
              </span>
              <span aria-hidden="true" className="hidden group-hover:inline group-focus-visible:inline">
                {event.requires_signup ? "Cancel sign-up" : "Not going"}
              </span>
            </>
          ) : event.requires_signup ? (
            "Sign up"
          ) : (
            "Mark as going"
          )}
        </Button>
        )}
      </>
      )
    ) : null;

  const details = (
        <EventDetails
          event={event}
          titleAs={asPage ? "h1" : "h2"}
          titleId={TITLE_ID}
          going={
            pageActions ? (
              // Prototype: "N going". Stand-in number — the saved count, until
              // the server tells going from saved.
              typeof event.saved_count === "number" ? (
                <span className="inline-flex items-center gap-3 text-fg-muted">
                  <Users aria-hidden="true" className="shrink-0" />
                  <span>
                    <span className="text-fg">{event.saved_count}</span> going
                  </span>
                </span>
              ) : undefined
            ) : (
              <GoingCount capacity={event.capacity} count={event.saved_count} onSignIn={onSignIn} iconClassName="size-7" />
            )
          }
          isGoing={going}
          // The × sits top right, over the title's column now: keep the
          // title clear of it.
          insetForClose={!asPage}
          pictureRight={asPage}
          actionsInHeader={asPage}
          saved={saved}
          stickyActions={!asPage}
          // The page's Share and Print sit beside Back to events (EventPage).
          tools={asPage ? undefined :
            <EventTools
              event={event}
              printLeads={readOnly}
              printOnPhone={!asPage}
              outlined={asPage}
              onShare={() => setView("share")}
            />
          }
          toolsFill={readOnly}
          // Once saved: Un-Save alone at the left (from `sm`; on a phone it
          // takes the main button's place instead).
          start={
            savedHere && !pageActions ? (
              <Button
                    variant="ghost"
                    size="lg"
                    // Red words, no fill: careful, but quiet.
                    className="!text-danger-fg [&_svg]:!text-danger-fg"
                    onClick={() => onUnsave(event)}
                    trailingIcon={<Trash2 />}
                  >
                    Un-Save Event
                  </Button>
            ) : undefined
          }
          actions={pageActions ?? (readOnly ? undefined : (
            <>
              {!canSave ? (
                <AccessAction
                  state={access}
                  busy={requesting}
                  onRequest={() => {
                    setRequesting(true);
                    void onRequestAccess(event).finally(() => setRequesting(false));
                  }}
                />
              ) : waitlistState(event) ? (
                <WaitlistAction
                  event={event}
                  onJoin={() => onJoinWaitlist(event)}
                  onLeave={() => onLeaveWaitlist(event)}
                />
              ) : saved ? (
                // Saved: the button stays bottom right, disabled, saying so
                // (as on the card and the event page). On a phone, where
                // the row is too narrow for Un-Save beside Share and Print,
                // Un-Save takes this full-width place instead.
                <>
                  <Button
                    variant="secondary"
                    size="lg"
                    disabled
                    trailingIcon={<BookmarkCheck />}
                    className="max-sm:!hidden"
                  >
                    Event saved
                  </Button>
                  <Button
                    variant="secondary"
                    size="lg"
                    className="!text-danger-fg sm:!hidden [&_svg]:!text-danger-fg"
                    onClick={() => onUnsave(event)}
                    trailingIcon={<Trash2 />}
                  >
                    Un-Save Event
                  </Button>
                </>
              ) : event.requires_signup && signUpClosed(event) ? (
                <Button variant="secondary" size="lg" disabled>
                  {CLOSED_LABEL[signUpClosed(event)!]}
                </Button>
              ) : event.requires_signup ? (
                // Needs registering: Register, confirmed first (which saves
                // it and opens the organizer's page when there is one).
                <Button
                  variant="primary"
                  size="lg"
                  onClick={() => onRegister(event)}
                  trailingIcon={<ClipboardPen />}
                >
                  Sign up
                </Button>
              ) : (
                <Button
                  variant="primary"
                  size="lg"
                  onClick={() => onSave(event)}
                  trailingIcon={<Bookmark />}
                >
                  Save Event
                </Button>
              )}
            </>
          ))}
        />
  );

  if (asPage)
    return (
      <>
      {cancelDialog}
      <EventPage
        event={event}
        onBack={close}
        details={details}
        share={view === "share"}
        onShareClose={() => setView("details")}
        tools={
          readOnly ? undefined : (
            <EventTools event={event} outlined printOnPhone={false} onShare={() => setView("share")} />
          )
        }
      />
      </>
    );

  return (
    // Lifts the fixed Modal above the feed chrome, which sits at z-50.
    <div className="relative z-[60]">
      <Modal
        title={null}
        labelId={TITLE_ID}
        size={view === "share" ? "form" : "lg"}
        snug={view === "details"}
        onClose={close}
        // The × floats on a white tile over the picture's corner, so the
        // two columns keep their spacing.
        closeTile={view === "details"}
        // Always the same height; longer details scroll inside it.
        fixedHeight={view === "details"}
      >
        {view === "share" ? (
          <SharePanel
            title="Share this event?"
            titleId={TITLE_ID}
            eventIds={[event.id]}
            link={{ getUrl: async () => publicEventUrl(event.id) }}
            onBack={() => {
              backFromShare.current = true;
              setView("details");
            }}
            onDone={close}
          />
        ) : (
          details
        )}
      </Modal>
    </div>
  );
}

/**
 * The page version: over the feed column (the top bar and the saved panel
 * stay), scrolling on its own, with "← Back to events" above the title and
 * the buttons under the date and place. Share opens the share sheet over it.
 */
function EventPage({
  event,
  details,
  onBack,
  share,
  onShareClose,
  tools,
}: {
  event: Event;
  /** Share and Print, on Back to events' row at the right. */
  tools?: ReactNode;
  details: ReactNode;
  onBack: () => void;
  share: boolean;
  onShareClose: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  // A new event starts at the top, with focus on the way back.
  useEffect(() => {
    root.current?.scrollTo({ top: 0 });
    root.current?.querySelector<HTMLElement>(".back-button")?.focus();
  }, [event.id]);
  return (
    <div
      ref={root}
      role="region"
      aria-labelledby={TITLE_ID}
      className="absolute inset-0 z-30 flex flex-col overflow-y-auto bg-surface"
    >
      <div
        className={
          // The feed's own margins and width, so the page lines up with it.
          "mx-auto flex w-full max-w-[calc(1012px+12rem)] flex-1 flex-col gap-6 px-4 pt-4 sm:px-6 sm:pb-12 sm:pt-6 lg:px-16 lg:pt-9 xl:px-24 "
        }
      >
        <div className="flex items-center justify-between gap-3">
          <BackButton label="Back to events" onClick={onBack} />
          {tools && (
            <div className="[&_button]:!min-h-10 [&_button]:!px-4 [&_button]:!py-1.5 [&_button]:!text-lg [&_button_svg]:!size-5">
              {tools}
            </div>
          )}
        </div>
        {details}
      </div>
      {share && (
        <ShareModal
          title="Share this event?"
          eventIds={[event.id]}
          link={{ getUrl: async () => publicEventUrl(event.id) }}
          onClose={onShareClose}
        />
      )}
    </div>
  );
}
