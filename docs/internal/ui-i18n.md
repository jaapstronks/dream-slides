# UI translations (app language)

The app UI is translated via a small, dependency-free system:

- **Default language is English**: code uses `t(key, englishFallback)` everywhere.
- **Translations live in JSON**: `client/i18n/<locale>.json`
- **Translators use a template**: `client/i18n/template.pot.json` (generated)
- **User preference** is stored in `/api/settings/me` as `uiLocale` (default `en`)

## How it works

- Runtime: `client/lib/ui-i18n.js`
- On boot, the client loads:
  - localStorage `ps-ui-locale` (fast default), then
  - per-user `uiLocale` from `/api/settings/me` after auth
- `Settings` lets users pick the UI language (and reloads once saved).

## Adding a new language

1. Add your locale to `client/i18n/manifest.json`:

```json
{ "id": "de", "label": "Deutsch" }
```

2. Generate/update the template:

```bash
npm run i18n:extract
```

3. Create `client/i18n/de.json` and translate keys from `client/i18n/template.pot.json`.

4. Reload the app and pick the language in **Settings → UI language**.

## Notes / conventions

- Keys should be **stable** and namespaced (`list.*`, `settings.*`, `login.*`).
- Interpolation uses `{name}` placeholders:
  - `t('list.deleteConfirm', 'Delete “{title}”?', { title })`
- The extractor currently scans for `t('key', 'default')` in `client/**/*.js`.



