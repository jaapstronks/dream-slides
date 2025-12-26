# Feedback for Lovable: add strong above-the-fold visuals + real proof

Context: I reviewed the Lovable-generated landing page project

## What’s currently happening (problem)

- **Hero is text-only**: `src/components/HeroSection.tsx` is a centered headline + subheadline + CTAs + badges, but **no product visual** (no screenshot, no embed, no UI preview).
- The **first real “proof” section comes late**: `src/pages/Index.tsx` places `ExamplesSection` after Values/Features/Interop/HowItWorks/Sandbox — meaning visitors scroll through lots of text before seeing anything.
- Even when you reach “Examples”, it’s still **placeholders**:
  - `src/components/ExamplesSection.tsx` literally says “coming soon” and uses dashed placeholder boxes for:
    - product video
    - live embed example
    - screenshots
- Result: the top of the page feels like “claims” without “evidence”. For a product like DreamSlides (editor/presenter/follow), **visual proof is the conversion driver**.

## High-level goal

Make the top of the page **proof-first**: within the first viewport, users should immediately see **what it is** and **how it looks/behaves**, before reading long sections.

## Required changes (please implement)

### 1) Add a hero visual (must-have)

In `HeroSection`, add a right-side (or below-on-mobile) **product visual**:

- **Option A (best)**: an **embedded interactive presentation** (iframe) using an example I provide.
- **Option B**: a **hero screenshot** of the editor (high-resolution, crisp) + subtle device frame.
- **Option C**: a short **looping video** (5–12s) showing editor → presenter → follow-along.

Implementation notes:

- Keep the current hero copy and CTAs, but change layout from “centered text block” to a **2-column hero**.
- Use an `aspect-video` container with a real `<iframe>` or `<img>`.
- Include a small caption under the visual: “Interactive embed” / “Editor screenshot”.

### 2) Move the embed proof _up_ (must-have)

The interactive embed (or its container) should appear **directly in the hero** or **immediately after hero**—not near the bottom.

Concrete change:

- Move `ExamplesSection` to right after hero, or split it into:
  - `HeroProof` (above the fold: embed)
  - `ScreenshotsSection` (immediately below: feature screenshots)

### 3) Replace “coming soon” placeholders with real assets (must-have)

Replace placeholders in `ExamplesSection.tsx` with:

- **One real embedded deck** (iframe), using a URL from config (see next section)
- **3 feature screenshots** (Editor / Presenter / Follow-along)
  - Use real PNG/WebP assets in `public/` (e.g. `public/screenshots/editor.webp`)
  - Each screenshot card should have:
    - image
    - short label
    - 1-sentence benefit

### 4) Add “feature screenshots” section (should-have)

People need to visually confirm:

- what the editor looks like
- what presenter mode looks like
- what follow-along looks like
- optional: interaction slides/results and export formats

Add a “Screenshots” or “Product tour” section near the top with **real images**.

Suggested layout:

- Desktop: 3-up grid
- Mobile: stacked cards

### 5) Update config to support real embed(s) (must-have)

`src/config/site.ts` currently has placeholders:

- `videoUrl` is placeholder
- `embedExamples` are placeholder paths

Change this so the page supports:

- `primaryEmbedUrl: string` (used in the hero iframe)
- `secondaryEmbedUrls?: string[]` (optional, used in examples)

Use `target="_blank"` links as fallbacks (“Open full presentation”) below the iframe.

## Copy/UX improvements (should-have)

- Add a **short “proof row” under the hero**:
  - “Editor” · “Presenter” · “Follow-along” · “Exports”
  - each with a tiny icon + link that scrolls to the relevant screenshot
- Replace generic feature text with **specific outcomes** next to visuals:
  - “Bilingual decks: switch NL/EN with per-language exports”
  - “Follow-along: attendees join from a phone”
  - “Embed: drop-in iframe/SDK”

## Visual design constraints

- Keep the design calm and trustworthy (it already is).
- Prioritize **clarity + crispness** over decorative backgrounds.
- Ensure screenshots are:
  - properly cropped
  - readable (don’t shrink too far)
  - have subtle shadow + border (no heavy frames)

## Acceptance criteria (definition of done)

- Above the fold: user sees **a real product visual** (embed or screenshot).
- The page contains **at least 3 real screenshots** (not placeholders).
- The “Examples” section no longer contains “coming soon” copy.
- The embed URL is driven by `siteConfig` (so we can swap it without code changes).

## Inputs I will provide (so implement stubs now)

- A real `primaryEmbedUrl` to plug into the hero iframe.
- 3–6 real screenshots:
  - editor
  - presenter
  - follow-along
  - optional: interaction results and export preview
