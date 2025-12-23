# Refactoring audit (2025-12-23)

This doc captures a quick “is refactoring needed?” scan and turns it into trackable work.

## Snapshot

Run:

```bash
npm run audit
```

Current hotspots (500+ LOC, excluding `node_modules/`, `server/data/`, uploads, lockfiles):

As of this audit run, there are **multiple 500+ LOC files** (hand-written focus) plus one vendored library:

- `client/views/presenter.js` (~989)
- `client/styles/base/02-lists-and-thumbs.css` (~917)
- `client/views/follow/interactions.js` (~728)
- `server/routes/api/presentations.js` (~686)
- `client/vendor/qrcode-generator.js` (~642) _(vendored; typically not worth refactoring)_
- `client/views/editor/editor-controller.js` (~560)
- `client/views/follow.js` (~558)
- `client/views/editor/topbar.js` (~528)
- `server/routes/static.js` (~527)
- `server/storage/present-sessions.js` (~526)

✅ All previous CSS hotspots are now split into partials and imported via small wrappers:

- `client/styles/slides/01-layout-and-title.css` → `client/styles/slides/01-layout-and-title/*`
- `client/styles/base/04-editor-and-misc.css` → `client/styles/base/04-editor-and-misc/*`
- `client/styles/slides/03-components.css` → `client/styles/slides/03-components/*`

Notable near-threshold files (useful to keep an eye on):

_(From `npm run audit`, top 25 largest; these are the biggest remaining hand-written modules and tend to be the “pressure points” for future refactors.)_

- `server/storage/questions.js` (~491)
- `server/utils/openai/translate.js` (~489)
- `client/views/list.js` (~483)
- `client/styles/slides/02-content-and-media.css` (~475)
- `server/utils/embed-html/template.js` (~467)
- `client/styles/slides/03-components/10-poll.css` (~463)
- `client/styles/base/01-core/30-login-and-list.css` (~453)
- `server/routes/api/follow/interactions.js` (~448)
- `server/routes/api/present-sessions.js` (~427)
- `client/views/editor/fields/images.js` (~423)

## What looks good already

- **README is largely up-to-date** (startup, auth, deploy, structure).
- **A deliberate “no bundler / no framework” architecture**: simple Node server + vanilla ESM client, which keeps operational complexity low.

## Evidence of repetition / drift risk

### Consolidated (done)

These were duplicated and likely to drift:

- `parseCookies()` existed twice → now centralized in `server/utils/cookies.js`.
- `sseWrite()/sseComment()` existed three times → now centralized in `server/utils/sse.js`.

### Still worth addressing

- ✅ **ID generation fallbacks**: consolidated behind `client/lib/id.js` (`newId()`).
- ✅ **Inline style strings**: migrated to CSS classes/`hidden` attributes across app views (list/login/moderate/notes/follow/presenter) and editor UI, except for intentional dynamic inline styles (e.g. color swatches).
- **“Big switchboard” modules**: keep reducing “multi-responsibility” entrypoints by extracting pure-ish setup/model/controller/lifecycle modules (this reduces change risk and makes the app easier to extend).

## Where corners were likely cut (and why it matters)

- **Silent `catch {}` blocks** are used in a few places (often intentionally for UX). They can hide real breakages during refactors; logging (even gated) would help.
- **Large “multi-responsibility” modules** _(mostly addressed in this pass; see below)_:
  - Previously: `server/utils/openai.js`, `shared/slide-types/types/chart-slide.js`, `client/views/follow.js`, `client/views/presenter.js`, `client/views/notes.js`, `client/views/editor/publish-export.js`, `server/routes/api/follow.js`, `server/storage/presentations.js`.
  - Remaining “big complexity” hotspots are now more about **UI concerns** (inline styles, modal wiring) and **CSS organization** than single giant JS files.

## Suggested improvements (trackable)

### High impact / low risk

- [x] **Create `client/lib/id.js`** with a single `newId()` helper and use it everywhere IDs are created.
- [x] **Move inline styles to CSS classes** for common button/layout patterns (keep dynamic visual swatches inline).
- [x] **Tame silent catches**: introduced `debugLog()` / `debugError()`:
  - Client: `client/lib/debug.js` (enable via `DEBUG_LOG_CLIENT=1`, or `?debugLog=1`, or `localStorage.DEBUG_LOG=1`)
  - Server: `server/utils/debug-log.js` + app-shell injection in `server/routes/static.js`

### Medium refactors (worth it, but should be sliced)

- [x] **Split `server/utils/openai.js`** into `server/utils/openai/*` modules; keep `server/utils/openai.js` as a thin wrapper.
- [x] **Split `shared/slide-types/types/chart-slide.js`** into `shared/slide-types/chart/*`; keep `chart-slide.js` as an adapter.
- [x] **Split `client/views/follow.js`** into `client/views/follow/*` (SSE, Q&A, lang, slides, copy); keep `follow.js` as entrypoint.
- [x] **Split `client/views/presenter.js`** into `client/views/presenter/*` (deck controller, scaling, keys, translation fill, etc.).
- [x] **Split `client/views/editor/publish-export.js`** into `client/views/editor/publish-export/*`.
- [x] **Split `client/views/notes.js`** into `client/views/notes/*`.
- [x] **Refactor editor entry + machinery**:
  - `client/views/editor.js` is now a thin wrapper
  - `client/views/editor/render-editor.js` orchestrates the view
  - `client/views/editor/load-editor-model.js` loads/normalizes data
  - `client/views/editor/editor-controller.js` wires UI + state
  - `client/views/editor/editor-lifecycle.js` owns global listeners + cleanup
- [x] **Split `server/routes/api/follow.js`** into `server/routes/api/follow/*` handlers; keep route registration stable.
- [x] **Split `server/storage/presentations.js`** into `server/storage/presentations/*` modules; keep exports stable.

### Optional “bigger bets”

- [ ] **Introduce a minimal test harness** for pure logic modules (chart parsing/ticks, translation picking, OpenAI JSON extraction).
- [ ] **Add a lightweight formatter/linter** (only if you want enforceable consistency; otherwise keep it manual).
