## Backlog (feature ideas + statuses)

Note: this is the **canonical** “big list”. The roadmap index is `docs/roadmap/roadmap.md`.

Effort scale: **S** (1–2 days), **M** (3–10 days), **L** (2–6 weeks), **XL** (multi-month / ongoing).
Assumes current stack (vanilla JS client, Node HTTP server, file storage).

Accessibility has its own focused roadmap for public/shared presentations:

- See `docs/roadmap/accessibility-roadmap.md`

Slide design/UX backlog (new slide types, patterns, and interaction ideas):

- See `docs/roadmap/new-slide-ideas.md`

### Exports & compatibility

- **MP4 video export (record slide timings / animate to video)**: **L**
- **PPTX export**: **DONE** (see export menu)
- **PNG slides export**: **DONE**
- **Handoff ZIP (PPTX + PNG + assets)**: **DONE**
- **PDF export (print + per-slide)**: **DONE**
- **Export resolution / 4K support (plan)**: **M**
  - Today: design stage is **1920×1080** and PNG exports already support a `scale` parameter (e.g. 2/3) which yields higher-res images; PPTX is effectively resolution-independent.
  - Next: make resolution an explicit concept in export UX:
    - add preset options (1080p / 1440p / 4K) that map to output scale
    - keep slide CSS/layout expressed in variables so higher output resolution doesn’t change typography rhythm
    - consider a “4K mode” toggle for presenter-only canvas scaling (optional; exports are the priority)
  - Guardrail: keep defaults as-is for speed; only increase render scale when requested (puppeteer cost).

### Collaboration / sharing

- **Workspaces (shared scope) + optimistic concurrency + versions + advisory presence**: **DONE** (Phase 1 shipped; see `docs/roadmap/workspaces-collaboration-plan.md`)
- **Share presentation with other users (ACL: owner + editors + viewers)**: **M–L**
- **Change history / version restore**: **DONE** (snapshots + restore UI; polish remains)
- **Presence (who’s editing) + soft-lock per slide** (avoid conflicts): **PARTIAL** (advisory presence/TTL locks shipped; per-slide soft-lock is later)
- **True real-time collaborative editing (CRDT/OT)**: **XL**

### Presenter & speaking

- **Presenter timer, slide timers, run-of-show checklist**: **S**
- **“Rehearsal mode” + per-slide duration analytics**: **M**
- **Confidence monitor view** (slide + next slide + notes): **M**
- **Speaker notes + mobile companion (follow sync + optional remote control)**: **DONE**

### Visual polish

- **Transitions/effects (slide-level, theme-level)**: **S–M** **mostly done**
- **Animation presets per element** (entrance/exit, stagger): **M–L**
- **Template system / “slide master” (locked brand elements, layout presets)**: **M–L**

### Embedding / CMS (Craft + Nuxt)

- **Embed SDK (small JS loader + events API)**: **DONE**
  - let Nuxt listen for `slidechange`, control navigation, etc.
- **oEmbed support** (auto-embed when pasting URL): **M**
- **SSR-friendly “static export”** (pre-render HTML per slide for SEO/print): **L** (standalone HTML export exists; SEO-focused per-slide output is still open)

### Bunny integration (images/videos)

- **Direct Bunny asset picker + URL validation**: **M**
- **Optional “import/upload to Bunny” pipeline** (upload from editor): **L**
- **Signed URLs / token auth handling** (private media): **M–L**
- **Video slide upgrades** (poster frames, quality selection, offline fallback): **M**

### Notion / Slack

- **Slack “publish deck” shortcut** (posts link + thumbnail): **M**
- **Notion embed helper** (copy/paste embed snippet, or link unfurl): **S–M**
- **Import outline from Notion page** (turn headings into slides): **M–L**
- **Notion → AI wizard “suggest / search & generate”**: **WIP** (behind feature flag `NOTION_FEATURE`; not enabled by default)
- **Zapier/webhook events** (published, updated, exported): **M**

### Audience interactivity (web-native)

- **Live Q&A + upvoting**: **DONE**
- **Polls/quizzes per slide** (audience joins with short code): **DONE**
- **Live reactions** (lightweight, anonymous) with rate limiting: **M**
- **“Ask a question” moderation queue for host**: **M**
- **Second-screen audience mode** (follows slides, shows links/resources): **DONE**
- **Post-talk “resources” page** (links, downloads, contact CTA): **S–M**
- **Follow-along foundation + interactivity plan (poll/likert/trivia/captions/zoom)**: see `docs/roadmap/follow-along-improvement-plan.md`

### Platform / quality-of-life

- **Search across slides**: **S** - done
- **Asset library (logos/backgrounds/icons) with tagging**: **M** - done
- **Accessibility checks (contrast, alt text reminders)**: **M**
- **Instance branding / white-labeling (self-host friendly)**: **S–M**
  - Remove hardcoded “CIIIC” copy/URLs from server-rendered pages (`/go`, OpenGraph meta on published pages)
  - Introduce minimal instance identity settings (name/logo/canonical base URL) used for public pages + embed UX
- **Public share accessibility roadmap (screen readers, keyboard, alt text, etc.)**: see `docs/roadmap/accessibility-roadmap.md`
- **Multilingual app + deck authoring (two layers)**: **M–L**
  - **Layer 1 — App UI language (user setting)**:
    - Add a **user settings panel** (no always-visible language toggle):
      - display name
      - profile image/avatar
      - preferred UI language
      - **default language for new presentations**
    - UI strings live in a small per-view copy map (like follow-along); keep it modular.
  - **Layer 2 — Slide/presentation languages (admin-controlled)**:
    - Admin chooses which **slide languages** are supported (e.g. `nl`, `en-GB`, later more).
    - Presentation language picker becomes a **dropdown** when >2 languages are enabled.
    - Requires translating default copy strings + enabling the language as an option.
    - AI prompts must request output in the chosen slide language (when AI is enabled).
  - **Note**: UI language and slide authoring language are intentionally independent.
- **Multi-tenant org/workspace support**: **L–XL**
- **Backups/export/import admin tooling**: **S–M**
  - Add a “turnkey” backup/restore script (still file-based; keep it boring)
  - Support configurable storage locations (data/uploads) for standard Linux paths and clean volume mounts

### Engineering (dev pipeline + architecture hardening)

- **Protect `main` branch + basic release hygiene**: **S**

  - Require PRs (no direct pushes), require at least 1 review
  - Require status checks to pass (CI smoke)
  - Prefer squash merges + linear history (optional)

- **CI “smoke” workflow (fast, deterministic)**: **S**

  - `npm ci`
  - run a lightweight smoke script (start server, hit `/`, `/api/slide-types`, maybe one export endpoint, then stop)
  - keep it < 2 minutes; no browsers needed

- **Issue/PR templates + release checklist**: **S**

  - Nudge maintainers to update `docs/roadmap/backlog.md` when shipping features
  - Ensure PRs include “docs updated / screenshots / cleanup” checkboxes

- **Architecture docs (short, enforce boundaries)**: **S–M**

  - Add `docs/architecture.md` (or extend an existing doc): server/client/shared boundaries, slide-type pipeline, runtime cleanup contract
  - Add `docs/deployment.md` (if missing): reverse proxy, backups/restore, upgrades

- **OSS legal clarity**: **S**

  - Add a `LICENSE` file (without this, “open source” adoption is blocked for many orgs)

- **Security baseline hardening (small, route-aware)**: **S–M**

  - Add baseline security headers (careful: embed pages must remain iframe-friendly)
  - Add request body size limits for JSON endpoints (uploads are base64-in-JSON)
  - Make rate limiting configurable and not demo-only (at least for login/uploads/exports)
  - Production guardrail: require auth in `NODE_ENV=production` unless explicitly opted out

- **Docs drift prevention**: **S**

  - Ensure docs don’t reference missing CI/workflows (e.g. deployment workflow files) and add/adjust accordingly

- **Quality gates (incremental, low-dependency)**: **M**
  - Add a minimal test harness for key pure modules (shared slide rendering, validation)
  - Add lint/format consistency checks (keep it lightweight; no bundler)

### Suggested priorities (highest leverage)

- **Team workflow baseline** (workspaces + versions) **DONE**
- **Per-deck ACL sharing** (owner/editor/viewer) + share UI
- **Template system / “slide master”**
- **Media library v2 UX** (tagging, replace asset, usage visibility)
- **Presenter experience essentials** (timer + run-of-show + confidence monitor)
- **Interoperability** (handoff ZIP is **DONE**; export resolution presets next)

## Archived specs (implemented)

- Mobile notes companion spec: `docs/roadmap/archive/mobile-speaker-notes-follow-sync.md`
