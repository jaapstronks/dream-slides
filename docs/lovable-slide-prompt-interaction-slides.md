# Lovable prompt — slide designs (interactive slides only)

This prompt is only about **slide visuals/templates** for a themeable presentation system.

The slides are rendered into a **16:9 canvas** (design size is effectively **1600×900** and then scaled to fit preview/presenter/export). Slides must be **themeable**: fonts, colors, radii, and (optionally) gradient backgrounds vary by theme.

---

## Paste into Lovable

```text
You are designing slide visuals/templates for an existing presentation system. This is a themeable system: the same slide layouts must look good across multiple themes with different fonts, colors, and corner radii.

IMPORTANT:
- You are redesigning ONLY these slide types: Follow-along invite, Poll, Likert.
- Keep existing DOM structure and class hooks exactly so your CSS can be applied directly.
- Slides render in a 16:9 canvas (design size ~1600×900). Avoid layouts that require scrolling.

## Technical constraints
- Output plain HTML + CSS (no frameworks).
- Keep the existing class names and element structure for each slide (below). Do not rename classes.
- You may add small wrapper classes ONLY if necessary; prefix new classes with `ps-` and keep them minimal.
- The system is themeable via CSS variables. Your CSS must be driven by theme tokens and derived slide tokens (details below). Do not hardcode brand colors or fonts.

## Theming contract (must follow)
Themes provide CSS variables with a `--t-*` prefix. At runtime, these are applied per-slide or per-slide-container, and `client/styles/theme.css` maps them to slide-scoped derived variables inside `.slide`.

## Baseline slide defaults (match the existing deck)
These are system defaults already used across many slide types. Your designs for the 3 interactive slides should **feel consistent** with these defaults unless you have a clear reason to override them.

Layout:
- The 16:9 stage is fixed at **1600×900** and then scaled.
- `.slide` already applies the main content gutter via `padding: var(--slide-padding)`.
- Default slide gutter: `--slide-padding: 64px`
- `.slide-inner` is a full-height flex column; by default it vertically centers content. Many slide types override this to align content to the top (e.g. `justify-content: flex-start`).

Typography scale (use these instead of inventing a new scale):
- `--font-size-title: 72px` (very large “hero” title, used by some slide types)
- `--font-size-heading: 44px` (typical slide heading)
- `--font-size-subtitle: 26px`
- `--font-size-body: 28px`
- `--line-height-body: 1.35`

Practical guidance for consistency:
- The main question title (`h2.heading`) should generally land around `var(--font-size-heading)` and use `var(--font-heading)` + theme casing/weight tokens.
- Supporting copy/instructions should generally land around `var(--font-size-body)` with `line-height: var(--line-height-body)`.
- If you need to nudge sizes for balance, prefer small adjustments via `calc(var(--font-size-body) +/- Npx)` rather than introducing a new scale.

Use these derived variables whenever possible (already available inside `.slide`):
- Colors:
  - `--color-background`
  - `--color-text`
  - `--color-text-muted`
  - `--color-accent`
- Backgrounds:
  - `--slide-bg-lime`, `--slide-bg-mist` (and `--slide-bg` when a bg class is applied)
- Typography:
  - `--font-heading`, `--font-body`, `--font-mono`, `--font-caption`
  - `--heading-transform`, `--heading-weight`
  - `--slide-padding`, `--font-size-title`, `--font-size-heading`, `--font-size-subtitle`, `--font-size-body`, `--line-height-body`
- Assets:
  - `--logo-url` (theme logo)

Some tokens are used directly (not mapped) and you should support them:
- Radii: `--t-radius`, `--t-radius-sm`, `--t-radius-lg` (may be 0px for some themes)
- Optional gradient:
  - `--t-gradient-enabled` (string "0" or "1")
  - `--t-slide-gradient-bg` (gradient background string, when enabled)
- Contrast helpers:
  - `--t-text-color-light`, `--t-text-color-dark`
  - `--t-color-accent-contrast`

Chart palette tokens exist too (useful if you want multi-color results):
- `--t-chart-0` ... `--t-chart-7`

Hard rules:
- Do NOT use `--app-*` tokens (those are for the app UI).
- Do NOT assume a fixed font or fixed border radius.
- Do NOT assume the background is always light; themes can change background/text combinations.
- Keep layouts aligned to the baseline gutter (`--slide-padding`) so headings/body content “sit” in the same place as other slide templates.

## Theme examples you must design for
The system ships at least these two themes; your slide designs must work in both:

### Theme: CIIIC (`themes/ciiic.json`)
What to expect:
- Bright lime/mist backgrounds and dark text by default.
- Gradient enabled (`gradient.enabled = true`, so `--t-gradient-enabled: 1` and a `--t-slide-gradient-bg` may exist).
- Fonts:
  - `--t-font-heading`: 'GT America Extended', Arial, sans-serif
  - `--t-font-body`: Arial, sans-serif
  - `--t-font-mono`: 'JetBrains Mono', …
- Radii:
  - `--t-radius`: 18px, `--t-radius-sm`: 12px, `--t-radius-lg`: 22px
- Accent:
  - `--t-color-accent`: #385c5c
- Logo:
  - `--t-logo-url`: url('/assets/images/logo.svg')

### Theme: ClickNL (`themes/clicknl.json`)
What to expect:
- White/mist gray backgrounds, darker text, and a blue accent.
- Gradient disabled (`gradient.enabled = false`, so `--t-gradient-enabled: 0`).
- Fonts:
  - `--t-font-heading`: 'Helvetica Neue Condensed Bold', …
  - `--t-font-body`: 'Helvetica Neue', …
- Heading style:
  - `--t-heading-transform`: uppercase
  - `--t-heading-weight`: 700
- Radii:
  - `--t-radius`: 0px (square corners everywhere)
- Accent:
  - `--t-color-accent`: #009bd4
- Logo:
  - `--t-logo-url`: url('/assets/images/clicknl-logo.svg')

## Slides to design

### 1) Follow-along invite slide (big-screen invite)
Purpose:
- On the main projector screen, show the audience how to join follow-along on their phone via QR and/or a short “/go + code” flow.
- Must be extremely legible from a distance.

Existing HTML structure (keep exactly):
- Outer:
  - `<div class="slide slide-bg-lime slide-follow-invite">`
    - `<div class="slide-inner">`
      - `<div class="sfi">`
        - `<div class="sfi-header">`
          - `<div class="sfi-title">…</div>`
          - `<div class="sfi-body">…</div>`
        - `<div class="sfi-methods" role="group" aria-label="Follow along methods">`
          - QR card:
            - `<div class="sfi-card sfi-card-qr">`
              - `<div class="sfi-card-kicker">Scan</div>`
              - `<div class="sfi-qr-wrap">`
                - `<canvas class="sfi-qr" data-follow-qr="1" data-follow-url="…" role="img" aria-label="QR code"></canvas>`
          - Code card:
            - `<div class="sfi-card sfi-card-code">`
              - `<div class="sfi-card-kicker">Of ga naar</div>`
              - `<div class="sfi-go" data-follow-go-url="1">/go</div>`
              - `<div class="sfi-code-row">`
                - `<div class="sfi-row-label">Code</div>`
                - `<div class="sfi-code" aria-label="Access code">ABCD</div>`

Design goals:
- Two-card layout that feels premium, balanced, and “instructional”.
- The QR must have sufficient quiet zone and contrast.
- Code must be readable from far away; support unknown/placeholder code (“----”) gracefully.
- Themeable: card radii and typography change per theme; avoid brand-specific colors.
- Background: may be lime or theme background; ensure contrast.

### 2) Poll slide (live poll)
Purpose:
- Show the poll question + options on the big screen.
- Show “live results” bars updating in place (counts and %).
- Provide join instructions and optionally show NL/EN codes.

Existing HTML structure (keep exactly):
- Outer:
  - `<div class="slide slide-poll slide-bg-lime" data-interaction="poll">` (bg class can be lime/mist)
    - `<div class="slide-inner">`
      - `<h2 class="heading">…question…</h2>`
      - `<div class="poll-layout">`
        - `<div class="poll-left">`
          - `<ol class="poll-options poll-options-grid" aria-label="Antwoordopties">`
            - Repeated:
              - `<li class="poll-option">`
                - `<div class="poll-option-inner">`
                  - `<span class="poll-letter">A</span>`
                  - `<span class="poll-text">…</span>`
          - Results card:
            - `<div class="poll-results poll-results-main" aria-label="Live resultaten">`
              - `<div class="poll-results-title">Live resultaten</div>`
              - `<div class="poll-bars" data-poll-bars="1">`
                - Repeated rows:
                  - `<div class="poll-bar-row" data-poll-bar-row="0">`
                    - `<div class="poll-bar-name">A</div>`
                    - `<div class="poll-bar-track">`
                      - `<div class="poll-bar-fill" data-poll-bar-fill="0"></div>`
                    - `<div class="poll-bar-count">`
                      - `<span class="poll-bar-count-num" data-poll-count="0">0</span>`
                      - `<span class="poll-bar-count-pct" data-poll-pct="0">0%</span>`
              - `<div class="poll-total" data-poll-total="1">Totaal: 0</div>`
              - `<div class="help" data-poll-status="1"></div>`
        - `<div class="poll-right">`
          - `<div class="poll-scan">`
            - `<div class="poll-scan-title">Meekijken + stemmen</div>`
            - `<div class="help">…join instructions…</div>`
            - Optionally a `.help` block showing NL/EN codes (inline HTML)

Design goals:
- Clear hierarchy: question, options, results, join instructions.
- Options must accommodate 2–4 answers; long answer text should wrap gracefully.
- Results must remain readable while values update; bars should animate smoothly without feeling gimmicky.
- Themeable: use `--color-accent` (and optionally `--t-chart-*`) for bars; do not hardcode a specific blue/green.
- Ensure contrast for both light and darker theme combinations.

### 3) Likert slide (planned, agree/disagree scale)
Purpose:
- A scale question where participants answer on a 1..N scale.
- Show live results as a distribution (“hill”/density) plus a numeric axis.

Existing HTML structure (keep exactly; CSS is not finalized yet, so you’re designing it):
- Outer:
  - `<div class="slide slide-likert slide-bg-lime" data-likert="1">` (bg class can be lime/mist)
    - `<div class="slide-inner">`
      - `<h2 class="heading">…question…</h2>`
      - `<div class="poll-layout likert-layout">`
        - `<div class="poll-left">`
          - `<ol class="likert-options" aria-label="Schaal">`
            - Repeated:
              - `<li class="likert-option">`
                - `<div class="likert-option-inner">`
                  - `<span class="likert-num">1</span>`
                  - `<span class="likert-text">…label…</span>`
          - Results card:
            - `<div class="poll-results poll-results-main likert-results" aria-label="Resultaten">`
              - `<div class="poll-results-title">Live resultaten</div>`
              - `<div class="likert-hill" data-likert-hill="1"></div>` (rendered dynamically)
              - `<div class="likert-axis" data-likert-axis="1">`
                - Repeated ticks:
                  - `<div class="likert-axis-tick">1</div>`
              - `<div class="poll-total" data-poll-total="1"></div>`

Design goals:
- Make the scale easy to understand at a glance.
- The “hill” visualization should feel integrated with the theme (use accent and subtle neutrals).
- Support 2–10 scale points; labels can be long.
- Themeable: typography/transform/radius differences must look intentional in both CIIIC and ClickNL.

## Deliverables
1) A cohesive slide design concept for these 3 slides that looks consistent across themes.
2) CSS (overrides/additions) organized by slide:
   - Follow invite (`.slide-follow-invite` + `.sfi*`)
   - Poll (`.slide-poll` + `.poll-*`)
   - Likert (`.slide-likert` + `.likert-*` + shared `.poll-*` structure)
3) Minimal HTML snippets (use the exact structures above) to demonstrate the styling.

Remember: themeable system. Use CSS variables; do not hardcode brand fonts/colors.
```
