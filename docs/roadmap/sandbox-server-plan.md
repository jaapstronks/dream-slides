# Sandbox server plan (no-login demo instance)

## Context

We want a publicly accessible “sandbox” instance of this app that the marketing site (`/marketing/`) can link to. The sandbox should feel like the real product, but be abuse-resistant and disposable: **no user signup flow**, **no uploads**, and **all created content auto-deletes after a fixed TTL**.

This should be achieved as **a configuration + policy layer on the same application** (to keep feature parity), not a fork.

---

## Goals

- **No-login UX**: a visitor can open the sandbox and immediately create/edit presentations.
- **Per-visitor isolation** (preferred): each visitor sees only their own presentations by default.
- **Automatic deletion**: presentations expire after a TTL (e.g. 24h) and are cleaned up automatically.
- **No uploads**: prevent storing arbitrary user-provided images/files.
- **Seeded assets**: ship a curated image library (ideally local assets, or a small set of safe remote URLs).
- **Keep feature parity**: sandbox should be “the same app” with a “sandbox policy”.
- **Safe hosting**: rate limiting, quotas, and bounded disk usage.

## Non-goals (for the first iteration)

- Perfect isolation / multi-tenant security (this is a public demo, not a compliance boundary).
- Long-term persistence, collaboration accounts, or user management UI.
- Allowing user file uploads (we can revisit with strict quotas + virus scanning later).

---

## What we already have in the codebase (useful building blocks)

- **Uploads can already be disabled** via feature flags (`DISABLE_UPLOADS` and `DEMO_MODE`). The API router only mounts `/api/uploads` when uploads are enabled.
- **“Demo mode” already exists** (rate limits some expensive endpoints and makes image library read-only in parts).
- **Presentations already store `created` / `modified`** timestamps, and persistence is file-based in `server/data/presentations/*.json`.
- **Auth can be disabled**; currently “no auth” returns a default user that is effectively admin. This is convenient for internal dev, but sandbox needs different behavior.

---

## Proposed approach: “Sandbox mode” as a policy layer

### High-level architecture

Run the same server/client, but enable a **sandbox policy** through env flags:

- `SANDBOX_MODE=1` (new): enables sandbox behavior.
- `DISABLE_UPLOADS=1` (existing): disables `/api/uploads` endpoint.
- Optional: `DISABLE_AI=1` (existing) if we don’t want AI features in sandbox.

Sandbox policy should be centralized (single module) so it’s easy to reason about and hard to accidentally bypass:

- New server module proposal: `server/config/sandbox.js` (or `server/utils/sandbox.js`)
  - `sandboxEnabled()`
  - `sandboxTtlMs()`
  - `sandboxMaxPresentationsPerUser()`
  - `sandboxMaxSlidesPerPresentation()` (optional)
  - `sandboxAllowPublish()` (likely false)
  - `sandboxAllowExports()` (maybe true but rate-limited)

### Keeping feature parity

Principle: **the sandbox is the same app**; the difference is “what policy allows”.

- Avoid “forked routes”. Prefer:
  - a single check at the start of a handler, or
  - a storage wrapper that enforces policy (preferred for TTL + quotas).
- Sandbox policies should be expressed as:
  - **feature flags** (mount/unmount endpoints),
  - **request guards** (deny specific methods/routes),
  - **storage guards** (reject writes if over quota, and annotate with TTL metadata).

This makes it straightforward to keep parity: new features ship to both; sandbox either allows them by default or explicitly denies them via policy.

---

## Auth strategy (no-login, but isolated)

### Option A (simplest, not recommended): “everyone is admin”

If auth is disabled, the app currently treats the user as an admin. That means:

- Everyone sees all sandbox presentations.
- Users can delete each other’s decks.

This is fine for a *single shared demo deck* but is not a good sandbox UX.

### Option B (recommended): auto-generated “guest user” per visitor

On first request (or first HTML load), the server assigns a random guest identity and sets a cookie. The user never sees a login page.

Proposed behavior when `SANDBOX_MODE=1`:

- If there is no valid session cookie:
  - create a guest identity (e.g. `guest-<uuid>@sandbox.local`)
  - set a `sb_sandbox` cookie (distinct from the existing auth cookie to avoid coupling)
  - treat the request as authenticated with `isAdmin: false`
- Presentations are saved with:
  - `ownerEmail = guestEmail`
  - `createdBy / updatedBy = guestEmail`
  - `scope = private` (default)

Benefits:

- Visitors see only their own decks (already supported by list filtering for non-admin).
- No account provisioning, no password, no database.

Notes:

- This guest auth should be **separate from** the current `AUTH_USERS_*` mechanism so we don’t require `AUTH_SECRET` or configured user lists.
- We should keep the existing behavior unchanged unless sandbox mode is enabled.

---

## Data retention and TTL deletion

### Metadata

We need a durable way to mark sandbox decks and their expiry. Suggested addition to the presentation JSON:

- `sandbox: { enabled: true, created: <iso>, expires: <iso> }`

This is compatible with the current validation approach (it doesn’t forbid extra keys).

### Deletion policy

At minimum:

- Set `expires = now + SANDBOX_TTL_HOURS` on creation.
- Reject or hard-delete presentations that are expired.

### Cleanup implementation

We should do both:

- **On-request cleanup (best-effort)**:
  - When listing or reading a deck, if it’s expired, delete it.
  - Cheap and ensures old content disappears even if a background job stalls.
- **Background cleanup loop**:
  - `setInterval` every N minutes to scan and delete expired sandbox decks.
  - Also delete associated artifacts:
    - presentation versions/snapshots (if stored separately)
    - published artifacts (if sandbox allows publish; ideally it doesn’t)
    - polls / interactions bound to deleted presentations (best-effort)

### Quotas (strongly recommended for abuse resistance)

Per guest identity:

- `SANDBOX_MAX_PRESENTATIONS_PER_USER` (e.g. 10)
- `SANDBOX_MAX_SLIDES_PER_PRESENTATION` (e.g. 80)
- Rate-limit creation/update/export (reuse the existing demo rate limiter pattern).

---

## Uploads and image strategy

### Upload policy

For sandbox, set:

- `DISABLE_UPLOADS=1`

Additionally:

- Hide or disable upload UI affordances (client-side), but **server-side** blocking is the real control.

### Seeded “Unsplash-like” image library

We should avoid runtime fetching from Unsplash in the app server (rate limits, reliability, API keys). Prefer:

- **Local images in `assets/images/sandbox/`** (best)
  - curated, resized, and committed to repo
  - stored in `server/data/image-library.json` as `/assets/...` URLs

If we want true Unsplash images:

- store only **static HTTPS URLs** and keep the image library read-only
- include attribution metadata in `description/photographer/tags`

---

## Themes for sandbox (non-branded, system fonts)

Create 2–3 “neutral” themes and use them for the sandbox instance:

- `sandbox-minimal` (clean light)
- `sandbox-night` (dark)
- `sandbox-mist` (soft neutral)

Implementation detail:

- Themes live in `/themes/*.json` and are listed by `GET /api/themes`.
- **Important**: the shared `THEMES` allowlist currently gates validation; we should keep it in sync with shipped theme files.

We can pick a default theme for sandbox in one of two ways:

- Minimal change: ensure new sandbox presentations are created with `theme: 'sandbox-minimal'` when `SANDBOX_MODE=1`.
- More flexible: add `DEFAULT_THEME_ID` env var (used by creation/import).

---

## Hosting plan

### Recommended: one codebase, two deployments (prod + sandbox)

Run two instances of the same Node app:

- **Production**: current behavior, persistent storage, auth as configured.
- **Sandbox**: different env vars, separate data volume, TTL enabled, uploads disabled.

Key requirement: **separate data directories** so sandbox can be wiped without impacting prod.

#### Minimal hosting model (Docker + reverse proxy)

- `docker-compose` with two services:
  - `app-prod` (mounts `./server/data-prod` and `./server/uploads-prod`)
  - `app-sandbox` (mounts `./server/data-sandbox` and `./server/uploads-sandbox` (optional; can be empty if uploads disabled))
- Reverse proxy (Caddy, nginx, etc.) routes:
  - `app.example.com` → prod
  - `sandbox.example.com` → sandbox

Sandbox env suggestions:

- `SANDBOX_MODE=1`
- `DISABLE_UPLOADS=1`
- `DISABLE_AI=1` (optional)
- `SANDBOX_TTL_HOURS=24`
- `SANDBOX_MAX_PRESENTATIONS_PER_USER=10`
- `SANDBOX_MAX_SLIDES_PER_PRESENTATION=80`
- `HOST=0.0.0.0`
- `PORT=4177` (or container internal port)

### Operational concerns

- **Rate limiting**: keep the existing demo limiter pattern, and extend it for sandbox-specific expensive routes (exports, publish).
- **Disk bounds**: enforce quotas + TTL; optionally mount sandbox data on a smaller volume.
- **Observability**: basic request/error logging; maybe an “admin metrics” endpoint (read-only) to see counts and cleanup activity.

---

## Execution plan (phased)

### Phase 0: docs + themes (safe, low-risk)

- Add this roadmap doc.
- Add 2–3 sandbox themes + update shared theme allowlist.

### Phase 1: sandbox config + no-login guest sessions

- Add `SANDBOX_MODE` and a “guest session” cookie that yields `authedUser` with `isAdmin: false`.
- Ensure presentation list/read/write respects ownership (already mostly implemented for non-admin).

### Phase 2: TTL + cleanup + quotas

- Write `sandbox` metadata on created presentations.
- Implement:
  - on-request expiry deletion
  - background cleanup loop
  - quotas on create/update/import

### Phase 3: seed content + UI polish for sandbox

- Seed image library with curated images (local or static remote).
- Hide upload buttons and any “account” UI that doesn’t make sense in sandbox.
- Add subtle UI notice: “This is a sandbox. Presentations expire after X hours.”

### Phase 4: hosting + marketing integration

- Add a `docker-compose.sandbox.yml` (or extend existing) for a sandbox deployment.
- Configure Caddy (or your chosen proxy) for the sandbox subdomain.
- Update `/marketing/` site to link to `sandbox.example.com` and describe the sandbox behavior.

---

## Open questions (for review)

- **TTL length**: 6h / 24h / 72h? (UX vs cost)
- **AI features**: enabled in sandbox or not?
- **Exports/publish**: allow exports? allow public publish links? (abuse risk)
- **Isolation**: do we require per-visitor isolation (recommended) or accept a shared “everyone sees everything” list?
- **Unsplash policy**: do we want local images committed to repo, or remote URLs with attribution?








