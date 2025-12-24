## Fonts & assets plan (OSS-safe, non-breaking)

This repo currently includes fonts under `assets/fonts/`:

- `GT-America-Extended-Medium.woff2`
- `helveticaneue-condensedbold-webfont.woff2`
- `JetBrainsMono-Medium.woff2`

Some of these are likely **not redistributable** as open source assets (depending on the license you hold).

This plan is designed to:

- keep the current app working for existing users
- allow a clean open source release without accidentally violating font licenses
- avoid “support burden” by making the mechanism explicit and documented

---

### Decision point: what is safe to ship?

- [ ] Confirm the redistribution rights for each file in `assets/fonts/`.
- [ ] If any font is not redistributable, do **not** ship it in the public repo.

Until confirmed, treat **GT America** and **Helvetica Neue webfont** as “probably not safe”.

---

### Recommended approach: “theme pack” overlay

Introduce a documented way to provide fonts/assets **outside** the repo:

#### Option A (simplest): theme pack mounted at runtime (folder or separate repo)

- Public repo ships with an OSS-safe default font set (e.g. Inter + IBM Plex).
- An org can supply proprietary fonts via a **theme pack directory** that is:
  - mounted into the container, or
  - cloned separately next to the repo, or
  - stored in a private repo

Theme pack contents:

- `theme.css` (font-family overrides + token overrides)
- `fonts/` (woff2 files; org-owned licensing responsibility)
- `images/` (logos/backgrounds/partner logos)

Benefits:

- Clear separation between OSS core and private brand packs
- Works for both self-host and “managed hosting”
- Easy to document; low maintenance

#### Option B: “Bring your own fonts” via URLs

Allow fonts to be configured via URLs in a theme pack.

Notes:

- This can be convenient, but puts availability and licensing responsibility on the operator.

---

### Immediate non-breaking steps (now)

Do not delete fonts yet (to avoid breaking current usage). Instead:

- [ ] Add this plan doc (you’re reading it)
- [ ] Add a release checklist item:
  - “replace/remove proprietary fonts before making repo public”
- [ ] Add an OSS-safe default theme in a later refactor (when ready)

---

### Later implementation tasks (when you’re ready to open source publicly)

- [ ] Replace any proprietary fonts in the public repo with OSS fonts.
- [ ] Add theme-pack resolution in both:
  - browser app (CSS load)
  - export pipeline (HTML/PDF/PNG/PPTX) so exports match the theme
- [ ] Document a “private theme pack” template repo:
  - includes example `theme.css`
  - includes `fonts/` placeholder and notes
  - includes `.gitignore` guidance for private assets





