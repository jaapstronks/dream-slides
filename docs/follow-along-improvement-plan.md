# Follow-along foundation plan (interactivity-ready, poll removed)

Date: 2025-12-20  
Repo: `presentation-system`  
Goal: make `/follow/:presentationId` the **single, robust audience surface** that can evolve to support multiple “audience experiences” (captions, zoom, read-aloud, interactive modules like polls) without destabilizing presenter/editor.

This document replaces the earlier “poll review” focus: given the foundation-first priority, we will **remove poll as a standalone feature** and use the follow-along system as the extensible base for any future interactivity.

## Progress (implementation notes)

Last updated: 2025-12-20

- **Phase 0 — lifecycle discipline**: ✅ done

  - Added shared slide lifecycle helpers:
    - `client/lib/slide-render.js`: `cleanupSlideRuntimes()` + `mountSlideInto()`
  - Switched slide mounting to consistently use the helper (and always cleanup):
    - `client/views/follow.js`
    - `client/views/notes.js`
    - `client/views/editor.js`
    - `client/views/presenter.js` (also cleans on unmount)

- **Phase 1 — runtime contract groundwork**: 🟡 in progress

  - Live session state now carries `slideType` (so follow can decide behavior without scanning all presentations):
    - `server/storage/present-sessions.js`
    - `server/routes/api/present-sessions.js`
    - `client/views/presenter.js` (posts `slideType` with session state)
  - Follow public APIs now include `capabilities` (server-side computed):
    - `server/routes/api/follow.js`
  - Follow SSE `status` payload now includes `capabilities` (fast audience reaction):
    - `server/routes/api/follow.js`
  - Follow client now **hides Q&A completely** when `capabilities.canUseQa === false` and stops Q&A SSE/polling:
    - `client/views/follow.js`

- **Phase 4 — remove poll feature (product + code)**: 🟡 in progress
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

## Executive summary

- **Decision direction**: remove the `/poll/:pollId` route + “poll as separate mini-app”. Future interactivity happens inside `/follow/:presentationId` and is **session-scoped**.
- **Foundation requirements**:
  - **No memory leaks** (slide runtimes must always be cleaned up).
  - **Presentation + session scoped data** (no scanning across all decks to resolve runtime behavior).
  - **Multiple mobile experiences** for a single “current slide”: translated slide, captions/text-only, zoom-focus, audio/read-aloud (later), interactive widgets.
  - **Interaction prioritization**: Q&A must move out of the way when a slide has a dominant interaction mode (e.g. poll), but remain accessible.
- **Immediate hardening already applied**:
  - Follow-along now calls slide `__sbCleanup()` before replacing slide DOM, preventing leaked SSE streams and leaked window listeners. File: `client/views/follow.js`.

## Decisions locked in (from discussion)

- **Sessions**: **one live session per presentation** (no parallel sessions).
- **Interaction reset**: **manual reset** only, with a **warning** on presenter start when existing interaction results are present (reset or continue).
- **Captions**: template-based per slide type, with **presenter overrides**, and **automatic translation** (existing i18n approach).
- **Q&A visibility**: when a dominant interaction mode is active (e.g. poll), **hide Q&A** completely; it returns when the dominant mode ends (no drawer/tab UI).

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

## Concrete implementation plan (phased)

### Phase 0 — hardening baseline (now)

- **Lifecycle discipline everywhere**:
  - Create a small helper that mounts a slide into a container and always calls `__sbCleanup()` before replacing.
  - Ensure presenter/notes/editor/follow consistently use it (follow fix already done).
- **SSE resilience**:
  - Keep fallback polling, but reduce redundant connections/timers if possible.
  - Add lightweight instrumentation (client-side counters) to detect “open EventSource count” growth during a session (dev-only).

### Phase 1 — formalize the “follow runtime contract”

Add a small layer that defines:

- **`AudienceState`**: `{ status, presentationId, sessionId, slideId, slideIndex, stepIdx, stepParagraphs, updatedAt }`
- **`AudienceCapabilities`**: what experiences are available right now:
  - `{ canViewSlide, canUseQa, canUseCaptions, canUseZoom, interaction?: { type, ... } }`
- **`AudienceExperience`**: what the UI is currently showing (`slide|captions|zoom|interaction|audio`)

Implementation detail: compute capabilities server-side (authoritative), based on:

- whether there is a live session
- the current slide type/content
- presenter toggles (e.g. “enable audience interaction”)

### Phase 2 — add alternative slide representations (captions + zoom)

This is where the “mobile sees a different version” becomes real.

- **Captions/text-only model (template-based + presenter override)**:

  - Define a per-slide caption template per slide type (e.g. quote slide → large quote layout; content slide → title + bullets; image slide → caption + optional focus hint).
  - Allow a presenter override field on a per-slide basis (e.g. `audienceCaptionOverride`), stored once and **auto-translated** like other content, so teams can curate accessibility text when needed without managing per-language variants.
  - Ensure captions are i18n-aware:
    - prefer translated slide versions when available (existing translation pipeline)
    - apply the same template logic in each language
    - override can be language-specific or “dominant language only” (choice to finalize later).
  - Provide an API (shape to finalize later): `GET /api/follow/:presentationId/captions` returning captions for the **current slide** plus metadata about whether the caption is template-derived or overridden.

- **Zoom/focus model**:
  - Decide whether focus regions are:
    - manually authored (slide schema adds focus areas), or
    - automatically derived (image slides get a default “full image zoom”), or
    - presenter-controlled live (“point here”).
  - Implement client-side zoom/pan UI with optional focus shortcuts.

### Phase 3 — interactivity framework (poll later, but foundation now)

Define a generic, session-scoped interaction contract:

- **Interaction types** (initial list): `poll`, `mcq`, `survey`, `rating`.
- **Interaction availability**:
  - only when session is live and slide is the current slide
  - optionally gated by presenter “open/close” toggle per slide
- **Interaction state**:
  - stored by `{ sessionId, slideId }` (not by global `pollId`)
  - persisted across presenter refresh/reconnect
  - resettable by presenter (“new run”)

#### Reset semantics (manual + warning on presenter start)

For any interaction type that accumulates results (poll/mcq/etc.):

- Do **not** auto-reset when the presenter navigates away from presenter mode.
- On presenter start, if the server detects existing interaction state for this presentation/session:
  - show a warning: “Existing results detected. Reset or continue?”
  - provide explicit “Reset now” action.

This preserves the desirable behavior:

- presenter can temporarily exit presenter mode (edit, reload) without losing results
- presenter is nudged to avoid accidentally reusing stale results for a new run

APIs become follow-native:

- `POST /api/follow/:presentationId/interactions/:slideId/vote`
- `GET  /api/follow/:presentationId/interactions/:slideId/state`
- SSE event `interactionState` on the existing follow stream (or a dedicated stream if needed later).

### Phase 4 — remove poll feature (product + code)

Once Phase 1 is in place, remove the poll surface area to reduce risk:

- Remove `/poll/:pollId` from the client router and public static route handling.
- Remove poll public APIs (`/api/polls/*`) and poll storage module.
- Remove `poll-slide` from slide types (or keep it but render it as a non-interactive “placeholder” until the new interaction framework lands).

This should be done before production to prevent “two audience systems” reappearing.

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
- `server/routes/api/follow.js` (audience state/capabilities + SSE events)
- `server/storage/present-sessions.js` (session state + new “capabilities/interaction state”)
