"use client";

import { useState, type FormEvent } from "react";
import { ClipboardPen } from "lucide-react";
import { ApiError, apiMessage, signUpForEvent, type Event, type Me } from "@/lib/api";
import { INVALID_EMAIL, looksLikeEmail } from "@/lib/email";
import { Modal } from "@/components/Modal";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";

/**
 * Sign up for an event, here on the platform — no organizer site. Over the
 * page; asks for the details the organization needs (for now a name and an
 * email), filled in from the account when someone is signed in. On success
 * `onDone` (the caller saves it for a member and marks them signed up).
 */
export function SignUpForm({
  event,
  me,
  onDone,
  onClose,
}: {
  event: Event;
  me: Me | null;
  onDone: () => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(me ? `${me.first_name} ${me.last_name ?? ""}`.trim() : "");
  const [email, setEmail] = useState(me?.email ?? "");
  const [errors, setErrors] = useState<{ name?: string; email?: string; form?: string }>({});
  const [sending, setSending] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (sending) return;
    const next: typeof errors = {};
    if (!name.trim()) next.name = "Enter your name.";
    if (!looksLikeEmail(email)) next.email = INVALID_EMAIL;
    setErrors(next);
    if (next.name || next.email) return;
    setSending(true);
    try {
      await signUpForEvent(event.id, { name: name.trim(), email: email.trim() });
    } catch (err) {
      setSending(false);
      setErrors({
        form:
          err instanceof ApiError && err.status === 422
            ? INVALID_EMAIL
            : err instanceof ApiError
              ? apiMessage(err, "Couldn't sign you up. Please try again.")
              : "Couldn't reach the server. Please try again.",
      });
      return;
    }
    onDone();
  }

  return (
    // Over the event page / dialog (z-[60]).
    <div className="relative z-[70]">
      <Modal title={`Sign up for ${event.title}`} size="form" onClose={onClose}>
        <form onSubmit={submit} noValidate className="mt-2 flex flex-col gap-6">
          <p className="text-lg leading-[1.4] text-fg-muted">
            Your name and email go to{" "}
            <span className="font-medium text-fg">{event.host_name}</span>, so they know you&apos;re
            coming and can reach you about it.
          </p>
          <TextField
            label="Name"
            required
            autoComplete="name"
            placeholder="Your full name"
            value={name}
            error={errors.name}
            onChange={(e) => {
              setName(e.target.value);
              setErrors((x) => ({ ...x, name: undefined, form: undefined }));
            }}
          />
          <TextField
            label="Email"
            required
            type="email"
            autoComplete="email"
            placeholder="name@example.com"
            value={email}
            error={errors.email}
            onChange={(e) => {
              setEmail(e.target.value);
              setErrors((x) => ({ ...x, email: undefined, form: undefined }));
            }}
          />
          {errors.form && (
            <p role="alert" className="text-base text-danger-fg">
              {errors.form}
            </p>
          )}
          {/* The main button first (left), Cancel beside it. */}
          <div className="modal-footer flex gap-4 [&>*]:flex-1">
            <Button type="submit" variant="primary" size="lg" disabled={sending} trailingIcon={<ClipboardPen />}>
              {sending ? "Signing up…" : "Sign up"}
            </Button>
            <Button size="lg" onClick={onClose}>
              Cancel
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
