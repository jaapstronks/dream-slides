## Goal

Make image handling **consistent across all slide types** (single + multi-image), so improvements like **upload resizing/optimization**, **LLM-assisted alt text generation**, and richer library metadata immediately benefit the whole app.

This roadmap focuses on improving the **image library first**, since it becomes the foundation for every image field UI.

---

## Current state (what we found)

- **Shared image library exists**:
  - Server storage: `server/storage/image-library.js` (JSON on disk)
  - API: `GET/POST/PUT /api/image-library`
  - Editor modal: `client/views/editor/image-library-picker.js`
- **Image fields are partially centralized**:
  - `client/views/editor/fields/images.js` is the primary renderer for `type: 'image'` and `type: 'images'`
- **Gap**: the editor previously wrote **both** language alt texts into the *active* language buffer only, so the other language’s slide version didn’t get the alt populated.
- **Gap**: uploads were stored as-is (no resizing/optimization), and SVG uploads were advertised in the UI but rejected server-side.

---

## Proposed foundation (data model + UX)

### Image library item schema (canonical)

- **`description`**: short internal description for search (replaces `title`; not rendered into slides)
- **`tags`**: list of search tags (shared across languages)
- **`alts`**: map by language (currently: `nl`, `en-GB`)
- **`url`**: image URL (usually `/uploads/...`)
- **optional**: `photographer`

Back-compat: old fields like `title`, `altNl`, `altEn` should remain readable.

### Slide usage rules

- Slide image URL is **non-translatable** (same image in both languages).
- Slide alt text is **translatable** (stored as a single `alt` field per language buffer).
- When picking a library image, **both language versions** of the slide should receive their alt text from the library (where present).

### Shared image picker component (editor)

One reusable “image picker” UX should support:

- **Pick from library**
- **Upload new**
- If uploading: **use for slide only** *or* **save to library** (with description/tags/alts)

Later additions (built on the same component):

- “Generate alt text” (LLM)
- “Optimize existing library images”

---

## Upload pipeline: resizing + optimization

### Requirements

- If image is larger than:
  - width \(3840\), or
  - height \(2160\),
  it should be resized **down** with `fit: inside` (no crop, no distortion, no upscale).
- Use best-effort output optimization to reduce size without visible quality loss.
- Do not break SVG uploads (no resizing; store as-is).

### Implementation approach

- Prefer a single, well-supported image processing dependency (e.g. `sharp`) **if available**.
- Keep behavior **best-effort**: if optimizer is unavailable, store original (but keep size cap).

---

## Execution checklist

### Phase 1 — Schema + API (foundation)

- Update `server/storage/image-library.js`:
  - migrate `title -> description`
  - migrate `altNl/altEn -> alts`
  - add `tags`
- Update editor modal `client/views/editor/image-library-picker.js`:
  - show/search `description`, `tags`, `alts`
  - allow upload + save to library with description/tags/alts

### Phase 2 — Slide alt import (cross-language correctness)

- Update image slides to use a single translatable `alt` field:
  - keep render back-compat reading old `altNl/altEn`
- Update image field renderer:
  - when picking a library image, populate **both** language slide buffers’ `alt`

### Phase 3 — Upload resizing/optimization

- Update upload storage pipeline (`server/storage/uploads.js`) to:
  - accept SVG uploads
  - resize down to max \(3840×2160\) for raster formats (no crop)
  - optimize output best-effort

### Phase 4 — Extend to multi-image slide types

- Ensure `type: 'images'` pickers can add from library too (not just upload + presets).
- Ensure any custom editor forms use the same shared picker, not bespoke upload logic.


