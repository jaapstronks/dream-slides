## Public demo plan (no AI, no uploads)

Goal: run a **public demo instance** that builds credibility and is useful to try, without creating ongoing support or abuse risk.

Constraints (explicit):

- **No AI** in the demo.
- **No uploads** in the demo.
- Users can still pick images from:
  - built-in assets (`/assets/...`), and
  - the shared image library (`/api/image-library` GET).

---

### Recommended demo posture (two good options)

#### Option 1 (lowest risk): “showcase demo” (mostly read-only)

- Publish 1–3 curated decks.
- Promote the published URLs (`/p/<id>-<slug>`) and embed player (`/embed/<id>`).
- Do **not** expose a full editor to anonymous users.

Pros:

- Near-zero abuse surface
- No cleanup burden

Cons:

- People can’t “try editing” without extra steps

#### Option 2 (most useful): “sandbox editor demo” (writeable but disposable)

- The editor is accessible, but all data is **ephemeral**:
  - wipe nightly (or every few hours)
  - optionally cap creation/update rates
- Disable uploads and AI.

Pros:

- Real product trial

Cons:

- Requires guardrails (rate limits + cleanup) to avoid abuse

---

### Demo-mode feature flags (implemented)

You can now disable AI and uploads without code changes:

- `DEMO_MODE=1` (implies both below)
- `DISABLE_AI=1` (disables `/api/ai/*`)
- `DISABLE_UPLOADS=1` (disables `POST /api/uploads`)
- `TRUST_PROXY=1` (optional: if running behind a reverse proxy, trust `X-Forwarded-For` for rate limiting)

Notes:

- When disabled, those endpoints behave as “not found” (not advertised).
- In demo mode, the **image library is read-only** server-side (no POST/PUT/DELETE) to prevent abuse.

---

### Rate limiting (what it would entail)

This repo currently has no rate limiting layer. For a public demo, we should add rate limiting at **one** of these layers:

#### A) Reverse proxy layer (recommended if available)

Pros:

- protects Node before request parsing
- no app code changes

Cons:

- depends on the proxy stack (Caddy may require plugins for rich rate limiting)

#### B) App-layer in-memory limiter (portable, no dependencies)

Pros:

- works anywhere (VPS, Docker)
- can be endpoint-specific

Cons:

- in-memory only (resets on restart; multi-instance needs shared storage)

Suggested per-IP limits for a sandbox demo (starting point):

- **Auth/login** (if enabled): 10/min (plus backoff)
- **Create presentation**: 5/min
- **Update presentation**: 30/min
- **Publish**: 5/min
- **Exports** (CPU-heavy):
  - `pdf-slides`, `png`, per-slide PNG rendering: 5/min
- **Follow Q&A** (public endpoints):
  - new question: 5/min
  - upvotes/reactions: 30/min

Also add:

- small **request body size** limits on JSON endpoints
- per-route **concurrency** caps for exports (avoid Puppeteer pile-ups)

---

### Scheduled cleanup/reset (implemented script + operations)

For a sandbox demo, schedule a periodic reset to keep disk usage predictable and remove abuse content.

Implemented helper:

- `node scripts/demo-reset.js`
  - deletes demo presentations + published entries + session-ish data + uploads
  - recreates required directories so the server can boot

Recommended schedule:

- **Nightly reset** (minimum)
- Optionally **every 6 hours** if you expect a lot of traffic

Operational notes:

- Run the demo on its own VPS or its own data volume so the script can never affect production.
- Always back up production; demo resets should not need backups.

---

### “No uploads” demo UX (what we’d need to verify)

Because uploads are disabled, ensure the editor UX still feels complete:

- the image picker should clearly offer:
  - built-in backgrounds/partner logos
  - image library items
- upload UI should be hidden or show “disabled in demo”

This is partly UI work (client), not just API flags.

---

### Abuse guardrails checklist (sandbox demo)

- [ ] **DEMO_MODE=1** and **DISABLE_UPLOADS=1** and **DISABLE_AI=1**
- [ ] Rate limiting (proxy or app layer)
- [ ] Export concurrency limits (especially Puppeteer)
- [ ] Scheduled resets (`scripts/demo-reset.js`)
- [ ] Disk usage monitoring/alerts (or hard caps via container volume limits)
- [ ] Optional: require a simple password to access the editor UI (reduces bot traffic)


