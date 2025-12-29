## Adding a new slide type

Slide types are the canonical source of truth for:

- schema/fields (editor UI + validation)
- defaults (new slide content)
- HTML rendering (used by editor, presenter, follow-along, exports)

### 1) Add the shared slide type module

- Create `shared/slide-types/types/<your-slide>.js`
- Export `default { label, fields, defaults, renderHtml }`

Rules:

- `renderHtml()` must return a single root `.slide` element with a `.slide-inner` child
- Keep `renderHtml()` **pure** (no DOM reads/writes, no timers, no fetch)
- Escape string fields with `esc()`
- Render markdown fields with `markdownToSafeHtml()`

### 2) Register the type

- Add an import + entry to `shared/slide-types/registry.js`

### 3) Add CSS in the right layer

- Put slide styling under `client/styles/slides/`
- Import it from the correct bundle file (keeps things modular)

### 4) Editor UX (usually automatic)

Most slide types can use the generic form rendering driven by `fields[]`.

If you need a custom form layout:

- Add `client/views/editor/editor-form/slide-forms/<your-slide>.js`
- Wire it in `client/views/editor/editor-form.js`

### 5) Runtime behavior (if needed)

Preferred pattern:

- Add `data-*` attributes/classes in the slide HTML
- Implement runtime in `client/lib/*` and return a cleanup function
- Mount from `client/lib/slide-render.js`








