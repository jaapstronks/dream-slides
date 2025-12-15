## Product roadmap / interoperability ideas (with rough effort)

Effort scale: **S** (1–2 days), **M** (3–10 days), **L** (2–6 weeks), **XL** (multi-month / ongoing).
Assumes current stack (vanilla JS client, Node HTTP server, file storage).

### Exports & compatibility

- **PPTX export (image-based) + PNG export**: **M**
- **Export “handoff bundle” ZIP (PDF + PPTX + PNGs + HTML + README)**: **M**
- **MP4 video export (record slide timings / animate to video)**: **L**
- **Speaker notes export (Markdown/DOCX)**: **S–M**

### Collaboration / sharing

- **Share presentation with other users (ACL: owner + editors + viewers)**: **M–L**
- **Per-slide comments (“review mode”)**: **M**
- **Change history / version restore**: **M–L**
- **Presence (who’s editing) + soft-lock per slide** (avoid conflicts): **L**
- **True real-time collaborative editing (CRDT/OT)**: **XL**

### Presenter & speaking

- **Speaker notes + mobile companion (follow + optional remote)**: **M**
- **Presenter timer, slide timers, run-of-show checklist**: **S**
- **“Rehearsal mode” + per-slide duration analytics**: **M**
- **Confidence monitor view** (slide + next slide + notes): **M**

### Visual polish

- **Transitions/effects (slide-level, theme-level)**: **S–M**
- **Animation presets per element** (entrance/exit, stagger): **M–L**
- **Template system / “slide master” (locked brand elements, layout presets)**: **M–L**

### Embedding / CMS (Craft + Nuxt)

- **Public embed endpoint (iframe-friendly)**: **S**
  - e.g. `/embed/:publishId?autoplay=1&controls=0`
- **Embed SDK (small JS loader + events API)**: **M**
  - let Nuxt listen for `slidechange`, control navigation, etc.
- **oEmbed support** (auto-embed when pasting URL): **M**
- **SSR-friendly “static export”** (pre-render HTML per slide for SEO/print): **L**

### Bunny integration (images/videos)

- **Direct Bunny asset picker + URL validation**: **M**
- **Optional “import/upload to Bunny” pipeline** (upload from editor): **L**
- **Signed URLs / token auth handling** (private media): **M–L**
- **Video slide upgrades** (poster frames, quality selection, offline fallback): **M**

### Notion / Slack

- **Slack “publish deck” shortcut** (posts link + thumbnail): **M**
- **Notion embed helper** (copy/paste embed snippet, or link unfurl): **S–M**
- **Import outline from Notion page** (turn headings into slides): **M–L**
- **Zapier/webhook events** (published, updated, exported): **M**

### Audience interactivity (web-native)

- **Live Q&A + upvoting**: **M**
- **Polls/quizzes per slide** (audience joins with short code): **L**
- **Live reactions** (lightweight, anonymous) with rate limiting: **M**
- **“Ask a question” moderation queue for host**: **M**
- **Second-screen audience mode** (follows slides, shows links/resources): **L**
- **Post-talk “resources” page** (links, downloads, contact CTA): **S–M**

### Platform / quality-of-life

- **Search across slides**: **S**
- **Asset library (logos/backgrounds/icons) with tagging**: **M**
- **Accessibility checks (contrast, alt text reminders)**: **M**
- **Multi-tenant org/workspace support**: **L–XL**
- **Backups/export/import admin tooling**: **S–M**

### Suggested priorities (highest leverage)

- **PPTX+PNG export + handoff ZIP** (unblocks conferences)
- **Speaker notes + mobile companion** (better presenting)
- **Embed mode + Nuxt-friendly SDK** (turn decks into CMS content)
- **Per-slide comments + share with editors** (team workflow)

## Saved implementation prompt: Mobile Speaker Notes + Follow Sync (Mode B)

You are working in the repo `presentation-system` (Node HTTP server in `server/`, vanilla JS client in `client/`). Implement **Speaker Notes** plus a **mobile notes companion** that can **follow the presenter’s slide changes** and can optionally **remote-control** the desktop presentation when explicitly enabled.

### Goals

- **Speaker notes authoring**: allow adding/editing notes per slide in the editor.
- **Mobile companion view**: a mobile-friendly page that shows:
  - the **current slide (full content, no step/fragments)** as a preview at the top
  - **scrollable notes** below
- **Sync (desktop → mobile)**:
  - when desktop presenter advances slides, mobile updates to the same slide
  - sync includes **slide identity only** (`slideId` or `slideIndex`), **NOT** `stepIndex`
  - mobile always renders **the complete slide** regardless of desktop “step through text/cards”
- **Mode B behavior (follow + opt-in remote control)**:
  - default: mobile is **follow-only**
  - optional: desktop can **enable remote control** for the current session; then mobile can send next/prev/go-to-slide
  - mobile swiping ahead should **detach** from follow mode (browse notes freely) and offer a **Re-follow** button; detaching must not affect desktop unless remote control is enabled and user explicitly uses control UI

### Non-goals

- No requirement to export notes to PDF/PPTX in this task.
- No multi-presenter collaboration; just one active presenter session per deck (can be extended later).
- No syncing of fragment/step state.

### Data model changes

- Add `notes` to each slide object (string, can be markdown).
- Ensure notes are persisted in `server/storage/presentations.js` alongside slide content.
- Backward compatible: missing notes behaves as `""`.

### New routes / API (server)

Implement a lightweight “presenter session” system.

1. **Create session**

- `POST /api/present-sessions`
- Body: `{ presentationId: string }`
- Response: `{ sessionId: string, joinPath: string }` (e.g. `/notes/<sessionId>`)

2. **Update session state (desktop authoritative)**

- `POST /api/present-sessions/:sessionId/state`
- Body: `{ presentationId: string, slideId: string, slideIndex: number, updatedAt?: number }`
- Server stores latest state for the session.

3. **Subscribe to state changes (SSE)**

- `GET /api/present-sessions/:sessionId/events`
- Server-Sent Events stream emitting on updates:
  - event: `state`
  - data JSON: `{ slideId, slideIndex, updatedAt }`
- Include heartbeats; sessions have TTL cleanup.

4. **Remote control (optional, gated)**

- `POST /api/present-sessions/:sessionId/control/enable` (desktop only)
- `POST /api/present-sessions/:sessionId/control/disable`
- `POST /api/present-sessions/:sessionId/control` (mobile sends commands)
  - Body: `{ action: "next" | "prev" | "goto", slideIndex?: number }`
- Enforce: ignore commands unless control enabled; require auth per your existing auth model.

### Client changes (desktop presenter)

In `client/views/presenter.js`:

- On entering presenter view:
  - create a session via `POST /api/present-sessions`
  - provide a join link + QR code modal (recommended)
- On every slide change:
  - POST state update to `/api/present-sessions/:sessionId/state`
- Add a UI toggle: **“Enable remote control”** (default OFF), calling enable/disable endpoints.
- Do not sync step/fragments; desktop stepping remains local.

### Client changes (mobile notes view)

Add route/view, e.g. `/notes/:sessionId`:

- top: slide preview (reuse `renderSlideElement`), scaled for mobile
- below: notes panel (markdown or plain)
- connect to SSE and update slide in **Follow mode**
- allow swipe to browse locally → switches to **Detached mode** + “Re-follow”
- remote controls are explicit buttons; swipes should not control the talk by default

### Security / robustness

- session IDs unguessable.
- auth required for creating sessions; decide whether joining requires auth or session ID acts as secret.
- TTL cleanup (e.g. 6h inactivity).
- SSE reconnect with backoff; optional polling fallback.

### Acceptance criteria

- Notes persist per slide.
- Presenter can start a session and shows join URL/QR.
- Mobile follows slide changes quickly.
- Mobile always displays full slide content (no step mode).
- Mobile can detach without affecting desktop.
- Remote control works only when explicitly enabled.
