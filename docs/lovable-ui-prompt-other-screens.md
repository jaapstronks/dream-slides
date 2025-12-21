# Lovable prompt — UI redesign (remaining screens)

This complements `docs/lovable-ui-prompt-editor-ui-redesign.md`. The editor chrome prompt covers the **3-column editor + topbar**. This prompt describes the **remaining UI surfaces** that are not yet covered, so Lovable can expand the UI it already created while staying compatible with the existing codebase.

---

## Paste into Lovable

```text
You previously redesigned the “Editor” application chrome for an existing vanilla JS single-page app (presentation system). There are still a few screens/modes whose UI is not yet covered. Expand your redesign to cover these remaining surfaces while staying consistent with the editor redesign you already produced.

IMPORTANT: redesign ONLY application UI/chrome and UX around slides. Do NOT redesign slide themes or slide visuals.

## Tech/implementation constraints (must follow)
- Output plain HTML + CSS (optional small vanilla JS snippets only if absolutely needed). Do NOT assume React/Next/Vue.
- Keep the existing DOM structure and class names so the design can be applied as CSS overrides with minimal rewrite.
- You may add extra wrapper classes ONLY if necessary; if you add new classes, prefix them with `ps-` and keep them minimal.
- The app already uses CSS variables/tokens for app UI (NOT slide design). Prefer these existing tokens:
  - `--app-*` tokens (backgrounds, text, borders, accents, shadows, inputs)
  - legacy aliases `--sb-bg`, `--sb-border`, `--sb-shadow` (these map to app tokens)
- The app supports dark/light UI mode via `:root[data-ui-mode="dark"]` and `:root[data-ui-mode="light"]`. Your CSS must work well in both modes.
- Do NOT reference any slide-theme variables like `--t-*`.
- Do NOT change `.slide` styling. Do NOT modify slide CSS files.
- Accessibility: high contrast, keyboard focus-visible rings, readable typography, good hit targets, and no “only-color” affordances.

## Goal
Keep the existing information architecture and intent, but bring these remaining screens to the same “product-quality” level as the editor redesign: consistent spacing/type scale, refined surfaces, calm visual language, clear hierarchy, and excellent mobile ergonomics where relevant.

## Screens/modes to cover (not yet in the editor prompt)

### 1) Presentation list / grid screen
This is the screen that lists presentations in a responsive grid.

Top-level:
- `<div class="app-shell">`
- Topbar: `<div class="topbar presentation-topbar">`

Presentation list topbar structure:
- Inner container: `<div class="row spread presentation-grid-frame">`
- Brand: `<div class="presentation-brand">`
  - `<img class="presentation-brand-logo">`
  - `<span class="presentation-brand-title">Slides</span>`
- Actions group: `<div class="row is-wrap">`
  - UI mode toggle (existing control inserted here; keep compatible styling)
  - Buttons (existing):
    - `.btn.btn-secondary` “AI-wizard”
    - `.btn.btn-secondary` “JSON importeren”
    - `.btn.btn-primary` “Nieuw maken”
    - `.btn.btn-secondary.btn-logout.is-ml-auto` “Uitloggen”

Main content:
- A `.panel` with frame wrappers:
  - Title: `<h2 class="presentation-grid-title">Presentaties</h2>`
  - Grid: `<div class="list presentation-grid">`
- Each card:
  - `<div class="list-item presentation-card">`
    - Thumbnail: `<div class="thumb">` (contains a rendered slide; DO NOT restyle slide contents)
    - Meta: `<div class="stack is-gap-sm presentation-card-meta">`
      - `<div class="presentation-title">…</div>`
      - `<div class="small">Gewijzigd: …</div>`
      - Actions row: `<div class="row is-wrap presentation-card-actions">`
        - Buttons like `.btn.btn-primary` (edit/translate) and `.btn.btn-danger` (delete)

Design goals:
- Make the grid feel modern and “card-polished” but calm.
- Improve hover/focus/active states (cards are clickable).
- Keep thumbnails framed nicely without touching slide internals.
- Improve action button hierarchy and spacing, especially on smaller widths.
- Ensure the topbar works well on narrow screens (wrap intelligently, no cramped controls).

### 2) Presenter mode (while presenting) — top bar + presenter chrome
This is the screen shown to the presenter during a live presentation.

Top-level:
- `<div class="presenter-shell">` (grid layout: topbar, stage, progress)
- Topbar: `<div class="presenter-topbar">`
  - `<div class="presenter-title">Presentation title</div>`
  - `<div class="presenter-actions">…controls…</div>`

Presenter topbar controls to style (keep existing classes):
- Language segmented control:
  - `<div class="sb-segmented presenter-lang-seg">`
    - `<button class="sb-segmented-btn is-active">NL</button>`
    - `<button class="sb-segmented-btn">EN</button>`
- Session/tools popover:
  - `<div class="presenter-tools">`
    - Trigger button: `.btn.btn-secondary.presenter-tools-btn` “Tools” (toggling `.is-active`)
    - Popover: `<div class="presenter-tools-popover" role="menu">`
      - `<div class="presenter-tools-title">Sessie</div>`
      - `<div class="help presenter-tools-hint">…</div>`
      - `.btn.btn-secondary.presenter-tools-item` “Notes companion”
      - `.btn.btn-secondary.presenter-tools-item` “Kopieer link”
      - Follow code pill:
        - `<div class="presenter-followcodes">`
          - `<div class="presenter-followcodes-text">…</div>`
          - `<button class="btn btn-secondary">Copy /go + code</button>`
- Interaction pill row (poll controls):
  - `<div class="row" hidden>`
    - `<div class="pill">…</div>`
    - `.btn.btn-secondary` “Open poll” / “Sluit poll” / “Reset”
- Toggles:
  - `<label class="presenter-toggle"> <input type="checkbox"> <span>AB</span> </label>` (remote control)
  - `<label class="presenter-toggle"> <input type="checkbox"> <span>Stappen</span> </label>` (step mode)
- Navigation buttons:
  - `.btn.btn-secondary` “Bewerken”
  - `.btn.btn-secondary` “Volledig scherm”
- Hint text:
  - `<div class="presenter-help">←/→ of Spatie · F volledig scherm · Esc bewerken/afsluiten</div>`

Stage area (DO NOT restyle slide contents):
- Stage container: `.deck` and `.deck-stage` with `.deck-stage-inner` holding the slide.

Design goals:
- The topbar should be legible over a dark background, with clear control grouping, great focus states, and good spacing.
- The tools popover should feel like a high-quality menu (proper layering, hit targets, keyboard and pointer usability).
- Ensure the presenter topbar degrades gracefully in narrower widths (wrap or collapse groups without breaking).
- Fullscreen behavior: when the document gets `html.is-fullscreen` or `html:fullscreen`, the topbar is hidden; do not fight this. Make sure the stage still looks correct.

### 3) Follow-along mode (public) — must be excellent on mobile
This is the audience view used on phones (and desktop), showing the current slide + (optional) interaction UI + Q&A.

Top-level:
- The document root gets `.is-follow`.
- `<div class="follow-shell">`

Topbar:
- `<div class="follow-topbar">`
  - `<div class="follow-title">…</div>`
  - `<div class="follow-actions">`
    - `<div class="follow-lang">…language buttons…</div>`
    - UI mode toggle inserted with class `follow-ui-mode`
  - `<div class="follow-status">…</div>` (e.g. “3 / 12”)

Stage:
- `<div class="follow-stage">`
  - `<div class="follow-slide thumb">` (contains rendered slide; DO NOT restyle slide contents)
  - `<div class="follow-interaction" style="display:none;">`
    - `<div class="follow-interaction-card">`
      - `<div class="follow-interaction-title">…</div>`
      - `<div class="follow-interaction-question">…</div>`
      - `<div class="follow-interaction-options">`
        - `<button class="btn btn-secondary follow-interaction-option">…</button>` (active state: `.is-active`)
      - `<div class="follow-interaction-thanks">…</div>`

Q&A:
- `<div class="follow-qa">`
  - Header: `<div class="row spread">`
    - `<div class="follow-qa-title">…</div>`
    - Top actions: `<div class="row">`
      - `<button class="btn btn-secondary follow-qa-name-btn">…</button>`
      - `<div class="help">…</div>`
  - List: `<div class="follow-qa-list">`
    - Item: `<div class="follow-qa-item">`
      - `<div class="follow-qa-item-top">`
        - `<div class="follow-qa-text">…</div>`
        - `<div class="follow-qa-actions">` (vote/actions)
          - `.btn` pills + `<div class="follow-qa-votes">…</div>`
      - `<div class="follow-qa-promoted">…</div>` (optional)
      - `<div class="follow-qa-author">…</div>` (optional)
  - Input form (mobile-friendly):
    - `<div class="follow-qa-form">`
      - `<textarea class="form-input follow-qa-input">`
      - `<button class="btn btn-primary">…</button>`

Design goals (mobile-first):
- Make the layout stable and ergonomic: sticky topbar, comfortable spacing, readable text, large tap targets.
- Ensure the “stage” (slide/interactions) feels like a first-class surface on phones.
- Make Q&A usable: clear hierarchy, fast scanning, and scroll behavior that doesn’t fight the stage.
- Strong focus-visible rings; avoid tiny controls.

### 4) Notes companion mode (mobile speaker notes) — optimized for phone use
This is the presenter’s mobile companion view showing the current slide preview, speaker notes (markdown), and optional Q&A moderation. It also has optional remote control.

Top-level:
- The document root gets `.is-notes`.
- `<div class="notes-shell">`

Topbar:
- `<div class="notes-topbar">`
  - `<div class="row"><div class="notes-title">Speaker notes</div></div>`
  - `<div class="row">`
    - UI mode toggle inserted with class `notes-ui-mode`
    - `<button class="btn btn-secondary" hidden>Re-follow</button>`

Hint banner (only sometimes visible):
- `<div class="notes-hint" hidden>…</div>`

Preview controls (local browse):
- `<div class="notes-preview-controls">`
  - `.btn.btn-secondary` “◀︎ Preview”
  - `.btn.btn-secondary` “Preview ▶︎”
  - `<div class="help">Slide X / Y</div>`

Slide preview (DO NOT restyle slide contents):
- `<div class="notes-preview thumb">` (contains rendered slide)

Notes panel:
- `<div class="notes-panel">`
  - `<div class="notes-panel-title">Notes · Slide X / Y</div>`
  - Optional controls card injected near the top:
    - `<div class="notes-controls">`
      - `<div class="help">Afstandsbediening</div>`
      - `<div class="row">`
        - `.btn.btn-secondary` “Prev”
        - `.btn.btn-secondary` “Next”
        - `<input class="form-input notes-goto-input" inputmode="numeric" placeholder="Slide #">`
        - `.btn.btn-secondary` “Go”
  - `<div class="notes-body">` (markdown rendered to HTML)

Optional Q&A moderation panel:
- `<div class="notes-panel notes-qa-panel">`
  - `<div class="notes-panel-title">Q&A</div>`
  - List items use:
    - `.notes-qa-item`, `.notes-qa-meta`, `.notes-qa-who`, `.notes-qa-votes`,
      `.notes-qa-actions`, `.notes-qa-body`, `.notes-qa-footer`, `.notes-qa-pill`

Design goals (mobile-first):
- Make it feel like a “companion app”: fast scanning, clear slide/notes separation, and minimal chrome.
- Ensure markdown content is highly readable (tables scroll, good line-height, clear headings).
- Remote control area should be obvious but not noisy; big tap targets.
- Excellent sticky behavior and safe-area friendliness (modern mobile browsers).

### 5) Notes companion join screen (QR handoff)
This is a simple “scan QR on your phone” page.

Top-level:
- `<div class="join-shell">`
  - `<div class="panel join-panel">`
    - `<h2>Notes companion</h2>`
    - `<div class="help">Scan de QR-code…</div>`
    - `<canvas class="join-qr" role="img" aria-label="QR code"></canvas>`
    - `<div class="help join-link">https://…</div>`
    - Buttons row: `<div class="row is-wrap">` with:
      - `.btn.btn-secondary` “Kopieer link”
      - `.btn.btn-secondary` “Open companion”
      - `.btn.btn-secondary` “Sluiten”

Design goals:
- Make the QR feel polished and trustworthy, with good spacing and clear call-to-action.
- Ensure long URLs wrap nicely (no overflow).

## Deliverables
1) A cohesive visual concept for these screens that matches the editor redesign.
2) CSS overrides that can be dropped into an existing project, organized by sections:
   - Tokens/variables (if you add any, keep them in `:root` and respect dark/light mode)
   - Presentation list grid + topbar
   - Presenter topbar + tools popover (do not alter slide stage internals)
   - Follow-along (mobile-first)
   - Notes companion (mobile-first) + join screen
   - Responsive behavior (mobile and narrow widths are critical for follow/notes)
3) Minimal HTML snippets showing the structure (use the exact class names above), just enough to demonstrate styling.

Remember: do NOT redesign slide visuals. Only redesign the app chrome around it.
```
---

## Notes (for later interpretation)

- The follow-along and notes companion are distinct shells (`.follow-shell` and `.notes-shell`) and should be treated as mobile-first UIs.
- Presenter mode topbar is intentionally semi-transparent over a dark background; prioritize legibility and input affordances.
- Keep all slide rendering inside `.thumb` / `.deck-stage` untouched (no `.slide` edits, no `--t-*` usage).


