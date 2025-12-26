# Accessibility roadmap (public shared presentations)

Roadmap note: the roadmap index is `docs/roadmap/roadmap.md`.

This project now supports publicly shareable URLs (`/p/<publishId>-<slug>`). Treat those pages as **standalone websites**: semantic HTML, usable keyboard navigation, and screen-reader compatibility are key.

## What we already improved (baseline)

- **Only the active slide is exposed to screen readers**

  - Non-active slides are hidden from the accessibility tree (`aria-hidden="true"`) and made non-interactive (`inert`).
  - Active slide gets `aria-current="true"`.
  - Implemented in `server/utils/export-html.js`.

- **Semantic page structure**

  - `header` + `main` + `footer` landmarks in the exported/public HTML.
  - SR-only `role="status"` updates and a `role="progressbar"` mirror of slide progress.
  - Implemented in `server/utils/export-html.js`.

- **Keyboard handling that doesn’t break interactive content**

  - Avoids hijacking navigation keys while typing in inputs.
  - Space-to-advance only triggers when focus is on the “page background”.
  - Implemented in `server/utils/export-html.js`.

- **Skip link + focus visibility**

  - “Skip to slides” link and visible `:focus-visible` outline for interactive elements.
  - Implemented in `client/styles/slides.css`.

- **More semantic slide markup + improved `alt` defaults**
  - Converted key heading-like wrappers to real headings (`h1/h2/h3`), added `figure/figcaption` where appropriate.
  - Improved image `alt` fallback (explicit alt → caption/title → filename-derived).
  - Added optional `altNl` / `altEn` fields to `image-slide` and `image-text-slide`.
  - Implemented in `shared/slide-types.js`.

## TODOs (prioritized)

### P0 — Do next (high impact)

#### P0.1 Add explicit alt-text UX everywhere it matters

Even with better fallbacks, **good `alt` requires author intent**.

- **Add `alt` fields** to all image-like content:
  - `split-partner-title-slide` logos (per-logo alt if possible)
  - any other slide types that render images
  - consider a per-slide “decorative image” toggle to allow `alt=""` when appropriate
- **Add editor UX**:
  - Help text: “Describe what’s important in the image, not the slide title.”
  - Character limit guidance (e.g. 120–180 chars)
- **Implementation notes**
  - Extend `SLIDE_TYPES[...].fields` in `shared/slide-types.js` (like `altNl/altEn` already added for two slide types).
  - Ensure `client/views/editor.js` renders these fields clearly and includes the help copy.

Progress (2025-12):

- ✅ `split-partner-title-slide`: per-logo alt (`logo1Alt`…`logo5Alt`) already present
- ✅ `logo-wall-slide`: added per-logo explicit alt (`logo{n}Alt`) and editor UI for it
- ✅ `team-cards-slide`: added per-person photo explicit alt (`card{n}Alt`) and editor UI for it
- ✅ Editor UX: alt help text now consistently shows for these fields (including inside custom slide forms)
- ✅ Added a “decorative image” toggle for `image-slide` and `image-text-slide` to intentionally set `alt=""` (even when title/caption exist)

#### P0.2 Add visible navigation controls (not only shortcuts)

Keyboard shortcuts are efficient but **not discoverable** and don’t help touch-only users.

- **Add Prev/Next buttons** in the public/standalone view.
  - Labels: “Previous slide”, “Next slide”
  - Disable at ends, or loop intentionally (pick one)
- **Implementation notes**
  - In `server/utils/export-html.js`, render `<button>` controls in the UI.
  - Wire to `show(idx ± 1)` and ensure tab order makes sense.
  - Ensure the active slide remains the only interactive region if `inert` is kept.

Progress (2025-12):

- ✅ Added visible **Previous/Next** buttons to the public/standalone view footer (next to progress), wired to `show(idx ± 1)` and **disabled at ends** (`server/utils/export-html.js`).

### P1 — Next (important, but can follow P0)

#### P1.1 Stronger language handling

Currently `<html lang>` is chosen with a simple heuristic (defaults to NL, switches to EN if any slide explicitly sets `content.lang === "en"`).

- **Add a presentation-level language setting** (e.g. `presentation.lang`).
- **Implementation notes**
  - Add field to stored presentation model.
  - Add editor setting / metadata panel.
  - Use it in exports and public share rendering (replace heuristics).

Progress (2025-12):

- ✅ Added `presentation.lang` (NL / EN-GB) and editor control (Deck settings).
- ✅ Public/standalone + export HTML now use the resolved deck language for `<html lang="...">` across HTML/PDF/PNG/print exports (server export utilities).

#### P1.2 Better SR announcements and slide labeling

Current SR status is “Slide X of Y: <title-ish>”. Better would be to announce the slide’s main heading and optionally a summary.

- **Add per-slide a11y labels**:
  - Prefer the first semantic heading (`h1/h2`) or an explicit “Accessibility title” field.
  - Optional “Accessibility summary” field for dense slides.
- **Implementation notes**
  - Either compute labels by slide type (server-side) or add optional content fields authors can set.

Progress (2025-12):

- ✅ Added global per-slide fields `a11yTitle` / `a11ySummary` (available on all slide types in the editor).
- ✅ Standalone/public view now:
  - announces “Slide X of Y: …” via a SR-only `role="status"` region
  - uses `a11yTitle` / `a11ySummary` when provided (else falls back to first heading)
  - hides non-active slides from SR (`aria-hidden`, `inert`) and marks the active one with `aria-current`

### P2 — Later / ongoing (quality + compliance)

#### P2.1 Contrast and theming accessibility

Some slide designs may fail contrast, especially with background images/gradients.

- **Add a “contrast overlay” toggle** for relevant slide types.
- **Add editor warnings** (even basic heuristics help).
- **Implementation notes**
  - Extend theme variables and slide CSS.
  - Add a preview “accessibility mode” in editor to highlight low-contrast text.

#### P2.2 Media accessibility

- **Video captions/transcripts**:
  - Ensure embedded videos have captions available where possible.
  - Provide a place to link a transcript.
- **Implementation notes**
  - Add optional “transcript URL” field to `video-slide` and render a visible link below the embed.

## Optional: testing checklist (manual)

- **Keyboard**: can you navigate without a mouse, and does focus remain visible?
- **Screen reader**: does it only read the active slide?
- **Reduced motion**: check `prefers-reduced-motion: reduce` still works and avoids slide animation.
- **Headings**: does heading order make sense (no random jumps)?
