# Missing features (most important)

Last updated: 2025-12-24  
Scope: product-facing “what we still can’t do yet” (not refactors).  
Primary source: `docs/roadmap/backlog.md` (this file is a curated, prioritized subset).

## Top priorities (highest leverage)

- **Collaboration & sharing (ACL + history)**  
  Share a deck with other users with **owner/editor/viewer** permissions, plus **change history + restore** (and eventually presence/soft-locking).

- **Template system / “slide master”**  
  Reusable layout presets + locked brand elements to reduce per-deck styling work and keep decks consistent.

- **oEmbed support**  
  Auto-embed when pasting a public URL (CMS-friendly), with clear expectations.

## Presenter experience upgrades

- **Presenter timer + run-of-show checklist**  
  Simple clock/timers and per-slide cues for smoother delivery.

- **Rehearsal mode + per-slide duration analytics**  
  Time the deck, learn where the pacing breaks, and iterate.

- **Confidence monitor view**  
  Slide + next slide + notes in one place (great for multi-display setups). (Speaker notes companion exists; this is a distinct presenter multi-display view.)

## Audience / follow-along (beyond current)

_(Poll/Likert/Feedback + Q&A are in place; “trivia” and richer modes are still missing.)_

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

- **Export resolution presets (1080p/1440p/4K)**  
  Exports already support scaling; make it explicit and easy in the UI.

## Media / assets

- **Asset library with tagging**  
  A real library for logos/backgrounds/icons with search + tagging.

- **Bunny integration improvements**  
  Direct picker, URL validation, optional upload pipeline, and signed URL handling for private media.

## Platform / quality-of-life

- **Search (presentation list + cross-slide)**  
  We have **slide list search inside the editor**, but we still need:
  - presentation list search (find decks by title/author)
  - cross-slide content search (titles, bodies, notes, etc.) in a way that’s fast and predictable.

- **Instance branding / white-labeling**  
  Make self-host installs feel first-class: configurable instance name/logo/canonical URL and remove hardcoded branding from public entry points.

- **Accessibility checks**  
  Contrast warnings, alt-text reminders, and a11y affordances in the editor.

- **User settings + admin settings foundation (profile + UI language + supported slide languages)**  
  User settings (display name, avatar, UI language, default language for new presentations) + admin-controlled supported slide languages.

- **Multi-tenant workspaces / org support**  
  True workspaces/teams, not just a single-user world.

- **Backups + import/export admin tooling**  
  Operational safety: backup/restore, bulk export/import, migration helpers.

## Notes / references

- Canonical “big list”: `docs/roadmap/backlog.md`
- Follow-along foundation status: `docs/roadmap/follow-along-improvement-plan.md`
