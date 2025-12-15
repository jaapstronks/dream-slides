## JIRA Ticket: Embed published SlideCreator presentations in our corporate website (Craft CMS + headless Nuxt.js)

### Summary

We want to **embed published presentations** from our SlideCreator system inside the corporate website. The embed should be responsive, accessible, and controllable, with a clean integration for editors in **Craft CMS** and a reusable **Nuxt component**.

The SlideCreator repo already provides:

- A public **embed player URL**: `/embed/:publishId(-:slug)?`
- Query params for controls/start/etc
- An optional **Embed SDK** served from SlideCreator: `/client/embed-sdk.js`
- A postMessage protocol for parent ↔ iframe communication

This ticket is for the website agency to implement the **Craft data model + Nuxt rendering wrapper** so our site can embed these decks consistently.

---

## Goals

### What the user (site visitor) gets

- A responsive embedded presentation (16:9 by default)
- Optional on-screen controls (Prev/Next + progress + fullscreen)
- Works on mobile (touch navigation in the embed player)
- No cropping/overflow: slide contents should always fully fit

### What the editor (Craft) gets

- A simple CMS field to paste/select a **SlideCreator publishId** (and optionally a slug)
- Toggle basic options like controls/start slide/UI mode
- Preview in CMS is optional (nice-to-have)

### What the developer (Nuxt) gets

- A single component: `<DeckEmbed ... />`
- Optional event hooks for analytics (e.g. track slide changes)

---

## Non-goals

- No SSR/SEO rendering of slide HTML in Nuxt (iframe-first)
- No auth-gated embeds (embeds are for public published decks)
- No editing slides from the corporate website

---

## SlideCreator embed interface (what already exists)

### Embed page

- URL:
  - `GET {SLIDECREATOR_BASE_URL}/embed/:publishId`
  - Optional slug: `GET {SLIDECREATOR_BASE_URL}/embed/:publishId-:slug`
- Query params:
  - `controls=0|1` (default `1`)
  - `start=<index>` (0-based) (default `0`)
  - `loop=0|1` (default `0`)
  - `ui=min|default` (default `default`)
  - `allowFullscreen=0|1` (default `1`)

### Embed SDK (optional, recommended)

- URL: `GET {SLIDECREATOR_BASE_URL}/client/embed-sdk.js`
- Global function:
  - `window.PresentationSystemEmbed.createDeckEmbed({ el, publishId, options }) -> controller`
- Controller methods:
  - `next()`, `prev()`, `goToSlide(i)`, `getState()`, `destroy()`
- Events:
  - `ready`, `slidechange`, `error`

### postMessage protocol

All messages:

- `source: "presentation-system-embed"`
- `type: string`
- `payload: object`

Iframe → parent:

- `READY`: `{ publishId, totalSlides }`
- `SLIDE_CHANGE`: `{ slideIndex, slideId }`
- `ERROR`: `{ message }`
- `STATE`: `{ slideIndex, slideId, totalSlides }`

Parent → iframe:

- `NEXT`: `{}`
- `PREV`: `{}`
- `GOTO`: `{ slideIndex }`
- `SET_OPTIONS`: `{ controls?, loop?, start?, ui?, allowFullscreen? }`
- `GET_STATE`: `{}`

Security:

- The iframe validates `event.source === window.parent`
- The iframe can validate `event.origin` against an allowlist via `allowedOrigins`

---

## Craft CMS: content model proposal

Create a field/group (or a Matrix block) called **Presentation Embed** with:

- **publishId** (string, required)
  - Example: `8990e7b8`
- **slug** (string, optional)
  - Example: `my-presentation-title`
  - Note: slug is optional; SlideCreator accepts `/embed/:publishId` without it.
- **controls** (lightswitch, default on)
- **ui** (dropdown: `default` | `min`, default `default`)
- **startSlide** (number, default 0; min 0)
- **loop** (lightswitch, default off)
- **allowFullscreen** (lightswitch, default on)

Optional future fields (nice-to-have, not required for MVP):

- **title** (string) for accessibility/analytics labeling
- **aspectRatio** (string/enum, default `16/9`) if we ever want other ratios

---

## Nuxt: implementation requirements

### Component API

Implement a component, e.g.:

- `<DeckEmbed :publish-id="..." :slug="..." :controls="..." :ui="..." :start-slide="..." :loop="..." :allow-fullscreen="..." />`

### Client-only behavior (important)

This must run **only in the browser**:

- No SSR access to `window`
- Use `onMounted()` (Vue 3) / `client-only` wrapper

### Recommended approach: use the SDK

Load the SDK script from SlideCreator and mount:

- `window.PresentationSystemEmbed.createDeckEmbed({ el, publishId, options })`

Options passed from CMS:

- `baseUrl`: SlideCreator base URL
- `controls`, `ui`, `start`, `loop`, `allowFullscreen`
- `allowedOrigins`: must include the corporate site origin(s)

### Events (for analytics)

The component should re-emit:

- `ready`
- `slidechange`
- `error`

So the site can do analytics (e.g. track engagement and slide progress).

### Teardown

On component unmount:

- call `controller.destroy()` to remove iframe/listeners

---

## Security & configuration

### Allowed origins

We must pass a strict allowlist so the embed iframe only accepts messages from our site:

- `allowedOrigins: [window.location.origin]`

If we have multiple environments, include them explicitly:

- `https://www.example.com`
- `https://staging.example.com`

### CSP considerations (website side)

If the corporate site uses CSP, it must allow:

- `frame-src {SLIDECREATOR_BASE_URL}`
- `script-src {SLIDECREATOR_BASE_URL}` (only if using the SDK script tag)

### Cross-origin iframe

The embed is designed to work cross-origin (parent site and SlideCreator can be different origins).

---

## UX requirements

### Responsive layout

- Embed must preserve 16:9
- Must not crop content at smaller widths
- Controls (if enabled) must not obscure slide content

### Accessibility

- Keyboard navigation should work when the iframe is focused
- Focus should not be trapped
- Provide an accessible title/label for the iframe (component prop or CMS title field)

---

## Acceptance criteria (MVP)

1. Editors can add a “Presentation Embed” block in Craft and configure:
   - publishId (required)
   - controls/ui/start/loop/allowFullscreen
2. The Nuxt component renders an iframe embed that:
   - is responsive (16:9)
   - does not crop slides on common breakpoints (mobile + desktop)
   - supports controls when enabled
3. Events:
   - component emits `ready` and `slidechange` events to the page
4. Security:
   - embed communications are origin-safe via `allowedOrigins`
5. Teardown:
   - navigating away/unmounting removes the iframe cleanly (no lingering listeners)

---

## Test plan

### Basic functional tests

- Embed renders for a known publishId on:
  - Desktop (>= 1280px wide)
  - Tablet (~768px wide)
  - Mobile (~390px wide)
- Controls on/off behave correctly
- Start slide works (e.g. start=3)
- Fullscreen works when allowed

### Analytics/event tests

- Confirm `ready` triggers once per mount
- Confirm `slidechange` triggers on navigation

### Security tests

- Verify the embed ignores `postMessage` from other origins
- Verify the embed still works when corporate site is on a different origin than SlideCreator

---

## Dependencies / inputs needed

Please confirm/provide:

- **SlideCreator base URL** for production: `{SLIDECREATOR_BASE_URL}`
- Allowed origins list (prod + staging)
- Whether the corporate site has CSP enabled and needs CSP updates
