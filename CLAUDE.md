# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

# The Belonging Collective

Accessible, needs-first community-programming platform for Kitchener-Waterloo
nonprofits (hackathon build). Members discover/attend programs via a tactile,
one-card-at-a-time UI; members and organizers both sign in with an
**email + password**. (Icon keys — a 2-icon key that was the password — were
retired 2026-09-28; see Gotchas.)

## Layout
- `backend/` — FastAPI + SQLAlchemy. **Source of truth for the API.**
- `frontend/` — Next.js (App Router) + Tailwind + Framer Motion. Two distinct
  surfaces: the member app (`/` is the feed, `/signup`, and the public
  per-program pages at `/events/{id}`) and the staff admin console (`/host/*`).
  They deliberately do not look alike — see below. There is no `/events` index
  route — the feed is the home page, and `/events` 307s to it.
- `vercel.json` (root) — single-origin deploy: `/api/*` → backend, `/*` → frontend.

## Run locally
```bash
# backend → http://localhost:8000
cd backend && .venv/bin/uvicorn app.main:app --reload
# frontend → http://localhost:3000
cd frontend && npm run dev
```
`backend/.env` (gitignored) holds `DATABASE_URL` + `JWT_SECRET`. Apply the schema
with `.venv/bin/alembic upgrade head`, then seed with
`.venv/bin/python -m app.seed` (idempotent; skips if hosts exist).

**Alembic owns the schema.** Nothing creates tables on startup any more —
`create_all` only ever emitted `CREATE TABLE IF NOT EXISTS`, so a new column
worked locally and then 500'd every query in production against the un-ALTERed
table. Model change → `alembic revision --autogenerate` → deploy → run
`upgrade head` against prod. The baseline revision is idempotent so it is safe
against the hand-provisioned Supabase database; no `alembic stamp` needed.
Frontend also has `npm run typecheck` (`tsc --noEmit`) and `npm run build`.
Interactive API docs: http://localhost:8000/docs. **There is no test suite,
linter, or CI** — verify changes by running the app and typecheck.

## Self-hosted production (KWHab) — rules for every change
KWHab deploys production from **release tags** on its own server + Postgres
(not Vercel/Supabase); the Vercel site is ours. So:
- **Never edit a migration that is in a released tag.** Add a new revision.
- **Every new env var goes in `backend/.env.example` or
  `frontend/.env.example`** in the same change, and in the release notes.
- **Nothing may require Vercel or Supabase.** Uploads go through
  `core/storage.upload_image`, which honours `STORAGE_BACKEND=local`
  (`UPLOAD_DIR`, `UPLOAD_PUBLIC_URL`; served by `main.py` at `/uploads/{name}`).
  Any new Vercel-only feature (cron, etc.) needs a plain-HTTP equivalent.
- Releases: `vX.Y.Z` tag + GitHub release listing new env vars and migrations.
  See README "Self-hosting".
- **Merging to `master` is not a release** — KWHab only picks up a tag. Any
  collaborator may merge their own PRs (squash) and cut a release; no review
  is required. Before tagging, check every change since the last tag
  (`git log <last-tag>..master`) and put all new env vars, new migrations and
  anything their admin must do in the release notes.

## Database (Supabase)
- Project ref `xybhshhcgdvfgryklsze`, region `aws-1-us-west-2`.
- Pooler host `aws-1-us-west-2.pooler.supabase.com` — **:5432 session** (local),
  **:6543 transaction** (serverless/Vercel). URL prefix must be `postgresql+psycopg://`.
- Auth is **custom cookie-based** (not Supabase Auth); RLS is intentionally off —
  never expose the anon key or hit the DB from the browser.

## Same-origin deploy (why it matters)
Auth cookie is `SameSite=Lax`, frontend fetches with `credentials:"include"`, so FE
and BE **must share one origin**.
**Members and organizers have separate session cookies**: `COOKIE_NAME`
(`kwcc_session`) for members, `COOKIE_NAME` + `_host` for organizers
(`deps.cookie_name`). `set_auth_cookie` picks one from the token's role, so
both can be signed in in one browser; `POST /auth/logout?role=host` ends only
the console's, `GET /auth/me?role=host` reads only it. An organizer token
still sitting in the shared cookie (from before the split) is honoured. In prod set `NEXT_PUBLIC_API_URL=/api`; FastAPI
uses `settings.ROOT_PATH` (`""` local, `/api` prod).

Required prod env: `DATABASE_URL` (:6543), `JWT_SECRET`, `COOKIE_SECURE=true`,
`NEXT_PUBLIC_API_URL=/api`, `FRONTEND_ORIGIN`, `ROOT_PATH=/api`, `CRON_SECRET`
(Vercel Cron sends it as `Authorization: Bearer …` to `/api/internal/reminders`,
scheduled in the root `vercel.json`; unset, the endpoint refuses to run rather
than running open).

Optional: `GOOGLE_CLIENT_ID` + `GOOGLE_CLIENT_SECRET` (an OAuth web client
whose redirect URI is `https://<site>/api/google-calendar/callback`, or set
`GOOGLE_REDIRECT_URI`) turn on "Connect Google Calendar"; unset, the calendar
buttons subscribe to a feed instead. See "Google Calendar" below.

All outgoing mail — password resets (member and organizer), invitations,
member reminders and change notices — needs SMTP: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`,
`SMTP_PASSWORD`, `MAIL_FROM` (plus `SMTP_STARTTLS` / `SMTP_SSL`). Every message
goes through `core/mail.send` as plain text plus a branded HTML alternative
(wordmark, one message block, one button), from "The Belonging Collective"
(`MAIL_FROM_NAME`; `MAIL_FROM` stays the address). **Unset means no mail is sent
and the message is written to the log instead** — right for local dev, never
acceptable in production. `FRONTEND_ORIGIN` is what the links in that mail (and
in the `.ics` exports) are built from, so a wrong value produces links nobody
can open.

## Frontend architecture

### Member app
- `components/EventsView.tsx` (~900 lines) is the member feed and orchestrates
  every accessibility mode below. Its parts live in `components/member/`:
  `FeedHeader` (account + the Accessibility Tools menu), `SavedSidebar` (the
  saved column — **the slim rail by default on every screen** (it used to
  open on a desktop while nothing was saved), its "Events" button now reads **Saved** (it opens All Saved Events),
  showing three empty slots
  while nothing is saved — 2px dashed edges reading "Saved Event 1 / 2 / 3"; a bar under the feed on a
  phone. Open / Close is the member's choice until
  reload (`sidebarChoice` in EventsView), and the feed waits for the saved
  list before first paint so it never opens-then-folds. Rail and panel are
  one `motion.aside` whose width animates; saved items grow in and fold out
  (`Arrivals`), and the panel keeps its list mounted under the drag message
  so an arrival animates. The open panel is a whiteboard (an
  experiment, `Board` in SavedSidebar): the whole panel is `.whiteboard`
  (globals.css; white); the panel and the rail share one 2px grey
  (`border-line`) edge on the right, the same grey as the top bar's bottom line — a dark "Saved Events"
  heading and grey count, and See Saved Events / Google Calendar as the
  standard secondary `Button`s (large, full width, stacked) at the
  bottom — miniature feed cards (picture and title), no pins or magnets
  and no shadow (the drag ghost
  neither; on hover it lifts 4px with a darker edge and a faint shadow, like the list cards), flush with the "Saved Events" heading's left edge, in two even columns
  (a plain grid, 16px apart),
  **newest save first, at the top left** (the list has no saved-at time,
  so `Board` remembers arrival order in a ref; the mini card's flight
  lands there); a click opens one. **Mini cards can be picked up**
  (pointer, not touch; 6px before a press is a drag): over another card
  it takes that card's place, the others sliding aside (`layout`; hits
  are ignored for `SWAP_COOLDOWN` after a swap so a card sliding away
  can't swap straight back), and the member's order is kept in
  `localStorage` (`tbc.board_order`, try/catch). Dropped outside the
  panel's `aside` it asks **"Unsave {title}?"** (`UnsaveConfirm`, Cancel |
  Unsave) → `onUnsaveEvent` → EventsView's `unsave` (with its Undo). The
  card in hand is a portalled copy (the board's scroll box clips), tilting
  and showing "Let go to unsave" once it leaves the panel. Its forwarded ref is the drop target every save
  animates into, whichever layout is showing — attached by a callback that
  never nulls it, since the two layouts overlap while they cross-fade), `FeedFilters` (FREE +
  topic chips; one scrolling row on a phone), `FeedCard` (the one card, on
  `ui/EventSummary`), `ListFeed` (the rows, with the "For you this week"
  section on top) and `Tour` (the first-run walk-through). The saved list
  overlay (`components/SavedEvents.tsx`) opens from "See Saved Events".
- **The browser's Back button works inside the feed** (`lib/placeHistory`,
  client feedback): card / list view, All Saved Events, an event's details
  and the sign-in sheet are each a history entry with its own address
  (`/?view=list&saved=1&event={id}&signin=1`) — `usePlaceHistory` in
  EventsView: `go` for a member's own move (openSaved, openDetail,
  changeView, toSignIn), `leave` for closing one with its ×/Back (steps
  back in history, so Back after closing doesn't reopen it); anything
  else (the profile's view, signing in) only updates the current entry.
  The sign-in / sign-up steps are entries too (`useStepHistory` in
  MemberAuthFlow, the `/signup` page included); once the account exists
  (care, calendar, complete) Back no longer steps into the steps that made
  it. A reload or link with `?saved=1` / `?event=` opens that place. A new
  feed view or dialog should go through `go` / `leave`, not set its state
  directly. **The sign-in sheet doesn't close on a click outside it**
  (`Modal closeOnBackdrop={false}`) — only ×, Back or Escape.
- **The event column has wide margins and a centred, 1200px-at-most
  content width** (64px sides from `lg`, 96px from `xl`): heading, filters,
  card and arrows / list all sit in it. In both views the heading block and
  the card + arrows are one box centred on the page (1000px, 1012px from
  `lg`) — list view uses the same box, the list taking the arrows' room too (1000px, 1012px from
  `lg`), so heading, filters and card share a left edge and the filters and
  Accessibility Tools end at the card's right edge; the list (search and
  cards) is the card's width. The column reserves its scrollbar
  (`scrollbar-gutter: stable`) so the two views' edges never differ — **not
  on a phone** (`max-sm:[scrollbar-gutter:auto]`), where the reserved gutter
  pushed the heading, chips and card off centre.
- **The feed's heading says whose events are showing, and is a menu**
  (`member/OrgPicker`, card and list view): "All Events" by default, or
  "{Organization}'s Events" ("…’ Events" for a name ending in s), picked
  from the non-profits with events on offer ("All non-profits" first, each
  with its logo). It narrows the feed and the list (`inOrg` in EventsView,
  applied to `chipEvents` and `feed`); the heading is **always one line**: a long
  name steps it down a size, then is cut off with "…" (the full name is the
  button's title); the heading row wraps instead, so Accessibility Tools
  drops below. An organization's own page (`space`)
  keeps "Discover Events". Previously:
- **The feed's heading is "Discover Events"** (`h1`), with the counter
  under it as grey 20px subtext ("Event 3 of 47" in card view, hidden from
  screen readers there since the live region reads it; "47 Unique Events"
  in list view).
- **The bar spans the whole width** (white, a light 1px `line-card` line under it — softened from 2px `line`; on a phone a roomier 65px bar with 40px view buttons, 24px icons and 18px account text), over the saved panel and the events
  (in EventsView, before the panel / feed row): the account button
  (`FeedAccount` in `member/FeedHeader.tsx`) on the left, in line with the
  panel's "Saved Events" heading, and the Card View / List View toggle at
  the far right; Accessibility Tools (`a11yMenu`, card view only) sits on
  the "Discover Events" row, at its right; the saved panel starts under it. "Saving for" (`CareSwitcher`) sits in the
  open saved panel, under "Saved Events" (`careInPanel`; on a phone it
  sits beside the account, `careInHeader`; All Saved Events has none), and
  folds away with the panel when it is collapsed to the rail.
- The feed's account button (`FeedAccount`'s `AccountButton`) is the
  member header's one size: a 36px picture and the name at 20px, with
  "Community member" or "Caregiver" (`is_caregiver`) in 16px grey under it, the size of "Accessibility Tools" and the
  "Saving for" switcher beside it, a 20px chevron; its menu items are
  18px with 20px icons, like the header's other menus.
- **Community member or caregiver** (was "Simplified / Advanced"). The
  sign-up flow's account step asks "Are you a community member or a
  caregiver?": a **community member** gets card view (one card at a time),
  a **caregiver** list view. **The role can't be switched**: it is chosen
  at sign-up (or a member becomes a caregiver by accepting a caregiver
  invitation). There is no "Your role" card on the profile and nothing in
  Accessibility Tools, and `PATCH /users/me` ignores `is_caregiver` (it
  isn't in `UserPrefsUpdate`). The profile shows the role under the name. **In list view Accessibility Tools has no Read aloud,
  Voice commands or Head tracking — **list view has no Accessibility Tools
  at all** (`viewMode === "card" && a11yMenu`); they drive the one card.
  The card view's chips (`FeedFilters`) show in card view only. The Filter dropdown
  also has **What you need** (`access` in `lib/dimensions`: the
  `SELECTABLE_TAGS` access needs, matched on `event.accessibility_tags`) —
  moved out of Accessibility Tools, which no longer has "What you like" or
  "What you need" (members' interests / needs are no longer set there).
  `ui/Checkbox` has 3px corners (not 8px) so it reads as a square box. Signing up or in through the feed's own sign-in sheet
  switches the feed to the account's `preferred_view` straight away
  (`handleSignedIn`), so a new caregiver lands in the list. It is
  `is_caregiver` plus `preferred_view`, written together at sign-up
  (`is_caregiver` on the sign-up call, then `PATCH /users/me
  {preferred_view}`). The View toggle still switches card / list on its own.
  **Sign-up ends by offering Google Calendar**: after the account (and, for
  a caregiver, the person they support) a `calendar` step in
  `MemberAuthFlow` — "Add your events to Google Calendar?" · Not now |
  Connect — runs `googleCalendarButton` with the new account's
  `google_calendar`: connected mode leaves for Google's consent and lands
  back on the feed (`/?calendar=connected`); the feed mode opens Google's
  subscribe page and carries on to "Account creation complete!".
  **List view is the console's layout for everyone** — signed out,
  Simplified or Advanced (`member/CaregiverFeed`; `ListFeed` and the "For
  you this week" section are no longer drawn, and Register stands in for
  Save on events that need it):
  **no chips and no filter column**, in the card view's box (so the
  margins match): search, **Filter** (a dropdown under the button — not a modal;
  Escape or a click outside closes it — holding `FilterPanel memberView`:
  the console's groups bar Status and Posted by — Date posted, Non-Profit
  Org., Price, Registration Type, Event Type, Topics, What you need; OR
  within a group, AND across groups — "N filters applied" with removable chips, count
  badges; the button shows "Filter (N)" and the accent's soft fill while any
  are on) share one row, over the cards — **no Sort**; the cards keep the
  feed's own order. It is handed `listFeed`
  (the feed before the card view's chips), so a chip left on in card view
  never hides list rows. The cards are **grouped under headings** (`byWhen` in
  EventsView → `CaregiverFeed group`): **This week** (starts within 7 days,
  or is on now), **This month · November** (the rest of the calendar
  month), **Next month · December** (the next calendar month) and **Later**, each
  with its count; an empty one is left out. A saved card there has no Unsave
  button: the red trash icon at its top right (`removeIcon`, as on the saved
  page) un-saves it. Every list card also has the **Print** icon
  (`printIcon`), after Share — the saved page's too. Then a
  card per event like `AdminEventCard` (image, tags, when, where, "N
  people saved this event"; the whole card opens the details) with Share
  as an icon button with `ui/Tooltip`s, beside Save / Unsave (through
  `attend` / `unsave`, so for whoever "Saving for" names). Restricted to a
  member's actions: nothing edits; a special-access program not yet
  approved has no Save (its details offer Request access).
  **In the feed's list view each card's top right is a real main button
  plus a ⋯ menu** (`saveIcon` on `CaregiverFeed`): **Save event** (primary),
  **Register** for an event that needs it (asks first), or a disabled
  **Event saved** once saved — all one width (176px from `sm`; full width on
  a phone) — and `CardMenu` (⋯, tooltip "More options")
  holding Share, Print and, when saved, Remove from saved (red) — the ⋯
  sits to the left of the main button, which is at the very right. No drag.
  The saved and shared pages keep their icon buttons and have no Save. (The drag code remains, off:
  no `dropTarget` is passed.) Previously: its cards dragged onto the saved panel too (from `sm`; a phone scrolls):
  framer `drag` held in place (zero `dragConstraints`, no elasticity — the
  card itself never moves, or it slid over the filter panel), the card
  fading while a portalled
  `MiniCardFace` follows the pointer; released over `dropTarget` (the feed's
  `dropRef`) it saves — or, needing registration, opens the Register
  confirm. A drag never also opens the details.
  **The first drag shows a tip** (card view and list view alike): "Drop it on
  Saved Events, on the left, to save it" in a dark bubble over the mini card
  (`DragHint` / `useDragHint` in SavedSidebar), then never again in that
  browser (`tbc.drag_hint_seen`, try/catch). In card view it rides its own
  layer at full strength, since the mini card fades in.
- **Two things a member's profile remembers about the feed itself:**
  `Me.preferred_view` (card | list — the feed opens in it and the toggle
  PATCHes it) and `Me.onboarded_at` (the tour is shown once, and counts as
  seen the moment it **opens** — `PATCH /users/me {onboarded: true}` plus the
  `tbc.toured` flag — not on Start or Skip, so closing the tab mid-tour
  doesn't bring it back; either the profile or the browser having seen it
  is enough). Signed out, both
  live in `localStorage` (`tbc.preferred_view`, `tbc.toured`), every read and
  write wrapped in try/catch. The tour spotlights `data-tour="…"` targets
  (`arrows`, `save`, `more`, `filters`, `view`, `foryou`, `a11y`) — keep those
  attributes when moving a control — and is never mounted over sign-in or
  head-tracking calibration; "Show me around" in Accessibility Tools replays
  it. Step 2 ("Save what you like", targets `card` + `saved` — `data-tour="card"`
  is on the feed card and every list card) plays `DragDemo`: a cursor glides
  onto the card, grabs it and carries a mini card into Saved Events, looping
  (framer keyframes for the path; the arrow / closed-hand swap is CSS,
  `.tour-arrow` / `.tour-grab` in globals.css, on the same 3.8s cycle —
  framer wouldn't animate the images' opacity). Not on a phone or with
  reduced motion.
- **Layout is desktop-first, reflowed at Tailwind's `sm` / `lg`.** Phone
  (< 640) stacks: the card goes image-over-text and **swiping is how it
  turns** — exactly like the arrows, desktop and phone alike: a swipe down is
  ↓ (the next card, with ↓'s animation), up is ↑ (the one before) (`PHONE_SWIPE`,
  60px), left to save; **a tap or swipe on the card never opens it** —
  "More info" is the one way into an event's details (tap-to-open caught
  short swipes and opened the details mid-swipe); there are no ↑ / ↓ arrows, and the card's buttons
  (`FeedCardActions`, `FeedCard actionsBelow`) sit under the deck, outside
  the card, so they don't ride the swipe. The card takes the touch
  (`touch-action: none`); the page scrolls from anywhere else. The tour's
  first step points at the card there ("Swipe the card up…");
  `Modal` becomes a full-height sheet with 16px gutters; `EventSummary` rows
  stack everywhere they are used. Tablet keeps the desktop shapes with
  tighter gutters — **the feed card and the list's cards put the picture on
  the left and the text on the right on every screen wider than a phone**
  (`sm`), the saved panel open or not; only a phone stacks picture over
  text. (A container-query version that stacked them whenever the card was
  narrow — a desktop with the panel open — was reverted.) Anything that has
  to swap components rather than classes
  (the bar, the console's Filters sheet) reads `lib/useMediaQuery`, which is
  false on the server so the first paint is always the desktop markup.
- **The feed side matches the saved board, lightly**: the event
  column stays plain white; the feed
  card has a soft shadow — drawn by its turn wrapper in EventsView, not
  FeedCard — kept straight (no pin or magnet).
  The card's text and buttons are untouched.
- **Card view has a 40px cursor** (`.big-cursor` in globals.css, put on
  the feed column while `viewMode === "card"`): the usual cursors at twice
  the size — arrow, a pointing hand over anything clickable, an open hand
  over the draggable card and a closed one while it's held (`.card-grab`,
  `.is-grabbing` while lifted); text boxes keep the text cursor. The hands
  are Lucide's pointer / hand / hand-grab, filled white with the icon's black lines (no outer white edge); the arrow is solid black.
  40px PNGs with 80px Retina copies through `image-set` (`public/cursors`,
  drawn by `frontend/scripts/make-cursors.html` in headless Chrome — the
  command is in the file); SVG cursors blur.
- **"Register" now reads "Sign up"** on every member button (feed card,
  list card and its tooltip, event dialog / page, public page's
  `EventActions`, `RegisterConfirm`'s title and button); the code names
  (`onRegister`, `RegisterConfirm`) are unchanged. **The feed card's main
  button is on the left**, More information on the right (`moreLast`), on
  every screen.
- **An event that needs registering says Register, and asks first.** Any
  event with `requires_signup` shows **Register** in place of Save (feed
  card, event dialog, public page's `EventActions`) until it is saved;
  pressing it opens `member/RegisterConfirm` ("Register for …?" · Cancel |
  Register; for an organizer's own page: "This event asks you to register
  on {site, linked}. Are you sure you want to continue?" · Cancel |
  Continue — a short label, so the pair always fits). When `registration_mode === "external"` with a `registration_url`,
  confirming **only** opens that page in a new tab (`openRegistration`,
  counted as a registration click) — nothing is saved; when the member
  comes back to the tab (`lib/useReturnPrompt`: the page was hidden or
  blurred, then visible again) `member/SaveAfterRegister` asks "Would you
  like to save this event too?" · Not now | Save event (feed, list, dialog
  and the public page's `EventActions`). Without an external page,
  confirming saves it as before (the card on screen through `flyToDrop`,
  otherwise `attend`; `saveRegistered` in EventsView). Saved, it shows Unsave as usual.
- **Ages are not shown to members**, nor the card's (i) "saving holds your
  spot" tip (`HoldInfo` is no longer drawn). An event with an attendee limit
  shows "5/20 spots left" in place of "N people saved this event"
  (`GoingCount capacity`: capacity − saved rows; without a limit the line is
  the saved count as before).
- **Every save path ends in `flyToDrop`** — drag the card left into the
  sidebar, ← held ~1 s (`useHold`), the Save button, voice "save" and the
  head-tracking left edge. Keyboard mirrors the screen: ↑ previous, ↓ next, ←
  hold saves; head zones are left = save, right = saved list, up/down =
  previous/next (`useHeadTracking`). **A two-finger trackpad swipe (or mouse wheel) over the
  card turns it too** — up for next, down for previous, one card per gesture
  (a non-passive `wheel` listener on `deckRef` in card view: 60px of travel
  turns a card, then nothing counts until 700ms have passed AND the wheel
  has been still for 300ms, so a swipe's momentum — gaps and all — can't
  turn a second card; pinch-zoom and sideways swipes pass by). A new save path should call `flyToDrop`,
  not `attend`, or it skips the animation. An event that's already saved never flies: the
  card springs back and an info toast says "{title} is already saved"
  (`flyToDrop`'s saved branch — drag, ← hold, voice and head alike). A save shows no toast (Jesse's
  call) — the card's button staying put, **disabled, reading "Event
  saved"** (un-saving is in More information and on the saved page) and
  the live region say it; only
  errors and the un-save's Undo toast come from `attend` / `unsave`.
  A save from the card (`attend(ev, true)`) goes **straight to the next
  event, with no turn** (`showNextNow`, unless the member has already
  moved on): it bumps `deckEpoch`, the key of the card's AnimatePresence,
  which starts over with `initial={false}`. That remount also clears
  turned cards a save used to strand — after a save, AnimatePresence
  stopped removing finished exits (every one reported done) and they
  piled up under the top card.
  **Dragged toward the saved board (not on a phone), the card turns into a
  mini card**: a `MiniCardFace` ghost (portalled, `ghostT` etc. in
  EventsView) follows the pointer and fades in as the big card fades out,
  fully at the board's edge (`MORPH_DISTANCE`); let go and that mini card
  flies onto the board, or the big card comes back. The sidebar no longer
  tints blue or says "Drag events here" during a drag (no `active` prop).
  While the card travels (drag, ← hold, flight) it is **lifted**: `position:
  fixed` where it sits, `z-index: 50`, with the deck holding its height. The
  feed column is a scroll container, so its overflow clips the card at the
  saved column's edge — no z-index on the card can fix that.
- **Card turns and saves are tuned with DialKit** (`dialkit@2.0.0`; both
  panels `persist: true` under `dialkit:tbc:card-transition` /
  `dialkit:tbc:save-animation` in localStorage, so tuning survives reloads;
  dev only — `components/DevDials.tsx` mounts `DialRoot` bottom left from the
  layout; DialKit hides it in production). Two panels in EventsView:
  **Card transition** (`cardDial` → `turnVariants` on the keyed card inside
  `AnimatePresence mode="popLayout"`): style **tuck** (default — "Next" lifts
  the top card off the deck and **swings it out to the side** (`tuck.swing`,
  100px; lift 89px, tilt 8°, 0.55s — the tuned defaults), then slides it back in **under** the new top card — their z swaps
  at the swing's furthest point — darkening (`tuck.dim`; leaving and
  swinging cards are `pointerEvents: none` till settled, as the swing
  passes over the ↑ / ↓ buttons) and only fading
  once it's tucked into the pile (`tuck.distance`, 26px down), as the
  next card emerges from the deck's top card: after `tuck.revealDelay`
  (0.18s, once the old card is lifted clear) it eases up from the stack's
  first layer and fades in over `tuck.fadeIn` (0.25s, after a 0.3s
  `revealDelay`) on a soft ease — no
  spring, no pop. The
  top card's shadow is on the turn wrapper, not FeedCard (`SHADOW_REST` /
  `SHADOW_LIFT` / `SHADOW_NONE`): it deepens as the card lifts and fades
  out as it settles into the deck, and fades in with the new card; **Back
  (↑) is the same motion in reverse**, as soft: the previous card comes up
  from the stack's first layer onto the top — **but the arrows' roles are
  swapped on every screen size** (`turnDir` = `-dir` for the tuck style): ↑
  sends the card on screen to the back, ↓ brings a card from the back to the
  front (the variants are memoised on the dial values), **flip** (turns over like a playing
  card, `rotateY`) or **slide**. The deck is drawn as a **stack**:
  `stack.layers` (4) full-size cards under the top one — the first of them
  **is the next event** (`upNext`, a look-only `FeedCard preview`, inert),
  so a card picked up or turning shows what's under it — each nudged
  (`offsetY` 7px, `offsetX` 2px) and tilted ±`tilt`° — always full, since
  turned cards go back into it (replaces the two narrower layers); past the
  last card, card 1 simply comes round with the usual turn (no shuffle
  animation any more). **Save animation**
  (`saveDial` → `flyCard` / `celebrate` / `settleCard`, used by `flyToDrop`):
  classic / spin / arc / pop flight (arc, the tuned default) with anticipation, curve, end scale,
  spin, arc height, plus a celebration (`member/SaveBurst`: confetti,
  sparkles, hearts, ring) where the newest save lands, and "Preview (doesn't
  save)". **Drag-and-drop saves use the same dials**: the mini card
  (`ghostX` / `ghostY` / `ghostScale` / `ghostRotate`) gets the anticipation,
  flight curve and style (spin / arc / pop) on its way into the newest slot,
  then the celebration. Zero-motion: reduced motion skips all of it. Keyframes on
  `opacity` / `zIndex` in an exit don't animate — use delayed single steps. And a
  single value (pointerEvents, rotateY…) under a transition whose default
  has 3-step `times` never finishes — the exit never completes and turned
  cards piled up, one stuck over the ↑ / ↓ buttons; give each its own
  `{ duration: 0 }`.
- **Text size** (Accessibility Tools, card view): a slider, 100–150% in 10%
  steps (`TextSizeSlider` in FeedHeader, `lib/textScale.ts`). It sets
  `--text-scale` on `<html>`, and every Tailwind `text-*` size is
  `calc(… * var(--text-scale, 1))` (tailwind.config.ts `fontSize`), so text
  grows and spacing doesn't; arbitrary sizes need the same calc (the page
  titles' `lg:text-[calc(2rem*var(--text-scale,1))]`). Kept per browser
  (`tbc.text_scale`, try/catch; `TextScaleRoot` in the layout applies it on
  load); `.console` pins it to 1.
- **Accessibility modes are per-member toggles**, persisted on the user (`Me.tts_enabled`,
  `voice_commands_enabled`, `eye_tracking_enabled`) and loaded from `GET /auth/me`.
  Each is a hook in `lib/`: `useTextToSpeech`, `useSpeechCommands`,
  `useHeadTracking` (head-pose cursor + `CalibrationOverlay`), `useHold`
  (the ← hold). Toggling a mode PATCHes `/users/me` and flips the
  hook — keep the persisted pref and the active hook in sync.
- `lib/feed.ts` orders the feed by match score (interest == `event.category`,
  pref ∈ `accessibility_tags`). **Personalization sorts, it never filters** —
  nothing is hidden. The only things that remove cards are the filter chips in
  `FeedFilters` (each chip with an icon — a grid for All, coins for Free,
  the topic's own `categoryStyle` icon; "Clear all" at the right end of the chip row once a chip
  is on; an **All** chip first — selected while no chip is, and
  pressing it clears them — then FREE + the topics from `useCategories`, **ordered by
  what the member has saved** (`rankChips` with `saved={savedEvents}`: the
  topics on the most saved programs — past ones too, one per program — and
  Free by how many were free, then their interests, then the console's
  order; it never hides a chip and never moves one as it's pressed) — **only the chips some
  upcoming event actually uses** (`chipEvents` in EventsView; Free only if an
  event is free; a chip that's on stays so it can be switched off)),
  which are the member's own explicit choice. There is no sort control.
  Ties fall back to the server's deterministic order, so the feed never
  reshuffles between renders.
- **Saved events stay in the feed, with no "Saved" tag any more** — the
  disabled "Event saved" button says it (`EventTags` ignores `saved`; the
  prop stays so callers don't change).
- **A repeating program reaches the member feed a month ahead**
  (`withinRecurringWindow` in `lib/feed.ts`, applied where EventsView builds
  `feed`, so card, list and Advanced views alike): its next date must start
  within `RECURRING_WINDOW_DAYS` (30). "Repeating" is `series_total > 1` or a
  `recurrence` phrase — every row has a `series_id`, one-offs included, so
  that alone means nothing. One-time events show however far off.
- **"For you this week"** (`recommendedThisWeek` in `lib/feed.ts`): up to six
  programs with `matchScore > 0` starting in the next seven days, one per
  program, for a signed-in member with at least one interest or need. It is a
  section over the list and a "For you" tag on the card — never a change to
  the feed itself. "Not for me" writes the program id (`series_id ?? id`) to
  `Me.dismissed_program_ids` (PATCH replaces the whole list) and only removes
  the row from the section; the toast's Undo writes the list back.
- **"N going" is public** — except on a special-access program, where only
  people approved into its group, its organization and superadmins get the
  count (`_public_view` blanks it for anyone else). `saved_count` is
  otherwise sent to everyone, signed in or not (just a count, no names —
  the shared-list page too), and
  `ui/GoingCount` shows "N people saved this event" — the number regular in the
  text colour, the words in the muted grey, like
  the time under the date (bookmark icon; the
  sidebar shows no count) — at zero too ("0 people saved this event");
  nothing only where the count is withheld. Members and console say it
  the same way; nothing says "going" any more. There is no "See who
  else is going" sign-in nudge any more, and sign-out keeps the counts.
- **Softer outlines (member app), controls too:** the top bar's Card View /
  List View toggle is `SegmentedToggle soft` (a `line-card` track, the
  chosen segment edged in the pale `primary` cyan — the console keeps the
  default); "Saving for" is edged `line-card` (darker on hover); the list
  view's search box is `SearchField plain` (white, no grey fill — the
  console's keeps it).
- **Softer outlines (member app):** the saved panel's edge and dividers,
  its mini cards, the feed card, the deck's layers and the list cards all
  use a 1px `line-card` (#DCDCDC) outline — no 2px or `line` (#BABABA)
  edges there; list cards darken to `line` on hover. Controls (buttons,
  fields) keep their own edges.
- **The event dialog is always the same height** (`Modal fixedHeight`:
  640px, or the screen less its margin): longer details scroll inside,
  shorter ones leave the button row pinned at the foot (`EventDetails` root
  `flex-1`, footer `mt-auto`). The share view keeps its own height.
- **The `detail` layout (event dialog, event page, print) is two
  columns from `sm`**: **the picture column on the left** and the title,
  Posted by, the facts, then the description and poster (`EventSummary
  body`) **on the right** (`sm:flex-row-reverse` — the text stays first in
  the DOM, so Tab and screen readers start at the title; the dialog passes
  `insetForClose` so the title keeps clear of the ×). The links always sit
  right under the picture — on a phone the picture column comes first. The picture column holds the picture with its tags over it (top left), **the
  saved count right under the picture** (not with the facts), then the event's
  links — **plain rows** (the label at 16px, no site name, and an
  external-link icon; one thin `line-card` divider; the label turns `link`
  blue on hover) — and the
  Accessibility chips (`EventSummary
  side`). A phone stacks them, picture first. **The event dialog's × floats
  on a white tile over the picture's corner** (`Modal closeTile`), taking
  no room, so the columns keep their spacing (`showClose={false}` hides it
  altogether, unused).
- **The public `/events/[id]` page is laid out like the in-app event page**
  (EventDetailModal's `EventPage`), minus the saved panel: white, the
  feed's margins and width, "← Back to events" (to `/`) with Share / Print
  (`EventTools outlined`) on its row, then `EventDetails pictureRight
  actionsInHeader` — no card around it, no "See more programs". It renders
  on the server, so anything `EventDetails` calls must not come from a
  `"use client"` file: `waitlistState` lives in `lib/waitlist` (re-exported
  by `WaitlistAction`) because `AttendNote` calling it there 500'd the page.
- **Keyboard: Tab follows what's on screen.** Every control is a real
  `button` / `a` / field (no clickable divs), each with a visible focus
  outline; dialogs trap Tab inside them. Where the layout reorders things,
  the DOM order is the reading order: the `detail` layout puts the text
  column first in the DOM (the picture column is `max-sm:order-first` on a
  phone), and `EventDetails` puts the tools (Share, Print) before the
  actions (Save / Register). Keep it that way when moving a control.
- **One listing, three surfaces.** `member/EventDetails` (no hooks) draws the
  full program — summary, DETAILS, POSTER (`event.poster_url`, opened in a new
  tab: a thumbnail for an image, a file icon and "Poster (PDF)" by extension),
  LINKS (`event.links` plus the organizer's `registration_url`; one
  bordered card per link — label (two lines at most, `line-clamp-2`; the full label is its title), site name, external-link icon, the whole
  card clickable — two to a row from `sm`) — for the
  "More information" dialog
  (`member/EventDetailModal`, a centred `Modal`; its title row is padded
  clear of the × — `insetForClose` → `EventSummary headingInset`, `pr-12`
  / `sm:pr-14`; `Modal sheet` and
  `EventDetails stickyActions` remain for a bottom panel, unused now), the public `/events/[id]` page and the print
  preview. Each hands in its own `tools` (`member/EventTools`: Share / Print
  — ghost buttons on the actions' row, the same large size as Save Event: **not saved yet**, Share and Print
  sit on the left (words in line with the text) and Save / Register at the
  bottom right, its own width — on a phone Share and Print split their own
  row evenly, lined up with the full-width Save above them; **Share and Print
  sit at the bottom right, beside the main button** (Save / Register /
  "Event saved"); once the event is saved, **Un-Save Event** — a ghost
  button in red text — sits alone at the left (`EventDetails start`, from
  `sm`), and the main button stays,
  **disabled, reading "Event saved"** (BookmarkCheck) — the same as the
  feed card and the public page's `EventActions`; nothing turns into
  "Share event" any more. **On a phone** the row is Share and Print, and
  Un-Save Event (secondary, red text) takes the disabled button's
  full-width place; no per-event
  Add to Google Calendar any more) and bottom `actions` (Save / Register;
  See on Map is no longer an action or a button, and **the address is plain
  text** (it used to link to Google Maps): `EventDetails` shows **a Location
  section under Details** — an embedded Google map of the address
  (`mapEmbedUrl` in `lib/share`, `?q=…&output=embed`, no API key; 256px,
  lazy-loaded, hidden on paper; not for a virtual event or one without a
  location). Its own "Open in Maps" is the way out to Google Maps). **From the event dialog, Share swaps the dialog's content** (details ⇄
  share) instead of stacking a second dialog: `SharePanel` (in
  `ShareModal.tsx`) — "Share this event?", the fields, a divider inside the
  padding, then Back (to the details, focus back on Share) | Done (primary,
  closes); `EventTools onShare` hands Share to the caller. Send is a
  secondary button, like Copy Link; sending or copying stays on the view
  (the toast says it). Elsewhere `ShareModal` is still its own sheet.
  `ShareModal`'s Send posts to `POST /share/email` (or, with `organizer`,
  the console's `POST /share/email/organizer`: the same cards under the
  organizer's name, same daily cap — the console's Share opens this same sheet)
  (`routes/share.py`): the site mails **the site's own event card**
  (`member_mail.site_card`, passed as `mail.send(cards=…)`: picture, title
  with the Free / Paid and Registration required pills in the tag colours,
  "Monday · November 9, 2026" over the time in grey, where, the saved count
  or "5/20 spots left", "Posted by {organization}"; title and picture link
  to the program) under the logo, plus the button from MAIL_FROM under "{first name} via …", Reply-To the member,
  signed-in members only, 20 a day. A caregiver sharing a member's list
  passes `for_member`, so it is filtered by the member's access. The
  sender's first name is in the From name and subject, which is why
  member names are capped (`schemas/auth.PersonName`, 50). Never a `mailto:` — a mail app only gets
  plain text. No SMTP → a 503 the sheet shows; Copy Link still works. Card
  photos come from `/events/[id]/photo` (stock photos pre-cropped 2:1 in
  `public/placeholders/email/`; re-crop there if you add one). **Print has no preview step**: `PrintPreview`
  (name historical) only mounts the paper copy and calls `window.print()`
  at once — after the sheet's pictures load, 2.5s at most — then `onClose`
  on `afterprint`; it is `window.print()` over the `.print-target` CSS. The paper is a second copy portalled straight
  under `<body>` (`.print-sheet`, with the logo and title) — printing the
  dialog's own scroll box started the sheet half way down and cut it off
  after one page. Anything that outlives today (paper, shared text, the
  `/shared` page) passes `fixedDates`: "Monday", never "Tomorrow". Nested dialogs work because `Modal` only
  answers Escape/Tab when it is the last `[role=dialog]` in the document, and
  the sheets portal to `document.body` — keep both if you add another.
- **A frame baked into an event's picture is cut off where it's shown**
  (only in the browser: the hook lives in the client component
  `ui/EventImg`, which `EventSummary` draws — `EventSummary` itself is also
  rendered on the server by the public event page, and calling the hook
  there 500'd every shared event link in v1.8.3)
  (`lib/trimBorder.ts`: `useTrimmedSrc`, and `ui/EventImg` for a plain
  `<img>`; used by `EventSummary`, the saved panel's thumbs and mini cards,
  list cards and the console's card and details page). Pictures copied
  from a shop or flyer — KW Hab's marketplace photos carry a green frame —
  showed a border we never drew. On load the picture is sampled (240px):
  if the four corners agree on a colour and a band of it runs along at
  least three sides (up to 18% of each), the picture is redrawn without
  it into a blob URL (once per address) and that is shown instead. Our
  stock photos are skipped; a picture whose pixels can't be read (a host
  without CORS — fine on a self-hosted site, whose `/uploads` are
  same-origin) shows as it is. Display only: the stored file and the
  share emails' server-made cards are untouched.
- **Who posted it, under the title, everywhere members see an event**
  (`EventSummary`'s heading; on the list cards, **right under the
  title**, above the date and place — list cards have **no saved count** (it's in
  the details dialog) and their **tags sit over the picture, top left**,
  like the feed card's): `host/PostedBy` — the
  organization's logo and "Posted by {organization}", the console's own
  line; members never get the person (`created_by_name` is organizer-only).
- **An event's description is 500 characters at most** for a new or
  changed one (`DESCRIPTION_MAX` in EventForm and `schemas/event.py`; a
  calendar import moves the overflow to notes). Members see it in full.
  The limit is checked on what is written, never on what is served
  (`EventOut` has none — the event list once 500'd on older descriptions),
  and **an older description already past it saves as it is**:
  `EventUpdate` has no limit, `update_event` checks only a changed
  description, and the form skips the check while the description is the
  one it opened with.
- **Every event summary shows three facts and no more: when, where and
  the saved count** — except the card view's feed card, which leaves the
  saved count out (it is in "More information") (`EventSummary`, every layout — feed card, list, dialog,
  event page, print). Cost and registration are the tags beside the title;
  there is no price line, no repeats line, no ages or spots. `EventDetails`
  labels the organizer's link "Sign up on …" when sign-up is needed.
- **Type and colour rules (member app):** tags and filter chips are
  sentence case, never uppercase (18px tags); tooltips 16px; nothing on the
  member side under 16px. One accent (the cyan `primary`), plus a semantic
  set: green Free (light green; a solid dark green version was tried and
  reverted as too heavy), blue Paid, neutral grey Registration required. In the event dialog / page, Google Calendar /
  Share / Print are ghost buttons so See on Map (secondary) and Save /
  Register (primary) clearly lead.
- **Tags beside the title: just "Free" or "Paid"** — **no "Registration
  required" pill any more** (the Register button says it; the Filter's
  Registration Type still sorts by it) (`eventTags` in `ui/Tag`; Free / Paid from the `price` dimension, so it
  always agrees with the FREE filter; plus Special access and For you where they apply). Drop-in and
  In-person / Virtual are no longer pills on any surface — the facts and
  filters still carry them. `EventSummary` draws the title and, **always on
  the line under it**, the tags — **always side by side in one row, never
  wrapped or stacked** (a narrow screen scrolls the row sideways) — (`heading`; never beside a short title —
  client feedback: staff coach members "line 1 is the title, line 2 the
  tags"; list cards too), the event page included — except the card
  view's feed card and the `detail` layout (the "More information" dialog,
  the event page, print), whose tags hover over the top left of the
  picture (with a soft shadow).
- **Icon sizes in the member app:** facts on the feed card and the event
  dialog / page are 28px beside 20px text (`EventSummary` `icon`; the
  dialog's and page's `GoingCount` pass `size-7`), smaller rows 24px, and
  every button icon 24px (`Button`). All draw a 2px line (see below).
- The fact icons on every event summary (`ui/EventSummary` — feed card, list
  row, saved tile, event page: when, where, ages, spots) and the "going"
  people icon (`ui/GoingCount`) are `text-fg-muted` (#6D6D6D), the card's muted-text grey;
  the words carry the facts. Button icons keep `fg-icon`.
- **The console's "Who it's for" reaches members** (ages and spots no longer
  do — see above; the form no longer asks for ages:
  `min_age` / `max_age` already on an event are carried through unchanged), the Youth answer (no longer asked on the form — `is_youth` already on an
  event is carried through) on the event's own page
  only (`audienceLabel` in `ui/EventSummary`, `detail` layout: "Youth · Ages
  12–18", "For youth" — cards, including the admin card, show just the ages), what it offers (the event page's Accessibility list) and
  special access (the pill).
- **Every member-side icon draws a 2px line, whatever its size** — the
  View toggle's weight. Lucide scales its stroke with the icon (a 48px arrow
  drew 4px), so globals.css draws `svg.lucide` outside `.console` with
  `vector-effect: non-scaling-stroke`. Keep icons at the default
  `strokeWidth` (2) there; the console keeps its own lighter scale.
- `components/SavedEvents.tsx` ("All Saved Events") **follows the list
  view's conventions**: the card's width (880px) centred, the title (with a
  bookmark-check icon before it) — "{Name}'s Saved Events"; for a
  caregiver with linked members it is a menu (`WhoseList`: their own and
  each member's list, setting the same `careFor` as "Saving for", which
  the page itself doesn't show) — with
  "N Saved Events" in grey under it, and the list view's own component
  (`CaregiverFeed`) — search with **Share** and **Print** beside it (the
  `tools` prop, in place of the list view's Filter and Sort; both cover the
  events still to come) over the same cards — with no
  Unsave button: a **red delete icon** (`removeIcon`: Trash2, danger
  colours, tooltip "Remove from saved") at each card's top right, after
  Share and a **Print** icon (that event's `PrintPreview`, saved page
  only), un-saves it (with the usual Undo). No drag, `dropTarget` omitted.
  **Grouped into sections** (`CaregiverFeed group` → `FeedSection[]`,
  applied after search): the list view's own separators (`byWhen`, now in
  CaregiverFeed) — This week, This month · …, Next month · …, Later — and
  **Past events** folded in a `<details>`; no subtext under any heading — only events that finished in the last 7 days;
  older ones drop off the page (the attendance row is kept). No Upcoming /
  Past toggle, no Filter or Sort. "N Saved Events" counts
  upcoming programs. Back and the title sit at the top and scroll away
  with the list (no sticky bar, no line); the top bar hides Card View / List View while it is open. **The saved side panel (rail or open panel) stays while All Saved
  Events is open** — it used to step aside, which read as the side menu
  vanishing (the phone's bar still hides); opening it also closes an open
  event (`openSaved` sets `event: null`) — and then its "Back to events"
  goes to the feed in the last view rather than stepping back onto that
  event (`savedOverEvent` in EventsView). No
  Google Calendar button here (the sidebar's remains). It has no fetch of
  its own: it is handed the feed's `savedEvents` (and `unsave`), so an
  un-save there and the Undo on its toast show at once. Its dialog is named
  "All saved events" — the sidebar already owns "Saved events".
- "Share list" is the design's two rows: Share by Email (the server-sent
  cards above, its button the live list page) and Share by
  Link (the public `/shared/[token]` page, minted when the sheet opens; see
  "Holds, member email, sharing"). A caregiver viewing someone else's list
  gets email only. Jesse's call: no privacy gate, it's only a list. The
  page is `noindex`, server-fetched, and **is the All Saved Events page,
  read-only** (`components/SharedListView`; no Back to events — the
  recipient didn't come from the feed): "{name}'s Saved Events" — subtext
  "{name} shared their list of events with you!" — with
  the bookmark icon and count, search with Share and Print, the same cards
  grouped by `byWhen` with Share / Print icons, a card opening the same
  `EventDetailModal readOnly` — no Save / Register / waitlist there, just
  Share (secondary) and Print (primary, at the very right) at the bottom
  right (`EventTools printLeads`) — and no trash icon; `/profile` (from the account menu)
  is where a member sets their email, picture and copies the same link.

### Admin console (`/host/*`)
- `components/AdminShell.tsx` is the chrome: resolves the session and
  `GET /hosts/me`, then renders a slim top bar
  (`components/host/ConsoleHeader.tsx`: the brand, and the account button —
  the person's name over the org's when a staff login is signed in — whose
  menu has Change logo and Sign out) and **a side panel**
  (`components/host/ConsoleNav.tsx`, from `lg`; a scrolling row of the same
  links under the top bar below that, scrolled to the current one): for a
  superadmin, Organization Management first; then Event
  Management (first — every sign-in, reset and invite lands there) with two
  sub tabs indented under it, Analytics and (superadmins only) Topics
  (`/host/topics`) — `children` on the item; below `lg` they join the
  scrolling row as equals — then for superadmins Member Management
  (`/host/users`) with Special Access
  (pending-request badge) as its sub tab, then Team (`/host/team`, every
  organization) last. **The side panel is one flat list** — every entry a
  page, the same size, nothing indented — with a thin rule between groups
  (`children` only groups them now): indented sub tabs read as section
  headings and staff missed that the top ones were pages (client
  feedback). Member Management names both sides of every care link under
  the member's name ("Supports Sam T., Maya C." / "Caregiver: Jordan L."). A sub tab whose parent
  is hidden (Special Access, for an ordinary organization) takes the
  parent's place at the top level. There is no
  in-page switch between those three any more — the side panel is it.
- **Superadmins are added on purpose, never by a checkbox.** The
  organization invite always makes an ordinary agency (`is_admin: false`),
  and inviting is the console's only way to add one — the "Create an
  organization" form (set a temporary password in person) was removed;
  `POST /hosts` remains in the API; "Add a superadmin" (beside the Organization Admins heading on Organization Management)
  is its own form (what a superadmin can do, a pointer to KWHab's Team page
  for colleagues who should only maintain events — staff are normal
  admins — then an emailed invite with `is_admin: true`). The Organizations table only shows each tier — there is no
  promote / demote button (the API's `PATCH /hosts/{id} {is_admin}` remains). `ConsoleContext` carries `me` (the login) and `org` (the
  organization it acts for): **ownership comparisons read `ctx.org.id`,
  never `session.id`**, which is the person's own login when they're staff.
  The badge count lives there too (`pendingAccess`, `refreshPendingAccess`)
  so a page that decides a request can move it without a reload.
- **Three roles** (`models/host.can_manage_team`): a **superadmin** creates
  organizations (Organization Management: the page header, then two tabs —
  **Organizations** (a 24px heading, "Add a KWHab
  superadmin" and the primary **Add organization**, which opens a dialog
  with the organization name + **head's** email) and **Invitations
  waiting (N)**; each organization's row — its name a link — opens its
  team page, `/host/team?org={id}`); the organization's **head** —
  its own login, the account that invite creates — adds and removes its
  team (invite / withdraw / remove refuse anyone else with 403, a
  superadmin aside) and has the normal admin rights; **team members**
  (staff logins) post and manage the organization's events but not the
  team. The Team page and its side-panel entry are named after the
  organization ("{Org} team" in the nav, the org's name as the title,
  "Your organization's team. Every member can create or delete events." under it);
  rows say Head / Team member, and only the head (or a superadmin) sees
  the invite form, Remove and Withdraw.
- `/host/team` is the organization's logins: the shared one, each staff
  login, and staff invitations waiting (name + email → `POST /invites` with
  `org_id`; the accept page at `/host/invite/[token]` reads `staff` from the
  preview and creates the login under that org). A superadmin can pick any
  organization. `/host/analytics` is the grant-application numbers: KPI
  tiles, `components/host/WeeklyChart.tsx` (inline SVG, three validated
  categorical hues, crosshair tooltip, a table twin under a `<details>`),
  the per-program table (sortable), a date range (presets + custom; default
  the last 90 days), a superadmin org filter and Download CSV — a plain
  link to `/analytics.csv`, so the browser downloads it with the cookie.
  Console cards and the details page say "N people saved this event · M
  clicks" (`savedLine`, `saved_count`, never "going"; analytics says "Saved
  now") through
  `components/host/ConsoleCounts.tsx` (`EventOut.click_count`, filled only
  for a signed-in organizer).
- `/host/access` is special access: the org's groups (every org's, for a
  superadmin) beside the chosen group's members on Requests / Approved /
  Declined tabs (Declined also lists revoked). Only Revoke confirms; Archive
  surfaces the API's 409 in the modal. `components/host/AccessPicker.tsx` is
  the form's **Special access** box (light grey, a lock, no switch and no
  "Who can see this" heading): a Group picker whose first option, "None —
  everyone can see it", means public, else a group of the *program's*
  organization (`hostId`); **New group** opens a dialog (`NewGroupModal`),
  and **Add members** (beside a chosen group) opens `AddMembersModal`; both
  use `PeopleFields` — for a superadmin a searchable checklist of existing
  members (`GET /users`, which refuses anyone else; then it falls back),
  plus typed email addresses for everyone — the group's name plus people (up to 50,
  added with no approval through `addPeopleToGroup` — in at once with an
  account, invited without), then a summary; the new group is chosen for
  the event — and
  `components/host/PosterField.tsx` / `PosterSection.tsx` are the printable
  poster (`uploadPoster`, PDF or image) and the details page's QR code. The
  QR encodes the program's public page, never the poster file, and is drawn
  client-side with the `qrcode` package (SVG in the page, PNG on download).
  `Tag kind="access" detail={group}` is the "Special access" pill;
  `EventSummary` draws it in the shared tag row, so console cards and member
  surfaces show the same thing.
- Programs are cards, not table rows: `components/host/AdminEventCard.tsx` is
  the component sheet's "Admin – Listed Event" (square image, and beside it
  only the title, `host/PostedBy`, "Posted on Oct 18, 2026" (`created_at`)
  and "N people saved this event" — shown at zero too. No
  date, place, tags, ages or spots: those are on the details page, View
  more. Its icons follow the console's one icon rule (below)
  one square ⋯ button at the top right — over the picture's corner on
  a phone — opening a menu of Edit, Share (the share sheet) and Un-publish
  (red, archive icon — never a trash can: nothing is deleted); Edit and
  Un-publish only for the owner or a superadmin. Escape or a click away
  closes it, and **View more →** at the bottom right, and the **whole card** opens the details page — there is no View
  more button (the title link's `::after` covers the card; the tools sit
  above it on `z-10`), with a hover state — darker edge, faint fill, soft shadow).
  `/host/events` is centred, 1200px of content at most, wide margins. `ui/Tooltip` shows on
  hover and keyboard focus, is the control's `aria-describedby`, and closes
  on Escape — use it rather than `title` for icon-only buttons beside `components/host/PostedEvents.tsx`'s accordion
  `FilterPanel` (console-only groups first — Status, Your Events only, since
  All Events lists published events alone; Date posted, cumulative "Past 7
  / 30 / 90 days" or older; Posted by, the person or the organization —
  then the feed's dimensions) (`ui/Checkbox` rows; its reset row reads "No filters" so it
  isn't confused with the toggle), with a Your Events / All Events toggle. The panel is sticky under the
  console header (`lg:top-[97px]`, scrolling itself if taller than the window).
  **A filter matches every option a program is in** (`Dimension.all`,
  `bucketsOf` in `lib/dimensions.ts`): each of its topics under Topics.
  Price (Free / Paid), Registration Type (Drop-in / Registration required)
  and Event Type (In person / Virtual — no Youth any more) have fixed
  `options`, always offered even when no event uses one yet. `bucket` (one per program) is
  still what the member stepper and tags group on. The console says
  "event" throughout, never "program" (the printed poster, which members
  read, keeps the member app's word).
  Edit and un-publish show only for the owning organization or a superadmin;
  share and print for everyone. Un-publishing from the list or the details
  page goes through `components/host/UnpublishModal.tsx` — the pink-edged
  confirm plus `unpublishedToast` (title, "was successfully un-published",
  Undo → `restoreEvent`); the list patches its rows in place rather than
  refetching the calendar. There is no generated poster any more (the
  card's poster tool, "Print poster" and `PosterSheet` were removed); the
  agency's own uploaded poster and its QR code (`PosterSection`) remain.
  `/host/events/[id]` is a read-only details page that **mirrors the event
  form**: the same 5fr / 7fr columns, left column fields, right-column
  `Group`s (EventForm exports `Group`; its `.group-heading` is 20px on both
  pages), headings and field labels (14px, answers 14px too — on the
  details page the labels are medium weight and the answers regular, since
  no box sets the answer apart), and every
  field the form has — an empty one reads "None", "No limit", "Any" or
  "Everyone" rather than disappearing (`ReadField`, `IconList`). The
  organization is the header's subtitle — "Posted by …" here, "Posting
  under …" on create (`PageHeader subtitle`); the header's buttons share the
  title's row and don't wrap from `lg`. Header: Share (icon) / Print (icon) / Edit / Un-publish (just the word);
  the link reads "Sign-up link" or, for a drop-in, "External links" ("(optional)" on the form). **There is no Un-published tab any more**: Your Events lists the
  organization's un-published events after its published ones (from
  `GET /events/archived`, filtered to the org), every card tagged
  Published / Un-published (`EventStatus`), an un-published card's ⋯ menu
  offering Restore. **An un-published
  program opens there too**, for its organization or a superadmin, from
  "View more" on the Un-published tab: `GET /events/archived/{id}` (same
  rule as the list; the public `GET /events/{id}` still 404s), shown with a
  notice and **Restore** in place of Edit / Un-publish, and without Copy
  link, the poster or its QR code (its public page is gone). Its back arrow
  returns to `/host/events?scope=unpublished`, which now lands on Your Events. `/host/events/[id]/edit`
  shares `EventForm` with create.
  **The event's name is the page title** on every event page (28px,
  `.event-title`; the header's buttons on the title's row at the right,
  top-aligned). Under the title, `host/PostedBy` says who posted it and from where,
  with their picture: "Posted by Sam Lee · Karis Disability Services" for a
  staff login (initials avatar — organizer logins have no photo), just the
  organization with its logo for the shared login or an imported event —
  then "· Published on Oct 18, 2026" (`showPublished`, from `created_at`). Under that, still in the header, the
  saved count (`ConsoleCounts`: "N people saved this event · M clicks").
  `EventOut.created_by_name` / `created_by_picture` are filled for signed-in
  organizers only (one query per page in `_public_view`); members never
  see who on a team posted what. Beside the title a status tag (`host/EventStatus`, on
  `AdminTable`'s `Pill`) says where the event stands: **Draft** on create
  (nothing is saved until Publish — there is no server-side draft state),
  **Published** on edit and on a live event's details, **Un-published** on
  an archived one's. On the details page Share and Print are icon-only buttons
  with `ui/Tooltip`s, then "Edit" (pencil + word) and Un-publish. In the form it is typed right there: `EventForm`
  draws its own header (the page passes `header` — back link, subtitle,
  buttons), whose title is the name input (reads as a heading, shows it's
  editable on hover / focus, carries the required error); the form has no
  separate name box. The details page's title is `event.title`.
  **Layout (after a Sweatpals reference): no boxes, picture on the right.**
  From `lg` the create / edit form and the details page are two equal
  columns: every field on the left in `Group` sections (Description
  first, then Event details (date, time, where — the venue toggle beside its
  address / meeting link — cost and how people join, the paid details,
  who can see this, repeats), Event tags (topics, what it offers). No
  Who it's for section; the capacity is the optional "Attendee limit"
  under How people join) — a rule above each), the
  event picture on the right, 520px tall and `sticky` so it stays in view
  (`ImageDrop frameClassName`). One column below `lg`, the picture first.
  The buttons are top right in the header: Cancel (through the leave
  guard), Un-publish on edit (`UnpublishModal`, then back to the list with
  the Undo toast), and the primary Publish / Save at the far right.
  **`EventForm` is one page in two columns** (from `lg`; one column, same
  order, below): on the left, under an "Event details" heading (same size as
  the right column's group headings — on the details page too), the event
  image, date and time, where (the Virtual / In-Person toggle and its box
  on one row: "Address", required, or "Meeting link", optional — both are
  `events.location`; `lib/place.ts` shows a link as "Online" on every card;
  in the details (dialog / page) a virtual event's "where" row is **a link
  card to the meeting** — video icon, "Join with Google Meet / Zoom /
  Microsoft Teams / Webex" (`meetingApp`, by host) or "Join online", the
  address under it (`shortUrl`); `meetingUrl` also finds the first link in
  a pasted calendar invite; the meeting is no longer repeated in Links), and repeats; on the right `Group`s for Description, Cost & sign-up and Who
  it's for. **Topics and "What does it offer?" are the Event tags section** (topic
  chips, required — "Pick at least one topic."; then the access-need
  chips); Publish / Save submits straight away, no dialog. **There is no Details & links group** — the form has
  no Extra details or Printable poster field any more (an event that already
  has notes or a poster keeps them, and members still see them; the form
  carries them through unchanged). Cost has its own row — Free / Paid only, a label (Paid saves
  `pricing_model: custom`, note "Paid"; an event that already carries a
  structured price keeps it, hidden) — with a note beside it that the
  platform doesn't process payments and the cost is for display only. There
  are no "How is it paid?" options any more, then **How people
  join** on its own row with the **Sign-up link** beside it once Registration
  is chosen (a drop-in that already has a link shows it as Posting link),
  then, for Registration only (switching to Drop-in clears it), an
  optional **Attendee limit** — a switch (`limitOn`; off clears
  it) that reveals the number when on (`capacity` — drives the
  one-hour holds; members aren't shown spots); Repeats sits beside the
  Date on the same row (create only; Date alone when editing). The details page mirrors all of this.
  After How people join (and the attendee limit), still under Event
  details, are **External links (optional)** — `links` rows of label + address,
  the first always shown with a + button beside it (tooltip "Add a link")
  that adds a row, up to `LINKS_MAX` (3); later rows have ×, and once all
  three are showing the first row gets an × in place of the + too. The details
  page reads them back as "External links". **The console calls the topic list
  "Topics"** (form, filter, details page) — what the design called Activity
  Type. `events.activity_type` is something else: an unused "kind of event"
  (`lib/activities.ts`: Class, Workshop, …) with no UI, empty on every live
  program; the form only carries it through unchanged. (It was a six-step flow; the
  steps, the Review step and `FIELD_STEP` are gone.) Publish / Save is in the
  page header and at the bottom, for create and edit alike; submitting with something missing shows "Still needed: …" at the
  top (scrolled to) and each field's own message. The form carries
  `.form-dense` (`globals.css`): 14px text and 36px controls inside it only,
  so the shared TextField / Button / FilterChip keep the member app's large
  sizes. `useLeaveGuard` asks "Leave without saving?" for any link that
  leaves a changed form — the back arrow, the side panel, the logo, the
  account menu (a capture-phase click listener, since client-side navigation
  never fires `beforeunload`) — plus the browser's own warning on reload.
  Accounts stay table-first — `components/AdminTable.tsx` backs
  `/host/admins` (Organizations) and `/host/users` (Community Members). `/host/events`' search box
  fills the row beside its buttons (one row from `md`; `SearchField`'s grey
  is a half-strength `surface-subtle`). `AdminTable` also holds the
  console's field primitives (`Field`, `Select`, `TextArea`, `SearchField`,
  `controlClass`, `RequiredMark`) so a `<select>` or `<textarea>` gets the
  same box as `ui/TextField`; don't restyle a control inline.
- **Console outlines match the member app's:** every grey edge and divider
  (cards, fields, tables, menus, secondary buttons) is 1px `line-card`
  (#DCDCDC) — a `.console` rule in globals.css remaps `border-line`,
  `border-line-active`, `border-line/NN`, `border-fg-icon-muted` and the
  `divide-line*` classes; hover still darkens to `line`. Coloured edges
  (primary, danger, active tab) are untouched. Write the usual classes.
- **Console focus replaces the edge, not rings it:** a `.console` rule in
  globals.css draws every focus / focus-visible / focus-within outline 2px
  and inset (`outline-offset: -1px`, !important), so a focused field's
  border turns the focus blue instead of gaining a second ring 2–3px
  outside it. The member app keeps its big 3px outside ring.
- **One icon for the whole console:** every Lucide icon is 16px with a
  1.5px line (`globals.css`, non-scaling stroke) — buttons, side panel,
  menus, fields, cards, tags, counts. Large illustrations (`size-8` /
  `size-12`) keep their size, same line; `.icon-exempt` opts out (the
  checkbox tick). Don't size console icons one by one.
- **One smaller type and control scale for the whole console.** `AdminShell`
  puts `.console` on every console page, and `globals.css` maps the shared
  components' member-app sizes onto it: 12px small, 14px body (and tables),
  16px card/section titles and page leads, 20/24px headings, 30/36px page
  titles (`h1`), 36px controls; printouts
  (`.print-target`) are exempt. Write console markup with the normal
  Tailwind classes — the remap does the rest — and check a new page with
  the sizes in mind rather than adding one-off overrides. The member app
  has no `.console`, so its large accessible sizes are untouched.
- **Console form fields** (`globals.css`, under `.console`): every field is
  `.field` (TextField, AdminTable's `Field`, the event form's `Section`) with
  a `.field-label` — regular weight, `#4d4d4d`, lighter than answers and
  darker than placeholders. Spacing is one rule: 6px label→control, 16px
  field→field (any container holding fields), 12px inside a fieldset —
  except the event form, whose sections (`.event-group`) space their
  inputs and components 24px apart. A
  field's leading icon (`.field-icon`: date, time, place) is 16px, thin and
  grey, 10px from the edge; date and time boxes hide the browser's picker
  button and open the picker on click (`TextField`). **The event form's date is
  `host/DatePicker`** (not the browser's): a box reading "Mon, Dec 28,
  2026" opening a month calendar — chosen day in the cyan, today ringed,
  Today at the foot; arrows / Page Up-Down / Home-End / Enter / Escape.
  **Date is a card like Location's** (`DatePicker card`: the whole card
  opens the calendar — "Add date *" over "Choose a day, and whether it
  repeats" until a day is chosen, then the date over its repeat, e.g.
  "Fri, Dec 4, 2026" / "Monthly on the 4th" or "Does not repeat"), and **Repeats lives in the calendar popover**
  (`DatePicker extra`, create only): under the month, one Repeats menu
  like a calendar app's — "Does not repeat", then choices named for the
  date (`repeatChoiceLabel` in lib/recurrence: "Weekly on Tuesday", "Every
  other Tuesday", "Monthly on the 29th", "Annually on December 29") — and
  Done; with `extra`, picking a day keeps the calendar open. No count or
  "It keeps going" any more: a repeating event is `repeat_forever` (dates
  made up to the server's 104). The repeat line is `summary`.
  **Description is optional now** and the first row of that box: "Add
  description" over a placeholder (or "Description" over its first two
  lines); pressing it opens `host/DescriptionModal` (textarea, count
  bottom right, Save | Cancel; not a `<form>`). The server already allowed
  an empty description. The box carries `!gap-y-0` (the console spaces
  `.field`s 16px apart).
  **Registration is a card after Description, like Add date**: a + and
  "Add registration" / "Registration is currently not required for this
  event", or "Registration required" / "Sign up on The Belonging
  Collective · 20 spots". The whole card opens `host/RegistrationModal` —
  two steps ("Step N of 2": where people sign up, using `ChoiceCards` with
  the External website card's underlined link field; then No limit / Set a
  limit + How many spots); it's required only once saved, and the dialog's
  "Remove registration" (first step, once required) makes it a drop-in.
  A divider follows, before Paid event / Special access.
  (RegistrationModal is gone.)
  **Order: Date | Time (side by side from `sm`), Location, Description,
  Registration.** Time is its own card (`host/TimeCard`: "Add time *" /
  "Start and end time", then "2:30pm – 4:00pm" over the length; a panel
  with the start / end menus and Done) — the calendar has only Repeats now.
  **Description, Date, Location and Registration are separate cards**,
  12px apart (the wrapper puts a `line-card` edge on each; it was one box
  with lines between): both cards pass `flush` (no edge of their own); Location's map,
  notes and error sit inside the box, padded; errors show as text.
  **Start and end times are in the Date card's calendar too** (rows over
  Repeats, `TimeSelect inline`); the card's second line is "2:30pm –
  4:00pm · Monthly on the 4th" (`timeRange` + the repeat). The separate
  Time box below is gone. (Previously:) **Time is one box like the switch rows** (two rows, a light line between:
  clock + "Start time *" / "End time" on the left, `TimeSelect inline` —
  the time and a chevron, no box, its list opening right-aligned — at the
  right; errors under the box; no "Time" label over it).
  **The event form's start / end
  times are `host/TimeSelect`**: one menu each, every 15 minutes, like a
  calendar app — a button ("2:30pm") opening a scrolling listbox with the
  chosen time scrolled to the middle (arrows, Page / Home / End, Enter,
  Escape). The end time's list starts at the start time and says how long
  each makes it ("4:15pm (15 mins)", "5:00pm (1 hr)"), with "No end time"
  first. A time saved off the grid stays in the list. The event screens' information icons (a
  card's or the details page's date / time / place, the going and clicks
  counts, the filter groups) carry `.info-icon` and get the same look, 8px
  from their text; icons on buttons are actions and keep their size. In the event form the
  picture sits in a 300px-tall, full-width frame, cropped to fill
  (`ImageDrop square`); with no picture it is a plain grey 300px box with one "Upload image" button (drop still works).
  Editing passes `imageFallback={eventImage(event)}`, so an event without a
  cover of its own shows the picture members see (another of its images or
  the topic's stock photo). A picture in the form has one control: a dark,
  see-through **Replace image** button in its middle (dropping a file on it
  works too) — no Change / Remove under it. The create and edit pages have
  wider margins than other console pages and are centred (1200px content);
  the details page too. There is no
  "* Required" key over the form — the asterisks on the fields say it. The
  right column's dividers
  are `border-line/40`.
- Dense and staff-first — **deliberately not** the soft one-thing-at-a-time
  member idiom. Staff doing repetitive work want everything one click away;
  don't "harmonize" the two surfaces just because the sidebar went.
- Superadmin-only pages pass `requireSuperadmin` to `AdminShell`, which gates the
  page itself, not just the nav entry. The API refuses regardless.

### Shared
- **The brand is The Belonging Collective's own logo** (Option 2: the
  blue five-petal mark + the name), replacing KW Habilitation's logo
  everywhere it was: `components/Brand.tsx` (public / console / sign-in
  headers — the mark, `public/tbc-mark.png`, beside the name as real text
  in Helvetica Neue, 20/24px, so it's sharp and sizeable), the printouts (`PrintSheets`, `PrintPreview`), the emails'
  header (`core/mail.py`) — all `public/tbc-logo.png`, one transparent
  image — and the browser tab (`app/icon.png`, the mark alone). Both were
  cut from a 390px screenshot, so they're soft on Retina; swap in an SVG
  export when there is one. `public/kwhab-logo.png` is no longer used.
- **Every corner is 8px.** `tailwind.config.ts` resolves `rounded`,
  `rounded-sm` … `rounded-3xl` and the named `control` / `field` / `card`
  radii all to 8px, and the branded emails (`core/mail.py`) match.
  `rounded-full` stays round (avatars, the round tool buttons, badges,
  pills; the event cards' tool buttons are square now); the browser-tab icon keeps its own shape.
- **Dialogs fit the screen** (`Modal`, centred; on a phone its × sits on a
  white tile with a soft edge, since the picture runs under it): the panel is at most the
  screen's height less a margin and scrolls inside, and its button row is
  pinned to its foot on white with snug padding, and a soft edge over it
  only while the panel actually scrolls (`data-overflow`, set by Modal's
  ResizeObserver) — 12px
  over the buttons, half the panel padding under (`.modal-footer` in
  globals.css, `--modal-pad` = the panel padding). The footer is a dialog's
  last block when that block is nothing but buttons (or the last block of
  its form); `FormFooter` and the event details' `stickyActions` row carry
  `.modal-footer` themselves (scoped to `.modal-panel`, so a `FormFooter`
  on a page is a plain row). A last block mixing buttons with text or
  fields (the sign-in chooser, the share sheet) just scrolls.
- **One back control everywhere: `ui/BackButton`** — an arrow and its
  words ("← Back to events", "← Back"), a link or a button, on its own line
  **above** the title (`TitleWithBack`, or `PageHeader`'s `backHref`).
  Console pages, the All Saved Events panel, Profile, both forgot-password
  pages (`AuthPage` / `MemberAuthPage` take `back`) and every sign-up /
  log-in step on the `/signup` page (`AuthView.back`). **In a modal, back
  is a secondary button beside the primary one** (Back | Next, Cancel |
  Login, Go back | Continue — `FormFooter`): the in-feed sign-in sheet passes
  `backPlacement="footer"` to `MemberAuthFlow`, which then puts each step's
  back in its footer instead of `view.back`. No corner back links. (The
  tour's Back is a slideshow control, not navigation.)
- All HTTP goes through the single `api()` helper in `lib/api.ts`
  (`credentials: "include"` for the auth cookie). Image uploads use raw `FormData`
  via `uploadImage()` — never force `Content-Type: application/json` on those.
  Render errors with `apiMessage(err, fallback)`; `ApiError.message` is the raw
  body, so printing it directly shows people `{"detail": …}`.

## Gotchas / conventions
- **Passwords use `bcrypt` directly — do NOT reintroduce `passlib`** (crashes on
  bcrypt ≥4.1). Hashes are standard `$2b$`.
- **Icon keys were retired 2026-09-28.** Members sign in with email +
  password only (`POST /auth/signup/user`, `POST /auth/login/user`); the old
  `POST /auth/user` door is gone. The `users.icons` column remains because it
  is NOT NULL and half of `uq_users_username_icons`: `auth.new_member` still
  allocates a hidden set per username (`core/icons.random_icon_set`), and a
  rename re-allocates one. It is never returned by the API. Rows with
  `auth_type = 'icon'` predate the change and can't sign in until a superadmin
  sets them a password (or they reset one by email, if they had added one).
  The Postgres-backed rate limiting in `app/core/rate_limit.py` still guards
  every sign-in, sign-up, forgot, reset and care-link route.
- **Sessions are bound to the credential that opened them.** Tokens carry `cv`,
  a fingerprint of the password hash (`security.credential_fingerprint`), and
  `deps` re-checks it on every request. So a password reset, or a superadmin
  setting a member a temporary password, ends the sessions opened with the old
  one instead of leaving them live for the week a token lasts. Every place that
  mints a token must pass `cred_hash`, and `/auth/me` must apply the same check
  as the API — otherwise the UI shows a signed-in app where nothing works.
- `JWT_SECRET` has no default — the app fails fast if it's unset.
- DB engine uses `NullPool` + `prepare_threshold=None` for pgbouncer compatibility.
- **Nothing is deleted; things are archived.** Events, members *and organizer
  accounts* carry `deleted_at`, un-saving flips `event_attendees.status` to `removed` rather than
  dropping the row, and the `attendees` relationships deliberately have no
  `delete-orphan` cascade. Attendance counts are what nonprofits put in grant
  applications, so they have to outlive the event and the account. Every read
  path filters `deleted_at IS NULL`; add the filter when you add a query.
- **Saving is a bookmark — until the attendee limit is reached.** It never
  registers anyone. **With a `capacity`, once the saved rows reach it, a new
  save goes on the event's waitlist** (see "Waitlist" below). What `events.capacity` does is hold a spot for the first hour —
  see "Holds, member email, sharing" below. `EventOut.saved_count` ("N going")
  is public — shown to signed-out visitors too.
- **Member emails are unique over live rows only** (`uq_users_email_live` on
  `lower(email)`), the same rule as `uq_hosts_email_live`.
- **Special access is per group, not per event.** `access_groups` belong to
  one organization; `events.access_group_id` (null = public) restricts a
  program to members whose `access_memberships` row is `approved`. The rule
  lives in `app/core/access.py`: lists (`GET /events`, the saved list) are
  scoped — anonymous sees public, a member adds their approved groups, an
  organizer adds their own org's restricted programs, a superadmin sees all —
  but **every by-id route serves a restricted program to anyone**, so a link
  or QR code opens and the page can offer "request access". Saving is what
  needs approval (403 otherwise). Memberships are never deleted, they move
  between `requested | approved | declined | revoked`; a declined/revoked
  member re-requesting gets 409 and only the console can let them back in.
  Groups archive (`deleted_at`) and refuse to while live programs use them.
  **Organizations can also add people by email, with no approval step**
  (`POST /access-groups/{id}/people {emails}`, up to 50; `core/access_invites.py`):
  an address with a live member account is approved at once (whatever its
  earlier status); one without gets an `access_invites` row (migration
  `0028`) and is approved the moment an account is made with that email —
  `auth.new_member` calls `apply_pending`, so every way of creating a member
  picks it up. Both are emailed. `GET …/invites` lists the ones waiting to
  sign up, `DELETE …/invites/{id}` withdraws one (`revoked_at`). Console:
  "Add people" on a group, and a "Waiting to sign up" list under it.
  Member side: `ui/Tag kind="access"` (lock + group name) is drawn by
  `EventSummary`, so every surface carries it; `member/AccessAction` is the
  one control that stands in for Save until `access_status` is `approved`
  (`none` → Request access, `requested` → disabled "Request sent",
  `declined`/`revoked` → "Access not approved"). The public `/events/[id]`
  page is rendered without the viewer's cookie, so `EventActions` re-reads
  the event in the browser to learn their standing, and a signed-out request
  resumes through `/signup?next=…?access=1` the way `?save=1` does. Those
  pages set `robots: noindex`.
- **`lib/accessibility.ts` is the same idea for access needs.** The slugs sit on
  both `events.accessibility_tags` and `users.accessibility_prefs`, and matching
  is string equality, so one list drives the host picker and the member picker.
  Unknown slugs still match and still render (`tagLabel` prettifies them), so a
  tag added straight to the database is not lost — the vocabulary is expected to
  grow. `free` and `no_registration` are marked `derived`: they are written from
  the cost and drop-in answers rather than offered as chips, because asking twice
  is how the two answers end up disagreeing.
- **Topics live in the `categories` table (`slug` pk, `label`, `sort_order`,
  `deleted_at`), and the slug is the identity.** `events.categories` (with
  `events.category` mirroring its first entry), `users.interest_categories`
  and interest matching (`lib/feed.ts`, `FeedFilters`) all hold and compare
  **slugs**; the label is display-only. Superadmins rename, add and
  archive topics on `/host/topics` (no reordering there any more —
  `sort_order` stays as it is; the API still accepts it) (`GET /categories` is public; the rest is
  `require_admin`) — a rename changes what's printed and nothing about who
  matches, and archiving a topic that live programs use requires
  `reassign_to`, moving those programs *and* members' interests in the same
  transaction. A slug is minted once (`core/categories.slugify`, suffixed if
  taken) and never reused, even after archiving. Every write of a topic —
  event create/update, member sign-up, `PATCH /users/me` — goes through
  `require_live_slugs`, so a value typed by hand can never reach the database.
  On the frontend `lib/categories.ts` fetches the list once per page load
  (`useCategories()` for chips and pickers, `categoryLabel(slug)` for plain
  functions like `lib/dimensions.ts`); icon/colour per slug stay in that
  file, so a new topic gets a stable hashed colour and the fallback icon.
- **No emoji anywhere — every picture is a Lucide icon** (the app's one icon
  set). Topics (`categoryStyle(slug).icon`), access needs
  (`ACCESSIBILITY_TAGS[].icon`, `tagIcon`), profile emblems (`emblemIcon`) and
  the unused activity kinds hold a `LucideIcon`, drawn through `ui/Glyph`,
  which sizes it to the surrounding text (1em) — so the same chip works at
  14px in the console and 30px on the sign-up tiles. Lucide has no butterfly:
  the `butterfly` emblem (slug unchanged, it's stored) is a flower, labelled
  "Flower". Check a new icon exists in the installed lucide-react before
  using it. Migration
  `0022_categories` rewrote the stored labels to slugs (ignoring case and stray spaces) and
  keeps anything it doesn't recognise as-is (the archived demo programming's
  `Advice`/`Arts`/`Hangout`/`Food`) — don't add a free-text category input,
  and don't start a second list.
- The persisted field is `eye_tracking_enabled` but the hook is
  **`useHeadTracking`** (head pose, not gaze — webgazer was replaced). The column
  name is legacy; don't rename it expecting the hook to follow.

## Organization pages (`/o/{slug}`)
- **Every organization has its own page**: the member feed holding only its
  programs (`frontend/app/o/[slug]/page.tsx` → `EventsView space={…}`, which
  names the organization over the heading and passes `space.slug` to every
  `fetchAllEvents`). `GET /events?org={slug}` filters to that organization
  (`[]` for an unknown slug); `GET /hosts/spaces/{slug}` (public) is its name
  and logo, 404 if none. `hosts.slug` is minted once from the name
  (`core/org_space.unique_slug`, migration `0029_org_spaces`), organizations
  only — a staff login has none.
- **`hosts.in_shared_feed`** decides whether its programs also reach the
  shared feed at `/` — the unfiltered `GET /events` drops organizations with
  it false. New organizations start in the shared feed, and **the console
  has no control for it any more** (the onboarding choice and the
  Organizations table's "Their page" column were both taken out) — it is set
  through the API: `PATCH /hosts/{id} {in_shared_feed}`, or `in_shared_feed`
  on `POST /hosts` / `POST /invites` (`host_invites.in_shared_feed`). "Own page only" is how an agency tries the
  platform without the other agencies' programs. By-id routes are untouched,
  so a program's own link opens either way. The console's account menu links
  to the organization's page.

## Importing a calendar (`/host/import`, superadmins)
- **Bring an organization's existing calendar in as events** — KW Hab's
  Teamup community calendar (`https://ics.teamup.com/feed/ksakacjdxmrwoqtzym/0.ics`),
  or any iCal feed / `.ics` file (Google, Outlook). "Import events" on Event
  Management (superadmins only).
- **Preview, then commit — nothing is written until Import.**
  `POST /imports/calendar/preview {url | ics}` reads it
  (`core/calendar_import.py`: `fetch` — http(s), public addresses only, ≤ 5 MB;
  `parse` — pure, upcoming dates only, ≤ 104 dates and two years per program,
  using the calendar's own dates so skipped (EXDATE) and moved
  (RECURRENCE-ID) ones come through) and answers one row per program with
  its matched organization (`match_org`: exact, contained, or initials —
  "WRFN"), guessed topics (`guess_topics`, keywords → live slugs), a
  `restricted` flag (an audience "who registered" elsewhere, e.g. LEG Up!)
  and a likely duplicate (same organization, similar title, same day). The
  page maps each calendar organization once and each restricted audience
  once ("Audiences": "People who registered through LEG Up!" → a group of
  that organization — fills every matching row), then lets the superadmin
  untick rows and set each one's topic and special-access group. Preview
  re-reads the groups, so one made meanwhile is offered.
  `POST /imports/calendar/commit` creates them all-or-nothing: one row per
  date sharing a series_id, like a console repeating event; free unless the
  calendar tags it paid; drop-in; "Who: …" and any overflow of a long
  description under extra details; link lines as Important Links.
- Teamup's categories mix organizations with flags — "Free Community
  Events", "Paid Community Events", "Virtual Events" — which set cost and
  venue instead. Titles' trailing "(audience)" is dropped when it repeats
  the Who.
- New dependencies: `icalendar`, `python-dateutil` (requirements.txt). No
  migration.

## Signing up on the platform (`event_registrations`)
- **The details page (`/host/events/[id]`, Details tab) reads back in the
  form's cards** (`ReadCard` / `ReadRow` in the page — the same look, not
  buttons): Date ("Wed, Dec 30, 2026" / repeat) | Time ("1:00pm – 3:00pm"
  / "2 hrs"), Location (name / rest of the address, or "Join with …") and
  its map, Topics, Description, Registration ("Sign up on kwhab.ca · No
  limit" or "This event is drop-in only"), the Paid event / Special access
  box, and — only for older events that have them — Links and "What it
  offers". The picture stays on the right, square.
- **No External links field on the form any more**: links an event
  already has are carried through unchanged and members still see them.
- **No "What does it offer?" on the form any more** (access-need chips):
  tags an event already has are carried through unchanged, so members'
  "What you need" filter and the details' Accessibility chips only show
  older events' tags. **Topics is a card after Description** ("Add topics
  *" or "Topics" over the picked labels; Tag icon) opening
  `host/TopicsModal` (the chips, at least one, Cancel | Save) — there is
  no Event tags section any more, and the Special access switch has no explanatory note or
  "Group" label (`AccessPicker inline` hides it visually).
- **The form's sections: Event details, Event tags.** Registration is a
  row of the details box now (see below), not a section.
  Event details opens with the description (no Description heading), then
  the Date + Location box, a switch box of
  Paid event (the payments note under it while on) and Special access, then
  External links last. **Event registration**
  (same `Group` heading) has **its registration switch on the heading**
  ("Required" + switch at the right — `Group action`), then a box with
  the Attendee limit row, and, while registration is on, "Where do
  people sign up?" as its own block under the box.
- **Prototype: the organization picks where people sign up.** With
  Registration required on, the form asks **Where do people sign up?** — two
  choice cards: *On The Belonging Collective* (our `SignUpForm`, the Sign-ups
  tab) or *On our own website* (a required **Sign-up page** link, checked by
  `checkPostingLink`). Stored as `registration_mode` `internal` / `external`
  + `registration_url` (form value `signupWhere`; no migration). For an
  external one, every member Sign up goes through `openSignUp` →
  `RegisterConfirm` ("register on {site}" · Continue) → the site in a new
  tab → `SaveAfterRegister` on return; `AttendNote` names the site, and the
  console hides the Sign-ups tab and shows "Where people sign up".
- **Sign up happens here, not on an agency's site.** On an event that needs
  registering, every Sign up (feed card, list card, event dialog / page)
  opens `member/SignUpForm` over the page: **Name** and **Email** (filled in
  from the account when signed in; signed-out visitors can sign up too) →
  `POST /events/{id}/registrations` (`routes/registrations.py`, public,
  rate-limited per IP; one live row per email per event — a repeat answers
  `already: true`). A signed-in member's sign-up is also saved
  (`saveRegistered`), so it's in their list with reminders; the event page
  then says "You're signed up" with **Not Going** (`DELETE
  /events/{id}/registrations/me`, sets `cancelled_at`; the save stays).
  `GET /users/me/registrations` is the member's signed-up event ids;
  signed out, this browser's are kept in `lib/protoGoing`'s store. The
  organizer's registration link no longer drives the button — it stays in
  the event's Links. More fields set by the organization are planned.
- **Location is a card at rest (after Luma's)** — white, 1px `line-card` edge (grey on hover), the
  pin, "Add event location *" over "In-person location or virtual link";
  once set, the place's name over the rest of the address (or "Join with
  Google Meet" over the link). Pressing it swaps in the box below, focused;
  Enter or leaving it swaps back. Pressed, the card stays and a panel opens
  under it (Luma's): the box on top, then **Suggestions** — places near
  what's typed from Photon (`lib/placeSearch`, photon.komoot.io, OSM, no
  API key, biased to KW, 300ms debounce; a failure just means none) as
  "Name" over "street, city, ON postcode", stored as one string — then
  Recent locations, Virtual options ("Add a virtual meeting link") and a
  note about pasting a link. `splitPlace` splits at the first comma. Its meeting-link dialog isn't a `<form>`
  either (same nested-form reason as `AttendeeLimitModal`).
- **Where is one Location box** (`host/LocationField`, like a calendar
  app): "Enter location or virtual link"; what's typed decides the venue
  (a link or "online" → virtual, `looksVirtual`) — no Virtual / In-Person
  toggle. Focused, it offers the organization's recent in-person locations
  (from its events, newest first) and a note about pasting a meeting link
  (no "create a Zoom / Meet" — there's no integration). An in-person place
  shows a map under the box (debounced 700ms); a link says what members
  will see ("Join with Google Meet").
- **The event form asks one thing: a "Registration required" switch**
  (with Attendee limit under it while on), **above Cost** — no Drop-in /
  Registration toggle and no Sign-up link box any more (a link an older
  event has is carried through unchanged, and the details page shows it as
  "Registration link (older events)"). The details page mirrors it:
  Registration required Yes / No, then the limit, then Cost.
  **The form is 70 / 30 from `lg`**: the fields (Event tags last) on the
  left, the picture on the right — **square**
  (`ImageDrop frameClassName="aspect-square"`), not sticky — it scrolls
  with the page. The meeting
  link dialog is `Modal size="md"` (512px).
  The box's rows (`Switch labelFirst`: words left, switch right):
  Registration required — with **Attendee limit** in the same row under it,
  always shown but disabled until registration is on: no switch, its value
  ("No limit" / "25 people") and a pencil, opening `host/AttendeeLimitModal`
  (Save | Cancel, or Remove limit once set; not a `<form>`, since `Modal`
  isn't portalled and a nested form's Enter published the event) — Paid
  event (the payments note under it while on) and **Special access** (on:
  `AccessPicker inline` — the group picker, "Choose a group", New group /
  Add members; off is everyone). The grey Special access box is gone from
  the form (the picker's boxed form remains for other callers).
- **No sign-ups on past or sold-out events** (client feedback: old events
  still allowed sign-ups). `POST /events/{id}/registrations` answers 409
  once the event is over (its end, or start without one) or its live
  sign-ups reach `capacity` (counted under a row lock).
  `EventOut.signups_full` (routes/registrations.mark_signups_full, one
  grouped query, wherever `holds.annotate` runs) carries the second; the
  member app's `lib/signups.signUpClosed` → "past" / "full" swaps every Sign
  up button (feed card, list card, event dialog / page, public page's
  EventActions) for a disabled "Sign-ups closed" / "No spots left", `openSignUp`
  refuses with a toast, and All Saved Events doesn't flag them as needing a
  sign-up.
- **Saving an event that needs registering asks first** (list cards and
  the event page; `saveOrRemind` in EventsView → `member/SignUpReminder`):
  "Sign up too?" — "{org} asks people to sign up for {event}, so they know
  you're coming. Saving only adds it to your list." · **Sign up** (primary,
  opens `SignUpForm`) | **Just save**, with a "Don't remind me again"
  checkbox (`tbc.skip_signup_reminder` in localStorage, try/catch). Every
  time, until that's ticked.
- **All Saved Events flags a saved event that needs signing up and isn't
  yet**: an amber warning icon first in the card's icons
  (`CaregiverFeed needsSignUp`) — now a bare amber icon right after the card title, no box — tooltip "You haven't signed up yet. Sign
  up for this event to attend it."; pressing it opens `SignUpForm`.
- **All Saved Events' cards are like the list view's**: Share and Print in
  the ⋯ menu (`CardMenu`) and one worded button at the right — **Cancel
  registration** for an event the member signed up for
  (`CaregiverFeed isSignedUp` / `onCancelSignUp`), else **Un-save event**
  (both the danger style). The shared list page keeps its icons.
- **Console:** an event that needs registering has a **Sign-ups** tab
  (`?tab=signups`, `host/SignupsPanel`, owners only): name, email, date,
  Member / Guest, from `GET /events/{id}/registrations`.
- Migration `0030_event_registrations` (additive: a new table). Nothing is
  deleted; cancelling sets `cancelled_at`.

## Waitlist (attendee limit)
- **A full program waitlists new saves.** `routes/attendance.place` locks the
  event row and counts `saved` rows; at `capacity` the row is written as
  `waitlisted` (no hold), and the save answers `waitlisted: true`. Statuses
  live in `models/attendance.py` (plain text, no migration):
  `saved | removed | waitlisted | declined | waitlist_left`. Leaving the
  waitlist (the same DELETE as un-saving) is `waitlist_left`, not `removed`,
  so it never counts as a save; **analytics counts only `saved` and
  `removed` rows** as saves (`a.status IN ('saved', 'removed')` in every
  saves query). A declined member re-saving gets 409.
- `EventOut.is_full`, `viewer_status` (the signed-in member's own row) come
  from `holds.annotate`; `waitlist_count` is filled for its organization and
  superadmins only (`_public_view`).
- **Console:** the event's details page has a **Waitlist** tab (events with a
  limit, owners only; `?tab=waitlist`; `host/WaitlistPanel`):
  `GET /events/{id}/waitlist` (waiting and declined, oldest first) and
  `POST /events/{id}/waitlist/{user_id} {approve}` — approve makes it a save
  even past the limit (the organizer's call), decline marks it `declined`
  (approvable later). The member is emailed either way
  (`member_mail.send_waitlist_decision`).
- **Members:** `member/WaitlistAction` stands in for Save / Register — "Join
  waitlist" when full, "Leave waitlist" while waiting, a disabled "Not able
  to join" when declined — on the feed card, the event dialog and the public
  page (`EventActions`, which reads `viewer_status` in the browser). Tags
  "Full · waitlist" / "On the waitlist" (`eventTags`). Joining isn't a save:
  no fly-to-board, not in the saved list; a toast says the organizer will
  email. A caregiver's "Saving for" joins for the member, but the card shows
  the signed-in account's own standing.

## Holds, member email, sharing
- **Saving a program with a `capacity` holds a spot for one hour**
  (`event_attendees.held_until`, `core/holds.py`). Capacity never refuses a
  save: if the holds still running are under capacity the save gets one, else
  it is saved without. Un-saving clears it; re-saving after expiry can take a
  fresh one. `take_hold` locks the event row so two members can't both get the
  last spot. `EventOut.spots_left` = capacity − active holds (null without a
  capacity) and `held_until` is the viewer's own hold; both come from
  `holds.annotate` over the eager-loaded attendees, never off the row.
- **A member's email is their login** (`PATCH /users/me {email}` can change
  but not clear it). Unique over live rows, lowercased. It is also the channel
  for the day-before reminder (`GET /internal/reminders`, cron,
  `reminded_at` makes it once) and the change notice `update_event` sends when
  `starts_at`/`ends_at`/`location` move (`core/member_mail.py`, background).
- **Profile pictures** are a photo (`POST /users/me/avatar`, ≤ 2 MB, sniffed,
  same bucket as event images) or an emblem from `core/avatars.EMBLEMS`. One
  clears the other.
- **Shareable saved list**: `POST /users/me/share-link` mints `users.share_token`
  once; `GET /shared/{token}` is public and lists the member's upcoming saved
  *public* programs — special-access ones are excluded whoever holds the link.
- **Google Calendar: connected when configured, subscribed otherwise.** Both
  "Google Calendar" buttons (sidebar and All Saved Events) and the profile's
  card go through `lib/calendar.googleCalendarButton(Me.google_calendar)` — labelled **"Google Calendar"** by default (signed out,
  or connected) and **"Connect to Calendar"** while a signed-in member
  hasn't connected (`google_calendar !== "connected"`):
  - `available` / `connected` (GOOGLE_CLIENT_ID + GOOGLE_CLIENT_SECRET set):
    `GET /google-calendar/connect` → Google consent (scope
    `calendar.app.created` only — the app's own calendars, nothing else in the
    account) → `/google-calendar/callback`, which checks the signed `state`
    against the signed-in member, stores the refresh token Fernet-encrypted
    (key derived from JWT_SECRET) with the calendar it created ("The
    Belonging Collective"; migration `0025_google_calendar`) and lands on
    `/?calendar=connected|cancelled|failed` for the toast. `core/gcal.sync_member`
    then makes that calendar match `saved_events()` — insert / update /
    delete, only events carrying our `tbcEventId` mark — after every save and
    un-save (`gcal.after_save`, caregiver routes included: the row is the
    member's), after an organizer's edit / archive / restore
    (`sync_event_savers`), and daily from the reminders cron
    (`sync_everyone`). Event ids are `tbc` + the UUID hex, so a re-save
    restores the same event (Google's 409 on a cancelled id → PUT confirmed).
    Google failures are logged, never fail a save; a revoked grant
    disconnects quietly. `DELETE /users/me/google-calendar` deletes the
    calendar and revokes. Calendar scopes are sensitive: until Google verifies
    the app it runs in Testing mode — listed test users only, and their
    grants lapse after 7 days (sync then disconnects and the button offers
    Connect again). **Reconnecting reuses the calendar, never adds a second
    one:** `google_calendar_id` is kept after a revoke or a delete that
    failed (only the refresh token decides "connected"), because our scope
    can't list calendars — that id is the only way back to it. While
    connected, the subscription feed below serves no events, so a feed the
    member subscribed to earlier doesn't show every program twice.
  - `off` (unconfigured): subscribe-by-URL. `POST /users/me/calendar-feed`
    mints `users.calendar_token` once (migration `0024_calendar_feed`) and the
    tab goes to Google's subscribe page for `webcal://…/calendar/{token}.ics`
    — the same `saved_events()` list, followed on Google's own refresh
    (hours). Deliberately not the share token, which is public. A second
    press must not list it twice: the feed stamps `calendar_feed_fetched_at`
    when fetched (migration `0026`), and while that is under three days old
    the POST says `subscribed`, so the button opens Google Calendar with an
    "Add it again" toast instead of Google's Add page.
  A caregiver viewing someone else's list gets that member's `.ics` download
  either way. **No per-event calendar button** on any member surface (list
  cards, event dialog, event page) — saving is how an event reaches the
  calendar; only the public `/shared/[token]` page keeps Google's prefilled
  "add event" link per program, for people without an account.

## Caregivers and care links (support, not proxy)
- A **caregiver** is a password member account with `users.is_caregiver`
  (set at sign-up via `is_caregiver` on `POST /auth/signup/user`, or by
  accepting a caregiver invitation — never switched afterwards; the profile lists "People I support" for an
  account that is one). **The member keeps their own account and their own
  credential**; a caregiver never signs in as them. `care_links(caregiver_id,
  member_id, created_at, removed_at)` (migration `0021_caregivers`,
  `models/care.py`) is the only user-to-user relation. Unlinking sets
  `removed_at` from either side (`DELETE /users/me/care/{member_id}` or
  `DELETE /users/me/caregivers/{caregiver_id}`); re-linking clears it. Never
  delete the row.
- **Linking is the member's consent.** `POST /users/me/care/links` takes the
  member's *own* email + password (`auth.member_by_credential`), and
  `POST /users/me/care/members` creates the member's account on the spot
  (name, email, password) through the same `auth.new_member` every door uses.
  Both are rate-limited like sign-in, on the same identity keys
  (`auth.credential_identity`), so guessing a member's password here costs
  what guessing it at the door does.
- **The member can start it too: caregiver invitations** (`care_invites`,
  migration `0027`). **Community members only** — a caregiver account gets
  a 403, and its profile shows "People who support me" only if people were
  linked to it before it became a caregiver (Remove / Withdraw, no Invite).
  Profile → "People who support me" → Invite a caregiver: `POST /users/me/caregivers/invites {email}`
  mails `/care/invite/{token}` and returns the link once (token stored as a
  hash, 14 days, re-inviting an address replaces its waiting invite).
  `GET /care-invites/{token}` previews it ("Sam R." + the invited email);
  `POST /care-invites/{token}/accept` links the signed-in account **only if
  its email is the invited one**, and turns it into a caregiver account.
  The member withdraws an unanswered invite with
  `DELETE /users/me/caregivers/invites/{id}` (`revoked_at`, never deleted).
  Ending a link is the same two routes as above, whichever door made it.
- **Duplicate-account nudge** (`lib/knownDevice.ts`): a successful member
  sign-in or sign-up stores a masked hint (`j•••@gmail.com`) in
  `localStorage` (`tbc.known_account`); the sign-up flow's account-type step
  then offers "Log in instead" / "Forgot your password?" first. Browser-only,
  never the full address.
- **Saving for a member is the member's row.** `routes/care.py` calls the
  same `attendance.save_event` / `unsave_event` the member's own routes use,
  with the member as the user — so the hold is the member's spot and special
  access is the member's approval (403 if they aren't approved, whatever the
  caregiver's standing). Every care route goes through `_member_for`, which
  403s without an active link to a live member.
- `UserOut` / `GET /users/me` carry `is_caregiver`, `care` (the members this
  account supports) and `caregivers` (first name + last initial only — the
  member sees who can save for them, not the caregiver's full name or
  email). `/auth/me` echoes the same three. `GET /users` (console) eager-loads
  the links; add `selectinload` to any new list that returns `UserOut`.
- **Reminders ride along**: `member_mail.send_reminders` mails each linked
  caregiver with an email one message per run, grouped by member, for the
  members' programs starting tomorrow. It uses the member's `reminded_at`
  stamp — the caregiver copy goes out after the stamps commit, so a run that
  dies loses today's copy rather than sending anyone's twice. Members without
  an email now appear in the query (their caregiver may have one); their rows
  are stamped like everyone else's.
- Frontend: the "Saving for: Me ▾ / Sam R." switcher in `FeedHeader`
  (`CareSwitcher`, only for a caregiver with links) sets `careFor` in
  `EventsView`; `attend`, `unsave` and `syncSaved` read it through a ref, so
  **every save path still ends in `flyToDrop` → `attend`** and saves for whoever
  is selected. The sidebar, "All Saved Events" and the `.ics` show that
  member's list (`owner` / `calendarUrl` props); "Link to my list" is hidden
  there because the share link is the signed-in account's own. Default is
  "Me", reset on sign-in/out. `member/CareLinkForm` (create: name + email +
  password; link: email + password) is shared by the sign-up flow's "I'm a
  caregiver" path and `/profile` ("People I support" / "People who support
  me").

## Roles and admin tiers
- **members** — email + password (`POST /auth/signup/user`,
  `POST /auth/login/user`; `components/member/MemberAuthFlow.tsx` is the
  chooser → sign-up / log-in flow, wrapped by `LoginOverlay` in the feed and by
  `/signup`), the `/` + `/events` experience. A member may also be a caregiver
  — see above.
- **admins** — hosts with `is_admin = false`. Create and manage only their own
  programs.
- **superadmins** — hosts with `is_admin = true`. Manage any program, plus member
  accounts and other admin accounts. `require_admin` in `app/api/deps.py` gates
  these, and it reads the tier from the DB, not the token.

**Organizations and staff logins share the `hosts` table.** An agency's own
row (`org_id` null) is its shared login and the owner of everything —
`events.host_id`, `access_groups.host_id`, invitations. A **staff login**
(`org_id` set) is one person at that agency with their own name, email and
password; the agency can keep the shared login, add staff logins, or both.
Everything a staff login does is done *as the organization*:
- `org_id_of(host)` in `app/models/host.py` (`host.org_id or host.id`) is
  what **every ownership check** compares against — events create / edit /
  archive / restore, `core/access.py` scoping, access groups, invites,
  analytics. Programs keep `host_id` = the organization;
  `events.created_by_host_id` records which login posted it (attribution,
  not ownership).
- **A staff login is never a superadmin** — not even at KW Habilitation:
  `Host.is_superadmin` is the organization row's `is_admin` and always false
  for a staff row, so someone added to KWHab's Team maintains KWHab's events
  like any agency's staff (no Organization / Member Management, Topics or
  Import). Superadmins are added on purpose ("Add a superadmin").
  `deps.load_live_host` loads the org alongside the login (and treats a
  login whose org is archived as archived). Use `is_superadmin`, not the
  `is_admin` column, when deciding what a caller may do.
- Staff join by **invitation**: `POST /invites` with `org_id` + `name` (any
  login of that org may send one, a superadmin for any org; the mail and the
  accept flow are the same as an organization invite), `GET /hosts/team`
  lists the org's logins and pending staff invites, `DELETE /hosts/team/{id}`
  archives one staff login. `GET /hosts` (superadmin) nests `staff` under
  each organization. Staff reset passwords by email like any organizer.

**There is no host signup route.** It existed and was open to the internet;
superadmins now create organizer accounts via `POST /hosts` or by issuing an
invitation (`/invites`), and `/host` is sign-in only. Don't add one back.

## Analytics
`GET /analytics?from=&to=&host_id=` (and `/analytics.csv`, same params) are
the adoption numbers agencies put in grant applications: totals (saves,
unique members who saved, registration-link clicks, programs posted), a
weekly series of the same, and a per-program table (title, first date, org,
saves, currently going, clicks). A plain organizer gets their own org
whatever `host_id` says; a superadmin passes `host_id` or omits it for all.
Weeks are Monday-start in America/Toronto; the default range is the last 90
days. Two counting rules, both deliberate: **saves count every attendance
row created in the range, `removed` ones included** — a save that happened
still happened, and un-saving only flips the status; and **nothing filters
on `deleted_at`** — a program un-published since still counts for what
happened while it was up, and the table marks it `archived`. A repeating
program is one posting (`coalesce(series_id, id)`). Everything is
aggregated in SQL in `app/api/routes/analytics.py`; keep it that way.

**One event's numbers** are the Analytics tab on its details page
(`/host/events/{id}?tab=analytics`, `host/EventAnalyticsPanel`), from
`GET /events/{id}/analytics`: all time since it was posted, the whole
series — going, saves, unique savers, clicks, saves and clicks per week
(`WeeklyChart keys`), and a By date table for a repeating event. Same
counting rules. Its organization and superadmins only (403 otherwise), so
the tabs only show for them; an un-published event answers too.

## Account recovery
Both doors reset by email, the same way: a single-use token stored as a
SHA-256 hash, expiring in an hour, issued (row + mail) on a background task so
the response time doesn't say whether the address exists. `forgot` answers
identically whether or not the address has an account — keep it that way,
including on the error paths. Rate-limited per address (5) and per IP (20).
- **Members**: `/auth/forgot` → `/auth/reset` (`member_password_resets`,
  migration `0023`), pages `/forgot` and `/reset/[token]`, linked from the
  log-in step as "Forgot your password?". The other way in is a superadmin on
  `/host/users` using **Set password** (`POST /users/{id}/set-password` with
  the email): a temporary password is generated and shown once to read out,
  the old credential and its sessions end. That is also how a legacy
  `auth_type = 'icon'` account (flagged "No password yet") gets in. Adding a
  member from the console (`POST /users`, name + email) works the same way.
- **Organizers**: `/auth/host/forgot` → `/auth/host/reset`. This exists
  because the sole superadmin previously had no way back in at all.

Two invariants worth knowing before touching `app/api/routes/hosts.py`:
- **Removing an admin archives the account, its programs and its staff
  logins.** `Host.events` cascades `delete-orphan`, so a plain
  `db.delete(host)` would destroy programs members have already saved. It
  used to reassign them to the acting superadmin instead, which kept them
  visible but filed one agency's work under another's name — so both now get
  `deleted_at` and the programs stay attributed to the organization that ran
  them; the org's staff logins are archived in the same statement, since a
  person can't act for an agency that has left. Removing a staff login
  (`DELETE /hosts/team/{id}`) archives just that row. `hosts.email` is unique
  over live rows only (`uq_hosts_email_live`), so an archived account
  releases its address and an agency that left can be invited back under it.
- **At most three superadmins** (`core/superadmins.MAX_SUPERADMINS`), waiting
  superadmin invitations included: `require_seat` 409s on `POST /hosts`
  with `is_admin`, promoting through `PATCH /hosts/{id}`, sending a
  superadmin invite, and accepting one (live superadmins only, since that
  invite is one of the waiting). "Add a superadmin" is disabled at three (with a note saying why).
- **A superadmin can't demote or delete themselves — or their own
  organization.** The guards compare the target against both `current.id` and
  `org_id_of(current)`, so a staff login of a superadmin org can't archive or
  demote the org it signs in through. That refusal is what keeps at least one
  superadmin in the system — you can only remove someone else's rights, so
  your own survive. `_superadmin_count` counts organizations only.

## Status
**https://the-belonging-collective.vercel.app is live and public.** Both of the blockers this
section used to list are fixed, and the fixes were dashboard settings, so
nothing in the repo records them — verify against the deployment, not the code:

- SSO protection is scoped to **preview** deployments only, so production is
  reachable without a Vercel login. Preview URLs still 302 to the login wall;
  that is deliberate, don't share one with the agencies.
- `DATABASE_URL` on Vercel uses the **:6543 transaction** pooler, so the
  serverless backend reaches Supabase. `/api/health`, `/api/events` and the
  server-rendered `/events/{id}` all answer 200 against real data.

Re-check with `curl https://the-belonging-collective.vercel.app/api/health` before assuming
either has regressed; a stale "it only runs locally" belief here has already
cost one wrong diagnosis.

**Data.** The 37 real programs from `KWHab_Event_Test_Data.xlsx` are imported as
273 dated occurrences across the six agencies (Extend-A-Family, Karis Disability
Services, WRFN, Independent Living, Developmental Services Ontario, KW
Habilitation). The earlier seeded demo programming is archived, not deleted —
it used four categories (`Advice`, `Arts`, `Hangout`, `Food`) that predate the
real taxonomy and so could never match anyone's interests. Every live event now
carries a category from `CATEGORIES`; keep it that way, and don't un-archive the
demo rows without re-filing their categories first.
