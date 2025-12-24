# UI copy audit (what should be translated)

This document tracks **application UI strings** that should be translated via the UI i18n system (`client/lib/ui-i18n.js` + `client/i18n/*.json`).

## 1) Slide type names + editor field labels (highest impact)

These live in the canonical slide type definitions:

- `shared/slide-types/types/*.js`
  - `def.label` (slide type name shown in picker + editor header)
  - `def.fields[].label` (field labels shown in the editor)
  - `def.fields[].options[].label/title/ariaLabel` (enum option UI text)
  - `items` fields: `def.fields[].itemFields[].label` (nested editor field labels)

We generate an audit dump of all of these strings here:

- `docs/i18n/slide-type-copy-dump.json`

That file is the most complete “what still needs translation” list for the editor UI because it includes both top-level fields and nested `itemFields`.

## 2) Editor chrome + actions

These live in `client/views/editor/**` and include:

- Buttons/actions (“Translate”, “Duplicate”, “Delete”, confirmations)
- Section headers and tooltips
- Markdown help text
- Picker group titles (“Core”, “Media”, “Interaction”, etc.)

Some of these are still hard-coded and should be moved to `t(...)`.

## 3) Other screens (list/presenter/follow/moderate/notes)

These live under `client/views/**`.

- Many have been migrated already (login/list/settings),
  but there is still copy across the remaining views that should be translated.



