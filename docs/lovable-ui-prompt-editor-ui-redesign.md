# Lovable prompt — UI redesign (application chrome only, keep slide design)

Copy/paste the prompt below into `lovable.dev`. It’s written to generate **polished UI + CSS** that matches the current app’s **DOM structure and class hooks**, so we can interpret/apply it later with minimal rewrite.

---

## Paste into Lovable

```text
You are designing a UI refresh for an existing single-page “presentation editor” web app. IMPORTANT: redesign ONLY the application UI (“chrome”) and editor UX — do NOT redesign slide themes or slide visuals. Slides themselves are rendered by a separate system and must remain untouched.

## Tech/implementation constraints (must follow)
- Output plain HTML + CSS (and optional small vanilla JS snippets if absolutely needed). Do NOT assume React/Next/Vue.
- Keep the existing class names and page regions so the design can be applied to an existing codebase. You may add extra wrapper classes ONLY if necessary; if you add new classes, prefix them with `ps-` and keep them minimal.
- The app already uses CSS variables/tokens for app UI (NOT slide design). Prefer using these existing tokens:
  - `--app-*` tokens (backgrounds, text, border, accent, shadows, inputs)
  - legacy aliases `--sb-bg`, `--sb-border`, `--sb-shadow` (these map to app tokens)
- The app supports dark/light UI mode via `:root[data-ui-mode="dark"]` and `:root[data-ui-mode="light"]`. Your CSS must work well in both modes.
- Do NOT reference any slide-theme variables like `--t-*`. Do not change `.slide` styling. Do not modify slide CSS files.
- Accessibility: high contrast, keyboard focus-visible rings, good hit targets, readable typography, and no “only-color” affordances.

## Goal
Keep the existing information architecture and layout, but make it look modern, consistent, and “product-quality”: better spacing rhythm, typography scale, refined surfaces, improved panel headers, consistent button hierarchy, and a calmer (less noisy) visual language.

## Primary screen to redesign: Editor (3-column layout + topbar)
The editor page is built like this (keep these regions and class names):

Top-level shell:
- `<div class="app-shell editor-shell">`
  - `<div class="topbar"> ... </div>`
  - `<div class="layout"> ... three columns ... </div>`

Three-column layout (grid):
- `.layout` is a CSS grid with 3 columns:
  - Left: slide list panel (collapsible)
  - Middle: edit form panel
  - Right: live preview + presenter notes panel

The HTML uses these existing building blocks (keep them):
- `.panel` = a card-like container with border, background, shadow, padding
- `.panel-scroll` = inner scroll container (page itself should not scroll on desktop)
- `.row`, `.row.spread`, `.row.is-wrap`, `.stack` = layout utilities
- Buttons: `.btn`, `.btn-primary`, `.btn-secondary`, `.btn-danger`, with size modifiers like `.is-compact`, `.is-compact-sm`, `.is-pill`
- Inputs: `.form-input`, textareas use `.form-input` too
- Help/labels: `.field-label`, `.help`

### Topbar contents (keep order and intent, but you can refine sizing/spacing)
Topbar container: `<div class="topbar">` with these controls:
- Back: `.btn.btn-secondary` text “← Terug”
- Editable title (button styled like text): `.topbar-pres-title` (truncates with ellipsis; click opens title modal)
- Language segmented toggle: `.sb-segmented.is-toggle.is-compact` containing `.sb-segmented-btn` buttons and `.is-active` state
- UI mode toggle (small control inserted here; keep compatible styling)
- Translate button: `.btn.btn-secondary` text “Vertalen”
- Spacer: `<div class="title-input"></div>` (flex spacer)
- Publish dropdown + Export dropdown (existing dropdown styles are under `.dropdown`, `.dropdown-menu`, `.dropdown-item`)
- Settings: `.btn.btn-secondary` text “Instellingen”
- Present: `.btn.btn-primary` text “Presenteren”
- Notes QR: `.btn.btn-secondary` text “Notes (QR)”

Topbar redesign goals:
- Make it feel like a professional app toolbar: balanced spacing, clear primary action, consistent heights, better icon-button affordances (where appropriate), and improved responsiveness.
- Preserve keyboard focus and hover states.

### Left column: Slides panel (collapsible)
Container: `<div class="panel slides-panel">`
Header: `<div class="row spread slides-panel-header">`
- Title “Slides” (an `<h2>`)
- Right side actions:
  - Collapse button: `.btn.btn-secondary.slides-collapse-btn` (text is “◀” or “▶”)
  - Add slide: `.btn.btn-primary.slides-add-btn` text “+ Slide”

Body:
- Optional inline drawer under header: `.slide-add-drawer` (contains slide type picker grid)
- Scroll area: `.panel-scroll` containing `<div class="list">`
- Insert rows between slides: `.slide-insert` with `.btn.slide-insert-btn`

Each slide row item:
- `.list-item.slide-item` (states: `.is-active`, `.is-disabled`, `.is-reorder-flash`, `.is-drop-before`, `.is-drop-after`)
  - `.slide-left` (contains slide number `.slide-num` and drag hint `.drag-handle.slide-drag-hint`; has tooltip via `data-drag-tip`)
  - Thumbnail: `.thumb.thumb-mini` (contains a rendered slide; DO NOT restyle slide contents)
  - Meta: `.slide-meta` with:
    - `.slide-title-line`
    - `.slide-subline` with `.slide-type-pill` (possibly multiple pills)

Collapsible behavior:
- When collapsed, the document root gets `.is-slides-collapsed` AND the root also has `.is-editor` on the editor route.
- In collapsed mode:
  - the layout becomes a narrow rail
  - slide items show mostly `.slide-left` (numbers + subtle drag affordance)
  - thumbnails and meta are hidden
Design goal: make the collapsed rail feel intentional (not “broken”), with clear active state and good tooltips.

### Middle column: Editor panel (Edit form)
Container: `<div class="panel editor-panel">`
- Panel header: `<h2>` text “Bewerken”
- Scroll: `.panel-scroll` wraps the dynamic edit form mount

Inside the form:
- Header row: `.row.spread` with a `.pill` indicating slide type, plus action buttons:
  - “Vul slide…”, “Dupliceren”, “Verwijderen” (danger) — all are `.btn` variants
- Form container: `.stack.editor-form`
- Fields are built from `.field-label`, `.help`, `.form-input`, plus field-specific layouts like:
  - `.editor-field-half` for half-width field blocks
  - `.card-group`, `.card-group-header`, `.card-group-title` (repeatable item groups)
  - Occasional “Vertaal” mini button: `.btn.btn-secondary.is-compact-sm.is-pill`

Design goal for the form:
- Make dense forms feel lighter: better vertical rhythm, consistent label styles, clear grouping (especially repeatable item groups), and consistent button hierarchy.

### Right column: Preview panel (Live preview + presenter notes)
Container: `<div class="panel preview-panel">`
Header row: `.row.spread.preview-panel-header`
- `<h2>` text “Voorbeeld”
- Zoom button: `.preview-zoom-btn` with icon `.preview-zoom-icon`

Body scroll: `.panel-scroll.preview-panel-scroll` containing:
- Preview thumb: `.thumb.is-clickable-preview` (DO NOT change slide rendering)
- Help text: `.help` (“Het voorbeeld werkt live terwijl je typt.”)
- Notes section: `.preview-notes.stack` with:
  - `.field-label` “Presentator-notities”
  - `.help` “Wordt opgeslagen per slide.”
  - `<textarea class="form-input preview-notes-input">`
- Bottom actions: `.row.is-end.preview-actions` with logout button `.btn.btn-secondary.btn-logout.preview-logout-btn`

Design goals for preview/notes:
- Make the preview area feel high-quality (good framing, subtle hover/zoom affordance).
- Make presenter notes feel like a first-class editing surface (comfortable textarea styling, clear persistence hint).

## Other screens (secondary, keep consistent styling)
- Login screen: `.app-shell` + `.panel.login-panel`, uses `.form-input`, `.btn`
- Presentation list screen: `.app-shell`, `.topbar.presentation-topbar`, `.panel`, and a grid of `.list-item.presentation-card` with `.thumb` and actions
You can propose consistent styling updates for these too, but the editor screen is priority #1.

## Deliverables
1) A polished redesign concept for the editor UI that keeps the 3-column layout and the exact class hooks above.
2) CSS that can be dropped into an existing project (preferably as an additional stylesheet or a set of overrides). Organize CSS into clear sections:
   - Tokens/variables (if you add any, keep them in `:root` and respect dark/light mode)
   - Topbar
   - Editor layout panels
   - Slides list + collapsed rail
   - Form fields/groups
   - Preview + notes
   - Responsive behavior (<= 820px: stack columns intelligently)
3) Minimal HTML snippets showing the structure (use the exact class names), just enough to demonstrate styling.

## Visual style direction
- Modern, calm, and highly legible; “Figma-polished” but not flashy.
- Subtle depth: layered surfaces, tasteful shadows, clean borders.
- Strong interaction states: hover, active, focus-visible.
- Consistent radii, spacing scale, and type scale.
- Works in dark mode first, and equally good in light mode.

Remember: DO NOT redesign slide visuals. Only redesign the app chrome around it.
```

---

## Notes (for later interpretation)

- The editor’s grid + collapsed mode is driven by `.layout`, `.is-editor`, and `.is-slides-collapsed` (root class). Don’t remove these; build on them.
- The app already contains app-only tokens in `client/styles/shared/ui-tokens.css` and component primitives in `client/styles/app/components.css`.


