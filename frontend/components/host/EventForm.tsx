"use client";

import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlignLeft,
  CalendarDays,
  ChevronDown,
  ClipboardPen,
  Clock,
  Pencil,
  Plus,
  Repeat,
  Tag,
  Upload,
  X,
} from "lucide-react";
import type { Event, EventLink } from "@/lib/api";
import { fetchAllEvents } from "@/lib/api";
import { ImageDrop } from "@/components/ImageDrop";
import { Field, RequiredMark, Select, TextArea } from "@/components/AdminTable";
import { Switch } from "@/components/ui/Switch";
import { TimeCard } from "@/components/host/TimeCard";
import { DatePicker } from "@/components/host/DatePicker";
import { LocationField } from "@/components/host/LocationField";
import { FilterChip } from "@/components/ui/FilterChip";
import { TextField } from "@/components/ui/TextField";
import { Button, buttonClass } from "@/components/ui/Button";
import { Tooltip } from "@/components/ui/Tooltip";
import { Modal } from "@/components/Modal";
import { RegistrationModal } from "@/components/host/RegistrationModal";
import { DescriptionModal } from "@/components/host/DescriptionModal";
import { TopicsModal } from "@/components/host/TopicsModal";
import { AccessPicker, type AccessMode } from "@/components/host/AccessPicker";
import { checkPostingLink } from "@/lib/postingLink";
import { categoryStyle } from "@/lib/categories";
import { useCategories } from "@/lib/useCategories";
import { SELECTABLE_TAGS, isDerivedTag } from "@/lib/accessibility";
import {
  centsFrom,
  dollarsFrom,
  templateFor,
  type PricingModel,
} from "@/lib/pricing";
import { FREQUENCIES, repeatChoiceLabel, type Frequency } from "@/lib/recurrence";
import { Glyph } from "@/components/ui/Glyph";
import { PageHeader } from "@/components/host/PageHeader";

/** Mirrors DESCRIPTION_MAX and LINKS_MAX in app/schemas/event.py: a new or
    changed description is 500 characters at most; an older, longer one
    saves as it is. */
export const DESCRIPTION_MAX = 500;
export const LINKS_MAX = 3;

export type EventFormValues = {
  title: string;
  date: string;
  time: string;
  endTime: string;
  location: string;
  description: string;
  notes: string;
  /** The typed sign-up link — where "Registration" sends people. */
  registrationUrl: string;
  /** Where people sign up, when registration is on: our own Sign up form
   *  ("here") or the organization's site (`registrationUrl`). */
  signupWhere: "here" | "external";
  /** Always LINKS_MAX rows; blank rows are dropped on save. */
  links: EventLink[];
  coverImageUrl: string;
  categories: string[];
  activityType: string;
  capacity: string;
  minAge: string;
  maxAge: string;
  frequency: Frequency;
  occurrenceCount: string;
  repeatForever: boolean;
  pricingModel: PricingModel;
  priceAmount: string;
  priceGroupSize: string;
  priceSessions: string;
  priceNote: string;
  requiresSignup: boolean;
  isVirtual: boolean;
  isYouth: boolean;
  /**
   * What the program offers. Holds only the non-derived tags: `free` and
   * `no_registration` are written from the cost and drop-in answers instead.
   */
  accessibilityTags: string[];
  /** The agency's own flyer (PDF or image URL), "" for none. */
  posterUrl: string;
  /**
   * Who can see it. `group` needs `accessGroupId`; the two are separate so
   * switching to special access before picking a group is a visible,
   * unsaveable state rather than a silent "everyone".
   */
  accessMode: AccessMode;
  accessGroupId: string | null;
};

const EMPTY_LINKS = (): EventLink[] =>
  Array.from({ length: LINKS_MAX }, () => ({ label: "", url: "" }));

export const EMPTY_FORM: EventFormValues = {
  title: "",
  date: "",
  time: "",
  endTime: "",
  location: "",
  description: "",
  notes: "",
  registrationUrl: "",
  signupWhere: "here",
  links: EMPTY_LINKS(),
  coverImageUrl: "",
  categories: [],
  activityType: "",
  capacity: "",
  minAge: "",
  maxAge: "",
  frequency: "once",
  occurrenceCount: "",
  repeatForever: false,
  pricingModel: "free",
  priceAmount: "",
  priceGroupSize: "",
  priceSessions: "",
  priceNote: "",
  requiresSignup: false,
  isVirtual: false,
  isYouth: false,
  accessibilityTags: [],
  posterUrl: "",
  accessMode: "everyone",
  accessGroupId: null,
};

const pad = (n: number) => String(n).padStart(2, "0");
const clock = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

export function valuesFromEvent(event: Event): EventFormValues {
  const start = event.starts_at ? new Date(event.starts_at) : null;
  const end = event.ends_at ? new Date(event.ends_at) : null;
  const links = EMPTY_LINKS();
  (event.links ?? []).slice(0, LINKS_MAX).forEach((l, i) => (links[i] = l));
  return {
    title: event.title,
    date: start
      ? `${start.getFullYear()}-${pad(start.getMonth() + 1)}-${pad(start.getDate())}`
      : "",
    time: start ? clock(start) : "",
    endTime: end ? clock(end) : "",
    // "Online" was the old stand-in for "no address"; the meeting-link box
    // starts empty instead (members still read "Online").
    location:
      event.is_virtual && event.location?.trim() === "Online" ? "" : event.location ?? "",
    description: event.description ?? "",
    notes: event.notes ?? "",
    registrationUrl: event.registration_url ?? "",
    signupWhere:
      event.requires_signup && event.registration_mode === "external" && event.registration_url
        ? "external"
        : "here",
    links,
    coverImageUrl: event.cover_image_url ?? "",
    categories: event.categories?.length
      ? event.categories
      : event.category
        ? [event.category]
        : [],
    activityType: event.activity_type ?? "",
    capacity: event.capacity != null ? String(event.capacity) : "",
    // Editing touches one occurrence; changing how often it repeats means
    // rebuilding the series, which isn't an edit.
    frequency: "once",
    occurrenceCount: "",
    repeatForever: false,
    pricingModel: event.pricing_model ?? "free",
    priceAmount: dollarsFrom(event.price_cents),
    priceGroupSize:
      event.price_group_size != null ? String(event.price_group_size) : "",
    priceSessions:
      event.price_sessions != null ? String(event.price_sessions) : "",
    priceNote: event.price_note ?? "",
    minAge: event.min_age != null ? String(event.min_age) : "",
    maxAge: event.max_age != null ? String(event.max_age) : "",
    requiresSignup: event.requires_signup,
    isVirtual: event.is_virtual ?? false,
    isYouth: event.is_youth ?? false,
    // Derived ones are rebuilt on save from the answers that own them.
    accessibilityTags: (event.accessibility_tags ?? []).filter(
      (t) => !isDerivedTag(t),
    ),
    posterUrl: event.poster_url ?? "",
    accessMode: event.access_group_id ? "group" : "everyone",
    accessGroupId: event.access_group_id ?? null,
  };
}

/** What the API wants, from what the form holds. */
export function payloadFrom(v: EventFormValues) {
  const priceTemplate = templateFor(v.pricingModel);
  const at = (time: string) =>
    v.date && time ? new Date(`${v.date}T${time}`).toISOString() : null;
  // What the host ticked, plus the two that are answered elsewhere on this
  // form. Deduped because an event edited before those answers owned the tags
  // may already carry one.
  const accessibility_tags = Array.from(
    new Set([
      ...v.accessibilityTags,
      ...(v.pricingModel === "free" ? ["free"] : []),
      ...(v.requiresSignup ? [] : ["no_registration"]),
    ]),
  );
  const registrationUrl = v.registrationUrl.trim();
  return {
    title: v.title.trim(),
    description: v.description.trim(),
    notes: v.notes.trim() || null,
    categories: v.categories,
    activity_type: v.activityType || null,
    location: v.location.trim() || null,
    starts_at: at(v.time),
    ends_at: at(v.endTime),
    cover_image_url: v.coverImageUrl || null,
    is_virtual: v.isVirtual,
    is_youth: v.isYouth,
    requires_signup: v.requiresSignup,
    // Registration on the organization's own site needs its link; otherwise
    // people sign up here (a link an older event has is kept as it is).
    registration_mode:
      v.requiresSignup && v.signupWhere === "external" && registrationUrl ? "external" : "internal",
    registration_url: registrationUrl || null,
    links: v.links
      .map((l) => ({ label: l.label.trim(), url: l.url.trim() }))
      .filter((l) => l.label || l.url),
    accessibility_tags,
    frequency: v.frequency,
    occurrence_count:
      v.repeatForever || !v.occurrenceCount.trim()
        ? null
        : Number(v.occurrenceCount),
    repeat_forever: v.frequency !== "once" && v.repeatForever,
    pricing_model: v.pricingModel,
    // Only the parts the chosen shape actually has. The form keeps whatever was
    // typed against the other shapes so switching back and forth loses nothing,
    // but sending those along would file a group size on a per-session price.
    price_cents: priceTemplate.needsAmount ? centsFrom(v.priceAmount) : null,
    price_group_size:
      priceTemplate.needsGroup && v.priceGroupSize.trim()
        ? Number(v.priceGroupSize)
        : null,
    price_sessions:
      priceTemplate.needsSessions && v.priceSessions.trim()
        ? Number(v.priceSessions)
        : null,
    price_note:
      v.pricingModel === "custom" ? v.priceNote.trim() || null : null,
    // Free is a consequence of the pricing model, not a separate answer.
    is_free: v.pricingModel === "free",
    // Blank means "no limit" and "any age", which is not the same as zero.
    capacity: v.capacity.trim() ? Number(v.capacity) : null,
    min_age: v.minAge.trim() ? Number(v.minAge) : null,
    max_age: v.maxAge.trim() ? Number(v.maxAge) : null,
    poster_url: v.posterUrl || null,
    // Explicit null makes it public again; the PATCH treats "unset" as
    // "leave alone".
    access_group_id: v.accessMode === "group" ? v.accessGroupId : null,
  };
}

/** One thing stopping a save: the field it belongs to (for that field's own
    error), the phrase for the "Still needed" summary, and the field message. */
export type Problem = { field: string; text: string; error: string };

const WHOLE = /^\d+$/;

/** Everything marked with a * on the form, plus what can't be sent as typed. */
export function missingRequired(
  v: EventFormValues,
  mode: "create" | "edit",
  /** The description the event already had: one past the limit may stay. */
  savedDescription?: string,
): Problem[] {
  const out: Problem[] = [];
  const need = (field: string, text: string, error = "This is required.") =>
    out.push({ field, text, error });
  if (!v.title.trim()) need("title", "name");
  if (!v.date) need("date", "date");
  if (!v.time) need("time", "start time");
  if (v.endTime && v.time && v.endTime <= v.time)
    need("endTime", "an end time after the start", "End after the start time.");
  // A virtual program happens online; there is no place to give.
  if (!v.isVirtual && !v.location.trim()) need("location", "location");
  const descriptionKept = savedDescription !== undefined && v.description === savedDescription;
  if (descriptionKept) {
    /* posted before the limit, and unchanged: fine as it is */
  } else if (v.description.length > DESCRIPTION_MAX)
    need("description", `a description under ${DESCRIPTION_MAX} characters`);
  // Only new programs: older ones were posted before an image was required,
  // and refusing every edit to them until one is found helps nobody.
  if (mode === "create" && !v.coverImageUrl) need("coverImageUrl", "image");
  if (v.categories.length === 0) need("categories", "a topic", "Pick at least one topic.");
  if (v.links.some((l) => !!l.label.trim() !== !!l.url.trim()))
    need("links", "both a label and an address for each link");
  if (v.links.some((l) => checkPostingLink(l.url)?.tone === "error"))
    need("links", "a valid web address for each link");
  const t = templateFor(v.pricingModel);
  if (t.needsAmount && !centsFrom(v.priceAmount)) need("priceAmount", "price");
  if (t.needsGroup && !v.priceGroupSize.trim())
    need("priceGroupSize", "group size");
  if (t.needsSessions && !v.priceSessions.trim())
    need("priceSessions", "sessions");
  if (v.pricingModel === "custom" && !v.priceNote.trim())
    need("priceNote", "cost description");
  if (v.frequency !== "once" && !v.repeatForever && !v.occurrenceCount.trim())
    need("occurrenceCount", "how many times it repeats");
  if (v.requiresSignup && v.signupWhere === "external") {
    if (!v.registrationUrl.trim())
      need("registrationUrl", "the sign-up link", "Paste the page where people sign up.");
    else if (checkPostingLink(v.registrationUrl)?.tone === "error")
      need("registrationUrl", "a valid sign-up link", "That doesn't look like a web address.");
  }
  if (v.accessMode === "group" && !v.accessGroupId)
    need("accessGroupId", "which group can see it");
  // Blank is fine (no limit, any age); what's typed has to make sense.
  const capacity = v.capacity.trim();
  if (capacity && (!WHOLE.test(capacity) || Number(capacity) < 1))
    need("capacity", "spaces as a whole number of at least 1", "Use a whole number of at least 1.");
  const minAge = v.minAge.trim();
  const maxAge = v.maxAge.trim();
  if (minAge && !WHOLE.test(minAge))
    need("minAge", "the youngest age as a whole number", "Use a whole number.");
  if (maxAge && !WHOLE.test(maxAge))
    need("maxAge", "the oldest age as a whole number", "Use a whole number.");
  if (WHOLE.test(minAge) && WHOLE.test(maxAge) && Number(minAge) > Number(maxAge))
    need(
      "maxAge",
      "an oldest age no younger than the youngest",
      "Can't be younger than the youngest age.",
    );
  return out;
}

/**
 * Unsaved-changes protection for the event form: the browser's own warning
 * on reload or close, and a "Leave without saving?" dialog for any link that
 * would leave the page — the page's back arrow (pass `onBack` to PageHeader)
 * and every other link on it: the side panel, the logo, the account menu.
 * Render `dialog` somewhere.
 */
export function useLeaveGuard(dirty: boolean) {
  const router = useRouter();
  const [leaving, setLeaving] = useState<string | null>(null);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      // Older browsers only warn when this is set.
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    // Client-side navigation never fires beforeunload, so catch the click on
    // the way down, before Next's Link handles it. Links that open a new tab
    // (or are opened that way) leave the form where it is, so they pass.
    const intercept = (e: globalThis.MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (!(a instanceof HTMLAnchorElement) || a.target === "_blank" || a.hasAttribute("download"))
        return;
      const to = new URL(a.href, window.location.href);
      if (to.origin !== window.location.origin) return;
      if (to.pathname === window.location.pathname && to.search === window.location.search)
        return;
      e.preventDefault();
      e.stopPropagation();
      setLeaving(to.pathname + to.search + to.hash);
    };
    document.addEventListener("click", intercept, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", intercept, true);
    };
  }, [dirty]);

  const onBack = (e: MouseEvent<HTMLElement>) => {
    if (!dirty) return;
    e.preventDefault();
    setLeaving(e.currentTarget.getAttribute("href"));
  };

  const dialog = leaving && (
    <Modal
      title="Leave without saving?"
      subtitle="Your changes to this event will be lost."
      onClose={() => setLeaving(null)}
    >
      <div className="mt-6 flex flex-wrap gap-3">
        <Button variant="primary" onClick={() => setLeaving(null)}>
          Keep editing
        </Button>
        <Button onClick={() => router.push(leaving)}>Leave</Button>
      </div>
    </Modal>
  );

  return { onBack, dialog };
}

/* ---------------- pieces ---------------- */

function Section({
  title,
  required,
  children,
}: {
  title: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    // min-w-0: a fieldset is min-content wide by default, which pushed the
    // form past a phone's width.
    <fieldset className="field flex min-w-0 flex-col gap-3">
      <legend className="field-label text-lg font-medium text-fg">
        {title}
        {required && <RequiredMark />}
      </legend>
      {children}
    </fieldset>
  );
}

/** One titled part of the form (and of the details page, which mirrors it):
    a heading over its fields, a faint rule above. */
/** A white card with a hairline edge and a soft shadow: each part of the
    event form and of the details page sits in one. */
export const CARD =
  "rounded-card border border-line/70 bg-surface p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_6px_20px_rgba(0,0,0,0.04)] sm:p-6";

export function Group({
  title,
  action,
  hideTitle = false,
  plain = false,
  children,
}: {
  title: string;
  /** The heading for screen readers only (the event form's first section). */
  hideTitle?: boolean;
  /** No rule above it, and the heading in a field label's type (Event
   *  registration, which reads as part of the details above). */
  plain?: boolean;
  /** A control at the heading's right end (Event registration's switch). */
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    // Sections share one card (the column's), a divider between each.
    <section
      className={`event-group flex min-w-0 flex-col ${
        plain ? "gap-2" : "gap-4 border-t border-line/70 pt-6 first:border-t-0 first:pt-0"
      }`}
    >
      {action ? (
        <div className="flex items-center justify-between gap-4">
          <h2 className={plain ? "field-label !text-[14px] font-medium text-fg" : "group-heading text-xl font-medium text-fg"}>
            {title}
          </h2>
          {action}
        </div>
      ) : (
        <h2 className={hideTitle ? "sr-only" : "group-heading text-xl font-medium text-fg"}>{title}</h2>
      )}
      {children}
    </section>
  );
}

/** "yourorg.ca" from a sign-up link, for the registration summary. */
function siteOf(url: string): string {
  try {
    return new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/* ---------------- the form ---------------- */

export function EventForm({
  id,
  mode,
  hostId,
  inSeries = false,
  values,
  onChange,
  submitting,
  onSubmit,
  error,
  submitLabel,
  submittingLabel,
  imageFallback,
  header,
}: {
  /** The page's submit button points at this with `form={id}`. */
  id: string;
  /** Repeats are chosen when a program is created; editing touches one date. */
  mode: "create" | "edit";
  /** The organization the program belongs to — whose access groups apply. */
  hostId: string;
  /** Editing one date of a repeating program — the form says what an edit reaches. */
  inSeries?: boolean;
  values: EventFormValues;
  /**
   * Takes an updater, never a whole object: an upload finishing hands its URL
   * to a callback made before the upload began, and building from that
   * render's `values` wiped whatever was typed while it ran.
   */
  onChange: (update: (prev: EventFormValues) => EventFormValues) => void;
  submitting: boolean;
  onSubmit: () => void;
  error: string | null;
  /** The submit button's words: "Publish Event" / "Save Edits". */
  submitLabel: string;
  submittingLabel: string;
  /**
   * Editing: the picture the event shows members now when it has no cover
   * of its own (another of its images, or the stock photo for its topic).
   */
  imageFallback?: string;
  /**
   * The page header the form draws: its title is the event's name, editable
   * right there (so the name has no box of its own in the form); the page
   * supplies the back link, the line under the title and the buttons, which
   * sit on their own line below.
   */
  header: {
    backHref: string;
    backLabel?: string;
    onBack?: (e: MouseEvent<HTMLElement>) => void;
    subtitle?: ReactNode;
    actions?: ReactNode;
    /** The tag beside the name: Draft (create) or Published (edit). */
    status?: ReactNode;
  };
}) {
  const [showMissing, setShowMissing] = useState(false);
  const { categories } = useCategories();
  // The description it opened with: an older event's, already past the
  // limit, saves as it is until someone changes it.
  const savedDescription = useRef(mode === "edit" ? values.description : undefined).current;
  const problems = missingRequired(values, mode, savedDescription);
  const missing = problems.map((p) => p.text);
  /** A field's own message, once the summary is showing. */
  const fieldError = (field: string) =>
    showMissing
      ? (problems.find((p) => p.field === field)?.error ?? null)
      : null;
  const set = <K extends keyof EventFormValues>(
    key: K,
    v: EventFormValues[K],
  ) => onChange((prev) => ({ ...prev, [key]: v }));
  // The organization's earlier in-person locations, newest first, for the
  // Location box to offer.
  const [recentPlaces, setRecentPlaces] = useState<string[]>([]);
  useEffect(() => {
    let alive = true;
    fetchAllEvents()
      .then((events) => {
        if (!alive) return;
        const seen = new Set<string>();
        const places: string[] = [];
        for (const e of [...events]
          .filter((e) => e.host_id === hostId && !e.is_virtual && e.location?.trim())
          .sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""))) {
          const place = e.location!.trim();
          if (!seen.has(place.toLowerCase())) {
            seen.add(place.toLowerCase());
            places.push(place);
          }
        }
        setRecentPlaces(places);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [hostId]);
  // How many link rows show: the ones already filled in, then one more each
  // time "Add a link" is pressed.
  const [linkRows, setLinkRows] = useState(
    () => values.links.filter((l) => l.label.trim() || l.url.trim()).length,
  );
  /** Take out row `i`; the rows under it move up, and the form still holds
      LINKS_MAX rows (blank ones are dropped on save). */
  const removeLink = (i: number) => {
    onChange((prev) => ({
      ...prev,
      links: [...prev.links.slice(0, i), ...prev.links.slice(i + 1), { label: "", url: "" }],
    }));
    setLinkRows((n) => Math.max(n - 1, 0));
  };
  const setLink = (i: number, patch: Partial<EventLink>) =>
    onChange((prev) => ({
      ...prev,
      links: prev.links.map((l, j) => (j === i ? { ...l, ...patch } : l)),
    }));
  const toggle = (key: "categories" | "accessibilityTags", slug: string) =>
    onChange((prev) => ({
      ...prev,
      [key]: prev[key].includes(slug)
        ? prev[key].filter((x) => x !== slug)
        : [...prev[key], slug],
    }));

  const paid = values.pricingModel !== "free";
  const priceTemplate = templateFor(values.pricingModel);
  // The Special access switch: on when the event already has a group.
  const [accessOn, setAccessOn] = useState(() => values.accessMode === "group");
  // The topics dialog.
  const [topicsOpen, setTopicsOpen] = useState(false);
  // The description's dialog.
  const [descriptionOpen, setDescriptionOpen] = useState(false);
  // The registration dialog.
  const [registrationOpen, setRegistrationOpen] = useState(false);

  const summaryRef = useRef<HTMLDivElement>(null);

  return (
    <form
      id={id}
      className="form-dense flex flex-col gap-5"
      // The summary and each field's own message say what's wrong; the
      // browser's bubbles arrived first and said it differently.
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (problems.length) {
          setShowMissing(true);
          // The summary names everything still needed; take people to it.
          requestAnimationFrame(() => {
            summaryRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
            summaryRef.current?.focus({ preventScroll: true });
          });
          return;
        }
        if (!submitting) onSubmit();
      }}
    >
      <div className="mb-4">
        <PageHeader
          backHref={header.backHref}
          backLabel={header.backLabel}
          onBack={header.onBack}
          subtitle={header.subtitle}
          actions={
            // Top right: Cancel, the page's own (Un-publish on edit), then
            // the primary — Publish / Save — at the far right.
            <>
              <Link href={header.backHref} onClick={header.onBack} className={buttonClass("secondary")}>
                Cancel
              </Link>
              {header.actions}
              <Button
                type="submit"
                variant="primary"
                disabled={submitting}
                trailingIcon={<Upload />}
              >
                {submitting ? submittingLabel : submitLabel}
              </Button>
            </>
          }
          title={
            <div className="flex flex-col gap-1">
              <h1 className="sr-only">
                {mode === "create" ? "Create New Event" : "Edit Event Details"}
              </h1>
              {/* The event's name is the page title, and it's typed right
                  here: it reads as a heading, and shows it's editable on
                  hover and focus. */}
              <span className="flex min-w-0 items-center gap-2">
                {/* The box is as wide as the name (a hidden copy of the text
                    sets the width), so the pencil and the status tag sit
                    right beside it rather than at the far edge. */}
                <span className="inline-grid min-w-0 max-w-full">
                  <span
                    aria-hidden="true"
                    className="event-title invisible col-start-1 row-start-1 -ml-2 overflow-hidden whitespace-pre border border-transparent px-2 py-1 font-medium"
                  >
                    {(values.title || "Name of Event") + " "}
                  </span>
                <input
                  aria-label="Name of Event"
                  aria-required="true"
                  aria-invalid={fieldError("title") ? true : undefined}
                  aria-describedby={fieldError("title") ? `${id}-title-error` : undefined}
                  value={values.title}
                  onChange={(e) => set("title", e.target.value)}
                  placeholder="Name of Event"
                  autoComplete="off"
                  // The hidden copy above sets the width, not the input's own
                  // default size (about 20 characters).
                  size={1}
                  className={`event-title col-start-1 row-start-1 -ml-2 w-full min-w-0 rounded-control border bg-transparent px-2 py-1 font-medium text-fg placeholder:text-fg-muted hover:border-line focus:border-line focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[#5b5bd6] ${
                    fieldError("title") ? "border-danger-border" : "border-transparent"
                  }`}
                />
                </span>
                {/* Creating, the pencil says the empty title takes typing;
                    editing, Save Edits sits right beside it and says enough. */}
                {mode === "create" && (
                  <Pencil aria-hidden="true" className="size-5 shrink-0 text-fg-icon-muted" />
                )}
                {header.status}
              </span>
              {fieldError("title") && (
                <p id={`${id}-title-error`} className="text-base text-danger-fg">
                  {fieldError("title")}
                </p>
              )}
            </div>
          }
        />
      </div>

      <div
        id={`${id}-missing`}
        ref={summaryRef}
        tabIndex={-1}
        // Empty until something is missing: no gap of its own until then.
        className="flex flex-col gap-2 outline-none empty:hidden"
      >
        {showMissing && missing.length > 0 && (
          <p role="alert" className="text-lg font-medium text-danger-fg">
            Still needed: {missing.join(", ")}.
          </p>
        )}
        {error && (
          <p role="alert" className="text-lg font-medium text-danger-fg">
            {error}
          </p>
        )}
      </div>

      {/* Two columns from lg, no boxes: every field on the left, in
          sections with a rule between them, and the picture on the right,
          large, staying in view as the form scrolls. One column below lg,
          the picture first. The buttons are in the header, top right. */}
      {/* From lg the fields take 70% on the left and the picture 30% on
          the right (square; it scrolls with the page); one
          column below lg, the picture first. */}
      <div className="grid max-w-[1200px] items-start gap-x-16 gap-y-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,3fr)]">
        <div className="flex min-w-0 flex-col gap-6 lg:order-2">
          {/* No label over the picture: it speaks for itself. Its buttons
              still say "Event image" to a screen reader, and a missing one
              on create is in the "Still needed" summary. */}
          <div className="field">
            <ImageDrop
              compact
              square
              // As tall as it is wide.
              frameClassName="aspect-square"
              fallback={imageFallback}
              label="Event image"
              value={values.coverImageUrl}
              onChange={(v) => set("coverImageUrl", v)}
            />
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-8 lg:order-1">
          {/* Event details opens with the description (no section of its own). */}
          <Group title="Event details" hideTitle>
            {/* When and where: one box like the switch rows — the Date
                card (with the times and Repeats in its calendar), a light
                line, then Location (and its map). */}
            {/* Date and time, location, description and registration: a card each
                (the rows draw no edge of their own — `flush` — so the edge
                is put on each one here), 12px apart. */}
            <div className="flex flex-col !gap-y-3 [&>*]:rounded-card [&>*]:border [&>*]:border-line-card [&_button]:rounded-card">
            {/* Date and Time side by side (stacked on a phone): the grid
                itself draws no edge; each card does. */}
            <div className="grid !rounded-none !border-0 gap-3 sm:grid-cols-2 [&>*]:rounded-card [&>*]:border [&>*]:border-line-card">
            {/* Date: a card like Location's — the whole card opens the
                calendar, with Repeats (create only) under the month. It
                reads "Add date" until a day is chosen, then the date over
                how it repeats. */}
            <div className="field flex flex-col gap-2">
                  <DatePicker
                    card
                    flush
                    label="Date"
                    required
                    placeholder="Choose a day and whether it repeats"
                    value={values.date}
                    error={fieldError("date")}
                    onChange={(v) => set("date", v)}
                    summary={
                      mode === "create" ? repeatChoiceLabel(values.frequency, values.date) : null
                    }
                    extra={
                      <div className="flex flex-col gap-2">
                      {mode === "create" && (
                        // One menu, like a calendar app's: "Does not repeat"
                        // first, then each choice named for the date picked
                        // ("Weekly on Tuesday"). A repeating event keeps going
                        // — its dates are made up to the server's limit.
                        <label className="flex items-center justify-between gap-3 px-1">
                          <span className="flex shrink-0 items-center gap-2 text-sm text-fg">
                            <Repeat aria-hidden="true" className="shrink-0 text-fg-muted" />
                            Repeats
                          </span>
                          <span className="relative inline-flex min-w-0 items-center rounded hover:bg-surface-subtle">
                            <select
                              className="min-w-0 cursor-pointer appearance-none truncate bg-transparent py-1 pl-2 pr-7 text-right text-sm text-fg focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-border"
                              value={values.frequency}
                              onChange={(e) => {
                                const next = e.target.value as Frequency;
                                set("frequency", next);
                                set("repeatForever", next !== "once");
                              }}
                            >
                              {FREQUENCIES.map((f) => (
                                <option key={f.value} value={f.value}>
                                  {repeatChoiceLabel(f.value, values.date)}
                                </option>
                              ))}
                            </select>
                            <ChevronDown
                              aria-hidden="true"
                              className="pointer-events-none absolute right-1.5 shrink-0 text-fg-muted"
                            />
                          </span>
                        </label>
                      )}
                      </div>
                    }
                  />
              {fieldError("date") && (
                <p className="px-4 pb-3 text-base text-danger-fg">{fieldError("date")}</p>
              )}
            </div>
            <div className="field flex flex-col gap-2">
              <TimeCard
                start={values.time}
                end={values.endTime}
                onStart={(v) => set("time", v)}
                onEnd={(v) => set("endTime", v)}
                startError={fieldError("time")}
                endError={fieldError("endTime")}
              />
              {(fieldError("time") || fieldError("endTime")) && (
                <p className="px-4 pb-3 text-base text-danger-fg">{fieldError("time") ?? fieldError("endTime")}</p>
              )}
            </div>
            </div>
            {/* Where: one box for an address or a meeting link (what's
                typed decides the venue), recent locations offered, a map
                of the place under it. */}
            <LocationField
              value={values.location}
              virtual={values.isVirtual}
              recent={recentPlaces}
              flush
              error={fieldError("location")}
              onChange={(text, virtual) =>
                onChange((prev) => ({ ...prev, location: text, isVirtual: virtual }))
              }
            />
            {/* Topics (at least one): a card like Description — "Add
                topics *", or "Topics" over the ones picked; pressing it
                opens a dialog of the topic chips. */}
            <div className="field flex flex-col">
              <button
                type="button"
                onClick={() => setTopicsOpen(true)}
                className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-subtle focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-[#5b5bd6] ${
                  fieldError("categories") ? "rounded-card ring-1 ring-danger-border" : ""
                }`}
              >
                <Tag aria-hidden="true" className="mt-0.5 shrink-0 text-fg-muted" />
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-lg font-medium text-fg">
                    {values.categories.length ? (
                      "Topics"
                    ) : (
                      <>
                        Add topics
                        <RequiredMark />
                      </>
                    )}
                  </span>
                  {values.categories.length > 0 && (
                    <span className="truncate text-base text-fg-muted">
                      {values.categories
                        .map((slug) => categories.find((c) => c.slug === slug)?.label ?? slug)
                        .join(", ")}
                    </span>
                  )}
                </span>
              </button>
              {fieldError("categories") && (
                <p className="px-4 pb-3 text-base text-danger-fg">{fieldError("categories")}</p>
              )}
              {topicsOpen && (
                <TopicsModal
                  categories={categories}
                  value={values.categories}
                  onSave={(next) => {
                    set("categories", next);
                    setTopicsOpen(false);
                  }}
                  onClose={() => setTopicsOpen(false)}
                />
              )}
            </div>
            {/* Description (optional): a row like the others, its text
                (two lines) or a placeholder; pressing it opens a dialog to
                write it in. */}
            <div className="field flex flex-col">
              <button
                type="button"
                onClick={() => setDescriptionOpen(true)}
                className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-subtle focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[#5b5bd6]"
              >
                <AlignLeft aria-hidden="true" className="mt-0.5 shrink-0 text-fg-muted" />
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-lg font-medium text-fg">
                    {values.description.trim() ? "Description" : "Add description"}
                  </span>
                  {/* No placeholder line: "Add description" says it. */}
                  {values.description.trim() && (
                    <span className="line-clamp-2 whitespace-pre-line text-base text-fg-muted">
                      {values.description.trim()}
                    </span>
                  )}
                </span>
              </button>
              {fieldError("description") && (
                <p className="px-4 pb-3 text-base text-danger-fg">{fieldError("description")}</p>
              )}
              {descriptionOpen && (
                <DescriptionModal
                  value={values.description}
                  max={DESCRIPTION_MAX}
                  onSave={(next) => {
                    set("description", next);
                    setDescriptionOpen(false);
                  }}
                  onClose={() => setDescriptionOpen(false)}
                />
              )}
            </div>
            {/* Registration: a card like Add date — a + and "Add
                registration" (or, once set, "Registration required" over
                where people sign up and the limit). The whole card opens
                the two-step dialog; it's required only once that's saved,
                and the dialog's "Remove registration" makes it a drop-in. */}
            <div className="field flex flex-col">
              <button
                type="button"
                onClick={() => setRegistrationOpen(true)}
                className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-subtle focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-[#5b5bd6]"
              >
                <ClipboardPen aria-hidden="true" className="mt-0.5 shrink-0 text-fg-muted" />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                    <span className="text-lg font-medium text-fg">
                      {values.requiresSignup ? "Registration required" : "Add registration"}
                    </span>
                    {/* Not set: a note beside the title, so the card stays one line. */}
                    {!values.requiresSignup && (
                      <span className="text-base text-fg-muted">
                        <span aria-hidden="true">– </span>This event is currently drop-in only
                      </span>
                    )}
                  </span>
                  {/* Set, what's set under it; not yet, nothing (the title says it). */}
                  {values.requiresSignup && (
                  <span className="truncate text-base text-fg-muted">
                    {[
                          values.signupWhere === "external" && values.registrationUrl.trim()
                            ? `Sign up on ${siteOf(values.registrationUrl)}`
                            : "Sign up on The Belonging Collective",
                          values.capacity.trim()
                            ? `${values.capacity.trim()} ${values.capacity.trim() === "1" ? "spot" : "spots"}`
                            : "No limit",
                        ].join(" · ")}
                  </span>
                  )}
                </span>
              </button>
              {(fieldError("registrationUrl") || fieldError("capacity")) && (
                <p className="px-4 pb-3 text-base text-danger-fg">
                  {fieldError("registrationUrl") ?? fieldError("capacity")}
                </p>
              )}
              {registrationOpen && (
                <RegistrationModal
                  value={{
                    capacity: values.capacity,
                    signupWhere: values.signupWhere,
                    registrationUrl: values.registrationUrl,
                  }}
                  onSave={(next) => {
                    onChange((prev) => ({ ...prev, ...next, requiresSignup: true }));
                    setRegistrationOpen(false);
                  }}
                  onRemove={
                    values.requiresSignup
                      ? () => {
                          onChange((prev) => ({ ...prev, requiresSignup: false, capacity: "" }));
                          setRegistrationOpen(false);
                        }
                      : undefined
                  }
                  onClose={() => setRegistrationOpen(false)}
                />
              )}
            </div>
            </div>
            {/* Cost and special access: rows in a box, like the
                registration settings below. */}
            <div className="field flex flex-col divide-y divide-line-card rounded-card border border-line-card">
              {/* Cost: one switch, like the rows above — on is Paid, off
                  is Free. Paid is only a label (no payments here): a plain
                  "Paid" unless the event already carries a price of its own. */}
              <div className="flex flex-col gap-2 px-4 py-3">
                <Switch
                  labelFirst
                  label="Paid event"
                  checked={paid}
                  onChange={(next) =>
                    !next
                      ? set("pricingModel", "free")
                      : !paid &&
                        onChange((prev) => ({
                          ...prev,
                          pricingModel: "custom",
                          priceNote: prev.priceNote.trim() || "Paid",
                        }))
                  }
                />
                {/* Once it's paid: what that does and doesn't mean here. */}
                {paid && (
                  <p className="text-base text-fg-muted">
                    This platform doesn&rsquo;t process payments. The cost is
                    only shown to members for their information &mdash;
                    collect any payment yourselves.
                  </p>
                )}
              </div>
              {/* Special access: a switch; on, a group picker under it
                  (only that group's approved members see the event). Off
                  is everyone. On, more room above and below (the console
                  turns py-3 into 6px; this row holds a picker too). */}
              <div className={`flex flex-col gap-3 px-4 ${accessOn ? "py-[14px]" : "py-3"}`}>
                <Switch
                  labelFirst
                  label="Special access"
                  checked={accessOn}
                  onChange={(next) => {
                    setAccessOn(next);
                    if (!next)
                      onChange((prev) => ({ ...prev, accessMode: "everyone", accessGroupId: null }));
                  }}
                />
                {accessOn && (
                  <>
                    <AccessPicker
                      inline
                      hostId={hostId}
                      mode={values.accessMode}
                      groupId={values.accessGroupId}
                      onChange={(accessMode, accessGroupId) =>
                        onChange((prev) => ({ ...prev, accessMode, accessGroupId }))
                      }
                    />
                  </>
                )}
              </div>
            </div>
            {/* No External links field any more: links an event already
                has are carried through unchanged (values.links), and members
                still see them. */}
          </Group>
        </div>
      </div>
    </form>
  );
}
