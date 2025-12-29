## Themes

Themes live in `themes/*.json` and are loaded at runtime (no build step).

They control:

- slide look & feel via CSS variables (`cssVars`)
- theme assets (logos)
- which slide types are available to insert in the editor (universal vs theme-specific)

### Theme JSON: required fields

A valid theme file must include at least:

- **`id`**: string (must match the filename, e.g. `themes/dreamslides.json` → `"id": "dreamslides"`)
- **`label`**: human name for UI
- **`assets`**:
  - **`logo`**: URL path to a logo
  - **`logoAlt`**: accessible alt text
- **`cssVars`**: object of CSS variables (keys must start with `--t-`)

Everything else is optional.

### Slide types: universal vs theme-specific (plumbing)

This codebase supports:

- **Universal slide types**: normal slide types (no `themeId` in their slide type definition). These are available to all themes by default.
- **Theme-specific slide types**: slide types whose definition includes `themeId: '<theme-id>'`. These are **not** available by default; the theme must opt into them via `slideTypes.include`.

Important:

- Excluding a slide type only affects **inserting new slides** in the editor. Existing slides of that type still render and can be edited.

### Theme config: `slideTypes`

Themes can control which slide types can be inserted:

```json
{
  "slideTypes": {
    "exclude": ["title-slide"],
    "include": ["dreamslides-title-slide"]
  }
}
```

- **`slideTypes.exclude`**: hide these slide types from the editor “add slide” UI (and prevent inserting them from the slide library).
- **`slideTypes.include`**: enable theme-specific slide types (ones that declare `themeId` matching this theme’s `id`).

#### Back-compat: `hiddenSlideTypes`

Older theme files may use:

```json
{ "hiddenSlideTypes": ["stock-team-overview-slide"] }
```

This is still supported and is treated as:

- `slideTypes.exclude += hiddenSlideTypes`

### Creating a theme (checklist)

1. **Add the theme JSON**
   - Create `themes/<id>.json`
   - Ensure `id` matches the filename
2. **Add required fields**
   - `label`, `assets.logo`, `assets.logoAlt`, `cssVars`
3. **(Optional) Configure slide type availability**
   - Use `slideTypes.exclude` to remove universal slide types that don’t fit the theme
   - Use `slideTypes.include` to enable theme-specific slide types (when you add them)

### Creating a theme-specific slide type (future work pattern)

1. Add a new slide type module under `shared/slide-types/types/` as usual.
2. In the slide type definition, set:
   - `themeId: '<theme-id>'`
3. Register it in `shared/slide-types/registry.js` (like any other slide type).
4. In the theme JSON, add it to `slideTypes.include`.








