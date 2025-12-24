## Product development roadmap (core expansion first; OSS launch later)

This roadmap is for evolving the current presentation system into a **strong core product** first, and only then packaging it as a credible open source “product launch”.

Primary links:

- Roadmap index (start here): `docs/roadmap/roadmap.md`
- Canonical backlog/status list: `docs/roadmap/backlog.md`
- Missing-features shortlist: `docs/roadmap/missing-features.md`
- Follow-along plan: `docs/roadmap/follow-along-improvement-plan.md`
- Accessibility plan: `docs/roadmap/accessibility-roadmap.md`
- Workspaces/collaboration plan: `docs/roadmap/workspaces-collaboration-plan.md`
- Image library foundation: `docs/roadmap/image-library-foundation.md`

---

### North star (positioning)

**A privacy-friendly, EU-hostable presentation system with governed slide building blocks, audience follow-along, and strong interoperability.**

What we optimize for:

- **Interoperability**: portable deck format + export bundles; no lock-in
- **Data minimization**: self-host-first; no tracking by default
- **Operational simplicity**: boring VPS deploy, predictable backups, low dependencies
- **Governance**: brand/theming as a first-class concept (themes + templates)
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

#### Now (0–6 weeks): core feature expansion (make it great for small teams)

Goal: improve the core feature set so the product is genuinely useful day-to-day, not just “launchable”.

- [ ] **Project A — Per-deck sharing/ACL (owner/editor/viewer)** (**M–L**)
  - UI: share dialog, invite by email, revoke access
  - Server: enforce ACL across list/get/update/publish/export
  - Keep it boring: no CRDT, no merge UI; optimistic concurrency remains the backstop

- [ ] **Project B — Templates / “slide master”** (**M–L**)
  - Layout presets and locked brand elements
  - Goal: reduce per-deck styling work and enforce consistent decks

- [ ] **Project C — Media library v2 (asset UX, not just storage)** (**M–L**)
  - Foundation is already in place (tags + per-language alts + upload optimization)
  - Next: replace asset, usage visibility, rights metadata (optional), better search/filter UX

- [ ] **Project D — Presenter experience essentials** (**S–M**)
  - Timer + run-of-show checklist
  - Confidence monitor view (slide + next + notes)

- [ ] **Project E — Follow-along expansion** (**M–L**)
  - Trivia interaction (slide type + presenter controls + audience UI)
  - Post-talk resources page (links/downloads/contact CTA)

#### Next (6–12 weeks): polish + discoverability + interoperability UX

Goal: make the product feel cohesive and scalable as the feature surface grows.

- [ ] **Project F — Search (presentation list + cross-slide)** (**S–M**)
  - Add list search across presentations
  - Add cross-slide search within a deck (title/body/notes), and consider global search later

- [ ] **Project G — Export UX upgrades** (**S–M**)
  - Explicit resolution presets (1080p/1440p/4K) mapped to existing export scale
  - Improve handoff-bundle UX/docs (handoff ZIP is already shipped)

- [ ] **Project H — Embedding (oEmbed)** (**M**)
  - CMS-friendly: paste a URL → it embeds with clear expectations

- [ ] **Project I — Accessibility checks inside the editor** (**M**)
  - Contrast warnings, alt-text reminders, “a11y title/summary” nudges

#### Later (when the core feels strong): OSS “product launch” readiness + compliance

Goal: reduce adoption friction and support burden for outsiders.

- [ ] **Project J — OSS packaging + trust surface** (**S–M**)
  - Add `LICENSE` (repo currently has none)
  - Redistributable fonts/assets audit
  - CI smoke + release hygiene
  - Deployment/architecture/security docs + baseline security hardening
  - Remove remaining hardcoded instance branding (white-label friendly)

#### Later (optional adoption friction removers)

- [ ] **Project K — PPTX import (best-effort + PNG fallback)** (**L–XL**)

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

- [ ] **Project L — Managed hosting readiness (low-volume, single-tenant)** (**M–L**)

  - [ ] One-click-ish deploy docs (compose + backups + updates)
  - [ ] Observability basics:
    - structured logs, disk usage warnings, backup verification notes
  - [ ] Abuse controls if any public endpoints exist:
    - rate limits, upload caps
  - [ ] Operational playbooks:
    - restore procedure, incident checklist, upgrade checklist

- [ ] **Project M — Compliance pack (EU buyers)** (**M**)
  - [ ] DPA template + TOMs summary (practical, not “lawyer theatre”)
  - [ ] Subprocessor list (even if “none”)
  - [ ] Data export/delete story:
    - export all presentations + uploads
    - “delete everything” admin action (self-host and managed)
  - [ ] Retention controls for interactive content (questions/interactions)

---

### “Product credibility” milestones (what to ship publicly)

- [ ] **Milestone 1 — Small-team core is strong**
  - sharing/roles + version restore feel solid
  - templates reduce work and keep decks consistent
  - media library is usable and searchable

- [ ] **Milestone 2 — Interoperability story is excellent**
  - handoff bundle is first-class and easy to use
  - export resolution is explicit and predictable

- [ ] **Milestone 3 — OSS launch ready**
  - license/assets are clear
  - deploy/upgrade path is documented
  - baseline security posture is documented and sane by default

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

### Immediate “easy wins” shortlist (1–2 day sprint)

- [ ] Presenter timer + run-of-show checklist
- [ ] Presentation list search (name/author)
- [ ] Template/master “v0” (one reusable preset)
- [ ] Share dialog UX stub (even if only admin-only at first)
