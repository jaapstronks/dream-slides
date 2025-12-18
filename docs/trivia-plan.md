# Trivia + Companion (Follow-along) plan

## Context (what exists today)

- **`/follow/:presentationId` is read-only**: it opens an SSE stream to `/api/follow/:presentationId/events` and simply renders the current slide (`client/views/follow.js`).
- **Polls are a separate audience page** (`/poll/:pollId`) with their own API + SSE (`server/routes/api/polls.js`, `server/storage/polls.js`). Poll slides render a QR code to that deep link (`shared/slide-types/types/poll-slide.js`).
- **Present session state only broadcasts `slideId`, `slideIndex`, `updatedAt`** (SSE event `state` from `server/storage/present-sessions.js`). There is no “step/fragment” state shared to the audience.
- **Chart slide has a more “componentized” visual language** (title/subtitle header + chart area + optional legend) than poll’s bespoke layout (`shared/slide-types/types/chart-slide.js`, `client/styles/slides/03-components.css`).

This matters because the “one QR code for everything” goal implies: **interactive features (poll/trivia/Q&A) should live under `/follow`**, and follow should become a **companion shell** that can swap modes based on what the presenter is currently showing.

---

## Goals

- **Single entry point**: audience scans once (follow-along) and can participate in polls/trivia/Q&A without additional QR codes.
- **Trivia = poll + correctness**:
  - multiple choice, 1 correct answer
  - many trivia questions per presentation, not necessarily consecutive
  - **running total** per participant, with **leaderboard**
  - answering **locks** when presenter moves on (no late answers)
- **Design consistency**: make poll slide feel consistent with chart slide, then extend the pattern for trivia slides.

## Non-goals (for first iteration)

- Heavy anti-cheat (accounts, device fingerprinting, etc.)
- Complex team modes, tournaments across multiple presentations
- Real-time “fragment step” sync unless we choose to extend present-session state

---

## Key product decision: Where does trivia UI live?

You proposed two directions; both can work. Here are the tradeoffs:

### Option A — **Single companion page** (recommended)

- Audience always stays on `/follow/:presentationId`.
- The page shows:
  - **Slide view** (always visible, or collapsible)
  - **Companion panel** that switches between:
    - Q&A (default when nothing else is active)
    - Trivia UI (when a trivia slide is active)
    - Poll UI (when a poll slide is active — later)
- **Pros**: no navigation, no extra QR, easiest mental model.
- **Cons**: slightly more complex client state machine and layout.

### Option B — Separate pages, but auto-routed

- `/follow` stays mostly slide-only.
- When a trivia slide becomes active, `/follow` automatically routes to `/follow/:id/trivia` (same origin, no new QR).
- **Pros**: cleaner separation in code/routes.
- **Cons**: more “page feeling”; harder to keep “always see the slide” affordance.

**Recommendation**: Option A, with a simple “mode bar” at the bottom of the screen that can animate between Q&A ↔ Trivia ↔ Poll.

---

## Trivia UX proposal (audience)

### Entry (first time)

- Audience opens `/follow/:presentationId`.
- We ask once for a **display name** (optional but strongly encouraged):
  - input: “Name (for the leaderboard)”
  - store in localStorage
  - allow rename later from a small settings menu

Identity model (lightweight):

- **participantId** = random UUID stored in localStorage (same pattern as poll’s `voterId`, but used across trivia questions).
- This gives stable scoring across multiple trivia slides in the same session.

### When a trivia question is active

The companion panel switches to Trivia mode:

- Show:
  - Question text
  - A/B/C/D options as tappable buttons
  - Clear “Answer submitted” confirmation
  - A “Locked” state once closed
- Behavior:
  - allow **one final answer** (either “submit once” or “can change until locked” — see questions below)
  - if presenter leaves the trivia slide, UI immediately becomes **locked**

### After lock / reveal

Once the presenter moves on (either to a dedicated reveal/leaderboard slide or the next slide), show:

- “Correct answer: …”
- “You scored: +1 / +0”
- Leaderboard snippet (top 5–10 + “you”)

Important: since present-session state has no shared “step”, you’ll need **a slide transition** to trigger “reveal” unless we extend the session model.

---

## Trivia UX proposal (presenter / on-slide)

### Slide types (content model)

To work well with the current session model, I’d recommend **two explicit slide types**:

- **`trivia-question-slide`**
  - question
  - options A–D
  - correctOptionIndex (hidden from audience; shown only when locked/revealed)
  - points (default 1)
  - triviaId (UUID injected on slide creation)
- **`trivia-reveal-slide`** (or `trivia-leaderboard-slide`)
  - references triviaId (auto-filled when inserted after a question slide)
  - shows correct answer + distribution + leaderboard

This avoids needing “step sync” and makes lock/reveal deterministic:

- question slide active = **open**
- reveal slide active (or any non-question slide) = **closed**

Interleaving other slides is naturally supported, and score persists.

### On-slide visuals (design alignment)

Unify poll/trivia and chart slide structure:

- **Header**: title/subtitle pattern like chart slide
- **Body**:
  - Left: options grid (same component for poll & trivia)
  - Right: “Live results” area styled like chart legend/badges
  - QR: for the “single companion” plan, poll/trivia slides should show the **follow** QR (not a deep link to `/poll`)

Later: consider a shared “multiple-choice layout” component so poll + trivia share nearly all markup/CSS.

---

## Data + rules (server-side conceptual model)

Poll storage today is “counts + set of voters”. Trivia needs richer state:

- **Session-scoped trivia state** (keyed by `sessionId`):
  - participants: `participantId -> { name, joinedAt, lastSeenAt }`
  - scores: `participantId -> totalPoints`
  - perQuestion:
    - `triviaId -> { open: boolean, answers: participantId -> { optionIndex, answeredAt }, correctOptionIndex, closedAt }`

Derived views:

- distribution counts per question (like polls)
- leaderboard = sort(scores desc, tie-breaker)

Locking rule:

- Server accepts an answer only if:
  - the current presenter slide is that trivia question slide (or it’s marked open), and
  - the question is not closed.

This is the critical integrity guarantee: **even if the client is slow**, late answers are rejected.

---

## How the follow page switches modes (state machine)

Audience client already has:

- current slideId/slideIndex via follow SSE
- presentation payload to render the current slide

We’ll extend it conceptually to:

- inspect current slide type:
  - if `trivia-question-slide` → show trivia panel
  - else → show Q&A panel (default) or “standby”

We’ll also want a lightweight “companion SSE” channel (or piggyback on follow SSE) to push:

- current trivia open/close
- leaderboard updates
- “your score changed” updates

---

## Phased delivery plan

### Phase 0 — Decisions (this doc)

Pick:

- companion UX option (A vs B)
- trivia slide taxonomy (two-slide approach vs step-sync)
- scoring rules + identity rules

### Phase 1 — Visual consistency: poll ↔ chart

- Refactor poll slide markup/CSS to align with chart header/body styling.
- Keep existing `/poll/:pollId` functionality intact while we refactor design.

### Phase 2 — Single QR: move poll answering into `/follow`

- When a poll slide is active, `/follow` shows a poll answer UI (instead of deep-linking to `/poll/:id`).
- Poll slide QR changes to `/follow/:presentationId` (or we show a generic “open follow” QR on the deck’s invite slide).

### Phase 3 — Trivia MVP

- Add `trivia-question-slide` + `trivia-reveal/leaderboard-slide`.
- Add trivia runtime + storage (parallel to polls, but session-scoped).
- Add leaderboard UI in follow companion panel + reveal slide.

### Phase 4 — Q&A integration (if/when it exists)

Since Q&A doesn’t appear in the current repo snapshot, we’ll decide:

- implement Q&A in the same companion shell
- or route it to a separate internal tab/page but still under `/follow`

---

## Open questions for you (pick your preferences)

### 1) Companion structure

- **A1**: Always show slide preview + companion panel (split layout)
- **A2**: Default show companion panel; slide preview behind a “Show slide” toggle
- **B**: Separate routes (`/follow`, `/follow/:id/trivia`, `/follow/:id/qa`) with automatic switching

### 2) Trivia flow (locking + reveal)

- **Two-slide flow** (question slide opens, reveal slide closes + shows answer/leaderboard) — simplest with current architecture
- **Single slide with steps** (open → lock → reveal) — requires extending present-session state to include step index

### 3) Answer rules

- **One-shot**: first tap submits and cannot be changed (like today’s poll)
- **Editable-until-locked**: participant can change answer until lock (nicer UX, slightly more server state)

### 4) Scoring

- **S1**: +1 per correct answer
- **S2**: +1 correct, 0 wrong (same as S1)
- **S3**: include speed bonus (requires timestamps + stable “open since” per question)
- **S4**: negative points for wrong answers (discourages guessing)

### 5) Leaderboard visibility

- **L1**: Only show leaderboard on reveal/leaderboard slides
- **L2**: Show a small “top 3” widget persistently in the companion panel
- **L3**: Let the presenter choose per question (field)

### 6) Participant identity

- **I1**: local `participantId` + user-provided display name (recommended)
- **I2**: anonymous only (no names, leaderboard shows “Player 12” etc.)
- **I3**: join code per session (more friction, more control)

### 7) Privacy / moderation

- Should names be:
  - free text
  - pre-moderated / limited length + profanity filter
  - optionally hidden on projector but shown on phones

### 8) What does the projector show during trivia?

- Do you want the slide itself to show:
  - live distribution bars (like poll)
  - correct answer only at reveal
  - leaderboard on the big screen (or only on phones)

---

## Suggested next step

Reply with your choices for sections **1–8** (short answers are fine). Once those are locked, we can turn this into a concrete implementation backlog and start with the poll↔chart design unification + follow companion shell foundation.
