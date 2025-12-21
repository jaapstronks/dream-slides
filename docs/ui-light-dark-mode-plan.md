# UI Light/Dark Mode — Plan (App UI only)

## Goal

Add a **modern light design system** and a **light/dark mode switcher** for the **application UI** (editor, list/overview, login, modals, follow/notes chrome, embed controls), **without affecting slide design** (slide themes).

## Non-goals

- Slide rendering/theme design changes (anything under slide theme tokens `--t-*` / `.slide` styling).
- Per-presentation “UI theme”; UI mode is a **viewer preference** (per browser/user).

---

## Current state (what we found)

### Architecture separation is already good

- Slide theme variables are mapped in `client/styles/theme.css` and are **scoped to `.slide`**.
- Slide themes are loaded via `client/lib/theme.js`, and it explicitly avoids applying any `--t-ui-*` vars.
- App UI styling entrypoint is `client/styles/app.css`, which pulls:
  - `client/styles/app/tokens.css` → imports `client/styles/shared/ui-tokens.css`
  - `client/styles/app/components.css`
  - `client/styles/base.css` (app layout/components split)

### UI tokens exist, but are “dark-only” today

- `client/styles/shared/ui-tokens.css` defines `--app-*` tokens, but only for the current dark appearance.
- Many UI styles still hardcode colors (roughly **300+ occurrences across ~40 CSS files**), mixing:
  - dark assumptions (e.g. `rgba(255,255,255,0.12)` borders, white text)
  - light assumptions (e.g. `.form-input` uses white backgrounds + dark text)

### There is no UI mode state yet

- No `prefers-color-scheme` usage in the codebase.
- No `localStorage`/cookie preference for UI mode.
- `client/index.html` sets a single `meta name="theme-color"` for the current dark background (`#0b1220`).

### UI “topbars” exist and are good insertion points

- List/overview topbar is built in `client/views/list.js`.
- Editor topbar is built in `client/views/editor/topbar.js`.

---

## Proposed solution (high level)

### 1) Adopt an explicit UI color-scheme model

- **Preference** (user setting): `system | light | dark`
- **Resolved mode** (effective): `light | dark` (derived from preference + `prefers-color-scheme`)

We’ll store the preference and always apply a resolved mode to the document so CSS can target it consistently.

### 2) Make `client/styles/shared/ui-tokens.css` theme-aware

Keep token ownership clear:

- **App UI tokens**: `--app-*` (themeable by light/dark UI mode)
- **Slide tokens**: `--t-*` (per theme JSON; scoped to `.slide`; never referenced by UI)

Implementation shape:

- Define a small set of **semantic tokens** used everywhere (surfaces, text, borders, focus, shadows).
- Add theme blocks for the two resolved modes:
  - `:root[data-ui-mode="dark"] { ... }`
  - `:root[data-ui-mode="light"] { ... }`
- Set `color-scheme` to match:
  - `:root[data-ui-mode="dark"] { color-scheme: dark; }`
  - `:root[data-ui-mode="light"] { color-scheme: light; }`

### 3) Add a tiny UI theme runtime module

Add `client/lib/ui-mode.js` (name TBD) that:

- reads preference from `localStorage` (e.g. key: `ps-ui-mode`)
- resolves to `light`/`dark` using `matchMedia('(prefers-color-scheme: dark)')` when preference is `system`
- writes/updates `document.documentElement.dataset.uiMode = 'light' | 'dark'`
- listens to system changes (when preference is `system`)
- exposes:
  - `getUiModePreference()`
  - `setUiModePreference(next)`
  - `getResolvedUiMode()`
  - `subscribeUiMode(cb)` (optional)

### 4) Prevent “flash of wrong theme” (FOUC)

Best practice here is applying the resolved mode **before CSS paints**:

- Add a very small inline `<script>` in `client/index.html` **before** stylesheet links to set `data-ui-mode` early.
- The module in `client/app.js` will then “take over” (attach listeners + keep it in sync).

### 5) Build a nice, accessible switcher

Prefer a segmented control with three options:

- **System** (monitor icon)
- **Light** (sun icon)
- **Dark** (moon icon)

Placement:

- List view topbar (`client/views/list.js`)
- Editor topbar (`client/views/editor/topbar.js`)
- Optional follow-up: add to follow/notes topbars if desired (these routes also use UI chrome)

Accessibility requirements:

- Always visible label in tooltip + SR-only label (e.g. “UI theme”)
- `aria-pressed` / `role="radiogroup"` + `role="radio"` patterns (choose one and be consistent)
- Keyboard accessible, visible focus ring

---

## Token design (what we’ll standardize)

### Semantic token set (minimal but sufficient)

We should aim for **fewer, stronger tokens** instead of per-component one-offs.

Core:

- Backgrounds:
  - `--app-bg-1`, `--app-bg-2` (page gradient endpoints)
  - `--app-surface`, `--app-surface-hover`
  - `--app-surface-2` (optional: for higher contrast panels)
- Borders/shadows:
  - `--app-border`, `--app-border-strong`
  - `--app-shadow`
- Text:
  - `--app-text`, `--app-text-muted`, `--app-text-dimmer`
- Accent + focus:
  - `--app-accent`, `--app-accent-weak`, `--app-accent-hover`, `--app-accent-ring`
- Form controls (needed because today inputs are hardcoded “light”):
  - `--app-input-bg`, `--app-input-text`, `--app-input-border`
  - `--app-input-placeholder`, `--app-input-focus-shadow` (or use ring token)
- Overlays:
  - `--app-modal-bg`, `--app-modal-border`
  - `--app-overlay-backdrop`
- Assets:
  - `--app-logo-filter` (already exists; invert only in dark)

Compatibility:

- Keep legacy mappings while migrating:
  - `--sb-bg`, `--sb-border`, `--sb-shadow` should map to the appropriate `--app-*` values.

---

## Scope of refactor (why this is “quite a bit of work”)

We will need to migrate many CSS rules that currently hardcode dark colors into semantic tokens so **both modes** look intentional.

High-impact files (examples):

- `client/styles/app/components.css`
  - buttons: `btn-secondary` currently uses hardcoded translucent white
  - inputs: `.form-input` is hardcoded white; needs theme-aware tokens
- `client/styles/base/01-core/10-shell-topbar-dropdown.css`
  - dropdown menu background is hardcoded dark
  - hover borders/backgrounds are hardcoded
- `client/styles/base/03-controls-and-forms.css` and parts of `client/styles/base/04-editor-and-misc.css`
  - many borders/backgrounds use `rgba(255,255,255,…)` and `rgba(0,0,0,…)`
- `client/styles/embed.css`
  - embed chrome uses hardcoded translucent white in places (should use tokens)

We’ll keep slide CSS out of scope except to ensure token naming doesn’t collide (it shouldn’t: `.slide` scoping).

---

## Implementation plan (phased)

### Phase 0 — Decisions + acceptance criteria

- Decide default behavior:
  - default preference = `system`
  - resolved mode uses OS setting
- Define “done”:
  - UI can switch between light/dark instantly
  - preference persists across reloads
  - no noticeable flash on first paint
  - slide design (preview/presenter/export) is unchanged
  - contrast is acceptable (WCAG AA for text where practical)

### Phase 1 — Add theme infrastructure (no big visual redesign yet)

- Update `client/styles/shared/ui-tokens.css`:
  - introduce `data-ui-mode="light|dark"` blocks
  - keep current dark token values as the dark block
  - create an initial light palette (neutral, modern)
- Add inline “early mode” script to `client/index.html`
- Add `client/lib/ui-mode.js` to own logic + storage
- Wire it into `client/app.js` so it keeps mode synced

Deliverable: UI can switch modes, but some components may still look “off” because hardcoded colors remain.

### Phase 2 — Add switcher UI (list + editor)

- Add switcher control to:
  - `client/views/list.js` topbar actions area
  - `client/views/editor/topbar.js` (near language segmented control is a natural spot)
- Add small UI component CSS if needed (prefer reuse of existing `.sb-segmented` patterns)
- Ensure it works on mobile/wrap layouts (`.row is-wrap`)

### Phase 3 — Migrate hardcoded colors to tokens (core UI)

Goal: remove color hardcodes from app UI CSS and rely on semantic tokens.

Priority order:

- **Shell/panels/topbars**: panels, dropdown menus, list cards
- **Buttons**: primary/secondary, hover/active/focus states
- **Forms**: inputs, selects, textareas, segmented controls
- **Modals/toasts**: modal surfaces, backdrop, toast backgrounds
- **Special widgets**: thumbnails, pickers, editor callouts, etc.

Strategy:

- Replace `rgba(255,255,255,…)` and `rgba(0,0,0,…)` with `var(--app-…)` tokens
- Add missing tokens when a semantic gap appears (don’t create component-specific tokens too quickly)
- Keep `--sb-*` mapped for compatibility while transitioning older CSS

### Phase 4 — Embed + “non-editor” routes polish

- Update `client/styles/embed.css` to be token-driven
- Check follow + notes topbars for consistency in both modes
- Ensure moderate/login screens look intentional

### Phase 5 — Finishing pass (quality bar)

- Contrast pass (manual + quick tooling):
  - verify text on surfaces, muted text, disabled states
  - focus rings visible in both modes
- Ensure `meta[name="theme-color"]` updates with mode (optional but recommended)
- Add minimal documentation:
  - how to add new UI components without hardcoding colors
  - token ownership rules (`--app-*` vs `--t-*`)

---

## Testing / QA checklist

### Manual (must pass)

- **Theme switching**
  - switch among system/light/dark
  - persists after reload
  - updates without re-rendering views manually
- **No FOUC**
  - hard reload: mode applied immediately (especially if preference differs from system)
- **Routes**
  - list, editor, login, moderate, follow, notes
- **Slide correctness**
  - slide previews and presenter slides look unchanged
  - no accidental `--app-*` usage inside slide styling

### Cheap static checks (recommended)

- Ensure app UI CSS doesn’t depend on slide tokens:
  - search for `var(--t-` usage outside slide CSS
- Track progress on hardcoded colors:
  - search for `rgba(255, 255, 255` / `rgba(0, 0, 0` / `#fff` within app CSS as we migrate

---

## Open questions / decisions to make early

- Should we expose the switcher on **all** routes (including follow/notes), or only authenticated app UI?
- Should we add an “Auto (system)” label or icon-only control?
- What’s the brand direction for the light palette (neutral gray, slightly warm, slightly blue)?
- Do we want subtle transition animations when toggling mode (e.g. 150–200ms background/color), or instant switches only?


