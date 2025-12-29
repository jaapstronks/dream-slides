# Newsletter Builder (CMS + Notion → HTML Email → Mailchimp/Brevo)

This repository is a sibling to the presentation system. It is intentionally **simple, dependency-light, and modular**: plain **Node.js** + **vanilla ESM** on both server and client, **no bundler**, and a strong preference for **separation of concerns** so new features don’t create long-term maintenance debt.

This `README.md` is written as the baseline for both humans and LLM agents working in the repo.

---

## What this app does

- **Fetch content** from multiple sources (CMS, Notion, …) via pluggable **connectors**
- **Normalize** fetched content into a small shared “document” format (blocks + metadata)
- **Compose** a newsletter from blocks (or curated sections) in a browser editor
- **Render** a safe HTML email preview and a final email-ready HTML output
- **Export** the output as:
  - **Mailchimp template** (HTML + optional metadata)
  - **Brevo (Sendinblue) template** (HTML + optional metadata)

Non-goals:
- Being a full marketing automation platform
- Becoming a framework-heavy SPA
- Needing a build step for the client

---

## Repo “non-negotiables” (conventions)

- **No bundler; keep it readable**
  - Prefer small modules over clever abstractions.
  - Client ships as ESM directly to the browser.

- **Separation of concerns**
  - **`shared/`**: canonical definitions for content normalization and HTML rendering rules
  - **`client/`**: UI (editor/preview/settings), DOM behavior, API client
  - **`server/`**: persistence, auth/session, connector adapters, export endpoints

- **Low dependencies**
  - Use Node’s built-ins where possible (`fetch`, `fs`, `crypto`, `URL`, …).
  - Only introduce a dependency with a clear, durable justification (security, standards compliance, significant complexity reduction).

- **Safety: escaping & sanitization**
  - **Never** inject user-provided HTML unsafely.
  - All rich text must go through a safe renderer (e.g. a restricted markdown subset) and/or an allowlist sanitizer.
  - Treat “CMS content” and “Notion content” as untrusted input.

- **Theming & styling boundaries**
  - Theme variables are scoped to the rendered newsletter root (e.g. `.newsletter`) so the **app chrome** stays theme-independent.
  - Prefer CSS variables and a small component class system.
  - Email output should avoid relying on external fonts/assets unless explicitly configured.

- **File-based storage (JSON)**
  - Store editable entities as JSON on disk (newsletters, templates, connector configs, export history).
  - Keep migrations explicit and versioned.
  - Favor append-only event logs for audits where useful (optional).

- **Avoid hardcoded copy scattered across templates**
  - UI copy belongs in view-specific modules (and i18n-ready).
  - Template “static” copy should be centralized per template and language if needed.

- **Lifecycle & cleanup**
  - If you add runtime side-effects (EventSource, timers, window listeners, observers), you must return a cleanup function and ensure it’s called when DOM is replaced.

---

## High-level architecture

Suggested structure (mirrors the presentation system patterns):

```
shared/
  content-schema.js         # canonical normalized content format + validation
  markdown.js               # safe markdown subset
  render/
    newsletter.js           # render normalized doc -> HTML email (pure)
    components/*.js         # pure HTML snippet renderers
  themes/
    theme-schema.js         # theme JSON schema + defaults

client/
  index.html
  app.js                    # boot + router
  lib/
    api.js                  # fetch wrappers, auth handling
    dom.js                  # tiny DOM helpers
    router.js               # view routing
    newsletter-mount.js     # mount preview + cleanup
    theme.js                # apply theme vars to preview root
  views/
    list/                   # list of newsletters
    editor/                 # main builder UI
    preview/                # full preview / test-send
    settings/               # integrations + themes
  styles/
    app.css                 # app chrome
    base.css
    theme.css               # theme var mapping (scoped)
    newsletter.css          # newsletter render styling (scoped)

server/
  server.js
  routes/
    api/
      newsletters.js
      connectors.js
      exports.js
      themes.js
  storage/
    newsletters.js          # JSON-on-disk
    connectors.js
    themes.js
  connectors/
    notion.js               # fetch + transform -> normalized doc
    cms-*.js                # fetch + transform -> normalized doc
  exports/
    mailchimp.js            # transform output -> mailchimp payload
    brevo.js                # transform output -> brevo payload
  utils/
    html.js                 # esc(), attribute helpers, tiny sanitizer hooks
    validate.js             # shared validation utilities

themes/
  *.json                    # theme definitions (runtime -> CSS vars)
assets/
  images/                   # optional (prefer embed/inline for email)
```

Principle: **shared is the source of truth** for schemas and rendering; client/server both consume it.

---

## Data model & storage (JSON-on-disk)

Keep persisted data explicit, inspectable, and migration-friendly.

- **Newsletters**: `data/newsletters/<id>.json`
  - metadata: `id`, `title`, `status`, `createdAt`, `updatedAt`
  - composition: ordered “sections” referencing normalized blocks or curated content
  - theme reference: `themeId`
  - source bindings: connector refs + source IDs (e.g. Notion page IDs)
  - export metadata: last export timestamps, provider IDs

- **Connector configs**: `data/connectors/<id>.json`
  - type (`notion`, `contentful`, `sanity`, …)
  - auth config references (never store secrets in plaintext JSON)
  - mapping rules (how to map source fields into normalized blocks)

- **Themes**: `themes/*.json` (checked in) and optionally user themes in `data/themes/*.json`

Secrets:
- store secrets via environment variables or an OS secret store; the JSON should only store **references** (key names), not values.

---

## Content pipeline (end-to-end)

1. **Ingest**
   - `server/connectors/*` fetches from external systems using credentials.
2. **Normalize**
   - Transform source content into a shared normalized format (blocks).
   - Validation happens in `shared/content-schema.js`.
3. **Compose**
   - UI lets the user pick sources, reorder sections, edit headlines/intro text, add manual blocks.
4. **Render**
   - `shared/render/newsletter.js` generates **email-safe HTML** (pure function).
   - Rendering must be deterministic and free of side-effects.
5. **Export**
   - `server/exports/*` converts rendered output to provider-specific payloads and calls provider APIs.

---

## Rendering rules (HTML email constraints)

Email HTML is not the web. Default constraints:

- Prefer **simple, robust markup** (tables are acceptable if needed for compatibility).
- Prefer inline-friendly CSS; keep the stylesheet small and predictable.
- Images should support:
  - inline `cid:` attachments (optional feature), or
  - hosted URLs (explicitly configured base URL), or
  - data URLs (only for small assets).
- Never rely on JS in output.

Implementation guidance:
- Keep the “preview rendering” and “export rendering” using the **same shared renderer**.
- If CSS inlining becomes necessary, isolate it behind `server/utils/inline-css.js` and keep it optional.

---

## UI/UX preferences (match the presentation system)

The UI should feel like a sibling app:

- **App chrome**
  - Clean, modern, minimal.
  - Sidebar list + main editor canvas.
  - Fast navigation; no heavy frameworks.

- **Editor**
  - Two-pane: **builder** (structure + fields) and **live preview**
  - Clear section reorder UX (drag handles, keyboard-friendly)
  - Inline validation and “export readiness” checklist

- **Preview**
  - Toggle between viewport widths (desktop/mobile)
  - “Send test email” and “Export to provider” actions

- **Theming**
  - Theme selection changes only the newsletter preview/output, not the app chrome.
  - Theme variables are scoped (e.g. `.newsletter { --t-* }`).

- **I18n**
  - All UI copy is i18n-ready (even if starting with `en` only).

---

## API surface (recommended)

- `GET /api/newsletters` → list
- `POST /api/newsletters` → create
- `GET /api/newsletters/:id` → read
- `PUT /api/newsletters/:id` → update
- `POST /api/newsletters/:id/refresh-sources` → re-fetch connector content
- `POST /api/newsletters/:id/render` → return rendered HTML (preview)
- `POST /api/newsletters/:id/export/:provider` → export (mailchimp/brevo)

- `GET /api/connectors` / `POST /api/connectors`
- `POST /api/connectors/:id/test` → test credentials + mapping

- `GET /api/themes` → list available themes

Keep endpoints thin: they should primarily orchestrate storage + shared rendering + provider adapters.

---

## Connectors (CMS/Notion/etc.)

Connector design goals:
- consistent interface across sources
- predictable error handling
- easy to add new connectors without touching unrelated code

Suggested connector interface:
- **`listSources(config)`**: list available collections/pages
- **`fetchDocument(config, sourceRef)`**: fetch + return a normalized document
- **`validateConfig(config)`**: return actionable errors

Connector modules live under `server/connectors/` and must output the shared normalized format from `shared/`.

---

## Export adapters (Mailchimp/Brevo)

Export adapters:
- live in `server/exports/`
- accept `(newsletter, renderedHtml, ctx)` and return provider payload
- encapsulate provider quirks (template naming, folder IDs, merge tags, etc.)

Do not spread provider-specific logic across routes or UI.

---

## Development

### Requirements
- Node.js (LTS recommended)

### Setup
- Copy `env.example` → `.env`
- Configure connector credentials (via env vars)

### Run
- `npm install`
- `npm run dev`

---

## Security notes (must-follow)

- Treat all external content as untrusted.
- Sanitize/escape everything that ends up in HTML.
- Never log secrets.
- Be explicit about which fields are allowed into render output.
- Add tests for sanitization edge cases when expanding the markdown/HTML feature set.

---

## Contribution guidelines for LLM agents

If you are an LLM agent working on this repo:

- **Optimize for maintainability and extendability**
- Follow the existing patterns; copy the *structure* of an existing feature (not styles verbatim)
- Keep modules small and focused
- Avoid introducing dependencies; propose them explicitly if truly needed
- Don’t add runtime side-effects without cleanup

---

## License

TBD by the repo owner.






