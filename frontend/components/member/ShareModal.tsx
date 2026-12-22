"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { Copy, Send } from "lucide-react";
import { Modal } from "@/components/Modal";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";
import { useToast } from "@/components/ui/Toast";
import { INVALID_EMAIL, looksLikeEmail } from "@/lib/email";
import { ApiError, apiMessage, shareByEmail, shareByEmailAsOrganizer } from "@/lib/api";

/** Send and Copy Link share one width (and the button height, 56px), so
    the email field and the link box beside them are the same width. */
const SIDE_BUTTON = "sm:w-[11.5rem] !h-14";

/**
 * Share by email or by link, as the design draws it. Send has the site mail
 * the programs as designed cards (routes/share.py) — never a `mailto:`, whose
 * plain text is all a mail app would get. Copy Link puts the link on the
 * clipboard. Rendered into `document.body` so it can sit over another dialog.
 *
 * Without `link` it is the design's email-only sheet — a caregiver sharing
 * someone else's list, whose list link isn't theirs to hand out.
 */
type ShareProps = {
  /** Opened from the console: sent under the organizer's name. */
  organizer?: boolean;
  title: string;
  /** The programs the email shows, one card each. */
  eventIds: string[];
  /** The email's button opens the member's live list page. */
  withListLink?: boolean;
  /** A caregiver sharing the list of someone they support. */
  forMember?: string | null;
  link?: {
    /** Fetched once when the sheet opens: the list link has to be minted. */
    getUrl: () => Promise<string>;
  };
  onClose: () => void;
};

/** The sheet on its own, over whatever opened it. */
export function ShareModal(props: ShareProps) {
  // z-[70]: over the event dialog it opens from, which EventDetailModal
  // lifts to z-[60] above the feed chrome. At Modal's own z-30 it opened
  // behind it, and Share looked like it did nothing.
  return createPortal(
    <div className="relative z-[70]">
      <Modal title={props.title} size="form" onClose={props.onClose}>
        <ShareFields {...props} onDone={props.onClose} />
      </Modal>
    </div>,
    document.body,
  );
}

/**
 * The same sheet as a view inside another dialog — the event dialog swaps
 * its details for this rather than stacking a second dialog on top. Its
 * heading, then the fields, a divider, and Back | Done.
 */
export function SharePanel({
  onBack,
  onDone,
  titleId,
  ...props
}: Omit<ShareProps, "onClose"> & {
  onBack: () => void;
  onDone: () => void;
  /** The dialog's labelled heading. */
  titleId?: string;
}) {
  // The view replaced what had focus (the Share button): start keyboard
  // users at the email field.
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    root.current?.querySelector<HTMLInputElement>("input")?.focus();
  }, []);
  return (
    <div ref={root} className="flex flex-col">
      <h2 id={titleId} className="pr-12 text-2xl font-medium text-fg sm:text-3xl">
        {props.title}
      </h2>
      {/* Sending or copying stays here (the toast says it worked); Done
          leaves. */}
      <ShareFields {...props} onDone={() => {}} />
      {/* A divider inside the panel's padding (not edge to edge), then the
          two buttons. */}
      <div className="mt-8 flex gap-4 border-t border-line-card pt-6">
        <Button size="lg" className="flex-1 max-sm:px-4 max-sm:text-lg" onClick={onBack}>
          Back
        </Button>
        <Button
          variant="primary"
          size="lg"
          className="flex-1 max-sm:px-4 max-sm:text-lg"
          onClick={onDone}
        >
          Done
        </Button>
      </div>
    </div>
  );
}

function ShareFields({
  eventIds,
  withListLink = false,
  forMember = null,
  link,
  organizer = false,
  onDone,
}: Omit<ShareProps, "onClose" | "title"> & {
  /** After a send or a copy. */
  onDone: () => void;
}) {
  const { show } = useToast();
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [linkUrl, setLinkUrl] = useState<string | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);

  // Once, on opening: the caller's object is new on every render.
  const [getUrl] = useState(() => link?.getUrl);
  useEffect(() => {
    if (!getUrl) return;
    let alive = true;
    getUrl()
      .then((url) => alive && setLinkUrl(url))
      .catch(() => alive && setLinkError("Couldn't make the link. Please try again."));
    return () => {
      alive = false;
    };
  }, [getUrl]);

  async function send(e: FormEvent) {
    e.preventDefault();
    if (sending) return;
    if (!looksLikeEmail(email)) {
      setEmailError(INVALID_EMAIL);
      return;
    }
    setSending(true);
    try {
      if (organizer)
        await shareByEmailAsOrganizer({ to: email.trim(), event_ids: eventIds });
      else
        await shareByEmail({
          to: email.trim(),
          event_ids: eventIds,
          with_list_link: withListLink,
          for_member: forMember,
        });
    } catch (err) {
      setSending(false);
      setEmailError(
        err instanceof ApiError && err.status === 401
          ? "Log in to share by email."
          : err instanceof ApiError && err.status === 422
            ? INVALID_EMAIL
            : err instanceof ApiError
              ? apiMessage(err, "Couldn't send that email. Please try again.")
              : "Couldn't reach the server. Please try again.",
      );
      return;
    }
    show({ title: "Email sent", description: `Sent to ${email.trim()}.` });
    setSending(false);
    setEmail("");
    onDone();
  }

  async function copyLink() {
    if (!linkUrl) return;
    try {
      await navigator.clipboard.writeText(linkUrl);
    } catch {
      // Clipboard access can be refused; the link is on screen to select.
      setLinkError("Copy didn't work here — select the link and copy it.");
      return;
    }
    show({ title: "Link copied" });
    onDone();
  }

  return (
        <div className="mt-6 flex flex-col gap-6">
          <form
            onSubmit={send}
            noValidate
            className="flex flex-col gap-3 sm:flex-row sm:items-start"
          >
            <TextField
              label="Share by Email"
              type="email"
              autoComplete="email"
              placeholder="Enter Email"
              value={email}
              error={emailError}
              onChange={(e) => {
                setEmail(e.target.value);
                setEmailError(null);
              }}
              // The box as tall as Send beside it (56px).
              className="flex-1 [&_.field-box]:min-h-14"
            />
            {/* Level with the field, below its label. */}
            <Button
              type="submit"
              // Secondary, like Copy Link: Done (or the sheet's own close) is
              // the one primary action.
              variant="secondary"
              size="lg"
              trailingIcon={<Send />}
              disabled={sending}
              // Copy Link's width, so the two boxes line up.
              className={`sm:mt-9 ${SIDE_BUTTON}`}
            >
              {sending ? "Sending…" : "Send"}
            </Button>
          </form>

          {link && (
            <div className="flex flex-col gap-2">
              <p className="text-lg font-medium text-fg">Share by Link</p>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                {/* One line, cut off with "…" (the full link is its title
                    and what Copy Link copies); as tall as the button. */}
                <p
                  title={linkUrl ?? undefined}
                  className="flex h-14 min-w-0 flex-1 select-all items-center rounded-field border border-line bg-surface px-4 text-lg text-tag-paid-fg"
                >
                  <span className="truncate">
                    {linkUrl ?? (linkError ? "" : "Making your link…")}
                  </span>
                </p>
                <Button
                  size="lg"
                  onClick={() => void copyLink()}
                  disabled={!linkUrl}
                  trailingIcon={<Copy />}
                  className={`shrink-0 ${SIDE_BUTTON}`}
                >
                  Copy Link
                </Button>
              </div>
              {linkError && (
                <p role="alert" className="text-base text-danger-fg">
                  {linkError}
                </p>
              )}
            </div>
          )}
        </div>
  );
}
