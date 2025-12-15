## Implementation prompt: Embeddable Presentation Player + Embed SDK (Craft/Nuxt)

You are working in the repo `presentation-system` (Node HTTP server in `server/`, vanilla JS client in `client/`). Add a first-class **embed player** (iframe-friendly) for published presentations and a small **Embed SDK** that Nuxt/Craft sites can use to render and control embeds.

### Goals

- Add an **embed player page** that can be used in an `<iframe>` and lets viewers navigate slides.
- Add a **lightweight JS Embed SDK** that:
  - creates the iframe and builds the correct URL
  - handles responsive sizing (16:9 by default)
  - exposes a small API (`next`, `prev`, `goToSlide`, `destroy`)
  - emits events (`ready`, `slidechange`, `error`)
  - supports two-way communication via `postMessage`
- Make it easy to integrate into a **Craft (headless)** + **Nuxt.js** frontend via a Nuxt component wrapper.

### Non-goals

- No requirement for SEO/SSR slide rendering in Nuxt (iframe-first approach).
- No editable embedding (host page should not re-render slide HTML itself).
- No auth-gated embeds (embeds are for published public presentations).

---

## 1) Add an embed route/page

### Route

- Create a public route like:
  - `GET /embed/:publishId-:slug?` (or `GET /embed/:publishId`)
- It should load the published presentation (similar to `/p/:publishId-:slug`) but render an **embed UI** instead of the full presenter shell.

### Query params (MVP)

- `controls=0|1` (default `1`)
- `start=0..N` or `slideIndex=...` (default `0`)
- `loop=0|1` (default `0`)
- `ui=min|default` (default `default`) — allows minimal chrome
- `allowFullscreen=0|1` (default `1`)

### UI behavior

- Show the slide deck at 16:9 (letterboxed if container is different).
- If `controls=1`, show:
  - prev/next buttons
  - progress indicator (`current / total`)
  - optional fullscreen button if allowed
- Keyboard navigation when focused: arrows, space.
- Touch navigation: swipe left/right (optional but recommended).

### Technical notes

- Reuse existing slide rendering (`renderSlideElement` or server-side HTML generation if needed).
- Ensure CSS doesn’t assume full-screen app layout (no sticky topbars that break iframe).
- Make sure the embed page works when placed inside an iframe on a different origin.

---

## 2) Implement a postMessage protocol (iframe <-> parent)

### Message format

All messages must include:

- `source: "presentation-system-embed"`
- `type: string`
- `payload: object`

### From iframe to parent

- `READY`: `{ publishId, totalSlides }`
- `SLIDE_CHANGE`: `{ slideIndex, slideId }`
- `ERROR`: `{ message }`

### From parent to iframe

- `NEXT`: `{}`
- `PREV`: `{}`
- `GOTO`: `{ slideIndex }`
- `SET_OPTIONS`: `{ controls?, loop?, start? }` (optional)
- `GET_STATE`: `{}`
- Iframe responds with `STATE`: `{ slideIndex, slideId, totalSlides }`

### Security

- Parent must pass an `origin` allowlist to the SDK; iframe must validate `event.origin` (or use explicit `allowedOrigins` passed via query param/config).
- Always ignore unknown message types and messages without the correct `source`.

---

## 3) Build the Embed SDK (public API)

### Deliverable

- Add a client-side file like `client/embed-sdk.js` (and ensure it’s statically served).
- The SDK should be usable via `<script src=".../embed-sdk.js"></script>` and/or ES module import (choose one; plain script is simplest for CMS).

### API

Expose a function like:

- `createDeckEmbed({ el, publishId, options }) -> controller`

Where:

- `el`: DOM element to mount into
- `publishId`: published deck id (and optional slug)
- `options`:
  - `baseUrl` (optional)
  - `controls`, `start`, `loop`, `allowFullscreen`, `ui`
  - `aspectRatio` default `16/9`
  - `onReady`, `onSlideChange`, `onError` callbacks
  - `allowedOrigins` (for postMessage security)

Controller methods:

- `next()`
- `prev()`
- `goToSlide(i)`
- `getState()` (returns last known state)
- `destroy()` (removes iframe + listeners)

### Responsibilities

- Create the iframe and set its `src` with query params.
- Handle responsive sizing:
  - Option A: fixed aspect-ratio box using CSS (`padding-top` or `aspect-ratio`)
  - Option B: allow explicit height/width overrides
- Listen for postMessage events and route them to callbacks.
- Provide a clean teardown.

---

## 4) Nuxt + Craft integration guidance

### Craft (headless)

- Store per-embed data fields:
  - `publishId` (and optional `slug`)
  - `controls` (boolean)
  - `startSlide` (number)
  - `ui` ("min"|"default")

### Nuxt component

Create a component like `<DeckEmbed :publish-id="..." :controls="..." />` that:

- mounts only on client-side (avoid SSR window usage)
- loads/uses the SDK and attaches event handlers
- optionally emits Vue events: `ready`, `slidechange`

---

## 5) Acceptance criteria

- A published presentation can be embedded via `<iframe>` and navigated.
- The embed UI is responsive and works on mobile.
- The SDK can:
  - mount an embed
  - receive slidechange events
  - control navigation (next/prev/goto)
  - be destroyed cleanly
- postMessage is origin-safe and ignores malformed messages.

Implement in the existing style of the repo (vanilla JS + Node server), with minimal dependencies.

---

## Implementation notes (this repo)

### Server

- **Embed route**: `GET /embed/:publishId(-:slug)?` (public)
  - Implemented in `server/routes/static.js`
  - HTML is generated by `server/utils/embed-html.js`

### postMessage protocol

All messages use:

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

- The iframe always checks `event.source === window.parent` and validates `event.origin` against `allowedOrigins` when provided.
- The SDK passes `allowedOrigins` via the query param `allowedOrigins=<comma-separated>`.

### Embed SDK

- **Static file**: `GET /client/embed-sdk.js`
- **Global API**: `window.PresentationSystemEmbed.createDeckEmbed({ el, publishId, options })`

Example:

```html
<div id="deck-embed"></div>
<script src="/client/embed-sdk.js"></script>
<script>
  const controller =
    window.PresentationSystemEmbed.createDeckEmbed({
      el: document.getElementById('deck-embed'),
      publishId: '8990e7b8',
      options: {
        baseUrl: 'https://your-slidecreator-host.example',
        controls: true,
        start: 0,
        loop: false,
        ui: 'default',
        allowFullscreen: true,
        // Parent origin allowlist (recommended):
        allowedOrigins: [window.location.origin],
        onReady: (e) => console.log('ready', e),
        onSlideChange: (e) => console.log('slide', e),
        onError: (e) => console.error('embed error', e),
      },
    });

  // controller.next(); controller.prev(); controller.goToSlide(3); controller.destroy();
</script>
```

### Nuxt (client-only) wrapper sketch

```js
// components/DeckEmbed.vue (sketch)
// mounted() -> load /client/embed-sdk.js, then createDeckEmbed({ el: this.$refs.el, publishId, options })
```
