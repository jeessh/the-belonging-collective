"use client";

import { CLOSED_LABEL, signUpClosed } from "@/lib/signups";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from "framer-motion";
import { ArrowDown, ArrowUp, GalleryVerticalEnd, List } from "lucide-react";
import {
  ApiError,
  api,
  apiMessage,
  attendEventFor,
  careCalendarUrl,
  fetchAllEvents,
  fetchCareEvents,
  logout,
  requestAccess,
  shortName,
  unattendEventFor,
  updateMe,
  cancelSignUp,
  fetchMySignUps,
  type CarePerson,
  type Event,
  type Me,
  type OrgSpace,
  attendEvent,
  type MePrefs,
  type PreferredView,
} from "@/lib/api";
import { isUpcoming, whenLine } from "@/lib/time";
import { useCategories } from "@/lib/useCategories";
import { savedCalendarUrl } from "@/lib/calendar";
import { eventImage } from "@/lib/eventImage";
import { useTextToSpeech } from "@/lib/useTextToSpeech";
import { useSpeechCommands } from "@/lib/useSpeechCommands";
import { useHeadTracking } from "@/lib/useHeadTracking";
import { useHold } from "@/lib/useHold";
import { HeadCursor } from "@/components/HeadCursor";
import { CalibrationOverlay } from "@/components/CalibrationOverlay";
import { eventToSpeech } from "@/lib/eventSpeech";
import { SavedEvents } from "@/components/SavedEvents";
import { isTopmostDialog } from "@/components/Modal";
import {
  oneCardPerProgram,
  personalizedFeed,
  programKey,
  recommendedThisWeek,
  withinRecurringWindow,
} from "@/lib/feed";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { useMediaQuery } from "@/lib/useMediaQuery";
import { SegmentedToggle } from "@/components/ui/SegmentedToggle";
import { LoginOverlay } from "@/components/member/LoginOverlay";
import { EventDetailModal } from "@/components/member/EventDetailModal";
import { RegisterConfirm } from "@/components/member/RegisterConfirm";
import { AccessibilityMenu, CareSwitcher, FeedAccount } from "@/components/member/FeedHeader";
import {
  BOARD_CARD_W,
  DragHint,
  MINI_CARD,
  MiniCardFace,
  SavedSidebar,
  useDragHint,
} from "@/components/member/SavedSidebar";
import { FeedFilters, passesFilters } from "@/components/member/FeedFilters";
import { FeedCard } from "@/components/member/FeedCard";
import { SavedFab } from "@/components/member/SavedFab";
import { CaregiverFeed, byWhen } from "@/components/member/CaregiverFeed";
import { useDialKit, type TransitionConfig } from "dialkit";
import type { Transition, ValueAnimationTransition } from "framer-motion";
import { Tour } from "@/components/member/Tour";
import { FeedLoading } from "@/components/member/FeedLoading";
import { placeFromUrl, usePlaceHistory, type Place } from "@/lib/placeHistory";
import { useReturnPrompt } from "@/lib/useReturnPrompt";
import { OrgPicker, type OrgOption } from "@/components/member/OrgPicker";
import { SaveAfterRegister } from "@/components/member/SaveAfterRegister";
import { useProtoGoing } from "@/lib/protoGoing";
import { SignUpForm } from "@/components/member/SignUpForm";
import { SignUpReminder, skipSignUpReminder } from "@/components/member/SignUpReminder";

/** Experiment: an event's details open as a page over the feed column,
    not a dialog. */
const EVENT_AS_PAGE = true;

/* The top card's shadow lives on its turn wrapper (not on FeedCard), so a
   turn can deepen it as the card lifts and let it fade as the card goes back
   into the deck. Same layer count in each, so they animate between. */
const SHADOW_REST =
  "0 2px 6px -2px rgba(60,40,15,0.12), 0 14px 32px -12px rgba(60,40,15,0.22)";
const SHADOW_LIFT =
  "0 8px 16px -4px rgba(60,40,15,0.18), 0 30px 50px -12px rgba(60,40,15,0.32)";
const FEED_HEADING =
  "text-3xl font-medium text-fg max-sm:text-[calc(1.625rem*var(--text-scale,1))] max-sm:leading-tight lg:text-[calc(2rem*var(--text-scale,1))]";
const SHADOW_NONE =
  "0 0px 0px 0px rgba(60,40,15,0), 0 0px 0px 0px rgba(60,40,15,0)";

/** DialKit's transition union → framer-motion's (easing = tween). */
function toMotionTransition(curve: TransitionConfig): Transition {
  return curve.type === "easing"
    ? { type: "tween", duration: curve.duration, ease: curve.ease }
    : curve;
}

/** How far from the saved board (px) the dragged card starts turning into a mini card. */
const MORPH_DISTANCE = 320;
const DROP_THRESHOLD = 150; // drag-left px to save
const SWIPE_THRESHOLD = 90; // drag up/down px to page
const PHONE_SWIPE = 60; // a phone's swipe up / down, px
const HOLD_MS = 1000; // ← held this long saves
const HOLD_TRAVEL = 140; // how far the card slides toward the sidebar while held

type ViewMode = PreferredView;

const VIEWS = [
  { value: "card" as const, label: "Card View", icon: <GalleryVerticalEnd /> },
  { value: "list" as const, label: "List View", icon: <List /> },
];

// What a signed-out visitor's browser remembers in place of a profile.
const VIEW_KEY = "tbc.preferred_view";
const TOURED_KEY = "tbc.toured";

// Storage can be missing or refuse (private windows, blocked site data);
// none of that is worth failing over.
function readLocal(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
function writeLocal(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* nothing to do */
  }
}

/** What the member was in the middle of when sign-in was asked for. */
type Pending = { kind: "save" | "access"; event: Event };

const startMs = (e: Event) =>
  e.starts_at ? new Date(e.starts_at).getTime() : 0;

export function EventsView({
  initialMe,
  eventsPromise,
  attendedPromise,
  space = null,
}: {
  /** Null when nobody is signed in — browsing is open, saving is not. */
  initialMe: Me | null;
  eventsPromise: Promise<Event[]>;
  attendedPromise: Promise<Event[]>;
  /** An organization's own page (`/o/{slug}`): only its programs, named above. */
  space?: OrgSpace | null;
}) {
  const reduceMotion = useReducedMotion();
  // The card-turn animation, live-tunable in development (DialKit panel,
  // bottom left; hidden in production). Defaults are the shipped values:
  // an 80px slide from the travel direction on a 320 / 34 spring.
  const cardDial = useDialKit("Card transition", {
    // Flip: the next card turns over onto the deck, like a playing card.
    // Slide: the old 80px slide from the travel direction.
    style: {
      type: "select",
      options: [
        { value: "tuck", label: "Top card to the bottom" },
        { value: "flip", label: "Flip (deck)" },
        { value: "slide", label: "Slide" },
      ],
      default: "tuck",
    },
    tuck: {
      lift: [89, 0, 160, 1],
      // How far down it sinks as it goes back into the deck (not off the page).
      distance: [26, 0, 200, 1],
      tilt: [8, 0, 20, 0.5],
      // Out to the side while it's lifted, so it can slide back in UNDER
      // the new top card — that's what makes "behind" readable.
      swing: [100, 0, 500, 5],
      // How much it darkens as it goes behind (1 = not at all).
      dim: [0.88, 0.5, 1, 0.01],
      duration: [0.55, 0.2, 1.5, 0.05],
      deckScale: [0.95, 0.8, 1, 0.01],
      deckOffset: [14, 0, 60, 1],
      // The new top card emerges from the deck's top card: it waits until
      // the old one has lifted clear (`revealDelay`, s), then fades in
      // slowly as it eases up from the stack's first layer — no pop.
      fadeIn: [0.25, 0, 1.5, 0.05],
      revealDelay: [0.3, 0, 1, 0.01],
    },
    flip: {
      angle: [100, 0, 180, 1],
      perspective: [1400, 300, 3000, 10],
      origin: {
        type: "select",
        options: [
          { value: "left", label: "Left edge (like a book)" },
          { value: "center", label: "Centre" },
          { value: "top", label: "Top edge" },
        ],
        default: "left",
      },
      lift: [24, 0, 120, 1],
    },
    distance: [80, 0, 240, 1],
    startOpacity: [1, 0, 1, 0.05],
    startScale: [1, 0.8, 1.1, 0.01],
    spring: { type: "spring", stiffness: 260, damping: 26, mass: 1 },
    // The pile under the top card: full-size cards, each nudged and tilted.
    stack: {
      layers: [4, 0, 8, 1],
      offsetY: [7, 0, 24, 0.5],
      offsetX: [2, -12, 12, 0.5],
      tilt: [1.4, 0, 6, 0.1],
    },
  },
  // Kept in this browser (localStorage) across reloads and code edits.
  { id: "tbc:card-transition", persist: true });
  // The save: how the card flies into Saved Events, and what celebrates
  // its landing. Its own DialKit panel; "Preview" plays it without saving.
  const previewSaveRef = useRef<() => void>(() => {});
  const saveDial = useDialKit(
    "Save animation",
    {
      style: {
        type: "select",
        options: [
          { value: "classic", label: "Classic (shrink & fade)" },
          { value: "spin", label: "Spin" },
          { value: "arc", label: "Arc (toss)" },
          { value: "pop", label: "Pop" },
        ],
        default: "arc",
      },
      anticipation: {
        scale: [1.06, 1, 1.4, 0.01],
        duration: [0.12, 0, 0.5, 0.01],
      },
      flight: {
        curve: { type: "easing", duration: 0.46, ease: [0.4, 0, 0.2, 1] },
        endScale: [0.1, 0, 1, 0.01],
        spin: [360, 0, 1080, 15],
        arcHeight: [160, 0, 400, 5],
      },
      celebration: {
        effect: {
          type: "select",
          options: [
            { value: "none", label: "None" },
            { value: "confetti", label: "Confetti" },
            { value: "sparkles", label: "Sparkles" },
            { value: "hearts", label: "Hearts" },
            { value: "ring", label: "Ring" },
          ],
          default: "none",
        },
        count: [18, 0, 60, 1],
        spread: [110, 20, 300, 5],
        duration: [0.9, 0.2, 2, 0.05],
      },
      preview: { type: "action", label: "Preview (doesn't save)" },
    },
    {
      onAction: (path) => path === "preview" && previewSaveRef.current(),
      // Kept in this browser (localStorage) across reloads and code edits.
      id: "tbc:save-animation",
      persist: true,
    },
  );
  const [burst, setBurst] = useState<{ key: number; x: number; y: number } | null>(null);
  const toast = useToast();
  const [me, setMe] = useState<Me | null>(initialMe);

  // Back from Google's consent page (routes/google_calendar.py) with
  // `?calendar=connected | cancelled | failed`: say how it went, then drop
  // the parameter so a reload doesn't say it again.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const outcome = params.get("calendar");
    if (!outcome) return;
    params.delete("calendar");
    const rest = params.toString();
    window.history.replaceState(null, "", location.pathname + (rest ? `?${rest}` : ""));
    toast.show(
      outcome === "connected"
        ? { title: "Google Calendar connected. Your saved events are in it now." }
        : outcome === "cancelled"
          ? { title: "Google Calendar wasn't connected.", tone: "info" }
          : { title: "Couldn't connect Google Calendar. Please try again.", tone: "alert" },
    );
  }, [toast]);
  const [events, setEvents] = useState<Event[]>([]);
  const [i, setI] = useState(0);
  const { label: topicLabel } = useCategories();
  // What the server says is saved (every occurrence row), plus this session's
  // optimistic saves. The card asks "is this id saved?"; the sidebar shows one
  // entry per program.
  const [savedEvents, setSavedEvents] = useState<Event[]>([]);
  const [status, setStatus] = useState<
    "loading" | "ready" | "empty" | "error"
  >("loading");
  // Bumped by "Try again" when the programs couldn't be loaded.
  const [reload, setReload] = useState(0);
  const [view, setView] = useState<"events" | "saved">("events");
  const [flying, setFlying] = useState(false);
  // A card is on its way to the sidebar — the drop zone tints.
  const [dragActive, setDragActive] = useState(false);
  const [srMessage, setSrMessage] = useState("");

  // Accessibility prefs (seeded from initialMe, persisted on toggle). A
  // signed-out visitor still gets every mode; they just live for the session.
  const [ttsEnabled, setTtsEnabled] = useState(
    initialMe?.tts_enabled ?? false,
  );
  const [voiceEnabled, setVoiceEnabled] = useState(
    initialMe?.voice_commands_enabled ?? false,
  );
  const [headEnabled, setHeadEnabled] = useState(
    initialMe?.eye_tracking_enabled ?? false,
  );
  const signedIn = me !== null;

  const [a11yOpen, setA11yOpen] = useState(false);
  // The view they last chose: on the profile, or in this browser when there
  // is no profile. This component only mounts on the client, after the
  // session check, so reading storage in the initializer is safe.
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    if (initialMe) return initialMe.preferred_view;
    return readLocal(VIEW_KEY) === "list" ? "list" : "card";
  });
  const viewModeRef = useRef(viewMode);
  viewModeRef.current = viewMode;
  const [chips, setChips] = useState<Set<string>>(new Set());
  const [tourOpen, setTourOpen] = useState(false);
  // The saved column: open on a desktop while nothing is saved — the empty
  // drop zone shows where saves go — and folded to the rail once anything is,
  // so a first save folds it (SavedSidebar animates the width). Always the
  // rail below `lg`. A tap on Open / Close is the member's own choice and
  // holds until the page reloads; `sidebarOpen` is derived below, where
  // savedList exists. `wide` starts true on server and client alike, then
  // corrects after mount, so the first client render matches the server's.
  const [sidebarChoice, setSidebarChoice] = useState<boolean | null>(null);
  const [wide, setWide] = useState(true);
  useEffect(() => {
    if (window.innerWidth < 1024) setWide(false);
  }, []);
  // Below `sm` the saved column becomes a bar under the feed, and the card
  // drags on one axis so a finger can still scroll the page.
  const phone = useMediaQuery("(max-width: 639px)");
  // What someone was doing when they were asked to sign in — a save or an
  // access request — which completes once they have.
  const [authFor, setAuthFor] = useState<Pending | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [detailFor, setDetailFor] = useState<Event | null>(null);
  // History (lib/placeHistory): the moves are set up further down, once
  // what they call exists; these refs let earlier callbacks reach them.
  const goRef = useRef<(p: Partial<Place>) => void>(() => {});
  const leaveRef = useRef<(what: keyof Place, closed: Partial<Place>) => void>(() => {});
  const detailEventRef = useRef<Event | null>(null);
  // Where the address pointed when the page loaded (a reload, a shared link).
  const urlPlace = useRef(placeFromUrl());
  // Whose list saves go into. Null is the signed-in account's own; a linked
  // member means every save path below writes that member's row and the
  // sidebar, the saved list and the .ics show theirs. Support, not proxy:
  // the member's own account is untouched apart from the save.
  const [careFor, setCareFor] = useState<CarePerson | null>(null);
  const careForRef = useRef(careFor);
  careForRef.current = careFor;

  // Drag transforms (inner card).
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const rotate = useTransform(x, [-180, 180], [-6, 6]);
  // Fly-to-sidebar transforms (outer wrapper).
  const flyX = useMotionValue(0);
  const flyY = useMotionValue(0);
  const cardScale = useMotionValue(1);
  const cardOpacity = useMotionValue(1);
  const flyRotate = useMotionValue(0);
  // The mini card the feed card turns into as it is dragged toward the
  // saved board: it follows the pointer, fading in as the card fades out
  // (desktop and tablet; a phone's drop zone is the bar under the feed).
  const [ghosting, setGhosting] = useState(false);
  // The first drag's "drop it on Saved Events" tip, over the mini card.
  const dragHint = useDragHint();
  const ghostX = useMotionValue(0);
  const ghostY = useMotionValue(0);
  const ghostT = useMotionValue(0);
  const ghostScale = useMotionValue(1);
  const ghostRotate = useMotionValue(-2);
  const resetGhost = useCallback(() => {
    ghostT.set(0);
    ghostScale.set(1);
    ghostRotate.set(-2);
    cardOpacity.set(1);
    setGhosting(false);
  }, [ghostT, ghostScale, ghostRotate, cardOpacity]);

  const cardWrapRef = useRef<HTMLDivElement>(null);
  const dropRef = useRef<HTMLDivElement>(null); // fly target: the sidebar's zone

  // The feed column scrolls, so it clips: a card dragged, held or flown
  // toward the saved column disappeared under its edge. While the card
  // travels it is lifted out — fixed exactly where it sits, above the page —
  // and the deck keeps its height underneath.
  const [lift, setLift] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);
  const liftCard = useCallback(() => {
    const el = cardWrapRef.current;
    if (!el) return;
    const { left, top, width, height } = el.getBoundingClientRect();
    setLift({ left, top, width, height });
  }, []);

  const {
    supported: ttsSupported,
    speaking,
    speak,
    cancel: cancelSpeech,
  } = useTextToSpeech();

  // Consume the route's parallel prefetches; if the programs failed (e.g. a
  // blip during the auth check), fetch fresh now that we've mounted past the
  // gate. The saved list is waited for too: whether the sidebar starts open
  // depends on it, and deciding before it arrived drew it open and then
  // folded it on every load. Both were requested together, so this costs
  // only the difference. Signed out, the saved list resolves to [].
  useEffect(() => {
    let alive = true;
    Promise.all([
      // null, not [], when both tries fail: "No programs yet" would tell
      // someone nothing is on when the list simply didn't arrive.
      (reload ? fetchAllEvents(space?.slug) : eventsPromise.catch(() => fetchAllEvents(space?.slug)))
        .catch(() => null),
      attendedPromise.catch(() => [] as Event[]),
    ]).then(([evRes, attended]) => {
      if (!alive) return;
      if (!evRes) {
        setStatus("error");
        return;
      }
      setEvents(evRes);
      setSavedEvents(attended);
      setStatus(evRes.length ? "ready" : "empty");
    });
    return () => {
      alive = false;
    };
  }, [eventsPromise, attendedPromise, reload]);

  const saved = useMemo(
    () => new Set(savedEvents.map((ev) => ev.id)),
    [savedEvents],
  );
  // The sidebar: upcoming, soonest first, one per program.
  const savedList = useMemo(
    () =>
      oneCardPerProgram(
        savedEvents.filter(isUpcoming).sort((a, b) => startMs(a) - startMs(b)),
      ),
    [savedEvents],
  );
  // The saved column starts as the slim rail on every screen; Open is the
  // member's own choice (and holds until reload).
  const sidebarOpen = sidebarChoice ?? false;

  // The feed the member browses: their explicit filters applied, then ordered
  // by how well each program matches them. Nothing is hidden by
  // personalization — only the chips remove cards.
  //
  // Keyed on the two profile arrays rather than `me`: setPref rebuilds `me` on
  // every preference write, and toggling text-to-speech must not re-sort.
  const interests = me?.interest_categories;
  const accessPrefs = me?.accessibility_prefs;
  const dismissed = me?.dismissed_program_ids;
  const taste = useMemo(
    () => ({ interests: interests ?? [], accessPrefs: accessPrefs ?? [] }),
    [interests, accessPrefs],
  );

  // This week's picks. A section over the list and a tag on the card; never
  // a change to the feed itself.
  const recommended = useMemo(
    () =>
      signedIn
        ? recommendedThisWeek(events, taste, dismissed ?? [])
        : [],
    [events, taste, dismissed, signedIn],
  );
  const recommendedKeys = useMemo(
    () => new Set(recommended.map(programKey)),
    [recommended],
  );

  // What the filter chips are drawn from: everything on offer (upcoming,
  // within the repeating window), before the chips themselves narrow it.
  // The non-profits with events on offer, for the heading's menu ("All
  // events" / one organization's). Not on an organization's own page, which
  // is that organization already.
  const [org, setOrg] = useState<OrgOption | null>(null);
  const orgs = useMemo<OrgOption[]>(() => {
    const byId = new Map<string, OrgOption>();
    for (const ev of events) {
      if (!isUpcoming(ev) || !withinRecurringWindow(ev) || !ev.host_id) continue;
      if (!byId.has(ev.host_id))
        byId.set(ev.host_id, { id: ev.host_id, name: ev.host_name, logo: ev.host_logo_url });
    }
    return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [events]);
  const inOrg = useCallback((ev: Event) => !org || ev.host_id === org.id, [org]);

  const chipEvents = useMemo(
    () => events.filter((ev) => isUpcoming(ev) && withinRecurringWindow(ev) && inOrg(ev)),
    [events, inOrg],
  );

  const feed = useMemo(() => {
    // Measured from when it ends, so this week's session drops off as it
    // finishes and the next takes its place — see lib/time.
    // A repeating program shows only once its next date is within a month.
    // Saved events stay in the feed, showing as saved (the card's button
    // reads "Unsave event", list cards "Unsave").
    const upcoming = events.filter(
      (ev) =>
        isUpcoming(ev) && withinRecurringWindow(ev) && inOrg(ev) && passesFilters(ev, chips),
    );
    return oneCardPerProgram(personalizedFeed(upcoming, taste));
  }, [events, chips, taste, inOrg]);

  // List view filters with its own Filter sheet, not the chips: the same
  // order as the feed, before the chips narrow it.
  const listFeed = useMemo(
    () => oneCardPerProgram(personalizedFeed(chipEvents, taste)),
    [chipEvents, taste],
  );

  // The list's section keeps to the member's own filters, like the rows.
  const recommendedShown = useMemo(
    () =>
      viewMode === "list"
        ? recommended.filter((ev) => passesFilters(ev, chips))
        : [],
    [viewMode, recommended, chips],
  );

  // A filter change can shorten the feed out from under the cursor.
  useEffect(() => {
    setI((n) => (n < feed.length ? n : 0));
  }, [feed.length]);

  const current = feed[i];
  // The event under it, drawn on the deck's top layer (null with only one).
  const upNext = feed.length > 1 ? feed[(i + 1) % feed.length] : null;

  // The cards either side are fetched ahead, so the one that slides in
  // never arrives as a grey box that fills a moment later.
  useEffect(() => {
    const n = feed.length;
    if (n < 2) return;
    for (const ev of [feed[(i + 1) % n], feed[(i - 1 + n) % n]])
      new Image().src = eventImage(ev);
  }, [feed, i]);

  // +1 = advancing (next slides up from below), -1 = going back.
  const [dir, setDir] = useState(1);
  // The direction the turn animation plays. The tuck's two motions are
  // swapped between the arrows on every screen size: ↑ sends the card on
  // screen to the back of the deck, ↓ brings a card from the back to the
  // front. Other turn styles follow `dir`.
  const turnDir = cardDial.style === "tuck" ? -dir : dir;
  // Bumped after a save: the card's AnimatePresence starts over (keyed on
  // it, `initial={false}`), so the next event is simply there — no turn —
  // and no exit the save left unfinished can hold turned cards on screen.
  const [deckEpoch, setDeckEpoch] = useState(0);
  const feedLenRef = useRef(feed.length);
  feedLenRef.current = feed.length;

  /* ── A card turn (DialKit "Card transition") ──────────────────────────
   *  tuck   next: the top card lifts off the deck and goes under it, to
   *         the bottom; the card beneath rises into its place. Back: the
   *         card comes up from the bottom of the deck onto the top.
   *  flip   the next card turns over onto the deck, like a playing card
   *  slide  the old slide from the travel direction
   * ─────────────────────────────────────────────────────────────────── */
  // Memoised on the dial values: a fresh variants object on every render
  // restarted keyframed turns mid-way (they stalled at their first frame).
  const cardDialKey = JSON.stringify(cardDial);
  const turnVariants = useMemo(() => ({
    enter: (d: number) =>
      cardDial.style === "tuck"
          ? d > 0
            ? // The next card is already under it: it rises from the deck.
              // From where the deck's top card sits (the stack's first
              // layer), under the lifted card; it eases up into place as it
              // fades in (see `center`).
              {
                x: cardDial.stack.offsetX,
                y: cardDial.stack.offsetY,
                scale: 0.985,
                opacity: 0,
                boxShadow: SHADOW_NONE,
                zIndex: 0,
              }
            : // Back: the mirror of Next — it starts inside the deck, behind
              // the top card (see `center`).
              {
                x: cardDial.stack.offsetX,
                y: cardDial.stack.offsetY,
                scale: 0.985,
                rotate: 0,
                opacity: 0,
                boxShadow: SHADOW_NONE,
                zIndex: 0,
              }
          : cardDial.style === "flip"
            ? {
                rotateY: d > 0 ? cardDial.flip.angle : -cardDial.flip.angle,
                y: -cardDial.flip.lift,
                opacity: cardDial.startOpacity,
                scale: cardDial.startScale,
                zIndex: 1,
              }
            : {
                y: d > 0 ? cardDial.distance : -cardDial.distance,
                opacity: cardDial.startOpacity,
                scale: cardDial.startScale,
                zIndex: 1,
              },
    center: (d: number) =>
      cardDial.style === "tuck" && d < 0
        ? {
            // Back: pulled out of the deck, lifted over the pile, and laid on
            // top — Next played in reverse, its shadow growing as it lifts.
            // Same softness as Next: it fades in slowly as it slides out
            // of the deck, lifts over the pile and eases down on top — no
            // spring, no pop.
            // Slides out from under the top card to the side (still behind
            // it, darker), then swings back over it and lands on top.
            x: [cardDial.stack.offsetX, cardDial.tuck.swing, 0],
            y: [cardDial.stack.offsetY, -cardDial.tuck.lift, 0],
            scale: [0.985, 1.02, 1],
            rotate: [0, cardDial.tuck.tilt, 0],
            filter: [`brightness(${cardDial.tuck.dim})`, "brightness(1)", "brightness(1)"],
            // Click-through while it swings past the arrows; live once landed.
            pointerEvents: "none" as const,
            transitionEnd: { pointerEvents: "auto" as const },
            rotateY: 0,
            opacity: 1,
            zIndex: 1,
            boxShadow: [SHADOW_NONE, SHADOW_LIFT, SHADOW_REST],
            transition: {
              // The same length and shape as Next, so ↑ and ↓ feel alike.
              default: {
                duration: cardDial.tuck.duration,
                times: [0, 0.45, 1],
                ease: "easeInOut",
              },
              // Single values under the 3-step `times` never finished.
              pointerEvents: { duration: 0 },
              rotateY: { duration: 0 },
              // Visible almost at once — fading in slowly while it was still
              // hidden behind the top card made ↑ feel late.
              opacity: { duration: cardDial.tuck.duration * 0.3, ease: "easeOut" },
              // Over the old top card once it has risen clear of the pile.
              zIndex: { delay: cardDial.tuck.duration * 0.45, duration: 0 },
            },
          }
        : {
          x: 0,
          y: 0,
          rotate: 0,
          rotateY: 0,
          opacity: 1,
          scale: 1,
          zIndex: 1,
          boxShadow: SHADOW_REST,
          // Always full brightness on top: a card turned back to while it
          // was still dimming its way under the deck kept that grey tint.
          filter: "brightness(1)",
          transition: {
            // A gentle ease up, not the spring's snap, so it doesn't pop.
            ...(cardDial.style === "tuck"
              ? {
                  duration: cardDial.tuck.fadeIn,
                  delay: cardDial.tuck.revealDelay,
                  ease: [0.22, 1, 0.36, 1],
                }
              : toMotionTransition(cardDial.spring)),
            opacity: {
              duration: cardDial.tuck.fadeIn,
              delay: cardDial.style === "tuck" ? cardDial.tuck.revealDelay : 0,
              ease: [0.33, 0, 0.2, 1],
            },
            boxShadow: {
              duration: cardDial.tuck.fadeIn * 1.4,
              delay: cardDial.style === "tuck" ? cardDial.tuck.revealDelay : 0,
              ease: "easeOut",
            },
            // Comes over the card that's leaving at its swing's furthest point.
            zIndex: {
              delay: cardDial.style === "tuck" ? cardDial.tuck.duration * 0.45 : 0,
              duration: 0,
            },
          },
        },
    exit: (d: number) =>
      cardDial.style === "tuck"
        ? d > 0
          ? {
              // Picked up off the top and swung out to the side, then slid
              // back in UNDER the new top card (its z drops at the swing's
              // furthest point), darkening as it goes behind, and only then
              // fading into the pile.
              x: [0, cardDial.tuck.swing, cardDial.stack.offsetX],
              y: [0, -cardDial.tuck.lift, cardDial.tuck.distance],
              scale: [1, 1.02, cardDial.tuck.deckScale],
              rotate: [0, cardDial.tuck.tilt, cardDial.tuck.tilt * 0.3],
              filter: ["brightness(1)", "brightness(1)", `brightness(${cardDial.tuck.dim})`],
              // Click-through on its way out: its swing passes over the ↑ / ↓
              // buttons, and a quick second press landed on it.
              pointerEvents: "none" as const,
              // Its shadow deepens as it's picked up, then slowly fades as
              // it settles into the pile.
              boxShadow: [SHADOW_REST, SHADOW_LIFT, SHADOW_NONE],
              // Over the deck while it's lifted, then under it — a single
              // delayed step each (keyframes on these don't animate).
              opacity: 0,
              zIndex: 0,
              transition: {
                default: { duration: cardDial.tuck.duration, times: [0, 0.45, 1], ease: "easeInOut" },
                // One-step values get their own instant timing: under the
                // 3-step `times` above, they never finished — the exit never
                // completed and turned cards piled up under the top one.
                pointerEvents: { duration: 0 },
                zIndex: { delay: cardDial.tuck.duration * 0.45, duration: 0 },
                // Seen sliding under the new card first, then gone.
                opacity: {
                  delay: cardDial.tuck.duration * 0.8,
                  duration: cardDial.tuck.duration * 0.3,
                  ease: "easeIn",
                },
              },
            }
          : {
              // Back: the old top card stays where it is while the other
              // card comes over it, then becomes part of the deck below.
              pointerEvents: "none" as const,
              y: cardDial.stack.offsetY,
              scale: 1,
              opacity: 0,
              boxShadow: SHADOW_NONE,
              zIndex: 0,
              transition: {
                default: {
                  duration: cardDial.tuck.fadeIn,
                  delay: cardDial.tuck.duration * 0.45,
                  ease: [0.33, 0, 0.2, 1],
                },
                pointerEvents: { duration: 0 },
                // Stays above the arriving card until that one has risen.
                zIndex: { delay: cardDial.tuck.duration * 0.45, duration: 0 },
              },
            }
        : // Other styles have no exit: the card before is simply gone.
          { opacity: 0, pointerEvents: "none" as const, transition: { duration: 0 } },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [cardDialKey]);
  const next = useCallback(() => {
    setDir(1);
    const len = Math.max(feedLenRef.current, 1);
    setI((n) => (n + 1) % len);
  }, []);
  /** Straight to the next event, with no turn (after a save). */
  const showNextNow = useCallback(() => {
    setDir(1);
    setDeckEpoch((e) => e + 1);
    const len = Math.max(feedLenRef.current, 1);
    setI((n) => (n + 1) % len);
  }, []);
  const prev = useCallback(() => {
    setDir(-1);
    setI(
      (n) => (n - 1 + feedLenRef.current) % Math.max(feedLenRef.current, 1),
    );
  }, []);

  // Refs so the gesture and voice handlers keep a stable identity.
  const savedRef = useRef(saved);
  savedRef.current = saved;
  const meRef = useRef(me);
  meRef.current = me;
  const signedInRef = useRef(signedIn);
  signedInRef.current = signedIn;
  const flyingRef = useRef(flying);
  flyingRef.current = flying;
  const currentIdRef = useRef<string | undefined>(current?.id);
  currentIdRef.current = current?.id;

  // After a save from the card, the saved card stays up for half a second,
  // then the next one comes in — unless the member has already moved on.
  const advanceTimer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(advanceTimer.current), []);
  // A two-finger swipe on a trackpad (or a mouse wheel) over the card turns
  // it, like ↑ / ↓: swiping up shows the next card, down the one before.
  // One card per gesture — the swipe's momentum keeps firing wheel events,
  // so after a turn the rest are ignored until they stop for a moment.
  const deckRef = useRef<HTMLDivElement>(null);
  const hasCard = feed.length > 0;
  const nextRef = useRef(next);
  const prevRef = useRef(prev);
  nextRef.current = next;
  prevRef.current = prev;
  useEffect(() => {
    const el = deckRef.current;
    if (!el || viewMode !== "card") return;
    // A trackpad keeps sending "momentum" wheel events for a second or so
    // after the fingers lift, sometimes with short gaps — so one swipe is
    // one turn: after a turn, nothing more counts until BOTH 700ms have
    // passed and the wheel has been still for 300ms. Small drifts (under
    // 60px of travel) never turn a card.
    let sum = 0;
    let lockedUntil = 0;
    let lastAt = 0;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey) return; // a pinch is zoom, not a swipe
      if (Math.abs(e.deltaY) < Math.abs(e.deltaX)) return; // sideways: leave it
      e.preventDefault();
      const now = performance.now();
      const quietFor = now - lastAt;
      lastAt = now;
      if (now < lockedUntil || (lockedUntil > 0 && quietFor < 300)) {
        // Still the same swipe (or its momentum): keep it locked a little.
        if (now >= lockedUntil) lockedUntil = now + 120;
        sum = 0;
        return;
      }
      lockedUntil = 0;
      // A fresh swipe starts counting from zero.
      if (quietFor > 300) sum = 0;
      // Line-mode wheels (some mice) report lines, not pixels.
      sum += e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      if (Math.abs(sum) < 60) return;
      lockedUntil = now + 700;
      if (sum > 0) nextRef.current();
      else prevRef.current();
      sum = 0;
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
    // The deck mounts and unmounts with the card (filters that match
    // nothing), so re-attach whenever it comes back.
  }, [viewMode, status, hasCard]);

  const advanceAfterSave = useCallback(
    (ev: Event) => {
      // Straight on to the next event — no turn, no wait (the saved card
      // has just flown to the board).
      clearTimeout(advanceTimer.current);
      if (currentIdRef.current === ev.id) showNextNow();
    },
    [showNextNow],
  );

  // Sign in over the feed rather than navigating away: the program stays on
  // screen behind the overlay.
  const toSignIn = useCallback((pending: Pending | null = null) => {
    setAuthFor(pending);
    goRef.current({ signin: true });
  }, []);

  // One program changed under us (an access request landed): every copy of
  // it on screen follows.
  const patchEvent = useCallback((id: string, patch: Partial<Event>) => {
    const apply = (ev: Event) => (ev.id === id ? { ...ev, ...patch } : ev);
    setEvents((evs) => evs.map(apply));
    setSavedEvents((evs) => evs.map(apply));
    setDetailFor((ev) => (ev ? apply(ev) : ev));
  }, []);

  /**
   * Re-read what is actually saved after a save or un-save has landed. Saving
   * a series-priced program enrols the member across the run, a rule the
   * server owns; the optimistic touch of one id is reconciled here.
   */
  const syncSaved = useCallback(async () => {
    if (!signedInRef.current) return;
    const target = careForRef.current;
    try {
      const list = await (target
        ? fetchCareEvents(target.id)
        : api<Event[]>("/users/me/events"));
      // Switched lists while this was in flight: the answer is stale.
      if (careForRef.current?.id === target?.id) setSavedEvents(list);
    } catch {
      /* leave the optimistic state; the next reload settles it */
    }
  }, []);

  // Change whose list is showing, and re-read it. Announced, since the only
  // other sign is the switcher's label.
  const selectCare = useCallback(
    (member: CarePerson | null) => {
      setCareFor(member);
      careForRef.current = member;
      setSavedEvents([]);
      setSrMessage(
        member
          ? `Saving for ${shortName(member)} Showing their saved events.`
          : "Saving for yourself. Showing your saved events.",
      );
      void syncSaved();
    },
    [syncSaved],
  );

  // Counting the click before leaving; losing the count must never cost the
  // member the link.
  // "Register for …?" — the event waiting on the member's confirm.
  const [registerFor, setRegisterFor] = useState<Event | null>(null);

  // Back from an organizer's registration page: offer to save it too.
  const { arm: armReturn, returned: returnedFrom, clear: clearReturn } =
    useReturnPrompt<Event>();
  const openRegistration = useCallback((ev: Event) => {
    if (!ev.registration_url) return;
    window.open(ev.registration_url, "_blank", "noopener,noreferrer");
    void api(`/events/${ev.id}/registration-click`, { method: "POST" }).catch(
      () => {},
    );
  }, []);

  // The cookie expired under them. Show the signed-out app before asking
  // them to log in again, so the header doesn't still greet them by name.
  const sessionEnded = useCallback(() => {
    setMe(null);
    setSavedEvents([]);
    setCareFor(null);
    careForRef.current = null;
    setSrMessage("Your session ended. Please log in again.");
  }, []);

  const attend = useCallback(
    async (ev: Event, advance = false) => {
      if (savedRef.current.has(ev.id)) return;
      if (!signedInRef.current) {
        toSignIn({ kind: "save", event: ev });
        return;
      }
      const target = careForRef.current;
      const forWhom = target ? ` for ${shortName(target)}` : "";
      // A full program goes on its waitlist, not the saved list, so it
      // isn't added optimistically.
      if (!ev.is_full) {
        setSrMessage(`Saved ${ev.title}${forWhom}`);
        setSavedEvents((prev) =>
          prev.some((e) => e.id === ev.id) ? prev : [...prev, ev],
        );
      }
      try {
        const result = await (target
          ? attendEventFor(target.id, ev.id)
          : attendEvent(ev.id));
        // A program with a capacity holds a spot for the first hour, when
        // one is left; the card says so until the hour is up.
        if (result.waitlisted) {
          setSavedEvents((prev) => prev.filter((s) => s.id !== ev.id));
          patchEvent(ev.id, { viewer_status: "waitlisted", is_full: true });
          setSrMessage(`${ev.title} is full. You're on the waitlist.`);
          toast.show({
            title: `You're on the waitlist for ${ev.title}`,
            description: "The organizer will email you if a place opens up.",
            tone: "info",
          });
          return;
        }
        if (ev.is_full) {
          // A place opened up since the page loaded: it saved after all.
          setSavedEvents((prev) =>
            prev.some((e) => e.id === ev.id) ? prev : [...prev, ev],
          );
        }
        const heldUntil = result.held_until ?? null;
        if (ev.capacity != null) {
          patchEvent(ev.id, {
            held_until: heldUntil,
            spots_left:
              heldUntil && typeof ev.spots_left === "number"
                ? Math.max(ev.spots_left - 1, 0)
                : ev.spots_left,
          });
        }
        // No toast: the card itself says "Event saved", and the sidebar shows
        // where it went. The live region above has already told a screen
        // reader.
        void syncSaved();
        if (advance) advanceAfterSave(ev);
      } catch (e) {
        // Roll back on any failure, including an expired session. Leaving it
        // would tell someone a program is saved when the server has no record.
        setSavedEvents((prev) => prev.filter((s) => s.id !== ev.id));
        if (e instanceof ApiError && e.status === 401) {
          sessionEnded();
          toSignIn({ kind: "save", event: ev });
          return;
        }
        // 403: a restricted program whose approval has gone. The server's
        // sentence says what to do about it.
        if (e instanceof ApiError && e.status === 403) {
          toast.show({
            title: apiMessage(e, `Could not save ${ev.title}.`),
            tone: "alert",
          });
          return;
        }
        // Said on screen too: the card quietly flipping back to "Save event"
        // is easy to miss.
        setSrMessage(`Could not save ${ev.title}. Please try again.`);
        toast.show({
          title: `Couldn't save ${ev.title}. Please try again.`,
          tone: "alert",
        });
      }
    },
    [toSignIn, syncSaved, toast, patchEvent, advanceAfterSave, sessionEnded],
  );

  // Off a full program's waitlist (the same DELETE as un-saving).
  const leaveWaitlist = useCallback(
    async (ev: Event) => {
      try {
        const target = careForRef.current;
        await (target
          ? unattendEventFor(target.id, ev.id)
          : api(`/events/${ev.id}/attend`, { method: "DELETE" }));
        patchEvent(ev.id, { viewer_status: null });
        setSrMessage(`You left the waitlist for ${ev.title}.`);
        toast.show({ title: `You left the waitlist for ${ev.title}`, tone: "info" });
      } catch (e) {
        toast.show({
          title: apiMessage(e, `Couldn't leave the waitlist for ${ev.title}.`),
          tone: "alert",
        });
      }
    },
    [patchEvent, toast],
  );

  /**
   * Ask into a restricted program's group. Signed out, sign-in comes first
   * and the request completes after it, the same way a save does.
   */
  const requestAccessFor = useCallback(
    async (ev: Event) => {
      const group = ev.access_group;
      if (!group) return;
      if (!signedInRef.current) {
        toSignIn({ kind: "access", event: ev });
        return;
      }
      try {
        const membership = await requestAccess(group.id, ev.id);
        patchEvent(ev.id, { access_status: membership.status });
        setSrMessage(`Request sent for ${ev.title}.`);
        toast.show({ title: "Request sent", tone: "info" });
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) {
          toSignIn({ kind: "access", event: ev });
          return;
        }
        // 409: the organization already decided.
        if (e instanceof ApiError && e.status === 409) {
          patchEvent(ev.id, { access_status: "declined" });
        }
        toast.show({
          title: apiMessage(e, "Could not send the request."),
          tone: "alert",
        });
      }
    },
    [toSignIn, patchEvent, toast],
  );

  const unsave = useCallback(
    async (ev: Event) => {
      const before = savedEvents;
      setSavedEvents((prev) =>
        prev.filter((s) => programKey(s) !== programKey(ev)),
      );
      setSrMessage(`Removed ${ev.title}`);
      try {
        const target = careForRef.current;
        await (target
          ? unattendEventFor(target.id, ev.id)
          : api(`/events/${ev.id}/attend`, { method: "DELETE" }));
        toast.show({
          title: `${ev.title} was unsaved`,
          tone: "info",
          action: { label: "Undo", onClick: () => void attend(ev) },
        });
        void syncSaved();
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) {
          sessionEnded();
          toSignIn();
          return;
        }
        setSavedEvents(before);
        setSrMessage(`Could not remove ${ev.title}.`);
        toast.show({
          title: `Couldn't remove ${ev.title}. Please try again.`,
          tone: "alert",
        });
      }
    },
    [savedEvents, syncSaved, toast, attend, sessionEnded, toSignIn],
  );

  // Re-read the profile so the feed, the sidebar and the chrome all agree that
  // somebody is here now, then finish the save they came for — unless they
  // chose "Go back", which returns them to the card without acting on it.
  const handleSignedIn = useCallback(async (resume = true) => {
    setAuthOpen(false);
    const pending = authFor;
    setAuthFor(null);
    setCareFor(null);
    careForRef.current = null;
    try {
      const [profile, attended, refreshed] = await Promise.all([
        api<Me>("/users/me"),
        api<Event[]>("/users/me/events").catch(() => [] as Event[]),
        // "N going" is withheld from anonymous viewers, so the rows fetched
        // before sign-in carry null counts.
        fetchAllEvents(space?.slug).catch(() => null),
      ]);
      setMe(profile);
      // Open in the view their account chose — list for a caregiver, the
      // card for a community member (set at sign-up, or later in
      // Accessibility Tools) — rather than whatever was showing before.
      setViewMode(profile.preferred_view === "list" ? "list" : "card");
      setSavedEvents(attended);
      if (refreshed?.length) setEvents(refreshed);
      // The refs update on render; the pending save must not wait for one.
      meRef.current = profile;
      signedInRef.current = true;
      savedRef.current = new Set(attended.map((ev) => ev.id));
    } catch {
      /* the cookie is set; the next read will pick the profile up */
    }
    if (!resume) return;
    if (pending?.kind === "save") void attend(pending.event);
    if (pending?.kind === "access") void requestAccessFor(pending.event);
  }, [authFor, attend, requestAccessFor]);

  /**
   * Save the current card, flying it into the sidebar on the way. Every save
   * path lands here — drag, the ← hold, the Save button, voice and head
   * tracking — so they all end in the same place. `fromX` is where the card
   * already is when a drag or hold hands it over.
   */
  /* ── The save flight (DialKit "Save animation") ────────────────────────
   *  anticipation  the card swells (scale, duration)
   *  flight        it travels to Saved Events on `flight.curve`, shrinking
   *                to `endScale` and fading; per style:
   *                  classic  straight in
   *                  spin     turning `spin` degrees on the way
   *                  arc      tossed up `arcHeight` px, then down in
   *                  pop      a bigger swell, staying solid till the end
   *  celebration   a burst where the newest save lands
   * ─────────────────────────────────────────────────────────────────── */
  const flyCard = useCallback(
    async (fromX = 0) => {
      const wrap = cardWrapRef.current;
      const target = dropRef.current;
      if (!wrap || !target) return;
      const d = saveDial;
      setFlying(true);
      setDragActive(true);
      liftCard();
      // The wrapper's box is where the card rests; the drag moved only the
      // inner element, so the hand-off puts that offset on the wrapper.
      const card = wrap.getBoundingClientRect();
      const drop = target.getBoundingClientRect();
      const dx = drop.left + drop.width / 2 - (card.left + card.width / 2);
      const dy = drop.top + drop.height / 2 - (card.top + card.height / 2);
      x.set(0);
      flyX.set(fromX);

      const pop = d.style === "pop";
      const swell = pop ? Math.max(d.anticipation.scale, 1.18) : d.anticipation.scale;
      if (d.anticipation.duration > 0)
        await animate(cardScale, swell, {
          duration: d.anticipation.duration,
          ease: pop ? [0.34, 1.56, 0.64, 1] : "easeOut",
        });
      const curve = toMotionTransition(d.flight.curve) as ValueAnimationTransition<number>;
      // Keyframed paths (the arc, pop's late fade) need a tween; a spring
      // curve lends them its visual duration.
      const secs =
        d.flight.curve.type === "easing"
          ? d.flight.curve.duration
          : (d.flight.curve as { visualDuration?: number }).visualDuration ?? 0.5;
      const tween = {
        duration: secs,
        ease: d.flight.curve.type === "easing" ? d.flight.curve.ease : [0.4, 0, 0.2, 1],
      } as ValueAnimationTransition<number>;
      await Promise.all([
        animate(flyX, dx, curve),
        d.style === "arc"
          ? animate(flyY, [0, -d.flight.arcHeight, dy], { ...tween, times: [0, 0.4, 1] })
          : animate(flyY, dy, curve),
        animate(cardScale, d.flight.endScale, curve),
        animate(flyRotate, d.style === "spin" ? d.flight.spin : 0, curve),
        pop
          ? animate(cardOpacity, [1, 1, 0], { ...tween, times: [0, 0.75, 1] })
          : animate(cardOpacity, 0, { duration: secs, ease: "easeIn" }),
      ]);
    },
    [saveDial, liftCard, x, flyX, flyY, cardScale, cardOpacity, flyRotate],
  );

  /** The card back where it rests, after a flight. */
  const settleCard = useCallback(() => {
    flyX.set(0);
    flyY.set(0);
    flyRotate.set(0);
    cardScale.set(1);
    cardOpacity.set(1);
    setLift(null);
    setDragActive(false);
    setFlying(false);
  }, [flyX, flyY, flyRotate, cardScale, cardOpacity]);

  /** The celebration where the newest save lands (top left of the board). */
  const celebrate = useCallback(() => {
    if (saveDial.celebration.effect === "none" || reduceMotion) return;
    const drop = dropRef.current?.getBoundingClientRect();
    if (!drop) return;
    setBurst({
      key: Date.now(),
      x: drop.left + Math.min(90, drop.width / 2),
      y: drop.top + Math.min(70, drop.height / 2),
    });
  }, [saveDial.celebration.effect, reduceMotion]);

  // DialKit's "Preview": the whole save animation on the card showing,
  // without saving it.
  previewSaveRef.current = () => {
    if (flyingRef.current || !cardWrapRef.current) return;
    void (async () => {
      await flyCard(0);
      celebrate();
      await new Promise((res) => setTimeout(res, 350));
      settleCard();
    })();
  };

  const flyToDrop = useCallback(
    async (fromX = 0) => {
      const ev = feed[i];
      if (!ev || flyingRef.current) return;
      // Signed out this opens sign-in and already-saved is a no-op; flying the
      // card away in either case would say something untrue.
      if (!signedInRef.current || savedRef.current.has(ev.id)) {
        void animate(x, 0, { duration: 0.2 }).then(() => setLift(null));
        resetGhost();
        setDragActive(false);
        // Dragged (or held, or said "save") onto the board again: say so,
        // rather than silently springing back.
        if (signedInRef.current) {
          setSrMessage(`${ev.title} is already saved.`);
          toast.show({ title: `${ev.title} is already saved`, tone: "info" });
          return;
        }
        void attend(ev);
        return;
      }
      const wrap = cardWrapRef.current;
      const target = dropRef.current;
      if (reduceMotion || !wrap || !target) {
        x.set(0);
        setLift(null);
        setDragActive(false);
        await attend(ev, true);
        return;
      }

      // Dragged far enough to have become a mini card: that is what flies
      // into the board, and the big card stays hidden until the save lands.
      if (ghostT.get() > 0.05) {
        setFlying(true);
        cardOpacity.set(0);
        const drop = target.getBoundingClientRect();
        // The mini card follows the same "Save animation" dials as a card
        // saved with the button: anticipation, the flight curve, and the
        // style (spin / arc / pop), landing in the newest slot.
        const d = saveDial;
        const pop = d.style === "pop";
        await animate(ghostT, 1, { duration: 0.12 });
        if (d.anticipation.duration > 0)
          await animate(
            ghostScale,
            (pop ? Math.max(d.anticipation.scale, 1.18) : d.anticipation.scale) * ghostScale.get(),
            { duration: d.anticipation.duration, ease: pop ? [0.34, 1.56, 0.64, 1] : "easeOut" },
          );
        const curve = toMotionTransition(d.flight.curve) as ValueAnimationTransition<number>;
        const secs =
          d.flight.curve.type === "easing"
            ? d.flight.curve.duration
            : (d.flight.curve as { visualDuration?: number }).visualDuration ?? 0.5;
        const tween = {
          duration: secs,
          ease: d.flight.curve.type === "easing" ? d.flight.curve.ease : [0.4, 0, 0.2, 1],
        } as ValueAnimationTransition<number>;
        // Into the top-left slot, where the newest save goes.
        const toX = drop.left + 4;
        const toY = drop.top + 16;
        const fromY = ghostY.get();
        await Promise.all([
          animate(ghostX, toX, curve),
          d.style === "arc"
            ? animate(
                ghostY,
                [fromY, Math.min(fromY, toY) - d.flight.arcHeight, toY],
                { ...tween, times: [0, 0.4, 1] },
              )
            : animate(ghostY, toY, curve),
          animate(ghostScale, 0.9, curve),
          animate(ghostRotate, d.style === "spin" ? -2 + d.flight.spin : 0, curve),
        ]);
        await animate(ghostT, 0, { duration: 0.15 });
        celebrate();
        x.set(0);
        setLift(null);
        await attend(ev, true);
        resetGhost();
        setDragActive(false);
        setFlying(false);
        return;
      }

      await flyCard(fromX);
      celebrate();
      await attend(ev, true);
      // Let the next event render before the (hidden) card is shown again,
      // or the saved one flashes back for a frame.
      await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
      settleCard();
    },
    [
      feed,
      i,
      reduceMotion,
      attend,
      liftCard,
      x,
      flyX,
      flyY,
      cardScale,
      cardOpacity,
      ghostT,
      ghostX,
      ghostY,
      ghostScale,
      resetGhost,
      toast,
      flyCard,
      celebrate,
      settleCard,
      saveDial,
      ghostRotate,
    ],
  );
  // Stable identity for the voice / head handlers and the Save button.
  const flyToDropRef = useRef(flyToDrop);
  flyToDropRef.current = flyToDrop;
  const saveFromButton = useCallback(() => void flyToDropRef.current(), []);

  // Saving a registered event: the card on screen flies to the board,
  // anything else (the dialog, a list card, another card) saves in place.
  const detailForRef = useRef(detailFor);
  detailForRef.current = detailFor;
  // Sign up opens our form (`SignUpForm`) wherever it is pressed — feed
  // card, list, dialog, page — unless the organization takes sign-ups on
  // its own site (the console's "Where do people sign up?"): then it asks
  // first (`RegisterConfirm`), opens that page and, back on this tab,
  // offers to save it too.
  const [signUpFor, setSignUpFor] = useState<Event | null>(null);
  const openSignUp = useCallback((ev: Event) => {
    // Over or sold out (the buttons say so, but voice / keys could still ask).
    const closed = signUpClosed(ev);
    if (closed) {
      toast.show({
        title: closed === "past" ? `${ev.title} has already happened` : `${ev.title} has no spots left`,
        tone: "info",
      });
      return;
    }
    if (ev.registration_mode === "external" && ev.registration_url) setRegisterFor(ev);
    else setSignUpFor(ev);
  }, [toast]);
  // Who's signed up: the member's sign-ups from the server, plus — signed
  // out — the ones made in this browser (lib/protoGoing's store).
  const { goingIds, markGoing } = useProtoGoing();
  const [mySignUps, setMySignUps] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!me) {
      setMySignUps(new Set());
      return;
    }
    fetchMySignUps()
      .then((ids) => setMySignUps(new Set(ids)))
      .catch(() => {});
  }, [me]);
  const signedUp = useCallback(
    (id: string) => mySignUps.has(id) || (!me && goingIds.has(id)),
    [mySignUps, goingIds, me],
  );
  const cancelSignUpFor = useCallback(
    (ev: Event) => {
      markGoing(ev.id, false);
      setMySignUps((s) => {
        const n = new Set(s);
        n.delete(ev.id);
        return n;
      });
      if (signedInRef.current)
        void cancelSignUp(ev.id).catch(() =>
          toast.show({ title: "Couldn't cancel your sign-up. Please try again.", tone: "alert" }),
        );
    },
    [markGoing, toast],
  );

  // Saving an event that needs registering asks first: "Sign up too?"
  // (SignUpReminder), every time unless the member ticked "Don't remind
  // me again" in this browser.
  const [remindFor, setRemindFor] = useState<Event | null>(null);
  const saveOrRemind = useCallback(
    (ev: Event) => {
      if (ev.requires_signup && !savedRef.current.has(ev.id) && !skipSignUpReminder())
        setRemindFor(ev);
      else void attend(ev);
    },
    [attend],
  );

  // Going, for both kinds: a drop-in marked going (it's saved too), or a
  // sign-up. The second button on the list cards and the event page.
  const goingSet = useMemo(() => {
    const out = new Set<string>(mySignUps);
    for (const id of goingIds) if (saved.has(id)) out.add(id);
    return out;
  }, [mySignUps, goingIds, saved]);
  const setGoing = useCallback(
    (ev: Event, on: boolean) => {
      if (ev.requires_signup) {
        if (on) openSignUp(ev);
        else cancelSignUpFor(ev);
        return;
      }
      if (!on) {
        markGoing(ev.id, false);
        return;
      }
      if (!signedInRef.current) {
        void attend(ev); // asks them to log in first
        return;
      }
      if (!savedRef.current.has(ev.id)) void attend(ev);
      markGoing(ev.id, true);
      toast.show({
        title: `${ev.title} is saved`,
        description: "You're marked as going, and it's in your calendar.",
      });
    },
    [openSignUp, cancelSignUpFor, markGoing, attend, toast],
  );
  const saveRegistered = useCallback(
    (ev: Event) => {
      if (viewModeRef.current === "card" && !detailForRef.current && currentIdRef.current === ev.id) {
        void flyToDropRef.current();
      } else {
        void attend(ev);
      }
    },
    [attend],
  );

  const afterSignUp = useCallback(
    (ev: Event) => {
      setSignUpFor(null);
      markGoing(ev.id, true);
      setMySignUps((s) => new Set(s).add(ev.id));
      // A member's sign-up is saved too, so it's in their list with a
      // reminder (the card on screen flies to the board).
      if (signedInRef.current && !savedRef.current.has(ev.id)) saveRegistered(ev);
      toast.show(
        signedInRef.current
          ? { title: `${ev.title} is saved`, description: "You're signed up, and it's in your calendar." }
          : { title: `You're signed up for ${ev.title}` },
      );
    },
    [markGoing, toast, saveRegistered],
  );

  // ---- browser history: Back returns to the place before ----
  const authOpenRef = useRef(authOpen);
  authOpenRef.current = authOpen;
  // Closing the sign-in sheet, however it closes (×, Back): after an
  // account was made the cookie is already set, so pick the session up
  // rather than leave a new member looking signed out.
  const closeAuth = useCallback(() => {
    setAuthOpen(false);
    setAuthFor(null);
    if (!signedInRef.current) {
      void api<Me>("/users/me")
        .then(() => handleSignedIn(false))
        .catch(() => {});
    }
  }, [handleSignedIn]);
  const findEvent = (id: string) =>
    (detailEventRef.current?.id === id ? detailEventRef.current : null) ??
    events.find((e) => e.id === id) ??
    savedEvents.find((e) => e.id === id) ??
    null;
  const { go, leave } = usePlaceHistory(
    { mode: viewMode, saved: view === "saved", event: detailFor?.id ?? null, signin: authOpen },
    (p) => {
      setViewMode(p.mode);
      setView(p.saved ? "saved" : "events");
      setDetailFor((cur) => (!p.event ? null : cur?.id === p.event ? cur : findEvent(p.event)));
      if (!p.signin && authOpenRef.current) closeAuth();
      // Forward into sign-in: only while signed out.
      if (p.signin && !authOpenRef.current && !signedInRef.current) setAuthOpen(true);
    },
  );
  goRef.current = go;
  leaveRef.current = leave;
  // A reload or a link that names a place opens it: the view at once, the
  // saved page and an event's details once the programs are in.
  useEffect(() => {
    const u = urlPlace.current;
    if (u.mode && u.mode !== viewModeRef.current) setViewMode(u.mode);
  }, []);
  useEffect(() => {
    const u = urlPlace.current;
    if (status !== "ready" || (!u.saved && !u.event)) return;
    urlPlace.current = {};
    if (u.saved) setView("saved");
    const ev = u.event ? findEvent(u.event) : null;
    if (ev) setDetailFor(ev);
  }, [status]); // eslint-disable-line react-hooks/exhaustive-deps

  // Each a history move (lib/placeHistory): Back closes the saved page.
  // Closes an open event (the event page would cover the list otherwise).
  // Opened over an event (which it closes), stepping back would land on
  // that event: remember, so "Back to events" goes to the feed instead.
  const savedOverEvent = useRef(false);
  const openSaved = useCallback(() => {
    savedOverEvent.current = !!detailForRef.current;
    goRef.current({ saved: true, event: null });
  }, []);
  // All Saved Events' "Back to events": always the feed, in the last view
  // (card or list) — stepping back like Back when that's where it came from.
  const closeSaved = useCallback(() => {
    if (savedOverEvent.current) {
      savedOverEvent.current = false;
      goRef.current({ saved: false, event: null });
    } else leaveRef.current("saved", { saved: false });
  }, []);
  const openDetail = useCallback((ev: Event) => {
    detailEventRef.current = ev;
    goRef.current({ event: ev.id });
  }, []);
  const closeDetail = useCallback(() => leaveRef.current("event", { event: null }), []);
  // The event page's "Back to events": always the feed, in the view (card
  // or list) the member was last on — out of All Saved Events too, when the
  // event was opened from there. From the feed it steps back like Back.
  const viewRef = useRef(view);
  viewRef.current = view;
  const backToEvents = useCallback(() => {
    if (viewRef.current === "saved") goRef.current({ event: null, saved: false });
    else leaveRef.current("event", { event: null });
  }, []);

  // ---- preferences (persist to profile) ----
  const setPref = useCallback(async (patch: MePrefs) => {
    if (patch.tts_enabled !== undefined) setTtsEnabled(patch.tts_enabled);
    if (patch.voice_commands_enabled !== undefined)
      setVoiceEnabled(patch.voice_commands_enabled);
    if (patch.eye_tracking_enabled !== undefined)
      setHeadEnabled(patch.eye_tracking_enabled);
    setMe((m) => (m ? { ...m, ...patch } : m));
    try {
      await updateMe(patch);
    } catch {
      /* keep the optimistic state even if the write fails */
    }
  }, []);

  const toggleTts = useCallback(
    (v: boolean) => void setPref({ tts_enabled: v }),
    [setPref],
  );
  const toggleVoice = useCallback(
    (v: boolean) => void setPref({ voice_commands_enabled: v }),
    [setPref],
  );
  const toggleHead = useCallback(
    (v: boolean) => void setPref({ eye_tracking_enabled: v }),
    [setPref],
  );

  // Re-scoring reorders the feed under the cursor, so `i` goes to the top:
  // they just said what they want to see first, so show them that.
  const toggleInterest = useCallback(
    (slug: string) => {
      const chosen = meRef.current?.interest_categories ?? [];
      const adding = !chosen.includes(slug);
      void setPref({
        interest_categories: adding
          ? [...chosen, slug]
          : chosen.filter((c) => c !== slug),
      });
      setI(0);
      setSrMessage(
        `${adding ? "Added" : "Removed"} ${topicLabel(slug)}. Showing your best matches from the start.`,
      );
    },
    [setPref, topicLabel],
  );
  const toggleAccessPref = useCallback(
    (slug: string, label: string) => {
      const chosen = meRef.current?.accessibility_prefs ?? [];
      const adding = !chosen.includes(slug);
      void setPref({
        accessibility_prefs: adding
          ? [...chosen, slug]
          : chosen.filter((c) => c !== slug),
      });
      setI(0);
      setSrMessage(
        adding
          ? `Added ${label}. Showing programs that offer it first.`
          : `Removed ${label}. Showing your best matches from the start.`,
      );
    },
    [setPref],
  );

  const toggleChip = useCallback((chip: string) => {
    setChips((prev) => {
      const nextChips = new Set(prev);
      if (nextChips.has(chip)) nextChips.delete(chip);
      else nextChips.add(chip);
      return nextChips;
    });
    setI(0);
  }, []);

  const clearChips = useCallback(() => {
    setChips(new Set());
    setI(0);
  }, []);


  // The view sticks: on the profile, or in this browser without one.
  const changeView = useCallback(
    (mode: ViewMode) => {
      if (mode !== viewModeRef.current) goRef.current({ mode });
      if (signedInRef.current) void setPref({ preferred_view: mode });
      else writeLocal(VIEW_KEY, mode);
    },
    [setPref],
  );

  // "Not for me" takes a pick out of the section, and only the section. The
  // list is the member's, so the whole of it goes up each time.
  const dismissRecommendation = useCallback(
    (ev: Event) => {
      const key = programKey(ev);
      const before = meRef.current?.dismissed_program_ids ?? [];
      if (before.includes(key)) return;
      void setPref({ dismissed_program_ids: [...before, key] });
      setSrMessage(`${ev.title} removed from For you.`);
      toast.show({
        title: `${ev.title} removed from For you`,
        tone: "info",
        action: {
          label: "Undo",
          onClick: () =>
            void setPref({
              dismissed_program_ids: (
                meRef.current?.dismissed_program_ids ?? []
              ).filter((id) => id !== key),
            }),
        },
      });
    },
    [setPref, toast],
  );

  const doLogout = useCallback(async () => {
    try {
      await logout();
    } catch {
      /* clear the session client-side regardless */
    }
    setMe(null);
    setSavedEvents([]);
    setCareFor(null);
    // "N going" is public, so the counts stay as they are.
    setDetailFor(null);
    setView("events");
    setSrMessage("Signed out.");
  }, []);

  // The four actions voice and head tracking share. In the list there is no
  // focused card, so only opening the saved list still makes sense there.
  const cardActionsLive = view === "events" && viewMode === "card" && !tourOpen;
  const actionHandlers = useMemo(
    () => ({
      onNext: () => {
        if (cardActionsLive) next();
      },
      onBack: () =>
        view === "saved" ? closeSaved() : cardActionsLive && prev(),
      onAdd: () => {
        if (cardActionsLive) void flyToDropRef.current();
      },
      onSettings: () => (view === "saved" ? closeSaved() : openSaved()),
    }),
    [view, cardActionsLive, next, prev, closeSaved, openSaved],
  );

  // Voice and head control drive the one card ("next", "save", the head's
  // edges), so they pause in list view; the member's setting is kept and they
  // pick up again on the cards. Read aloud already speaks only the card.
  const cardMode = viewMode === "card";
  const { supported: voiceSupported, listening, lastHeard } = useSpeechCommands(
    voiceEnabled && cardMode,
    actionHandlers,
    // Mute the mic while the TTS bot is reading, so it doesn't hear itself.
    speaking,
  );

  const {
    supported: headSupported,
    calibrating,
    cursor,
    faceReady,
    error: headError,
    readProxy,
    recordCalibrationPoint,
    finishCalibration,
    setPreview,
  } = useHeadTracking(
    headEnabled && cardMode,
    actionHandlers,
    // Freeze dwell while a panel is open so looking around doesn't fire actions.
    view === "saved" || a11yOpen || tourOpen,
  );

  // Couldn't start (camera refused, unsupported browser): switch it back off
  // and say why once. Left on, it failed again on every visit and its banner
  // sat over the rail's buttons.
  useEffect(() => {
    if (!headEnabled || !headError) return;
    void setPref({ eye_tracking_enabled: false });
    toast.show({ title: headError, tone: "alert" });
  }, [headEnabled, headError, setPref, toast]);

  // ---- first-run tour ----
  // Once the feed is up and nothing else is asking for attention, and only
  // the first time: a signed-in member's profile says whether they have seen
  // it, and so does this browser. It counts as seen the moment it opens —
  // not when Start or Skip is pressed — so closing the tab or clicking away
  // mid-tour doesn't bring it back on the next visit. "Show me around" in
  // Accessibility Tools replays it.
  const markToured = useCallback(() => {
    writeLocal(TOURED_KEY, "1");
    const current = meRef.current;
    if (current && current.onboarded_at === null) {
      setMe((m) => (m ? { ...m, onboarded_at: new Date().toISOString() } : m));
      updateMe({ onboarded: true }).catch(() => {});
    }
  }, []);

  const tourCheckedRef = useRef(false);
  useEffect(() => {
    if (tourCheckedRef.current || status !== "ready") return;
    if (authOpen || calibrating) return;
    tourCheckedRef.current = true;
    // Either says so: a visitor who took the tour and then signed up isn't
    // shown it again because their new profile hasn't caught up.
    const seen =
      readLocal(TOURED_KEY) === "1" || (me !== null && me.onboarded_at !== null);
    if (seen) {
      if (me && me.onboarded_at === null) markToured();
      return;
    }
    setTourOpen(true);
    markToured();
  }, [status, authOpen, calibrating, me, markToured]);

  const closeTour = useCallback(() => {
    setTourOpen(false);
    cancelSpeech();
  }, [cancelSpeech]);

  const showTour = useCallback(() => {
    setA11yOpen(false);
    if (!authOpen && !calibrating) setTourOpen(true);
  }, [authOpen, calibrating]);

  // Say which program is in focus: the card is a div, not a live region.
  useEffect(() => {
    if (!current || view !== "events" || viewMode !== "card") return;
    const when = whenLine(current);
    setSrMessage(
      `${current.title}. ${when.day}${when.time ? `, ${when.time}` : ""}. ${
        current.location ?? ""
      }. ${i + 1} of ${feed.length}.`,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id, view, viewMode]);


  // ---- text-to-speech: read the current event when it changes ----
  useEffect(() => {
    if (ttsEnabled && current && view === "events" && viewMode === "card") {
      speak(eventToSpeech(current));
    } else {
      cancelSpeech();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i, current?.id, ttsEnabled, view, viewMode]);

  // ---- keyboard: ↑ previous, ↓ next, ← held saves ----
  const hold = useHold();
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (view === "saved") {
        // Not while a share sheet or print preview sits on top of the
        // panel — Escape is theirs first.
        if (
          e.key === "Escape" &&
          isTopmostDialog(
            document.querySelector('[role="dialog"][aria-label="All saved events"]'),
          )
        ) {
          closeSaved();
        }
        return;
      }
      // Don't steal arrows from whatever the person is actually using: a
      // field, a menu, the view toggle or the filter chips own their own keys.
      const target = e.target instanceof HTMLElement ? e.target : null;
      if (
        target &&
        (["INPUT", "SELECT", "TEXTAREA"].includes(target.tagName) ||
          target.isContentEditable ||
          target.closest(
            '[role="menu"], [role="dialog"], [role="radiogroup"], [role="group"]',
          ))
      ) {
        return;
      }
      if (viewMode !== "card") return;
      if (authOpen || detailFor || a11yOpen || flying || tourOpen) return;
      switch (e.key) {
        case "ArrowDown":
          e.preventDefault();
          if (!e.repeat) next();
          break;
        case "ArrowUp":
          e.preventDefault();
          if (!e.repeat) prev();
          break;
        case "ArrowLeft":
          e.preventDefault();
          if (e.repeat || hold.holding()) return;
          setDragActive(true);
          liftCard();
          hold.start(
            HOLD_MS,
            (p) => {
              if (!reduceMotion) x.set(-p * HOLD_TRAVEL);
            },
            () => void flyToDrop(reduceMotion ? 0 : -HOLD_TRAVEL),
          );
          break;
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.key !== "ArrowLeft" || !hold.holding()) return;
      // Let go early: nothing saved, the card settles back.
      hold.cancel();
      setDragActive(false);
      void animate(x, 0, { duration: 0.2 }).then(() => {
        if (!hold.holding()) setLift(null);
      });
    };
    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    return () => {
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
    };
  }, [
    view,
    viewMode,
    authOpen,
    detailFor,
    a11yOpen,
    flying,
    tourOpen,
    next,
    prev,
    closeSaved,
    hold,
    reduceMotion,
    x,
    flyToDrop,
    liftCard,
  ]);

  // Only re-render for the tint when the answer changes, not every drag frame.
  const dragActiveRef = useRef(false);
  const setDragTint = (on: boolean) => {
    if (dragActiveRef.current === on) return;
    dragActiveRef.current = on;
    setDragActive(on);
  };

  if (status === "loading") return <FeedLoading />;

  const name = me ? shortName(me) : null;
  // "Sam R." when a caregiver is saving for someone; every list surface
  // says so, and the .ics is theirs too.
  const listOwner = careFor ? shortName(careFor) : null;
  const calendarUrl = careFor ? careCalendarUrl(careFor.id) : savedCalendarUrl;
  const careChoice =
    me && me.care.length > 0
      ? { members: me.care, selected: careFor, onSelect: selectCare }
      : null;
  const heading =
    viewMode === "card"
      ? feed.length
        ? `Event ${i + 1} of ${feed.length}`
        : "No events"
      : `${feed.length} Unique ${feed.length === 1 ? "Event" : "Events"}`;

  // "Saving for" lives in the saved panel, under its heading, wherever the
  // panel is beside the feed — and folds away with it when the panel is
  // collapsed to the rail. On a phone (no panel) it sits beside the
  // account instead; the All Saved Events page has none.
  const careInPanel = !phone && view !== "saved";
  const careInHeader = phone && view !== "saved";

  // Accessibility Tools, on the right of the bar over the event column.
  const a11yMenu = (
    <AccessibilityMenu
        open={a11yOpen}
        onOpenChange={setA11yOpen}
        ttsEnabled={ttsEnabled}
        voiceEnabled={voiceEnabled}
        ttsSupported={ttsSupported}
        voiceSupported={voiceSupported}
        onToggleTts={toggleTts}
        onToggleVoice={toggleVoice}
        headEnabled={headEnabled}
        headSupported={headSupported}
        onToggleHead={toggleHead}
        listening={voiceEnabled && listening}
        lastHeard={lastHeard}
        interests={me?.interest_categories ?? []}
        onToggleInterest={toggleInterest}
        accessPrefs={me?.accessibility_prefs ?? []}
        onToggleAccessPref={toggleAccessPref}
        signedIn={signedIn}
        listView={viewMode === "list"}
        onShowTour={showTour}
        onSignIn={() => {
          // The sign-in overlay covers this menu; leaving it open left a
          // hidden dialog still listening for Escape.
          setA11yOpen(false);
          toSignIn();
        }}
    />
  );

  return (
    <motion.main
      initial={reduceMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.4 }}
      className="relative flex h-dvh w-full select-none flex-col overflow-hidden bg-surface text-fg"
    >
      {/* head tracking: cursor + one-time calibration overlay */}
      {headEnabled && headSupported && <HeadCursor cursor={cursor} />}
      {headEnabled && headSupported && calibrating && (
        <CalibrationOverlay
          onPoint={recordCalibrationPoint}
          onDone={() => {
            finishCalibration();
            // Dwell is paused while the menu is open; close it so tracking
            // works the moment it goes live.
            setA11yOpen(false);
          }}
          onCancel={() => void setPref({ eye_tracking_enabled: false })}
          faceReady={faceReady}
          readProxy={readProxy}
          setPreview={setPreview}
        />
      )}
      {headEnabled && headSupported && !calibrating && (
        <div className="pointer-events-none absolute bottom-4 left-4 z-40 inline-flex items-center gap-2 rounded-full bg-fg/85 px-3 py-1.5 text-sm font-medium text-surface">
          <span
            className={`size-2 rounded-full ${cursor.visible ? "bg-tag-free-bg" : "bg-white/40"}`}
          />
          Head tracking on
        </div>
      )}
      {/* screen-reader announcement */}
      <p className="sr-only" role="status" aria-live="polite">
        {srMessage}
      </p>

      {voiceEnabled && listening && (
        <div
          className="pointer-events-none absolute left-1/2 top-24 z-20 -translate-x-1/2 rounded-full bg-fg/85 px-4 py-1.5 text-sm font-medium text-surface"
          role="status"
        >
          Listening…
        </div>
      )}


      {/* The bar across the whole width, over the saved panel and the
          events: who you are on the left (in line with the panel's "Saved
          Events" heading), Accessibility Tools on the right. */}
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-line-card bg-surface px-4 py-3 max-sm:py-2.5 sm:gap-4 sm:px-6 lg:pr-9 short:!px-6">
        <div className="-ml-2 min-w-0">
          <FeedAccount
            name={name}
            avatar={me ? { url: me.avatar_url, emblem: me.avatar_emblem } : null}
            role={me ? (me.is_caregiver ? "Caregiver" : "Community member") : null}
            care={careInHeader ? careChoice : null}
            onSignIn={() => toSignIn()}
            onSignOut={() => void doLogout()}
          />
        </div>
        {/* Card View / List View at the far right (Accessibility Tools sits on
            the "Discover Events" row). */}
        <div className="flex items-center gap-2 sm:gap-4">
          {/* The saved page is one list, and an event page one event; there
              is no card / list to pick on either. */}
          {view !== "saved" && !(EVENT_AS_PAGE && detailFor) && (
          <div data-tour="view">
            <SegmentedToggle
              label="View"
              segments={
                phone ? VIEWS.map((v) => ({ ...v, iconOnly: true })) : VIEWS
              }
              value={viewMode}
              onChange={changeView}
              // On a phone: the same outlined segments as on a desktop (the
              // selected one cyan), icons only, 32px tall in all. Each
              // segment's touch area still reaches 46px: a pseudo-element
              // extends it 8px above and below.
              // A phone's bar is a little roomier now (taller bar, 40px buttons,
              // 24px icons), still icons only.
              className="max-sm:[&_svg]:!size-6 max-sm:[&>button]:!min-h-10 max-sm:[&>button]:!py-0"
              soft
            />
          </div>
          )}
        </div>
      </header>

      {/* The saved column sits beside the feed from `sm`; on a phone it is a
          bar under it, so it comes after the feed in the DOM as well. */}
      <div className="relative flex min-h-0 flex-1 max-sm:flex-col">
        {/* The saved column stays while All Saved Events is open (it used
            to step aside, which read as the side menu vanishing); the
            phone's bar still does. */}
        {!phone && (
          <SavedSidebar
            ref={dropRef}
            layout={sidebarOpen ? "panel" : "rail"}
            careSwitcher={
              careInPanel && careChoice && careChoice.members.length > 0 ? (
                <CareSwitcher {...careChoice} fill />
              ) : null
            }
            onToggle={() => setSidebarChoice(!sidebarOpen)}
            events={savedList}
            signedIn={signedIn}
            owner={listOwner}
            calendarUrl={calendarUrl}
            googleCalendar={me?.google_calendar}
            onOpenSaved={openSaved}
            onOpenEvent={openDetail}
            onUnsaveEvent={(ev) => void unsave(ev)}
            onSignIn={() => toSignIn()}
          />
        )}

        {/* The event column, plain white. */}
        <section className="relative flex min-h-0 min-w-0 flex-1 flex-col bg-surface">
          <div className="relative flex min-h-0 flex-1 flex-col">
          {/* The saved list opens over the main column, which has the whole
              width while it is up. */}
          <SavedEvents
            me={me}
            open={view === "saved"}
            events={savedEvents}
            owner={listOwner}
            ownerId={careFor?.id ?? null}
            care={careChoice}
            onClose={closeSaved}
            onSignIn={() => {
              setView("events");
              toSignIn();
            }}
            onOpen={openDetail}
            onUnsave={(ev) => void unsave(ev)}
            needsSignUp={(ev) => ev.requires_signup && !goingSet.has(ev.id) && !signUpClosed(ev)}
            onSignUp={openSignUp}
            isSignedUp={(ev) => ev.requires_signup && goingSet.has(ev.id)}
            onCancelSignUp={cancelSignUpFor}
          />

          {/* Experiment: the event as a page over this column. */}
          {detailFor && EVENT_AS_PAGE && (
            <EventDetailModal
              asPage
              going={goingSet.has(detailFor.id)}
              onSignUp={(ev) => setGoing(ev, true)}
              onCancelGoing={(ev) => setGoing(ev, false)}
              // The live copy, so joining the waitlist shows at once.
              event={events.find((e) => e.id === detailFor.id) ?? detailFor}
              saved={saved.has(detailFor.id)}
              onClose={backToEvents}
              onSave={saveOrRemind}
              onUnsave={(ev) => void unsave(ev)}
              onRegister={openSignUp}
              onJoinWaitlist={(ev) => void attend(ev)}
              onLeaveWaitlist={(ev) => void leaveWaitlist(ev)}
              onRequestAccess={requestAccessFor}
              onSignIn={() => toSignIn()}
            />
          )}

          <div
            // Card view gets the 48px cursor (globals.css `.big-cursor`).
            className={`flex min-h-0 flex-1 flex-col gap-8 overflow-y-auto overflow-x-hidden [scrollbar-gutter:stable] max-sm:[scrollbar-gutter:auto] p-4 max-sm:pb-24 max-sm:pt-2.5 sm:gap-10 sm:p-6 lg:gap-12 lg:px-16 lg:py-9 xl:px-24 short:!gap-10 short:!py-6 [&>*]:mx-auto [&>*]:w-full [&>*]:max-w-[1200px] ${
              // On a phone both views start 10px under the top bar (the
              // title 64px down), and the card view's filters sit 20px above
              // the card.
              viewMode === "card" ? "big-cursor max-sm:!gap-5" : ""
            }`}
            style={{ pointerEvents: view === "saved" ? "none" : "auto" }}
          >
            {/* The frame's filter header: heading and view toggle over the
                filters, 16px apart; the feed sits 48px below it. */}
            {/* In card view laid out like the card's row — the block as wide
                as the card (880px at most) and an empty stand-in for the
                ↑ / ↓ column beside it — so Accessibility Tools and the filter
                chips end exactly where the card does. */}
            {/* Card and list view alike: the same box as the card + arrows,
                the heading block as wide as the card. */}
            <div
              className={`mx-auto flex w-full gap-6 lg:gap-9 ${
                // Both views: the card + arrows box, so the side margins
                // match; list view spends the arrows' room on the list.
                "!max-w-[1000px] lg:!max-w-[1012px]"
              }`}
            >
            <div
              // (On a phone 20px between "Event x of y" and the filters.)
              className={`flex w-full min-w-0 flex-1 flex-col gap-5 sm:gap-6 ${
                viewMode === "card" ? "max-w-[880px]" : ""
              }`}
            >
              {space && (
                <p className="flex items-center gap-3 text-lg font-medium text-fg">
                  {space.logo_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={space.logo_url}
                      alt=""
                      className="size-10 rounded-full border border-line object-contain"
                    />
                  )}
                  Programs from {space.name}
                </p>
              )}
              {/* One row on a phone too, the switch as icons: stacked, the
                  heading, switch and filter label pushed the card's Save
                  below the fold, behind the saved bar. */}
              <div className="flex flex-row flex-wrap items-start justify-between gap-3 sm:gap-4">
                {/* "Discover Events", with the count under it. In the card view
                    a screen reader skips the "Event n of m" line — the live
                    region already reads it per card, and a line that changes
                    on every arrow is noise. */}
                <div className="flex min-w-0 max-w-full flex-col gap-1 max-sm:gap-0">
                  {/* The heading says whose events are showing — all of them
                      by default — and is the menu to pick one non-profit.
                      An organization's own page is that organization's. */}
                  {space || orgs.length === 0 ? (
                    <h1 className={FEED_HEADING}>Discover Events</h1>
                  ) : (
                    <OrgPicker
                      orgs={orgs}
                      selected={org}
                      onSelect={(o) => {
                        setOrg(o);
                        setI(0);
                      }}
                      headingClassName={FEED_HEADING}
                    />
                  )}
                  <p
                    className="text-xl text-fg-muted max-sm:leading-snug"
                    aria-hidden={viewMode === "card" ? true : undefined}
                  >
                    {heading}
                  </p>
                </div>
                {/* Accessibility Tools, on the heading's row at the right. */}
                {viewMode === "card" && a11yMenu}
              </div>

              {viewMode === "card" && (
              <FeedFilters
                events={chipEvents}
                chips={chips}
                onToggleChip={toggleChip}
                onClearChips={clearChips}
                interests={taste.interests}
                saved={savedEvents}
              />
              )}
            </div>
            {viewMode === "card" && (
              <div aria-hidden="true" className="hidden w-24 shrink-0 sm:block" />
            )}
            </div>

            {status === "error" ? (
              <div className="flex flex-col items-center gap-5 py-16 text-center">
                <p className="text-2xl text-fg-muted">
                  Couldn&apos;t load programs.
                </p>
                <Button
                  variant="primary"
                  size="lg"
                  onClick={() => {
                    setStatus("loading");
                    setReload((n) => n + 1);
                  }}
                >
                  Try again
                </Button>
              </div>
            ) : status === "empty" ? (
              <p className="py-16 text-center text-2xl text-fg-muted">
                {space
                  ? `${space.name} hasn't posted any programs yet. Check back soon.`
                  : "No programs yet. Check back soon."}
              </p>
            ) : viewMode === "list" ? (
              // List view: search and a card per event (the console's card,
              // with a member's actions), under the same chips as card view.
              // The card view's whole box (card + arrows), so both views
              // have the same margins.
              <div className="mx-auto w-full !max-w-[1000px] lg:!max-w-[1012px]">
                <div className="w-full min-w-0">
              <CaregiverFeed
                events={listFeed}
                saved={saved}
                onOpen={openDetail}
                onSave={saveOrRemind}
                onUnsave={(ev) => void unsave(ev)}
                onRegister={openSignUp}
                group={byWhen}
                removeIcon
                printIcon
                saveIcon
              />
                </div>
              </div>
            ) : !current ? (
              <p className="py-16 text-center text-2xl text-fg-muted">
                No events match these filters.
              </p>
            ) : (
              /* card view: one card on a stacked deck, ↑ / ↓ beside it —
                 from the left, in line with the heading and filters */
              <div
                ref={deckRef}
                // The card + arrows group (880 + gap + 96px), centred on the
                // page; the heading block above is the same box.
                className="mx-auto flex w-full !max-w-[1000px] flex-col items-center gap-3 sm:flex-row sm:items-start sm:justify-start sm:gap-6 lg:!max-w-[1012px] lg:gap-9"
              >
                <div
                  className="relative w-full min-w-0 max-w-[880px]"
                  style={lift ? { height: lift.height } : undefined}
                >
                  {/* The deck: a pile of full-size event cards under the top
                      one, each nudged down (and a touch sideways) and tilted a
                      little either way, like a real stack. The deck cycles —
                      a turned card goes back into it — so it stays full.
                      DialKit "Card transition" → stack. Purely decorative. */}
                  {Array.from(
                    // Two layers show on a phone: four hung 28px below the
                    // card, over the arrows under it.
                    { length: Math.min(Math.max(feed.length - 1, 0), phone ? 2 : cardDial.stack.layers) },
                    (_, k) => {
                      const n = k + 1;
                      const tilt = (n % 2 ? 1 : -1) * cardDial.stack.tilt * (0.6 + 0.4 * (n / cardDial.stack.layers));
                      return (
                        <motion.div
                          key={`deck${n}`}
                          aria-hidden
                          initial={false}
                          animate={{
                            x: n * cardDial.stack.offsetX,
                            y: n * cardDial.stack.offsetY,
                            rotate: tilt,
                          }}
                          transition={{
                            duration: 0.3,
                            ease: "easeOut",
                          }}
                          // Under the top card (its wrapper is z-10), deeper ones lower.
                          style={{ zIndex: 9 - n }}
                          // The deck's top layer is the next event itself, so
                          // a card picked up (or turning) shows what's under
                          // it. Look only: inert, nothing in it can be pressed.
                          className={`absolute inset-0 overflow-hidden rounded-card bg-surface shadow-[0_1px_3px_rgba(0,0,0,0.06)] ${
                            n === 1 && upNext ? "" : "border border-line-card"
                          }`}
                          ref={(el: HTMLDivElement | null) => {
                            // React 18 drops an `inert` prop; set it here so
                            // the copy's buttons can't take keyboard focus.
                            if (el) el.toggleAttribute("inert", n === 1 && !!upNext);
                          }}
                        >
                          {n === 1 && upNext && (
                            <div className="pointer-events-none">
                              <FeedCard
                                preview
                                moreLast
                                event={upNext}
                                saved={saved.has(upNext.id)}
                                recommended={recommendedKeys.has(programKey(upNext))}
                                onMoreInfo={() => {}}
                                onSave={() => {}}
                                onUnsave={() => {}}
                                onSignIn={() => {}}
                              />
                            </div>
                          )}
                        </motion.div>
                      );
                    },
                  )}
                  <motion.div
                    ref={cardWrapRef}
                    style={{
                      x: flyX,
                      y: flyY,
                      scale: cardScale,
                      opacity: cardOpacity,
                      rotate: flyRotate,
                      ...(lift && {
                        position: "fixed",
                        left: lift.left,
                        top: lift.top,
                        width: lift.width,
                        zIndex: 50,
                      }),
                    }}
                    className="relative z-10"
                  >
                    {/* Enter-only slide from the travel direction, keyed by id
                        so it never fights the drag transforms. Opaque the
                        whole way: there is no exit, so the card before is
                        gone the frame this one mounts, and fading in from
                        0 showed the deck through an empty slot — the flash. */}
                    <AnimatePresence key={`turns${deckEpoch}`} initial={false} custom={turnDir} mode="popLayout">
                    <motion.div
                      key={current.id}
                      custom={turnDir}
                      variants={turnVariants}
                      initial={reduceMotion ? false : "enter"}
                      animate="center"
                      exit={reduceMotion ? undefined : "exit"}
                      className="rounded-card"
                      style={{
                        transformPerspective: cardDial.flip.perspective,
                        transformOrigin:
                          cardDial.style === "flip"
                            ? cardDial.flip.origin === "left"
                              ? "left center"
                              : cardDial.flip.origin === "top"
                                ? "center top"
                                : "center"
                            : "center",
                        position: "relative",
                      }}
                    >
                      <motion.div
                        // On a phone the card drags left only — a finger
                        // moving up or down is scrolling the page, and the
                        // ↑ / ↓ buttons under the card do the paging.
                        // A phone swipes both ways too: up / down turn the
                        // card (there are no arrows there), left saves it.
                        drag={flying ? false : true}
                        dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
                        dragElastic={0.65}
                        style={{
                          x,
                          y,
                          rotate: reduceMotion ? 0 : rotate,
                          touchAction: "none",
                        }}
                        whileDrag={reduceMotion ? undefined : { scale: 1.02 }}
                        // No tap-to-open: a swipe that barely moves counted as a
                        // tap and opened the details mid-swipe. "More info" is
                        // the one way into an event's details.
                        onDragStart={() => {
                          liftCard();
                          if (!phone && !reduceMotion) setGhosting(true);
                        }}
                        // Settled back without a save; a flight drops it itself.
                        onDragTransitionEnd={() => {
                          if (!flyingRef.current) setLift(null);
                        }}
                        onDrag={(_, info) => {
                          // Leftward travel is a save in progress; anything
                          // else leaves the zone alone.
                          const dx = info.offset.x;
                          const leftward =
                            dx < -24 && Math.abs(dx) > Math.abs(info.offset.y);
                          setDragTint(leftward);
                          if (!ghosting) return;
                          // Nearer the saved board, more mini card: none
                          // until it heads left, all of it at the board's edge.
                          const zone = dropRef.current?.getBoundingClientRect();
                          const t =
                            zone && leftward
                              ? Math.min(1, Math.max(0, 1 - (info.point.x - zone.right) / MORPH_DISTANCE))
                              : 0;
                          ghostX.set(info.point.x - BOARD_CARD_W / 2);
                          ghostY.set(info.point.y - 60);
                          ghostT.set(t);
                          cardOpacity.set(1 - t);
                        }}
                        onDragEnd={(_, info) => {
                          setDragTint(false);
                          if (ghosting) dragHint.seen();
                          const { x: dx, y: dy } = info.offset;
                          if (Math.abs(dx) > Math.abs(dy)) {
                            // Let go over the zone counts too. The zone is the
                            // whole left column beside the feed, or the bar
                            // under it on a phone — so both edges are checked.
                            const zone = dropRef.current?.getBoundingClientRect();
                            const over = zone
                              ? info.point.x <= zone.right &&
                                info.point.y >= zone.top &&
                                info.point.y <= zone.bottom
                              : false;
                            if (dx < -DROP_THRESHOLD || over) {
                              void flyToDrop(x.get());
                              return;
                            }
                          }
                          // Not saved: the big card comes back.
                          if (ghosting) {
                            void animate(ghostT, 0, { duration: 0.15 });
                            void animate(cardOpacity, 1, { duration: 0.15 }).then(resetGhost);
                          }
                          if (Math.abs(dx) > Math.abs(dy)) return;
                          // Vertical travel pages exactly like the arrows: a swipe
                          // down is ↓ (the next card, with ↓'s animation), a
                          // swipe up is ↑ (the one before). A phone counts a
                          // shorter swipe.
                          const far = phone ? PHONE_SWIPE : SWIPE_THRESHOLD;
                          if (dy > far) next();
                          else if (dy < -far) prev();
                        }}
                        // An open hand over the card, a closed one while it's
                        // held (globals.css `.card-grab`).
                        className={`${flying ? "" : "card-grab"} ${lift ? "is-grabbing" : ""} ${
                          dragActive ? "shadow-lift" : ""
                        } rounded-card`}
                      >
                        <FeedCard
                          moreLast
                          event={current}
                          saved={saved.has(current.id)}
                          recommended={recommendedKeys.has(programKey(current))}
                          onMoreInfo={openDetail}
                          onSave={saveFromButton}
                          onUnsave={() => void unsave(current)}
                          onSignIn={() => toSignIn()}
                          onRegister={() => openSignUp(current)}
                          onJoinWaitlist={() => void attend(current)}
                          onLeaveWaitlist={() => void leaveWaitlist(current)}
                        />
                      </motion.div>
                      {ghosting &&
                        createPortal(
                          <>
                          <motion.div
                            aria-hidden="true"
                            style={{
                              position: "fixed",
                              left: 0,
                              top: 0,
                              x: ghostX,
                              y: ghostY,
                              opacity: ghostT,
                              scale: ghostScale,
                              rotate: ghostRotate,
                              width: BOARD_CARD_W,
                              zIndex: 60,
                            }}
                            className={`pointer-events-none ${MINI_CARD}`}
                          >
                            <MiniCardFace event={current} />
                          </motion.div>
                          {/* The first drag's tip, at full strength from the
                              start (the mini card itself fades in). */}
                          {dragHint.show && (
                            <motion.div
                              aria-hidden="false"
                              style={{
                                position: "fixed",
                                left: 0,
                                top: 0,
                                x: ghostX,
                                y: ghostY,
                                width: BOARD_CARD_W,
                                zIndex: 61,
                              }}
                              className="pointer-events-none"
                            >
                              <DragHint />
                            </motion.div>
                          )}
                          </>,
                          document.body,
                        )}
                    </motion.div>
                    </AnimatePresence>
                  </motion.div>
                </div>

                {/* The top padding lines the arrows up with the card; the tour
                    target sits inside it so its highlight hugs the buttons. */}
                {/* On a phone the arrows are in the pinned bottom bar
                    (SavedFab), not beside the card. */}
                {!phone && (
                <div className="flex shrink-0 sm:pt-[102px] short:!pt-16">
                  <div className="flex gap-6 sm:flex-col" data-tour="arrows">
                    <button
                      type="button"
                      aria-label="Previous event"
                      onClick={prev}
                      disabled={flying}
                      className="grid size-24 place-items-center rounded-xl border border-line bg-surface-subtle text-fg transition-colors hover:bg-primary-soft disabled:opacity-50"
                    >
                      <ArrowUp aria-hidden="true" className="size-12" />
                    </button>
                    <button
                      type="button"
                      aria-label="Next event"
                      onClick={next}
                      disabled={flying}
                      className="grid size-24 place-items-center rounded-xl border border-line bg-surface-subtle text-fg transition-colors hover:bg-primary-soft disabled:opacity-50"
                    >
                      <ArrowDown aria-hidden="true" className="size-12" />
                    </button>
                  </div>
                </div>
                )}
              </div>
            )}
          </div>
          </div>
        </section>

        {/* On a phone the saved bar is a pinned bottom bar: the bookmark
            button (count on its corner, and the fly-to-save target) and, in
            card view, the ↑ / ↓ arrows. */}
        {/* (Not over the event page, whose buttons are pinned there.) */}
        {phone && view !== "saved" && !(EVENT_AS_PAGE && detailFor) && (
          <SavedFab
            ref={dropRef}
            count={savedList.length}
            onOpen={openSaved}
            arrows={
              viewMode === "card" &&
              !!current &&
              status !== "error" &&
              status !== "empty"
                ? { onPrev: prev, onNext: next, disabled: flying }
                : undefined
            }
          />
        )}
      </div>

      {detailFor && !EVENT_AS_PAGE && (
        <EventDetailModal
          // The live copy, so joining the waitlist shows at once.
          event={events.find((e) => e.id === detailFor.id) ?? detailFor}
          saved={saved.has(detailFor.id)}
          onClose={closeDetail}
          onSave={saveOrRemind}
          onUnsave={(ev) => void unsave(ev)}
          onRegister={openSignUp}
          onJoinWaitlist={(ev) => void attend(ev)}
          onLeaveWaitlist={(ev) => void leaveWaitlist(ev)}
          onRequestAccess={requestAccessFor}
          onSignIn={() => toSignIn()}
        />
      )}

      {remindFor && (
        <SignUpReminder
          event={remindFor}
          onClose={() => setRemindFor(null)}
          onSignUp={() => {
            const ev = remindFor;
            setRemindFor(null);
            openSignUp(ev);
          }}
          onSave={() => {
            const ev = remindFor;
            setRemindFor(null);
            void attend(ev);
          }}
        />
      )}
      {signUpFor && (
        <SignUpForm
          event={signUpFor}
          me={me}
          onClose={() => setSignUpFor(null)}
          onDone={() => afterSignUp(signUpFor)}
        />
      )}

      {registerFor && (
        <RegisterConfirm
          event={registerFor}
          onClose={() => setRegisterFor(null)}
          onConfirm={() => {
            const ev = registerFor;
            setRegisterFor(null);
            // The organizer's own page, when registering happens there: off
            // they go, and when they come back to this tab they're asked
            // whether to save it too (SaveAfterRegister) — not saved for them.
            if (ev.registration_mode === "external" && ev.registration_url) {
              openRegistration(ev);
              armReturn(ev);
              return;
            }
            saveRegistered(ev);
          }}
        />
      )}

      {returnedFrom && EVENT_AS_PAGE && !(saved.has(returnedFrom.id) && goingIds.has(returnedFrom.id)) && (
        <SaveAfterRegister
          signUp
          event={returnedFrom}
          onClose={clearReturn}
          onSave={() => {
            const ev = returnedFrom;
            clearReturn();
            if (!savedRef.current.has(ev.id)) void attend(ev);
            markGoing(ev.id, true);
          }}
        />
      )}
      {returnedFrom && !EVENT_AS_PAGE && !saved.has(returnedFrom.id) && (
        <SaveAfterRegister
          event={returnedFrom}
          onClose={clearReturn}
          onSave={() => {
            const ev = returnedFrom;
            clearReturn();
            saveRegistered(ev);
          }}
        />
      )}

      {/* Never over sign-in or calibration: the opener waits for both, and
          this keeps it out of the way should either come up meanwhile. */}
      {tourOpen && !authOpen && !calibrating && (
        <Tour
          phone={phone}
          speak={ttsEnabled && ttsSupported ? speak : undefined}
          onClose={closeTour}
        />
      )}

      {/* Last, so it stacks above the listing it was opened from — saving
          there while signed out asks for sign-in on top of it, and Escape
          reaches the sign-in first. */}
      {authOpen && (
        <LoginOverlay
          onClose={() => leaveRef.current("signin", { signin: false })}
          onSignedIn={() => void handleSignedIn()}
          onGuestSignIn={() => toSignIn()}
          onBack={() => void handleSignedIn(false)}
        />
      )}
    </motion.main>
  );
}
