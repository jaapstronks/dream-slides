## Roadmap docs (how we keep this repo’s plans sane)

This folder is the **single home** for roadmap-related docs.

If you are updating/adding roadmap content:

- **Start here**: `docs/roadmap/roadmap.md`
- **Big ideas backlog** (feature list + statuses): `docs/roadmap/backlog.md`
- **Curated “missing features” shortlist**: `docs/roadmap/missing-features.md`
- **Product roadmap (projects/milestones)**: `docs/roadmap/product-development-roadmap.md`
- **Deep dives** (keep details here, but link from the main roadmap):
  - `docs/roadmap/follow-along-improvement-plan.md`
  - `docs/roadmap/accessibility-roadmap.md`
  - `docs/roadmap/workspaces-collaboration-plan.md`
  - `docs/roadmap/new-slide-ideas.md`
  - `docs/roadmap/image-library-foundation.md`

### Rules (nudge for future maintainers + LLMs)

- **One source of truth for status**:
  - Put “DONE / PARTIAL / WIP / TODO” status in `docs/roadmap/backlog.md`
  - If you implement something substantial, **update the status within the same PR**.
- **Keep details in one place**:
  - If a topic has a dedicated plan doc (like follow-along), don’t duplicate paragraphs elsewhere—link to it.
- **Prefer stubs over drift**:
  - If you find an older doc outside `docs/roadmap/` that duplicates roadmap items, convert it to a short stub that points here.


