"use client";

import { useState } from "react";
import { ClipboardPen, ExternalLink, Infinity as InfinityIcon, Users } from "lucide-react";
import { checkPostingLink } from "@/lib/postingLink";
import { Modal } from "@/components/Modal";
import { Button } from "@/components/ui/Button";
import { ChoiceCards } from "@/components/host/ChoiceCards";

export type RegistrationValues = {
  /** "" for no limit. */
  capacity: string;
  signupWhere: "here" | "external";
  registrationUrl: string;
};

const WHOLE = /^\d+$/;

const STEPS = ["Where do people sign up?", "Is there an attendee limit?"] as const;

/**
 * The event form's registration details, in two steps — opened from the
 * form's Registration card: 1. where people sign
 * up (here, or an outside page, whose link is typed in its card), 2. the
 * attendee limit. Save makes the event require registration; Cancel leaves
 * it as it was. A draft until Save. Not a <form>: it renders inside the
 * event form.
 */
export function RegistrationModal({
  value,
  onSave,
  onClose,
  onRemove,
}: {
  value: RegistrationValues;
  onSave: (next: RegistrationValues) => void;
  onClose: () => void;
  /** Editing an event that already requires registration: makes it a
   *  drop-in again (shown in place of Cancel on the first step). */
  onRemove?: () => void;
}) {
  const [draft, setDraft] = useState(value);
  const [step, setStep] = useState(0);
  const [limited, setLimited] = useState(value.capacity.trim() !== "");
  const [error, setError] = useState<string | null>(null);
  const put = <K extends keyof RegistrationValues>(k: K, v: RegistrationValues[K]) => {
    setDraft((d) => ({ ...d, [k]: v }));
    setError(null);
  };
  const linkHint = checkPostingLink(draft.registrationUrl);

  function next() {
    if (step === 0) {
      if (draft.signupWhere === "external") {
        if (!draft.registrationUrl.trim()) return setError("Paste the page where people sign up.");
        if (linkHint?.tone === "error") return setError(linkHint.message);
      }
      return setStep(1);
    }
    const cap = draft.capacity.trim();
    if (limited) {
      if (!WHOLE.test(cap) || Number(cap) < 1) return setError("Use a whole number of at least 1.");
      return onSave({ ...draft, capacity: String(Number(cap)) });
    }
    onSave({ ...draft, capacity: "" });
  }

  return (
    <Modal
      title={
        <>
          <p className="mb-1 text-sm text-fg-muted">Step {step + 1} of 2</p>
          <h2 className="text-2xl font-medium text-fg sm:text-3xl">{STEPS[step]}</h2>
        </>
      }
      size="md"
      snug
      onClose={onClose}
    >
      <div
        className="mt-5 flex flex-col gap-5"
        onKeyDown={(e) => {
          if (e.key === "Enter" && e.target instanceof HTMLInputElement && e.target.type !== "radio") {
            e.preventDefault();
            next();
          }
        }}
      >
        {step === 0 && (
          <div className="flex flex-col gap-2">
            <ChoiceCards
              name="signup-where"
              legend={STEPS[0]}
              value={draft.signupWhere}
              onChange={(v) => put("signupWhere", v)}
              options={[
                { id: "here", title: "On The Belonging Collective", detail: "Members sign up on The Belonging Collective", Icon: ClipboardPen },
                {
                  id: "external",
                  title: "External website",
                  detail: "Members sign up on a separate website",
                  Icon: ExternalLink,
                  extra: (
                    <input
                      type="url"
                      inputMode="url"
                      required
                      aria-label="Sign-up page (required)"
                      aria-invalid={error ? true : undefined}
                      placeholder="Paste your link here"
                      value={draft.registrationUrl}
                      // Always showing; going into it picks this option.
                      onFocus={() => put("signupWhere", "external")}
                      onChange={(e) => put("registrationUrl", e.target.value)}
                      // An underline, not a box: a stroke under the text.
                      className={`w-full rounded-none rounded-t border-0 border-b bg-surface px-3 py-1.5 text-base text-fg placeholder:text-fg-muted focus:border-b-2 focus:border-[#5b5bd6] focus:!outline-none ${
                        error ? "border-danger-border" : "border-line"
                      }`}
                    />
                  ),
                },
              ]}
            />
            {error ? (
              <p className="text-sm text-danger-fg">{error}</p>
            ) : (
              draft.signupWhere === "external" &&
              linkHint?.tone === "warn" && <p className="text-sm text-fg-muted">{linkHint.message}</p>
            )}
          </div>
        )}

        {step === 1 && (
          <div className="flex flex-col gap-3">
            <ChoiceCards
              name="attendee-limit"
              legend={STEPS[1]}
              value={limited ? "limit" : "none"}
              onChange={(v) => {
                setLimited(v === "limit");
                setError(null);
              }}
              options={[
                { id: "none", title: "No limit", detail: "As many people as want to come", Icon: InfinityIcon },
                {
                  id: "limit",
                  title: "Set a limit",
                  detail: "Only so many spots",
                  Icon: Users,
                  // The number in the card itself, like the sign-up link.
                  extra: (
                    <input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      required
                      aria-label="How many spots (required)"
                      aria-invalid={error ? true : undefined}
                      placeholder="How many spots"
                      value={draft.capacity}
                      // Always showing; going into it picks this option.
                      onFocus={() => {
                        setLimited(true);
                        setError(null);
                      }}
                      onChange={(e) => put("capacity", e.target.value)}
                      className={`w-full rounded-none rounded-t border-0 border-b bg-surface px-3 py-1.5 text-base text-fg placeholder:text-fg-muted focus:border-b-2 focus:border-[#5b5bd6] focus:!outline-none ${
                        error ? "border-danger-border" : "border-line"
                      }`}
                    />
                  ),
                },
              ]}
            />
            {error && <p className="text-sm text-danger-fg">{error}</p>}
          </div>
        )}

        {/* Back (or Cancel on the first step) | Next, or Save on the last. */}
        <div className="modal-footer flex gap-3 [&>*]:flex-1">
          {step === 0 ? (
            onRemove ? (
              <Button onClick={onRemove} className="text-danger-fg">
                Remove registration
              </Button>
            ) : (
              <Button onClick={onClose}>Cancel</Button>
            )
          ) : (
            <Button
              onClick={() => {
                setStep(0);
                setError(null);
              }}
            >
              Back
            </Button>
          )}
          <Button variant="primary" onClick={next}>
            {step === 1 ? "Save" : "Next"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
