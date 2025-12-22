# Missing features (most important)

Last updated: 2025-12-22  
Scope: product-facing “what we still can’t do yet” (not refactors).  
Primary source: `docs/general-roadmap.md` (this file is a curated, prioritized subset).

## Top priorities (highest leverage)

- **Handoff exports bundle (ZIP)**  
  Export a single ZIP containing **PDF + PPTX + PNGs + HTML + README** so people can hand off to conference AV teams and other tooling.

- **Speaker notes (authoring + export) + mobile companion**  
  Notes per slide, a mobile view that follows the presenter, and export notes as **Markdown/DOCX**. (Mobile companion is explicitly called out in `docs/general-roadmap.md`.)

- **Collaboration & sharing (ACL + history)**  
  Share a deck with other users with **owner/editor/viewer** permissions, plus **change history + restore** (and eventually presence/soft-locking).

- **Embed SDK + CMS-friendly integration**  
  A small embed loader + **events API** (`slidechange`, etc.) and integration patterns that play well with Nuxt/Craft, plus **oEmbed**.

- **Template system / “slide master”**  
  Reusable layout presets + locked brand elements to reduce per-deck styling work and keep decks consistent.

## Presenter experience upgrades

- **Presenter timer + run-of-show checklist**  
  Simple clock/timers and per-slide cues for smoother delivery.

- **Rehearsal mode + per-slide duration analytics**  
  Time the deck, learn where the pacing breaks, and iterate.

- **Confidence monitor view**  
  Slide + next slide + notes in one place (great for multi-display setups).

## Audience / follow-along (beyond current)

_(Poll/Likert are in place; “trivia” and richer modes are still missing.)_

- **Trivia interaction slide type + scoring**  
  A `trivia-slide` with correct answer reveal + optional scoreboard.

- **Second-screen “audience mode” enhancements**  
  A richer follow experience (resources, links, mobile-optimized modes) beyond just mirroring the current slide.

- **Post-talk resources page**  
  A shareable page with links/downloads/contact CTA after the session.

## Exports & compatibility (longer-term)

- **MP4 video export**  
  Record slide timings/animations to produce a video (useful for social/async).

- **SSR-friendly static export (SEO/print)**  
  Pre-render HTML per slide for better embedding and archival.

## Media / assets

- **Asset library with tagging**  
  A real library for logos/backgrounds/icons with search + tagging.

- **Bunny integration improvements**  
  Direct picker, URL validation, optional upload pipeline, and signed URL handling for private media.

## Platform / quality-of-life

- **Search across slides**  
  Global search (titles, bodies, notes, etc.) to make large decks manageable.

- **Accessibility checks**  
  Contrast warnings, alt-text reminders, and a11y affordances in the editor.

- **Multi-tenant workspaces / org support**  
  True workspaces/teams, not just a single-user world.

- **Backups + import/export admin tooling**  
  Operational safety: backup/restore, bulk export/import, migration helpers.

## Notes / references

- Canonical “big list”: `docs/general-roadmap.md`
- Follow-along foundation status: `docs/follow-along-improvement-plan.md`
- Refactor posture: `docs/refactoring-priorities.md`
