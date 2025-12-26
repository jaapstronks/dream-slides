# New slide ideas

Roadmap note: the roadmap index is `docs/roadmap/roadmap.md`.

## What slide types we already have (today)

Canonical source: `shared/slide-types/types/*` (registered in `shared/slide-types/registry.js`).

- **Titeldia** (`title-slide`): big opener with title/subtitle + optional background image; “lime” bar or “transparent” overlay variant.
- **Sectietitel** (`chapter-title-slide`): simple section divider with a single title.
- **Inhouddia** (`content-slide`): title + markdown body; 2-column or 1-column layout; background (lime/mist).
- **Tabel** (`table-slide`): title + structured table (columns/rows) + optional caption.
- **Lijstje** (`lijstje-slide`): title/subtitle + list items (title + 1 line text), bullets or numbers.
- **Partner split** (`split-partner-title-slide`): partner logo stack (left) + background image + badge + title/subtitle (right).
- **Img + tekst** (`image-text-slide`): 50/50 split; image left/right; cover/contain; title + markdown body + optional caption.
- **Afbeeldingsdia** (`image-slide`): image with optional title/subtitle/caption; fill vs “contain” centered variant.
- **Videodia** (`video-slide`): optional title + embedded video; supports autoplay; can reference Bunny library ID.
- **Citaatdia** (`quote-slide`): large quote + author + role/title.
- **Payoff** (`payoff-slide`): logo/brand lockup (typically end slide).
- **4 kaarten** (`card-stack-slide`): 1–4 stacked rows with a label panel + markdown body per card; themed colors.
- **Iconen kaarten** (`icon-card-grid-slide`): 2×3 icon card grid with title/subtitle.
- **Logo wall** (`logo-wall-slide`): logo grid with optional header (title/subtitle).
- **Team cards** (`team-cards-slide`): card grid of people (photo/name/byline) with optional header.
- **Teamoverzicht** (`stock-team-overview-slide`): stock team overview slide (language-driven).
- **Chart** (`chart-slide`): title/subtitle + chart type + data (CSV/TSV) + labels/legend options.

Audience / interaction slides:

- **Poll** (`poll-slide`): question + up to 4 options (follow-along voting).
- **Likert** (`likert-slide`): question + 1–10 labels (agree/disagree style).
- **Likert slider (1–10)** (`likert-slider-slide`): one statement + left/right labels on a slider.
- **Feedback** (`feedback-slide`): open text question + optional placeholder.
- **Follow-along invite** (`follow-invite-slide`): “scan/join” invite for the audience (QR/runtime).

## Design + layout constants (useful for slide design + AI UI tools)

### Stage / aspect ratio

- **Slides are 16:9**.
- **Export design stage** is **1920×1080** (`client/styles/slides/03-components/95-export-scale.css`).

### Default “safe area” padding + title placement

These are the defaults you can rely on when designing “normal” slides:

- **Default slide padding**: **64px** on all sides (`--slide-padding` in `client/styles/theme.css`).
- **Default content alignment**: `.slide-inner` is full-height; many “normal” slides set `justify-content: flex-start` so content starts at the top.
- **Default main title position on typical slides** (content/table/lijstje/etc):
  - The main heading (`.heading`) is effectively **64px from the top and 64px from the left**, because it’s the first element inside a padded `.slide`.
  - Heading margin is usually **0** with a **bottom margin ~18px** (so body starts right after).

Title slide specifics (different on purpose):

- **Title slide “title bar”** is positioned **64px from left**, **64px from right**, and **64px from bottom**.
- The title bar itself adds its own internal padding (currently **78px vertical** and **60px horizontal**).

### Font sizes (most important)

The base scale is defined in `client/styles/theme.css` as CSS variables (theme-able):

- **Title size**: `--font-size-title: 72px`
- **Heading size**: `--font-size-heading: 44px`
- **Body size**: `--font-size-body: 28px`
- **Subtitle size**: `--font-size-subtitle: 26px`
- **Body line-height**: `--line-height-body: 1.35`

Common derived sizes used by existing slide layouts (good guidance for new designs):

- **Content/table headings**: `calc(--font-size-heading + 6px)` → **~50px**
- **Content body (2-col)**: `calc(--font-size-body + 2px)` → **~30px**
- **Content body (1-col / “big type”)**: `calc(--font-size-body + 6px)` → **~34px**

## Slide ideas to add (expanded)

### Comparison (A vs B / pros-cons / before-after)

- **What it is**: a split-screen slide that contrasts two approaches, products, or states.
- **Variants**
  - **A vs B**: two columns with headings + bullet lists.
  - **Pros / Cons**: two columns with consistent row counts.
  - **Before / After**: left is “today”, right is “tomorrow”, with a strong central divider.
- **Suggested fields**
  - `leftTitle`, `leftBody` (markdown)
  - `rightTitle`, `rightBody` (markdown)
  - optional `verdict` (string) rendered as a small badge.
- **Compatibility note**: make both bodies real `.body` blocks so presenter step mode can reveal bullet points predictably.

### KPI / big-number stats (1–4 headline metrics)

- **What it is**: bold “number + label” tiles (1–4) with optional delta/trend.
- **Variants**
  - **Single hero metric** (one huge number + subtext + footnote).
  - **2×2 grid** (four metrics).
  - **1×3 row** (three metrics) with icons.
- **Suggested fields**
  - `title` (string optional)
  - `metrics[]`: `{ value, unit, label, delta, note }` (limit 1–4)
  - `accent` enum: `none | highlight-best | highlight-risk`
- **Follow-along option**: audience predicts a number, then reveal actual (works nicely with stepping).
- **Presentation option** for when presenting on a screen or published on the web: have an animate-in effect for numbers using a 'rapid count-up' effect where the number counts up from 0 to the actual number in a couple of seconds, for dramatic effect.
- **Status**: **DONE** (`kpi-metrics-slide` in `shared/slide-types/types/kpi-metrics-slide.js`; optional count-up runtime via `data-kpi-countup`)

### Process / flow (simple nodes/arrows) OR “steps” slide variant

- **What it is**: 3–7 steps, left-to-right or top-to-bottom, with arrows and short labels.
- **Variants**
  - **Steps row**: numbered pills with 1–2 lines each.
  - **Flow nodes**: boxes connected by arrows with optional branching (basic “if/else”).
- **Suggested fields**
  - `title` (string)
  - `steps[]`: `{ title, text }` (limit 3–7)
  - `direction` enum: `horizontal | vertical`
- **Presenter stepping**: each step should be revealable in order.

### Ranking / prioritization (drag/rank or vote-based)

- **What it is**: an interaction slide that collects priorities, then shows a ranked result.
- **Variants**
  - **Audience vote** on a set of options (top 3 wins).
  - **Drag-to-rank** for participants (rank 1..N), then aggregate into a leaderboard.
  - **Pairwise comparison** (“which matters more?”) to reduce cognitive load.
- **Suggested fields**
  - `prompt` (string)
  - `options[]` (items, 3–10)
  - `mode` enum: `vote | drag-rank | pairwise`
  - optional `allowMultiple` / `maxVotes`
- **Backend needs**: follow-along interaction state + SSE updates + results aggregation (similar separation as poll/likert).

## “Lovable” / AI UI system brief (compatibility with this repo)

Copy/paste this section as instructions to an AI UI generator.

### Goal

Design and implement a new slide type (or interaction slide) for our presentation app. The result must work in editor preview, presenter, follow-along, and exports.

### Hard constraints (must follow)

- **No bundler / no framework**: plain **vanilla ESM** modules; no React/Vue/build step.
- **Single source of truth**: slide types live in `shared/slide-types/types/<type>.js` and are registered in `shared/slide-types/registry.js`.
- **Pure render**: `renderHtml()` must be a pure function that returns HTML as a string (no DOM reads/writes, no timers, no fetch).
- **Safety**: escape user strings with `esc()` and markdown fields via `markdownToSafeHtml()`; never inject raw user HTML.
- **Markup contract**: return a single root `<div class="slide ...">` with a child `<div class="slide-inner">...</div>`.
- **Theme + styling boundaries**
  - Use CSS variables (e.g. `--slide-padding`, `--font-size-*`, `--color-*`, `--font-*`).
  - Don’t hardcode brand colors/fonts inside slide templates.
  - Put slide styling in `client/styles/slides/**` and import via the appropriate aggregator.
- **Lifecycle**: if the slide needs runtime behavior (polling, listeners, observers), implement it in `client/lib/*` (or a view controller) and return a cleanup function so `client/lib/slide-render.js` can detach it when slides change.

### Layout + typography defaults to design against

- **Canvas**: 16:9, design for **1920×1080**.
- **Safe area**: keep key content inside **64px** padding on all sides (unless it’s a deliberate full-bleed media slide).
- **Default font scale** (use the variables, not hardcoded px):
  - title: **72px** (`--font-size-title`)
  - heading: **44px** (`--font-size-heading`)
  - body: **28px** (`--font-size-body`)
  - subtitle: **26px** (`--font-size-subtitle`)
- **Default “normal slide” title position**: top-left in the safe area (≈64px from top/left).
- **Title slide title position**: bottom-left-ish via a title bar at **64px from bottom/left/right**.

### Output format we want from you (AI)

- **A new slide type module**: `shared/slide-types/types/<new-type>.js` with:
  - `label`, `fields[]`, `defaults`, `renderHtml(content, slide, ctx)`
- **Registration**: add it to `shared/slide-types/registry.js`
- **CSS**: a new file under `client/styles/slides/...` with a predictable class like `.slide-<new-type> ...`
- **Optional editor form**: only if necessary; otherwise rely on generic field rendering.
- **If interaction slide**: specify required follow-along UI + server endpoints/state, modeled after existing poll/likert/feedback separation.
