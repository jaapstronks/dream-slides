# Refactoring audit (2025-12-20)

This doc captures a quick “is refactoring needed?” scan and turns it into trackable work.

## Snapshot

Run:

```bash
npm run audit
```

Current hotspots (500+ LOC, excluding `node_modules/`, `server/data/`, uploads, lockfiles):

As of this refactor pass, the **only remaining 500+ LOC file is a vendored library**:

- `client/vendor/qrcode-generator.js` (~642) _(vendored; typically not worth refactoring)_

✅ All previous CSS hotspots are now split into partials and imported via small wrappers:

- `client/styles/slides/01-layout-and-title.css` → `client/styles/slides/01-layout-and-title/*`
- `client/styles/base/04-editor-and-misc.css` → `client/styles/base/04-editor-and-misc/*`
- `client/styles/slides/03-components.css` → `client/styles/slides/03-components/*`

Notable near-threshold files (useful to keep an eye on, but no longer “hotspots”):

- `client/views/follow.js` (~492)
- `server/storage/questions.js` (~491)
- `client/views/presenter.js` (~487)
- `server/storage/present-sessions.js` (~486)
- `client/views/editor/slide-list.js` (~482)
- `client/views/editor.js` (~479)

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
- **“Big switchboard” modules**: multiple files combine business rules + rendering + event wiring in one place, which increases change risk.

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
- [x] **Refactor `client/views/editor.js`** by extracting bootstrapping logic into `client/views/editor/bootstrap.js`.
- [x] **Split `server/routes/api/follow.js`** into `server/routes/api/follow/*` handlers; keep route registration stable.
- [x] **Split `server/storage/presentations.js`** into `server/storage/presentations/*` modules; keep exports stable.

### Optional “bigger bets”

- [ ] **Introduce a minimal test harness** for pure logic modules (chart parsing/ticks, translation picking, OpenAI JSON extraction).
- [ ] **Add a lightweight formatter/linter** (only if you want enforceable consistency; otherwise keep it manual).
