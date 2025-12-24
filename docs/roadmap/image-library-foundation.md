## Goal

Make image handling **consistent across all slide types** (single + multi-image), so improvements like **upload resizing/optimization**, **LLM-assisted alt text generation**, and richer library metadata immediately benefit the whole app.

---

## Status

**Foundation shipped (Dec 2025)** — this doc is now a “what we did + what’s next” reference.

---

## What we have today (implemented)

- **Shared image library exists**:
  - Server storage: `server/storage/image-library.js` (JSON on disk, migrates old formats in-place)
  - API: `GET/POST/PUT /api/image-library`
  - Editor modal: `client/views/editor/image-library-picker.js`
- **Library item schema is now canonical**:
  - `description`, `tags[]`, `alts: { nl, 'en-GB' }`, optional `photographer`
- **Cross-language alt correctness is fixed**:
  - picking a library item writes alt text into **both language buffers** when both slide versions exist locally
- **Uploads are now optimized best-effort**:
  - SVG accepted and stored as-is
  - raster images downscale to max \(3840×2160\) (fit: inside) and are optimized if `sharp` is available

---

## What’s next (high leverage)

### Phase 1 — “Asset library UX” (library as a first-class feature)

- Add “replace asset” (preserve slide references)
- Improve “where is this used?” UX (usage counts + quick links)
- Add optional rights metadata (source URL, license, attribution)
- Keep search/filter UX improving (tags are a good base; add more affordances)

### Phase 2 — Dedupe + storage hygiene

- Dedupe uploads via hash (avoid duplicates)
- Quotas (per instance; later per org/workspace)

### Phase 3 — AI assist (optional, behind feature flag)

- “Generate alt text” (LLM) with safe defaults and manual edit flow
- “Suggest tags” (LLM) as convenience, not a requirement

### Phase 4 — Extend consistently to multi-image slide types

- Ensure `type: 'images'` pickers can add from library too (not just upload + presets)
- Avoid bespoke upload flows in custom slide forms
