## Roadmap (canonical index)

This file is the **single starting point** for roadmap work.

### How to use this roadmap

- **Quick scan**: read “Now / Next / Later” below.
- **Details**: follow links to the deep-dive docs.
- **Status updates**: when something ships, update `docs/roadmap/backlog.md` in the same PR.

### Linked roadmaps / deep dives

- **Big ideas backlog (feature list + statuses)**: `docs/roadmap/backlog.md`
- **Product/OSS program roadmap (projects + milestones)**: `docs/roadmap/product-development-roadmap.md`
- **Follow-along plan**: `docs/roadmap/follow-along-improvement-plan.md`
- **Accessibility plan**: `docs/roadmap/accessibility-roadmap.md`
- **Workspaces/collaboration plan**: `docs/roadmap/workspaces-collaboration-plan.md`
- **New slide ideas**: `docs/roadmap/new-slide-ideas.md`
- **Ops docs**:
  - Security/privacy: `docs/ops/security-and-privacy.md`

### Now → Next → Later (high level)

This section is intentionally short; the detailed project breakdown lives in `docs/roadmap/product-development-roadmap.md`.

- **Now (OSS readiness + trust surface + workflow)**:

  - OSS readiness checklist (licenses/assets/demo data)
  - Remove hardcoded instance branding/URLs (self-host-first, white-label friendly)
  - Security/privacy + deployment/architecture docs (incl baseline security headers + sane defaults)
  - Lightweight CI + templates + release checklist
  - Protect `main` branch (required reviews + required CI checks)

- **Next (team workflow + media library + interoperability story)**:

  - Sharing/ACL (owner/editor/viewer)
  - Version history + restore UX
  - Media library v2
  - “Conference handoff” exports story (including resolution presets / 4K)
  - User settings + admin settings foundation (profile + UI language + supported slide languages)

- **Later (best-effort PPTX import + compliance pack + hosted readiness)**:
  - PPTX import tiers (structured + PNG fallback)
  - Compliance pack + retention controls
  - Managed hosting readiness (low-volume)

### Maintenance rules (please follow)

- **Do not** add new roadmap items in random docs.
- Add new items to `docs/roadmap/backlog.md` (ideas) or `docs/roadmap/product-development-roadmap.md` (projects).
- Keep old roadmap files outside `docs/roadmap/` as **stubs** that link here.
