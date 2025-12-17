## JIRA Ticket: Embed published SlideCreator presentations in our corporate website (Craft CMS + headless Nuxt.js)

### Summary

Implement a Craft field + a Nuxt component to embed **published SlideCreator decks** from `https://slides.ciiic.nl` in the corporate website (responsive 16:9, mobile-friendly, accessible).

Allowed embed parent origins (`allowedOrigins`):

- `https://www.ciiic.nl`
- `https://ciiic.natives.dev`

---

## Production example (copy/paste)

Standalone (public): `https://slides.ciiic.nl/p/fd4e446d-ciiic-versterkt-governance-begeleidingscommissie-adviesraad`

Embed page (iframe): `https://slides.ciiic.nl/embed/fd4e446d-ciiic-versterkt-governance-begeleidingscommissie-adviesraad`

### Iframe embed (recommended for CMSes like Notion)

```html
<iframe
  src="https://slides.ciiic.nl/embed/fd4e446d-ciiic-versterkt-governance-begeleidingscommissie-adviesraad?controls=1&ui=default&start=0"
  style="width:100%;aspect-ratio:16/9;border:0;"
  allowfullscreen
></iframe>
```

### SDK embed (optional; when you control the page)

```html
<div id="deck-embed"></div>
<script src="https://slides.ciiic.nl/client/embed-sdk.js"></script>
<script>
  window.PresentationSystemEmbed.createDeckEmbed({
    el: document.getElementById('deck-embed'),
    publishId: 'fd4e446d',
    options: {
      baseUrl: 'https://slides.ciiic.nl',
      controls: true,
      ui: 'default',
      start: 0,
      allowedOrigins: [
        'https://www.ciiic.nl',
        'https://ciiic.natives.dev',
      ],
    },
  });
</script>
```

---

## SlideCreator interface (what exists)

### URLs

- Standalone public page: `GET {BASE}/p/:publishId-:slug`
- Embed page: `GET {BASE}/embed/:publishId(-:slug)?`
- Embed SDK: `GET {BASE}/client/embed-sdk.js`

### Embed query params

- `controls=0|1` (default `1`)
- `start=<index>` (0-based, default `0`)
- `slideIndex=<index>` (alias for `start`)
- `loop=0|1` (default `0`)
- `ui=min|default` (default `default`)
- `allowFullscreen=0|1` (default `1`)
- `allowedOrigins=<comma-separated-origins>` (optional)
- `lang=nl|en-GB` (optional; pick a specific language version if available)
- `langSwitch=0|1` (optional; show an in-iframe NL/EN toggle when the other language exists)

### SDK API (optional)

- `window.PresentationSystemEmbed.createDeckEmbed({ el, publishId, options }) -> controller`
- Controller: `next()`, `prev()`, `goToSlide(i)`, `getState()`, `destroy()`
- Events: `ready`, `slidechange`, `state`, `error`

### postMessage (parent ↔ iframe)

- Iframe → parent:
  - `READY { publishId, totalSlides }`
  - `STATE { publishId, slideIndex, slideId, totalSlides }`
  - `SLIDE_CHANGE { publishId, slideIndex, slideId, totalSlides }`
  - `ERROR { message }`
- Parent → iframe:
  - `NEXT`
  - `PREV`
  - `GOTO { slideIndex }`
  - `GET_STATE` (iframe responds with `STATE`)
  - `SET_OPTIONS { controls?, loop?, allowFullscreen?, ui?, allowedOrigins?, langSwitch?, start? }`

---

## Craft CMS (content model)

Block/field: **Presentation Embed**

- `publishId` (required)
- `slug` (optional)
- `controls` (default on)
- `ui` (`default|min`, default `default`)
- `startSlide` (default `0`)
- `loop` (default off)
- `allowFullscreen` (default on)
- `lang` (optional: `nl` / `en-GB`)
- `langSwitch` (optional; default off)

---

## Nuxt requirements (implementation)

- Client-only (`onMounted()` / `<client-only>`). No SSR access to `window`.
- Prefer plain iframe unless you specifically need SDK features.
- If using SDK: pass `allowedOrigins` (prod + staging) and call `controller.destroy()` on unmount.

---

## Security / CSP (website side)

If CSP is enabled:

- `frame-src https://slides.ciiic.nl`
- `script-src https://slides.ciiic.nl` (SDK only)

---

## Acceptance checklist

- Embed is responsive (16:9) and works on mobile (touch).
- Controls on/off works; start slide works; fullscreen works when allowed.
- If SDK used: emits `ready` + `slidechange`, and cleans up on unmount.
- `allowedOrigins` restricts messaging to `www.ciiic.nl` and `ciiic.natives.dev`.
