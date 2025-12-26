## Roadmap (canonical index)

This file is the **single starting point** for roadmap work.

### How to use this roadmap

- **Quick scan**: read “Now / Next / Later” below.
- **Details**: follow links to the deep-dive docs.
- **Status updates**: when something ships, update `docs/internal/roadmap/backlog.md` in the same PR.

### Linked roadmaps / deep dives

- **Big ideas backlog (feature list + statuses)**: `docs/internal/roadmap/backlog.md`
- **Product roadmap (projects + milestones)**: `docs/internal/roadmap/product-development-roadmap.md`
- **Follow-along plan**: `docs/internal/roadmap/follow-along-improvement-plan.md`
- **Accessibility plan**: `docs/internal/roadmap/accessibility-roadmap.md`
- **Workspaces/collaboration plan**: `docs/internal/roadmap/workspaces-collaboration-plan.md`
- **New slide ideas**: `docs/internal/roadmap/new-slide-ideas.md`
- **Ops docs**:
  - Security/privacy: `docs/internal/ops/security-and-privacy.md`

### Now → Next → Later (high level)

This section is intentionally short; the detailed project breakdown lives in `docs/internal/roadmap/product-development-roadmap.md`.

- **Now (core feature expansion + workflow stability)**:

  - Collaboration baseline that small teams can trust:
    - workspaces/shared scope (already shipped)
    - version history + restore (already shipped)
    - per-deck sharing/ACL (owner/editor/viewer) + share UI (**next**)
  - Templates / “slide master” (layout presets + locked brand elements)
  - Media / assets:
    - image library is now a solid foundation (tags + per-language alts + upload optimization)
    - next: asset tagging UX + replace asset + usage visibility
  - Presenter experience: timer + run-of-show + confidence monitor view
  - Audience / follow-along: trivia + richer post-talk resources

- **Next (polish + interoperability + scale-up of the core)**:

  - Search:
    - presentation list search
    - global search across slide titles/bodies/notes
  - Export UX upgrades:
    - explicit resolution presets (1080p/1440p/4K) that map to existing scale support
    - clearer “handoff bundle” story (already shipped) + docs/UI polish
  - Embedding: oEmbed (CMS-friendly)
  - Accessibility: continue the public share a11y roadmap + add editor-side checks/warnings

- **Later (open source “product launch” readiness + compliance)**:
  - OSS packaging:
    - license + redistributable assets audit
    - CI smoke + release hygiene
    - deployment/ops docs + security baseline hardening
    - remove remaining hardcoded instance branding (white-label friendly)
  - Best-effort PPTX import tiers (structured + PNG fallback)
  - Compliance pack + retention controls
  - Managed hosting readiness (low-volume)

### Maintenance rules (please follow)

- **Do not** add new roadmap items in random docs.
- Add new items to `docs/internal/roadmap/backlog.md` (ideas) or `docs/internal/roadmap/product-development-roadmap.md` (projects).
- Keep old roadmap files outside `docs/internal/roadmap/` as **stubs** that link here.
