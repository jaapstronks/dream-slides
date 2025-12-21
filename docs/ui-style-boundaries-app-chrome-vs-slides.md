# UI styling boundaries: app chrome vs slides

## Context

This repo effectively contains **two products living together**:

- **App chrome**: editor, list/overview, modals, presenter controls, etc. This is “the application”.
- **Slides**: the rendered presentation content (themes, layouts, typography) that is exported/shown to audiences.

They’re philosophically different and (in the long term) can have different branding. So it’s worth being explicit about the boundary, because “generic” selectors can accidentally leak expectations from one domain into the other.

This note was triggered by the presentation overview cards: `.list-item` introduced padding that is desirable for generic list rows, but undesirable for **card thumbnails that should bleed to the edges**. That wasn’t a “bug in CSS” as much as a **missing convention** about where “generic UI primitives” live and how they are scoped.

## What actually happened (and what we changed)

We use a shared UI primitive:

- `.list-item` (defined in `client/styles/base/02-lists-and-thumbs.css`)

The presentation overview card is implemented as:

- `.list-item.presentation-card`

So `.list-item` base padding applied to the card too, creating unwanted whitespace around the thumbnail. The correct fix is:

- **Override the padding for that card variant** (`.list-item.presentation-card { padding: 0; }`)

And keep padding on `.presentation-card-meta`, because _that_ is the content area that should have breathing room.

## The deeper question: why did this feel like a “slide styles leaking into app chrome”?

Two important clarifications:

- Despite the filename, `client/styles/base/02-lists-and-thumbs.css` is **app UI**, not “slide theme”. It even says so at the top: “Shared list + slide thumb styles (app UI only)”.
- The confusing part is that it mixes:
  - **App list primitives** (`.list`, `.list-item`, `.row`, `.stack`, etc.)
  - **Thumbnail utilities** (`.thumb.thumb-mini`, etc.)

Those thumbnails render _slides_ inside the app chrome, so the file touches both “app” and “slide-ish” concepts.

That can make it feel like “slide CSS is affecting the app”, even when technically it’s just **app UI primitives affecting an app card**.

## Design goal

We want:

- **Slides remain theme-driven and isolated** (they should not accidentally inherit app chrome styling).
- **App chrome remains cohesive** and doesn’t need heavy per-view hacks.
- **Low complexity**: avoid introducing build tooling or CSS modules unless we truly need them.

## Options (from light-touch to heavier)

### Option A (recommended): explicit scoping + clear file ownership

Keep plain CSS, but adopt conventions:

- **Scope app chrome primitives under an app root**:
  - e.g. `.app-shell .list-item { ... }` instead of `.list-item { ... }`
  - similarly `.app-shell .row`, `.app-shell .stack`, etc.
- **Scope slide CSS under slide roots**:
  - e.g. `.slide ...`, `.deck ...`, `.presenter-stage ...`
  - (Most slide CSS already effectively does this.)
- **Move/rename files so ownership is obvious**:
  - `client/styles/app/primitives/*.css` for `.row/.stack/.list` etc.
  - `client/styles/app/thumbs.css` for thumbnail helpers
  - `client/styles/slides/**` remains slide/theme content

Benefits:

- Prevents accidental “global primitive” collisions.
- Doesn’t require any tooling; just conventions.
- Makes reviews easier: “is this selector allowed to be global?”

Cost:

- Small refactor: update selectors + imports.

### Option B: “variant-first” primitives (BEM-ish), minimal scoping

Keep globals, but make primitives more explicit:

- Rename `.list-item` → `.ps-list-item` (or `.app-list-item`)
- Rename `.row` → `.ps-row`, `.stack` → `.ps-stack`

Benefits:

- Very explicit boundaries.
- Low runtime cost.

Cost:

- More HTML class churn across the app.
- Harder to do gradually unless we support both temporarily.

### Option C: CSS cascade layers (`@layer`) + linting

Use native CSS layers to formalize separation:

- `@layer app, slides;`
- Put app chrome in `@layer app`
- Put slides/themes in `@layer slides`

This mostly helps with “who wins” rather than scoping, but it can reduce surprising overrides.

Benefits:

- Stronger “architecture” signal with little tooling.

Cost:

- Requires disciplined imports and could confuse folks unfamiliar with layers.

### Option D: build-time scoping (CSS Modules / Shadow DOM / style encapsulation)

This is the “tooling solves it” route.

Benefits:

- Automated isolation.

Costs / risks:

- Larger build/tooling change.
- Harder to integrate with the current plain-CSS modular structure.
- Might be overkill for this repo’s goals right now.

## Recommendation

**Option A** is the best balance here.

Concrete next steps (incremental):

1. **Introduce a clear “app root” selector** (we already have `.app-shell` in list/editor shells).
2. Gradually change app primitives to be scoped:
   - `.list-item` → `.app-shell .list-item`
   - `.row` / `.stack` similarly
3. Leave slide/theme CSS in `client/styles/slides/**` scoped to slide roots.
4. Rename/move the misleading file to reflect its role (optional but helpful):
   - `02-lists-and-thumbs.css` → something like `app-primitives-and-thumbs.css`

This keeps the system simple, reduces future “leakage” surprises, and matches the repo’s philosophy: **app chrome and slides are different beasts**.

## What we implemented (initial pass)

- **Scoped “app primitives”** so they are no longer effectively global:
  - `.list`, `.list-item`
  - `.row` (+ variants)
  - `.stack` (+ `.stack.is-field`)
- **Scope roots used**: `:where(.app-shell, .modal-backdrop, .notes-shell, .follow-shell, .join-shell, .presenter-shell) …`
  - This intentionally includes `.modal-backdrop` because modals are mounted outside `.app-shell` in our view code.

This is deliberately incremental: it gives us the boundary benefits immediately, without forcing a large HTML/class rename sweep.
