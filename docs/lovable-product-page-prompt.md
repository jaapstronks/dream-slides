# Lovable prompt — product landing page (single-page) for the Presentation System

Copy/paste everything below into Lovable. This is a **design + build brief** for a first-version **single-page product website** for this open source project.

---

## Prompt to Lovable

You are designing and building a **single-page marketing website** for an open source, self-hosted web app:

- **Product**: DreamSlides (self-hosted slide deck builder + live presenting + follow-along)
- **Core positioning / north star**: **A privacy-friendly, EU-hostable presentation system with governed slide building blocks, audience follow-along, and strong interoperability.**
- **Non-goals**: don’t pitch this as a “developer ecosystem” or community SaaS; it should feel **plug-and-play** for small teams and organizations.

### Primary audience

- Public sector, NGOs, research consortia, networks, and teams that need **brand-compliant decks** without vendor lock-in
- Organizations that care about **digital sovereignty**, **privacy-by-default**, **accessibility**, and **interoperability**
- Comms/strategy teams who need to produce decks quickly, plus operators who want **boring ops** and predictable backups

### Primary conversion goals (in order)

1. Click **Try the sandbox editor** (public demo instance)
2. Click **Developer docs** (separate site on a subdomain)
3. Click **GitHub repo**
4. Secondary: view (placeholder) examples section for future embeds/video

### Hard requirements (must)

- **Single-page website** (one page for now), but with sections and anchored navigation.
- **Language switch (UI only)**:
  - Show a visible language selector in the navbar (and optionally footer) with at least **EN** and **NL**.
  - It **does not need to be functional** yet (no translation implementation required for v1).
  - The layout should be structured so we can add real i18n later without redesigning the header.
- **No tracking by default**: no analytics scripts, no third-party trackers.
- **Performance**: lightweight, fast, works well on mobile, good Lighthouse basics.
- **Accessibility**: semantic HTML, keyboard navigable, visible focus, good contrast, prefers-reduced-motion respected.
- **Interoperability messaging**: emphasize exports + embeddability + portable deck format.
- **Digital sovereignty messaging**: self-host, EU-hostable, minimal dependencies, data minimization.
- Clear **“Run it yourself”** section emphasizing “few technical steps” and “boring VPS deploy”.
- **Sandbox-first trial UX**: the page must make it obvious you can try a real editor experience immediately (with demo guardrails).
- Must include link targets:
  - **Developer docs**: `https://docs.dreamslides.eu/`
  - **Sandbox demo**: `https://sandbox.dreamslides.eu/`
  - **GitHub**: `https://github.com/jaapstronks/dreamslides`

### Output requirements (deliverables)

Build this as a static site (no build step required to run it):

- `index.html`
- `styles.css`
- `app.js` (small; only for minor UI interactions like mobile nav; language switch can be a no-op)
- Optional: `assets/` for local images (use placeholders if none provided)

Language handling requirements (v1):

- Page content is **English only**.
- Include a **non-functional** language switch UI (EN/NL) that can be wired up later.
- Set `<html lang="en">`.

### Design direction (look & feel)

- Modern, calm, “public-interest tech” feel.
- Clean typography, generous spacing, minimal gradients (if any).
- Avoid “startup hype”. Keep claims concrete and verifiable.
- Include a few product UI screenshots as **placeholders** (cards with “Screenshot: editor / presenter / follow-along”) if real assets aren’t available.

---

## Information architecture (single-page plan)

Implement these sections in this order, with anchor links in the navbar:

1. **Hero**

   - Headline: “Presentations you can host yourself.”
   - Subhead: “A privacy-friendly, EU-hostable slide system with brand-governed building blocks, bilingual decks, live presenting tools, and interoperable exports.”
   - CTAs:
     - Primary: “Try the sandbox editor”
     - Secondary: “Read developer docs”
     - Tertiary: “View on GitHub”
   - Small “no tracking / self-hosted / open source” micro-badges under CTAs.
   - Add a short “sandbox reassurance” line under the primary CTA:
     - “Reset periodically · No uploads · No AI (demo mode)”

2. **Why (public values)**

   - A section explaining:
     - Digital sovereignty & EU-hostable ops
     - Data minimization (no analytics by default)
     - Accessibility as a baseline, not a bolt-on
     - Transparent security/privacy model (file-based data, clear backup story)

3. **Product highlights (features)**

   - Use a grid with 6–10 feature cards. Keep copy crisp.
   - Must include:
     - Sandbox editor experience (try it instantly; demo mode guardrails)
     - Governed slide building blocks (consistent, brand-compliant output)
     - Bilingual workflow (NL/EN modes + per-language exports)
     - Presenter experience (fullscreen presenting, step-by-step, etc.)
     - Speaker notes companion on mobile + optional remote control
     - Audience follow-along view
     - Audience interactions (polls / Likert / feedback) with live results (where enabled)
     - Embed player + lightweight JS SDK for websites/CMS
     - Exports: HTML (offline), PDF/PNG, JSON handoff, PPTX (best-effort)
     - Theming via CSS variables / theme packs
     - Optional authentication (disabled by default; simple users list when enabled)

4. **Interoperability (no lock‑in)**

   - Explain the interoperability story:
     - Portable deck format (JSON)
     - Publish links + embed player
     - Exports for handoff (HTML/PDF/PNG/PPTX) and offline use
   - Include a small “Works well with…” block:
     - CMS embedding
     - Conference handoff workflows
     - EU-controlled hosting (VPS / Docker)

5. **How it works (plug-and-play)**

   - A short 3-step story:
     1. Deploy with Docker on a small VPS
     2. Create decks in the browser (no desktop app)
     3. Publish/embed/export as needed
   - Include a code block with “quick start” (keep it short):
     - `docker compose up -d` (or mention `npm install && npm run start` for local)
   - Include the critical operational promise:
     - Data lives on disk (`server/data/` + `server/uploads/`) → easy backups

6. **Try it (sandbox)**

   - Explain demo posture:
     - Demo mode can disable AI and uploads.
     - Sandbox data may reset periodically.
   - CTA: “Open sandbox”
   - Add a tiny “what to try in 2 minutes” checklist:
     - Create a deck → add a title slide → present → open follow-along.

7. **See it in action**

   - We are in sketch phase: no publish IDs or video yet.
   - Implement this section as **“Coming soon”** with:
     - a responsive placeholder component for future embed iframes (hidden or disabled until URLs exist)
     - a responsive placeholder component for future product video (hidden or disabled until URL exists)
     - 2–3 screenshot placeholder cards (Editor / Presenter / Follow-along) so the section still feels concrete.

8. **Docs & links**

   - Cards/links:
     - Developer docs (subdomain)
     - GitHub repo
     - Security & privacy stance (link to a doc in repo or future site)
     - Roadmap (optional)

9. **Footer**
   - Repeat key links, language switch, and a minimal “No tracking by default” note.

---

## Content inputs (placeholders you should parameterize)

Implement the site so we can easily replace these later:

- `PRODUCT_NAME`: “DreamSlides”
- `TAGLINE_SHORT`: “Self-hosted presentations with public values.”
- `GITHUB_URL`: `https://github.com/jaapstronks/dreamslides`
- `DOCS_URL`: `https://docs.dreamslides.eu/`
- `SANDBOX_URL`: `https://sandbox.dreamslides.eu/`
- `VIDEO_URL`: `https://www.youtube.com/watch?v=<VIDEO_ID>` (placeholder)
- `EMBED_EXAMPLES`: `/embed/<ID>` (placeholders)
- **Do not include a commercial/contact CTA in v1** (pure OSS). If needed later, add an optional `CONTACT_URL`.

---

## Copy (English-only for v1)

### English (`en`) — only copy for v1

- **Nav**: Features · Public values · Interoperability · How it works · Sandbox · Examples · Docs
- **Hero headline**: Presentations you can host yourself.
- **Hero subhead**: A privacy-friendly, EU-hostable slide system with brand-governed building blocks, bilingual decks, live presenting tools, and interoperable exports.
- **CTA primary**: Try the sandbox editor
- **CTA secondary**: Read developer docs
- **CTA tertiary**: View on GitHub
- **Micro badges**: Self-hosted · No tracking by default · Interoperable exports

Public values bullets:

- Digital sovereignty: run it on infrastructure you control (EU-friendly).
- Data minimization: no third‑party analytics by default.
- Accessibility: public presentations behave like real websites (semantic HTML, keyboard support).
- Operational clarity: file-based storage and straightforward backups.

Feature card titles (suggested):

- Governed slide building blocks
- Bilingual decks (NL/EN)
- Presenter mode + step-by-step
- Mobile speaker notes companion
- Audience follow‑along
- Live interactions (polls / surveys)
- Embed player + SDK
- Exports (HTML/PDF/PNG/PPTX/JSON)
- Theme packs & branding
- Optional authentication

How it works steps:

- Deploy on a small VPS with Docker.
- Build and present in the browser.
- Publish, embed, or export when you need to share.

Sandbox note:

- The public demo may reset periodically. Uploads and AI can be disabled in demo mode.

---

## Acceptance criteria (definition of done)

- Single page loads fast, looks good on mobile and desktop.
- Language switch UI is present (EN/NL) but may be a no-op (English-only content in v1).
- CTAs go to correct links (placeholders OK).
- No third-party analytics scripts included.
- Accessible semantics + keyboard navigation + visible focus.
- Sections are easy to scan; “public values” and “features” are clearly separated.
- Embed examples and video are responsive and don’t break layout.
