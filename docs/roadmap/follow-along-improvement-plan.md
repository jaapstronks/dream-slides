# Follow-along foundation + interactivity plan (polls, likert surveys, trivia)

Roadmap note: the roadmap index is `docs/roadmap/roadmap.md`.

Date: 2025-12-20  
Repo: `presentation-system`  
Goal: make `/follow/:presentationId` the **single audience surface** where people can (a) follow the current slide and (b) participate in **polls/surveys/trivia**, with **results appearing live on screen** (presenter view), without destabilizing presenter/editor.

This doc started as a “remove polls to harden foundation” plan. That foundation work is now largely in place; this updated version reintroduces interactivity **inside follow-along** (no separate audience mini-app), and extends it to **Likert-style questions** and **trivia**.

## Progress (implementation notes)

Last updated: 2025-12-23

- **Phase 0 — lifecycle discipline**: ✅ done

  - Added shared slide lifecycle helpers:
    - `client/lib/slide-render.js`: `cleanupSlideRuntimes()` + `mountSlideInto()`
  - Switched slide mounting to consistently use the helper (and always cleanup):
    - `client/views/follow.js`
    - `client/views/notes.js`
    - `client/views/editor/editor-controller.js`
    - `client/views/presenter.js` + `client/views/presenter/deck-controller.js`

- **Phase 1 — runtime contract groundwork**: ✅ done (basic version)

  - Live session state now carries `slideType` (so follow can decide behavior without scanning all presentations):
    - `server/storage/present-sessions.js`
    - `server/routes/api/present-sessions.js`
    - `client/views/presenter/session-state.js` (posts `slideType` with session state)
  - Follow public APIs now include `capabilities` (server-side computed):
    - `server/routes/api/follow/state.js`
    - `server/routes/api/follow/presentation.js`
    - `server/routes/api/follow/questions.js`
  - Follow SSE `status` payload now includes `capabilities` (fast audience reaction):
    - `server/routes/api/follow/events.js`
    - `server/routes/api/follow/questions-events.js`
  - Follow client now **hides Q&A completely** when `capabilities.canUseQa === false` and stops Q&A SSE/polling:
    - `client/views/follow.js`

- **Phase 2/3/4 — follow-native poll interactions (v1)**: ✅ done

  - New session-scoped interaction storage + persistence:
    - `server/storage/interactions.js`
    - `server/data/interactions/`
  - New follow-native public endpoints (no `/poll/*`, no `/api/polls/*`):
    - `GET  /api/follow/:presentationId/interactions/current`
    - `GET  /api/follow/:presentationId/interactions/:slideId/state`
    - `POST /api/follow/:presentationId/interactions/:slideId/vote`
  - New presenter control endpoints:
    - `POST /api/present-sessions/:sessionId/interactions/:slideId/open`
    - `POST /api/present-sessions/:sessionId/interactions/:slideId/close`
    - `POST /api/present-sessions/:sessionId/interactions/:slideId/reset`
  - New present-session SSE event (piggybacks on existing SSE; no extra EventSource):
    - `interactionState` broadcast via `server/storage/present-sessions.js`
    - Follow + presenter clients subscribe via their existing session SSE connections
  - Follow now renders a poll UI when `capabilities.interaction` is present:
    - `client/views/follow/interactions.js`
    - `client/views/follow.js`
  - Presenter poll slide renders live results and has open/close/reset controls:
    - `shared/slide-types/types/poll-slide.js`
    - `client/views/presenter/interactions.js`
    - `client/views/presenter.js`

- **Phase 2/3/4 — follow-native likert interactions (v1)**: ✅ done (includes `likert-slider-slide`)

  - Interaction engine now supports `type: 'likert'` (same session-scoped model as poll):
    - `server/storage/interactions.js`
  - Follow endpoints now serve Likert definitions + accept votes on `likert-slide`:
    - `server/routes/api/follow/interactions.js`
    - `server/routes/api/follow/helpers.js` (capabilities: dominant interaction)
  - Presenter controls (open/close/reset) now work for Likert too, and presenter renders live results on-slide:
    - `server/routes/api/present-sessions.js`
    - `shared/slide-types/types/likert-slide.js`
    - `client/views/presenter/interactions.js`
    - `client/views/presenter.js`
  - Follow interaction UI renders Likert options with stable “voted” state across SSE updates:
    - `client/views/follow/interactions.js`
    - `client/styles/base/04-editor-and-misc/70-follow.css`
  - Likert slide styling (shared slide CSS):
    - `client/styles/slides/03-components/10-poll.css`

- **Phase 2/3/4 — follow-native feedback interactions (v1)**: ✅ done

  - Follow endpoints serve feedback definition + accept submissions:
    - `server/routes/api/follow/interactions.js`
    - `server/storage/feedback.js`
  - Follow interaction UI supports feedback textarea + stable local draft caching:
    - `client/views/follow/interactions.js`
    - `client/views/follow/interactions/*`

- **Phase 4 — remove old poll feature (product + code)**: ✅ done (feature removed), 🟡 cleanup remaining
  - Standalone poll audience route removed:
    - Removed `/poll/:pollId` client route + view (`client/lib/router.js`, `client/app.js`, deleted `client/views/poll.js`)
    - Removed server-side SPA static handler for `/poll/*` (`server/routes/static.js`)
  - Poll public APIs removed:
    - Removed `/api/polls/*` from API router (`server/routes/api/index.js`)
    - Deleted `server/routes/api/polls.js`
  - Poll storage removed:
    - Deleted `server/storage/polls.js`
  - Poll slide made non-interactive (back-compat placeholder; no QR/no SSE):
    - `shared/slide-types/types/poll-slide.js`
    - Removed poll runtime initialization (`client/lib/slide-render.js`, `server/utils/embed-html/template.js`)
  - Known legacy leftovers (dead/unwired today; to be migrated in the new plan):
    - ✅ cleaned up: removed remaining `/poll/:pollId` link output from `likert-slide`
    - ✅ cleaned up: removed dead `client/lib/likert-slide-runtime.js` that still connected to `/api/polls/:pollId/events`

## Executive summary

- **Decision direction**: polls/surveys/trivia are **follow-native**. There is no separate audience mini-app (`/poll/*` stays removed).
- **Foundation requirements**:
  - **No memory leaks** (slide runtimes must always be cleaned up).
  - **Presentation + session scoped data** (no scanning across all decks to resolve runtime behavior).
  - **Multiple mobile experiences** for a single “current slide”: translated slide, captions/text-only, zoom-focus, audio/read-aloud (later), interactive widgets.
  - **Interaction prioritization**: Q&A must move out of the way when a slide has a dominant interaction mode (poll/likert/trivia), but remain accessible.
- **Immediate hardening already applied**:
  - Follow-along now calls slide `__sbCleanup()` before replacing slide DOM, preventing leaked SSE streams and leaked window listeners. File: `client/views/follow.js`.

## Decisions locked in (from discussion)

- **Sessions**: **one live session per presentation** (no parallel sessions).
- **Interaction reset**: **manual reset** only, with a **warning** on presenter start when existing interaction results are present (reset or continue).
- **Captions**: template-based per slide type, with **presenter overrides**, and **automatic translation** (existing i18n approach).
- **Q&A visibility**: when a dominant interaction mode is active (poll/likert/trivia), **hide Q&A** completely; it returns when the dominant mode ends (no drawer/tab UI).

## Current state (what’s implemented today)

Audience entrypoint:

- `/follow/:presentationId` is the only audience route.
- It shows either:
  - **stage: slide** (thumb-scaled slide preview), or
  - **stage: dominant interaction** (poll/likert/feedback), hiding Q&A entirely while active.

Core public APIs in use (no auth required):

- **Follow state + SSE**
  - `GET /api/follow/:presentationId/state`
  - `GET /api/follow/:presentationId/events` (SSE; includes `status` with `capabilities`)
- **Q&A**
  - `GET /api/follow/:presentationId/questions`
  - `POST /api/follow/:presentationId/questions`
  - `POST /api/follow/:presentationId/questions/:questionId/upvote`
- **Interactions (poll/likert/feedback)**
  - `GET  /api/follow/:presentationId/interactions/current`
  - `GET  /api/follow/:presentationId/interactions/:slideId/state`
  - `POST /api/follow/:presentationId/interactions/:slideId/vote`
  - `POST /api/follow/:presentationId/interactions/:slideId/feedback`

Presenter/control APIs (auth required in production environments):

- `POST /api/present-sessions`
- `GET/POST /api/present-sessions/:sessionId/state`
- `GET /api/present-sessions/:sessionId/events` (SSE; includes `interactionState` events)
- `POST /api/present-sessions/:sessionId/interactions/:slideId/open|close|reset` (poll/likert/feedback)

## Remaining improvements (updated)

### P0 — hardening / cleanup

- **Confirm / finish “existing results” warning on presenter start** (if not already wired in UX).
- **Doc + code consistency pass**: remove any remaining unused poll-era artifacts and keep this doc aligned.

### P1 — trivia (not implemented yet)

- **Add `trivia-slide`** (slide type + follow UI + presenter results + reveal)
  - Server: extend interaction storage to support `type: 'trivia'` (including correct answer + reveal)
  - Follow: render trivia voting UI
  - Presenter: reveal/hide and live results

### P2 — audience captions / text-only (not implemented yet)

- Deterministic, template-based captions per slide type + presenter override + translation (see “Optional later” section below).

### P3 — zoom/focus mode (not implemented yet)

- Mobile zoom/pan UI + optional author-defined focus regions (see “Optional later” section below).

### P4 — reactions (not implemented yet)

- Lightweight “live reactions” stream with rate limiting (separate from polls/likert).

## Principles (non-negotiable)

- **One audience route**: `/follow/:presentationId` is the entry point for audience devices.
- **Everything is tied to the presentation and the live session**:
  - “What is the current slide?” comes from a live session state (`present-sessions`).
  - “Can the audience interact right now?” is derived from live session state + current slide.
- **Explicit lifecycle boundaries**:
  - “Live session” is the unit that controls availability + state retention.
  - Storage has explicit reset semantics (e.g. “reset poll votes for the next run”) rather than time-based surprises.
- **Slide DOM runtimes must be fully disposable**:
  - any runtime must register cleanup and be terminated when slide DOM is replaced.

## Target architecture

### 1) Audience session model (foundation)

We need a clear model that everything (captions/zoom/Q&A/polls) can hang off.

- **Presentation**: immutable ID + deck content versions (including i18n versions).
- **Live session** (existing concept): created when presenter starts presenting; contains:
  - current slide/step state
  - start/end timestamps
  - capabilities (what audience modes are available right now)
  - per-session interaction state (e.g. poll votes)

Audience endpoints should resolve **only from `presentationId` → current live session (if any)**. No feature should need to scan other presentations.

#### Presenter multi-window behavior (same device / accidental tabs)

Even with “one live session per presentation”, presenters may accidentally open multiple presenter windows/tabs.

Target behavior:

- Any presenter window can control the session **only if it holds a valid control token** (or whatever control auth you already have in `present-sessions`).
- Multiple open presenter windows should not destabilize follow-along:
  - state updates should be idempotent (“last write wins” for slide index/step state).
  - background/inactive tabs may keep sending periodic keepalives; server should tolerate this.
- Prefer to surface a friendly UI hint in the presenter if another controller is active (optional, later).

### 2) Audience experience modes (mobile UX foundation)

Follow-along should present a unified “stage” that can switch between modes:

- **Mode: slide**: render current slide (as today).
- **Mode: captions / text-only**: alternative content optimized for mobile readability and accessibility.
- **Mode: zoom/focus**: audience can zoom/pan, optionally with presenter-provided “focus regions”.
- **Mode: audio** (later): read-aloud, language-selectable; likely generated progressively/cached.
- **Mode: interactive module**: a slide-specific interaction UI (poll/mcq/etc.) that can take over the main area.

Critical: the presenter screen and the audience screen may show **different representations** of the same slide (or related content). This should be a first-class, explicit design rather than a hack.

### 3) Interaction prioritization and layout rules

Define a deterministic policy:

- If the current slide declares a **dominant interaction mode**:
  - the audience stage switches to that mode automatically
  - **Q&A is hidden** (no competing UI on small screens)
- Otherwise:
  - default to slide mode
  - Q&A remains visible as a panel (current behavior)

This ensures poll-like features don’t “fight” with Q&A for screen space or attention.

## Updated interactivity plan (polls + likert surveys + trivia)

### What “done” looks like

- Audience joins only via `/follow/:presentationId` and can answer the **current** interactive slide.
- Presenter sees **live results on the presenter screen** (in-slide), without needing a separate poll route.
- Interactions are **session-scoped** (`{ sessionId, slideId }`) and persist across reconnects.
- Presenter controls **open/close/reset**; reset is manual and guarded by a warning on presenter start.

### Interaction model (authoritative on the server)

- **Interaction instance key**: `{ sessionId, slideId }` (not `pollId`)
- **Types (v1)**:
  - `poll`: multiple-choice (A/B/C/D…)
  - `likert`: scale / rating (2–10 labels)
  - `feedback`: free-text prompt (textarea)
- **Types (next)**:
  - `trivia`: multiple-choice + correct answer + optional points/scoring
- **Audience device identity**:
  - Use a lightweight per-device cookie (similar to Q&A’s `sb_qa`) so we can enforce “one vote per device” and allow “change my answer”.

### Storage + APIs (follow-native)

Create a dedicated storage module (separate from Q&A) and keep it session-scoped:

- **New module**: `server/storage/interactions.js`
- **Persistence**: `server/data/interactions/` (implemented; JSON per session)

Audience endpoints (resolve `presentationId → live sessionId`):

- `GET  /api/follow/:presentationId/interactions/current`
  - returns `{ status, presentationId, sessionId, slideId, slideType, capabilities, interaction? }`
- `GET  /api/follow/:presentationId/interactions/:slideId/state`
  - returns aggregate state (open/closed + totals + reveal flags)
- `POST /api/follow/:presentationId/interactions/:slideId/vote`
  - `poll`/`trivia`: `{ optionIndex }`
  - `likert`: `{ optionIndex }` (keep consistent with other types)
- `POST /api/follow/:presentationId/interactions/:slideId/feedback`
  - `feedback`: `{ text }`

Presenter/control endpoints (session-scoped; same auth model as other presenter controls):

- `POST /api/present-sessions/:sessionId/interactions/:slideId/open`
- `POST /api/present-sessions/:sessionId/interactions/:slideId/close`
- `POST /api/present-sessions/:sessionId/interactions/:slideId/reset`
- Trivia-specific:
  - `POST /api/present-sessions/:sessionId/interactions/:slideId/reveal`
  - `POST /api/present-sessions/:sessionId/interactions/:slideId/hide-reveal`

### SSE (single stream; no extra EventSources)

Broadcast interaction changes over the **existing present-session SSE**, so both presenter and follow can receive them:

- Session SSE event: `interactionState`
- Emitted on: open/close/reset/vote/reveal
- Payload: aggregate-only (never include per-device vote data in broadcast SSE)

### Capabilities (dominant interaction)

Evolve `computeAudienceCapabilitiesFromState(state, pres)` so `capabilities.interaction` is computed from:

- `state.status === 'live'`
- `state.slideType` (and, later, slide content / presenter toggles)
- Interaction open/closed/reveal flags (stored in the interaction engine)

Rule: if `capabilities.interaction` exists, **Q&A must be hidden** (`canUseQa: false`), which the follow UI already honors.

### Client responsibilities (later implementation)

- **Follow**:
  - When `capabilities.interaction` exists, render an interaction UI (vote/rate/answer) instead of the slide.
  - When no interaction, render slide + Q&A as today.
- **Presenter**:
  - Subscribe to `interactionState` and update live result visuals in-slide.
  - Keep all interaction runtimes disposable via `__sbCleanup()` so slide replacement never leaks SSE/listeners.

### Slide types + migration notes

- Keep authoring via explicit slide types (`poll-slide`, `likert-slide`, new `trivia-slide`), but store state by `{sessionId, slideId}`.
- Deprecate `pollId` usage:
  - It may exist in older decks, but new follow-native interactions should ignore it.
  - Remove any remaining `/poll/*` links and `/api/polls/*` runtimes as part of cleanup.

## Concrete implementation plan (phased)

### Phase 0 — hardening baseline: ✅ done

- Slide runtimes are now reliably cleaned up on DOM replacement (`cleanupSlideRuntimes()` + `mountSlideInto()`).
- Follow has SSE + polling safety nets, and Q&A SSE/polling is disabled when capabilities say Q&A is hidden.

### Phase 1 — “follow runtime contract” + capabilities groundwork: ✅ done (basic)

- Session state includes `slideType`.
- Follow endpoints return `capabilities`, and follow SSE streams `capabilities` in `status`.
- Follow UI already responds to `canUseQa` by hiding Q&A completely.

### Phase 2 — implement interaction engine + APIs + SSE (poll/likert/trivia foundation)

Acceptance criteria:

- `server/storage/interactions.js` exists and persists session-scoped interaction state.
- Audience can vote/rate/answer via follow-native endpoints while the session is live.
- Presenter can open/close/reset interactions.
- Session SSE broadcasts `interactionState` events; follow receives them via existing session SSE attachment.

### Phase 3 — implement follow interaction UI (audience answering)

Acceptance criteria:

- When `capabilities.interaction` exists, follow renders an interaction UI and submits votes.
- Audience sees confirmation and can change answer (overwrite).
- Q&A stays hidden while interaction dominates.

### Phase 4 — implement presenter live results “on screen”

Acceptance criteria:

- Presenter slide updates live when `interactionState` events arrive.
- Poll + Likert visuals update without `/api/polls/*`.
- Presenter has controls to open/close/reset, and sees “existing results” warning on start.

### Phase 5 — trivia (scoring + reveal + optional scoreboard)

Acceptance criteria:

- Trivia slide type exists (`trivia-slide`) with correct answer + points.
- Presenter can reveal/hide correct answer.
- (Optional v1.1) Scoreboard view in presenter and/or audience summary.

### Phase 6 — cleanup legacy poll world remnants

Acceptance criteria:

- Remove remaining `/poll/*` links from slide markup (e.g. `likert-slide`).
- Remove or repurpose dead runtimes (`client/lib/likert-slide-runtime.js`) that still connect to removed poll APIs.
  - This avoids confusion and prevents accidental reintroduction of `/poll/*`.

### (Optional later) Captions + zoom

Captions/zoom remain valuable, but are separate from “polls/trivia now”. Keeping the detail here so it’s ready when we come back to it:

- **Captions/text-only model (template-based + presenter override)**:
  - Define a per-slide caption template per slide type (e.g. quote slide → large quote layout; content slide → title + bullets; image slide → caption + optional focus hint).
  - Allow a presenter override field on a per-slide basis (e.g. `audienceCaptionOverride`), stored once and **auto-translated** like other content, so teams can curate accessibility text when needed without managing per-language variants.
  - Ensure captions are i18n-aware:
    - prefer translated slide versions when available (existing translation pipeline)
    - apply the same template logic in each language
  - Provide an API (shape to finalize later): `GET /api/follow/:presentationId/captions` returning captions for the **current slide** plus metadata about whether the caption is template-derived or overridden.
- **Zoom/focus model**:
  - Decide whether focus regions are:
    - manually authored (slide schema adds focus areas), or
    - automatically derived (image slides get a default “full image zoom”), or
    - presenter-controlled live (“point here”).
  - Implement client-side zoom/pan UI with optional focus shortcuts.

## Future-proofing: individualized / randomized audience content (not building yet)

You mentioned scenarios like “random participants are asked one-by-one to stand up and introduce themselves”, where different audience members see different content and the system tracks who already participated.

To support this later without rewrites, the foundation should include:

- **Stable audience device identity** (privacy-light):
  - a per-device cookie (like Q&A uses `sb_qa`) to identify the device across reconnects
  - used only within a live session, with clear expiry and no cross-presentation tracking
- **Session-scoped audience assignments**:
  - server can assign a “role/task” to a subset of devices for the current slide
  - assignment state stored by `{ sessionId, slideId, deviceId }`
  - supports “already participated” tracking and prevents repeats
- **Delivery channel**:
  - piggyback on follow SSE stream with an event like `audienceAssignment`
  - client switches to an “assignment mode” experience when assigned (dominant mode), otherwise stays on the normal slide/captions view

This lets you add “randomized/targeted” interactions later as just another interaction module type.

## Choices (still to finalize later)

### Choice A — live session identity: “one live session per presentation” vs “sessionId in the follow URL”

**Locked**: **Option A1** (one live session per presentation).

### Choice B — persistence + reset semantics for interactions

**Locked**: manual reset only, with warning on presenter start if existing results exist.

### Choice C — where captions come from

**Locked direction**: deterministic, template-based captions per slide type, with presenter override, and automatic translation (no AI requirement for v1).

### Choice D — Q&A UI behavior when a dominant interaction is active

**Locked**: hide Q&A completely while a dominant interaction mode is active; restore when it ends.

### Choice E — caption overrides per language vs “dominant language only” (still open)

**Locked**: one override field, automatically translated (no per-language overrides for now).

## Notes on i18n / translation

- Follow-along already supports language switching and on-the-fly translation for Q&A.
- The foundation should treat translated content as a **versioned view**:
  - slide content version per language
  - captions derived per language
  - Q&A original + translated texts (already implemented)
- For reliability, “audience experience state” must include which language is being viewed so the server can return consistent representations.

## Appendix: current files this plan touches (later implementation)

- `client/views/follow.js` (audience shell; stage + Q&A + mode switching)
- `client/lib/slide-render.js` (slide runtime lifecycle + cleanup)
- `server/routes/api/follow/*` (audience state/capabilities + SSE events + future interactions endpoints)
- `server/routes/api/present-sessions.js` (presenter session state + future interaction control endpoints)
- `server/storage/present-sessions.js` (session state + session SSE fanout)
- `server/storage/interactions.js` (new: session-scoped poll/likert/trivia state)
