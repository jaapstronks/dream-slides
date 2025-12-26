## Architecture overview

This repo is intentionally **simple, dependency-light, and modular**:

- Plain Node.js server + file-based persistence
- Vanilla ESM client (no bundler)
- Shared rendering logic in `shared/`

### High-level layout

- `shared/`: shared logic used by both server + client
  - Slide types are the canonical source of truth (schema/defaults/rendering)
- `client/`: browser UI (no build step)
  - `client/views/`: screens/controllers (editor, presenter, follow, etc.)
  - `client/lib/`: browser utilities + slide mounting/cleanup
- `server/`: Node server + storage
  - `server/routes/`: HTTP handlers (API + static)
  - `server/storage/`: JSON-on-disk persistence and uploads
  - `server/utils/`: exports/rendering helpers, webhooks, etc.
- `themes/`: theme JSON files compiled to CSS variables at runtime (listed via `GET /api/themes`)
  - Built-in themes include `ciiic`, `clicknl`, and `dreamslides` (plus `sandbox-*` in sandbox mode)
- `assets/`: fonts/images used by slides and UI

### The slide type pipeline (end-to-end)

1. Slide type definitions live in `shared/slide-types/types/*.js`
2. They are registered in `shared/slide-types/registry.js`
3. The server exposes metadata at `GET /api/slide-types`
4. Rendering is shared via `shared/slide-types.js`
5. Client mounts slide HTML via `client/lib/slide-render.js`

### Critical convention: lifecycle & cleanup

Slides can have runtime behavior. If you add any side-effects (timers, listeners, EventSource, observers):

- attach them in the client runtime (not in shared renderers)
- return a cleanup function so `client/lib/slide-render.js` can dispose it when slides change
