## Option A plan: Open source + productized services (no “startup mode”)

This doc is a **working plan** to open source this project while keeping it usable for the current organization (CIIIC) **without maintaining a separate fork**.

The intent is:

- Keep the core project public and reusable (“presentation system”).
- Move organization-specific branding/behavior into **theme packs** and config.
- Monetize (optionally) via **fixed-scope implementations** (“productized services”), not a SaaS.

---

## North star (positioning)

**A privacy-friendly, EU-hostable slide deck builder that enforces brand compliance.**

Key differentiators to lean into (and repeat in all comms):

- **Brand governance**: locked layouts/colors/fonts; you can’t “mess up” the deck.
- **Fast production**: consistent components + predictable slide types.
- **Interoperability**: HTML/PDF/PNG/PPTX export, embeddable player, publish links.
- **Digital sovereignty**: self-hostable, minimal third-party dependencies, EU-friendly infra choices.

---

## Deliverables (what “open source ready” means)

- A repository that can be cloned and run by outsiders with minimal local setup.
- No organization-specific secrets, domains, or customer data in the repo.
- Brand-specific assets are optional and **replaceable** via config/theme packs.
- Clear documentation:
  - installation + deploy
  - theming + branding
  - security model
  - contribution rules
  - licensing and commercial offering boundaries

---

## Work plan (high-level phases)

### Phase 0 — Scoping + decisions (1–2 hours)

- **Decide license strategy** (see “Licensing” section).
- **Decide “public demo stance”**:
  - self-host only, or
  - public demo instance with guardrails (rate limits, no-auth or demo-auth, data resets).
- **Define the supported themes concept** (one or many; file layout; what is configurable).

### Phase 1 — Compartmentalize CIIIC branding (1–3 days)

Goal: keep CIIIC usage intact, but move all org-specific elements into a theme pack.

### Phase 2 — Documentation + OSS hygiene (1–2 days)

Goal: outsiders can use and trust the repo.

### Phase 3 — “Productized services” packaging (half day)

Goal: define what you sell, how you limit support, how people engage you.

### Phase 4 — Lightweight marketing (ongoing, low effort)

Goal: recognition and inbound leads without becoming a full-time marketer.

---

## Phase 1 TODOs: Compartmentalize CIIIC branding (no fork)

### A) Theme packs (create a theme abstraction)

Move anything that is “CIIIC-specific” into a theme pack such as:

- `themes/default/` (open source default theme)
- `themes/ciiic/` (CIIIC theme pack; can be private or optional)

Theme pack contents:

- **CSS variables + overrides**:
  - brand colors
  - typography (font stacks)
  - spacing/tokens (if needed)
- **Assets**:
  - logos
  - default backgrounds
  - partner logos (optional)
- **Slide presets** (optional):
  - curated default slide templates for the org

Implementation approach:

- Add a `THEME_ID` (or similar) env var / config value.
- Make the app resolve:
  - `client/styles/theme.css` (current) → becomes “base theme tokens”
  - theme overrides layered on top: `themes/<id>/theme.css`
- Ensure exports also pick up the theme overrides (PDF/HTML/PNG exporters).

### B) Remove hard-coded CIIIC references from text/UI

Find and replace CIIIC-specific naming in:

- page titles
- Open Graph tags
- default preview images
- labels like “CIIIC Slide Creator”

Replace with neutral branding like:

- “Slide Deck Builder”
- “Presentation System”

Allow override via config (env var):

- `APP_NAME`
- `APP_PUBLIC_URL` (if needed for canonical URLs)

### C) Partner logos + org asset libraries

Currently, partner logos/backgrounds come from `assets/images/...`.

Goal:

- keep a neutral default set (or empty)
- allow theme pack to add its own assets

Approach:

- `assets/` remains “public assets shared by all”
- add a new theme assets dir served similarly:
  - e.g. `/themes/<id>/...`
- Update the assets listing APIs (`/api/assets/partnerlogos`, `/api/assets/backgrounds`) to be theme-aware.

### D) Fonts and licensing

If your fonts are not redistributable (very likely), you must:

- remove proprietary fonts from the open source repo
- replace them with OSS fonts (Inter, IBM Plex, Source Sans, etc.)
- keep the “embed fonts for export” mechanism working with the OSS fonts

Make “custom fonts” a documented theme pack feature:

- “drop `.woff2` here” or configure a font URL
- clarify licensing responsibility on the user

### E) Demo content/data separation

Do not ship real decks or private uploads.

- add `server/data/*` and `server/uploads/*` to `.gitignore` if not already
- provide a `seed/` script or demo dataset (sanitized)

### F) Environment config cleanup

Create an `.env.example` for:

- `PORT`, `HOST`
- auth settings
- “theme id”
- storage paths (if configurable)

Ensure the README doesn’t contain private IPs/domains (move them to private ops docs).

---

## Phase 2 TODOs: OSS hygiene + security posture

### A) Repo hygiene

- Add `LICENSE`
- Add `CODE_OF_CONDUCT.md` (optional but helpful)
- Add `CONTRIBUTING.md`
- Add `SECURITY.md` (how to report vulnerabilities)
- Add `CHANGELOG.md` (keep it short; “Unreleased” is fine)

### B) Documentation (minimum set)

- `docs/architecture.md`
  - overview of server/client structure
  - storage model (file-based)
  - export pipeline (HTML/PDF/PNG)
- `docs/theming.md`
  - what a theme pack is
  - what can be customized
  - example: “create your org theme”
- `docs/deployment.md`
  - Docker deployment
  - reverse proxy notes (Caddy)
  - backups (data + uploads)
- `docs/security.md`
  - auth model
  - best practices (HTTPS, secure cookies)
  - public share link risks

### C) Basic abuse prevention (if you host a public demo)

If you run a public demo, do at least:

- rate limits on auth + publish + upload endpoints
- a scheduled cleanup job for demo data
- storage caps per demo session

### D) Privacy stance

Write a short “privacy stance” doc:

- no tracking by default
- minimal third-party calls
- explain what data is stored where

---

## Phase 3 TODOs: Productized services (how to earn money without SaaS)

### Package 1: “Brand Pack + Install”

Fixed scope deliverables:

- deploy to customer’s EU VPS (or their infra)
- configure auth
- install a custom theme pack:
  - logo(s), colors, fonts, background styles
  - 5–10 approved slide types/presets
- short handover doc + 60–90 min training

Rules to avoid endless support:

- includes X weeks of fixes (e.g. 2 weeks)
- changes beyond scope are a new package
- no “general design consulting” unless explicitly added

### Package 2: “Template Library + Governance”

Fixed scope deliverables:

- convert their brand guidelines into:
  - theme tokens
  - locked slide templates
- define governance:
  - who can publish
  - who can create/edit
  - review workflow (optional)

### Optional retainer (only if you want it)

- small monthly fee for updates + security patches
- strict SLA boundaries (e.g. “best effort within 5 business days”)

---

## Phase 4 TODOs: Lightweight marketing (recognition-first, low-maintenance)

### A) One flagship write-up (the “digital sovereignty” piece)

Title ideas:

- “Brand-governed presentations: reduce slide debt without SaaS lock-in”
- “A privacy-friendly slide system: publishing decks like websites”
- “From PowerPoint chaos to governed templates (self-hosted)”

Outline:

- the problem (brand drift + time sink + dependency on big suites)
- the approach (governed components + web publishing + exports)
- sovereignty angle (self-host, EU infra, minimal dependencies)
- demo screenshots + architecture diagram
- “how to run it yourself”

### B) 3 smaller posts (each can be short)

- **Export interoperability**: PNG/PDF/PPTX bundle approach for conference handoff
- **Embedding**: embed player + SDK for CMS workflows (Craft/Nuxt)
- **Presenter experience**: notes, mobile companion, and reliability lessons

### C) Distribution that doesn’t require “growth hacking”

- post the flagship write-up on your personal site + cross-post (where appropriate)
- share to:
  - EU digital sovereignty communities
  - govtech/civic tech circles
  - design systems/brand governance communities
- do 1–2 talks:
  - local meetup
  - a conference talk on “governed templates” and “web-first decks”

### D) “Inbound” call-to-action (simple)

On the repo + blog:

- “If your org wants a custom brand pack + setup, contact me”
- clear package scope + price range (even ballpark)
- link to demo + screenshots

---

## Licensing strategy (choose deliberately)

This is a values + incentives choice; pick one and document it:

- **AGPLv3**: strong copyleft; discourages proprietary hosted forks; aligns with “public values” but some companies avoid it.
- **MPL-2.0**: file-level copyleft; more business-friendly while still protecting improvements.
- **Apache-2.0/MIT**: permissive; easiest adoption, but others can monetize without contributing back.

If you plan to sell implementations, **MPL-2.0 or AGPL** often fits the “open + sovereignty” vibe while still enabling services.

---

## Optional: how to keep this from becoming your full-time job

Hard boundaries to set early:

- No “free tier” hosted SaaS.
- Public demo is either:
  - “best effort, no guarantees” or
  - password protected / invite only.
- Paid work is **fixed scope** with a defined handover and end date.
- Issues are welcome, but no guaranteed response time unless contracted.

---

## Next actions (immediately actionable)

- Create a private checklist issue called **“OSS readiness”** and copy Phase 1–2 TODOs into it.
- Decide license: AGPL vs MPL vs permissive.
- Identify which assets/fonts must be removed/replaced before publishing.
- Decide whether the CIIIC theme pack stays:
  - in a private repo, or
  - in a private folder ignored by git, or
  - in a separate “theme pack” repo.











