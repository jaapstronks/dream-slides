## Product development roadmap (public-values OSS + support-light services)

This roadmap is for taking the current self-hosted slide creator and evolving it into:

- **A credible open source product** in the public values / digital sovereignty space
- **Support-light to run** (you can keep a day job)
- **Optionally hostable for a handful of orgs** (high price, low volume, fixed scope)

This doc intentionally focuses on **projects and TODOs**. It links to existing deeper docs where useful:

- Roadmap index (start here): `docs/roadmap/roadmap.md`
- Existing ideas backlog: `docs/roadmap/backlog.md`
- “Productized services” approach: `docs/option-a-open-source-and-productized-services-plan.md`
- Accessibility work: `docs/roadmap/accessibility-roadmap.md`
- Follow-along improvements: `docs/roadmap/follow-along-improvement-plan.md`

---

### North star (positioning)

**A privacy-friendly, EU-hostable presentation system with governed slide building blocks, audience follow-along, and strong interoperability.**

What we optimize for:

- **Interoperability**: portable deck format + export bundles; no lock-in
- **Data minimization**: self-host-first; no tracking by default
- **Operational simplicity**: boring VPS deploy, predictable backups, low dependencies
- **Governance**: brand/theming as a first-class concept (theme packs)
- **Separation of concerns**: slide types are canonical; client runtime behavior is clean + disposable

Non-goals (to keep it sustainable):

- “Compete with Canva / Google Slides on design ecosystem”
- Always-perfect PPTX fidelity
- Real-time collaborative editing (CRDT/OT) in the near term

---

### Operating model (to avoid support load)

If we offer services, they must be designed to **cap time spent**:

- **Self-host is the default**; managed hosting is invite-only.
- **Fixed scope packages** (install + theme pack + training) over “ongoing support”.
- If hosting: **annual invoice**, one technical contact at the customer, explicit boundaries, no “24/7”.
- Community: issues welcome, but “best effort” unless contracted.

---

### Roadmap overview (Now → Next → Later)

Effort scale: **S** (≤2 days), **M** (3–10 days), **L** (2–6 weeks), **XL** (multi-month).

#### Now (0–2 weeks): OSS readiness + basic trust + workflow

Goal: outsiders can run it, trust it, and upgrade it without you answering questions all day.

- [ ] **Project 0 — Protect `main` + minimal CI smoke** (**S**)
  - Enable branch protection rules for `main`:
    - require PRs (no direct pushes)
    - require at least 1 approval
    - require CI status checks (below)
  - Add a fast CI workflow:
    - `npm ci`
    - run a deterministic “smoke” script (start server, hit a few endpoints, stop)

- [ ] **Project A — OSS readiness checklist** (**M**)

  - [ ] Replace/verify redistributable fonts + assets (remove proprietary ones)
  - [ ] Add/confirm: `LICENSE`, `SECURITY.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md` (optional)
    - Note: repo currently has no `LICENSE` file → “open source” is legally ambiguous for adopters.
  - [ ] Add `env.example` with minimal, clear comments
    - Note: we intentionally use `env.example` (not `.env.example`) because some tooling ignores `.env*` files by default.
  - [ ] Ensure demo data is sanitized; never commit `server/data/*` or `server/uploads/*`
  - [ ] Document upgrade steps (when breaking changes happen)
  - [ ] Remove hardcoded instance branding/URLs so self-host installs don’t look/behave like `slides.ciiic.nl`:
    - `/go` follow-code entry page is currently a hardcoded branded HTML blob inside a server route (hard to theme/i18n/white-label)
    - OpenGraph `og:site_name` and a production base URL are currently hardcoded in server rendering

- [ ] **Project B — “Trust surface” docs (privacy/security/ops)** (**S–M**)

  - [ ] `docs/ops/security-and-privacy.md`:
    - auth model, cookies, what is stored, logs, data deletion
    - “no analytics by default” stance (and how to add privacy-preserving analytics if desired)
    - production guardrails (recommended defaults):
      - require auth in production unless explicitly opted out
      - baseline security headers (route-aware because embeds exist)
      - request body size limits (uploads are base64-in-JSON)
      - rate limits should not be demo-only; make them configurable
  - [ ] `docs/deployment.md`:
    - VPS + Docker compose + reverse proxy (Caddy)
    - backups (what to back up, restore steps)
    - configurable storage locations (data/uploads) for operators
  - [ ] `docs/architecture.md` (short): server/client/shared boundaries; slide-type pipeline

- [ ] **Project C — Easy workflow wins** (**S**)
  - [ ] Add GitHub issue templates:
    - Bug report (with repro steps + browser + export mode)
    - Feature request (problem-first)
  - [ ] Add PR template (checkboxes: docs updated, screenshots, cleanup added, etc.)
  - [ ] Add a “release checklist” doc:
    - bump version, changelog, smoke test, tag, deploy notes
  - [ ] Add a minimal CI workflow:
    - `npm ci` + `npm test` (or a lightweight “smoke” script) + `npm run audit` (your internal audit script)
  - [ ] Add a scripted smoke check (non-interactive):
    - start server, hit a few endpoints (`/`, `/api/slide-types`), then stop

#### Next (2–8 weeks): collaboration + media library + interoperability bundle

Goal: credible “team workflow” and “conference handoff” story.

- [ ] **Project D0 — User settings + admin settings foundation (language + profile)** (**M**)
  - User settings (application-wide; no always-visible language toggle):
    - display name
    - profile image/avatar
    - UI language preference
    - default slide language for new presentations
  - Admin settings (GUI):
    - configure which **slide/presentation languages** are supported
    - when >2 languages are enabled, use a **dropdown** in the presentation language picker
  - Notes:
    - UI language and slide authoring language are independent
    - This is mostly “copy + configuration + plumbing”; slide content generation/translation already has a base

- [ ] **Project D — Share presentations with team members (ACL)** (**M–L**)

  - [ ] Presentation-level permissions: **owner / editors / viewers**
  - [ ] UI: share dialog, invite by email, revoke access
  - [ ] Server: enforce ACL across list/get/update/publish/export
  - [ ] Optional: share-by-link with token (viewer) + revocation
  - [ ] Add “audit-ish” metadata: who last modified, when

- [ ] **Project E — Media library v2 (the “good enough” version)** (**M–L**)

  - [ ] Central library view:
    - upload, browse, search, tags, usage count
  - [ ] Dedupe via hash (avoid duplicate uploads)
  - [ ] “Replace asset” (preserve references)
  - [ ] Rights metadata (optional): source URL, license, attribution text
  - [ ] Quotas: per instance (and per org if/when multi-tenant)
  - [ ] Export behavior: ensure offline HTML embeds required assets

- [ ] **Project F — Handoff bundle export (ZIP)** (**M**) (see `docs/roadmap/backlog.md`)

  - [ ] Export a single ZIP containing:
    - PDF (print)
    - PPTX (current approach is slide PNGs in PPTX)
    - Slide PNGs
    - Standalone HTML export
    - README explaining what’s inside + recommended usage

- [ ] **Project G — Version history (lightweight)** (**M**)
  - [ ] Keep simple snapshots (“save points”) rather than full diff history
  - [ ] UI: “restore version” + “download version JSON”
  - [ ] Storage: bounded retention (last N snapshots per deck)

#### Later (2–6 months): PPTX import (best-effort) + managed hosting readiness + compliance pack

Goal: remove adoption friction while keeping support demands low.

- [ ] **Project H — PPTX import (best-effort + PNG fallback)** (**L–XL**)

  - Support tiers:
    - [ ] **Tier 1 (structured import)**: title + bullets + basic images
    - [ ] **Tier 2 (fallback)**: render slide to PNG and import as image slide
  - Key decisions:
    - [ ] Which slide types do we map to (title/body, image+text, full-image)?
    - [ ] Where does PPTX → PNG rendering happen?
      - Prefer sovereignty-friendly option: server-side LibreOffice headless (documented, optional)
  - UX:
    - [ ] Import report: “X slides editable, Y slides imported as images”
    - [ ] Per-slide choice: “try structured” vs “force image”
    - [ ] Preserve speaker notes if present (where possible)

- [ ] **Project I — Managed hosting readiness (low-volume, single-tenant)** (**M–L**)

  - [ ] One-click-ish deploy docs (compose + backups + updates)
  - [ ] Observability basics:
    - structured logs, disk usage warnings, backup verification notes
  - [ ] Abuse controls if any public endpoints exist:
    - rate limits, upload caps
  - [ ] Operational playbooks:
    - restore procedure, incident checklist, upgrade checklist

- [ ] **Project J — Compliance pack (EU buyers)** (**M**)
  - [ ] DPA template + TOMs summary (practical, not “lawyer theatre”)
  - [ ] Subprocessor list (even if “none”)
  - [ ] Data export/delete story:
    - export all presentations + uploads
    - “delete everything” admin action (self-host and managed)
  - [ ] Retention controls for interactive content (questions/interactions)

---

### “Product credibility” milestones (what to ship publicly)

- [ ] **Milestone 1 — Open source ready**

  - outsiders can install + deploy
  - docs exist for security/privacy/ops
  - no proprietary assets included by accident

- [ ] **Milestone 2 — Team workflow baseline**

  - sharing + roles on a deck
  - basic version restore
  - media library usable and searchable

- [ ] **Milestone 3 — Interoperability story**
  - handoff bundle export
  - (optional) PPTX import with honest expectations

---

### Suggested repo “project board” setup (lightweight)

Keep it simple so it doesn’t become admin work:

- **Labels**

  - `area:editor`, `area:presenter`, `area:follow`, `area:exports`, `area:storage`, `area:auth`
  - `type:bug`, `type:feature`, `type:docs`, `type:security`
  - `effort:S`, `effort:M`, `effort:L`
  - `public-values:privacy`, `public-values:interop`, `public-values:accessibility`

- **Issue hygiene rules**
  - every issue has: problem statement, acceptance criteria, out-of-scope notes
  - anything “support heavy” must include a plan to reduce support (docs/UX automation)

---

### Immediate “easy wins” shortlist (if you want a 1–2 day sprint)

- [ ] Add issue templates + PR template
- [ ] Add `env.example` (if missing) + “deploy in 15 minutes” doc
- [ ] Add `SECURITY.md` + `docs/ops/security-and-privacy.md`
- [ ] Add “handoff bundle export” as a single flagship feature (ZIP)
- [ ] Add a small “About this project” page that states the public-values stance (no tracking, self-host-first, open formats)
