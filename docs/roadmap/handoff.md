## ImageKit integration handoff (for `presentation-system`)

This document summarizes the **working ImageKit integration** built in `mailbot2`, so another agent can replicate the same integration in `/Users/jstronks/Github NW/presentation-system` using the **same ImageKit account** and the **same `.env` variables**.

### Goals

- Provide a **media picker** that can:
  - search/browse ImageKit assets
  - upload new images to ImageKit
  - pick an asset and insert a transformed URL into the editor
- Support an **ALT seed** workflow:
  - import existing ALT seed from ImageKit custom metadata
  - generate ALT using an existing LLM endpoint if missing
  - optionally write the ALT seed back to ImageKit to enrich the library
- Tag selected assets with `newsletter:<id>` / `deck:<id>` (configurable prefix) so assets stay discoverable by usage.

---

## Environment variables (same names as mailbot2)

Required:

- `IMAGEKIT_PRIVATE_KEY` (server-only, secret)
- `IMAGEKIT_PUBLIC_KEY` (safe to return to client in upload-auth response)
- `IMAGEKIT_URL_ENDPOINT` (e.g. `https://ik.imagekit.io/<id>`)
- `IMAGEKIT_UPLOAD_FOLDER` (default `/mailbot` in mailbot2; you can set `/presentation-system` if you prefer)

Recommended:

- `IMAGEKIT_TAG_PREFIX` (mailbot2 default: `newsletter:`). For slide decks you likely want `deck:` or `slides:`.
- `IMAGEKIT_METADATA_FIELD_ALT_SEED`
  - IMPORTANT: this must be the customMetadata **field name/key**, not the `ALT-...` field ID.
- Optional future fields:
  - `IMAGEKIT_METADATA_FIELD_EVENT`
  - `IMAGEKIT_METADATA_FIELD_PHOTOGRAPHER`

---

## ImageKit named transformations (retina)

Named transformations are used in URLs as `?tr=n-<name>`.

Mailbot2 uses these for email-safe retina widths:

- `mb_item_276_2x` → `tr:w-552,c-at_max,f-auto,q-80`
- `mb_section_568_2x` → `tr:w-1136,c-at_max,f-auto,q-80`
- `mb_logo_300_2x` → `tr:w-600,c-at_max,f-auto,q-90`

For slide decks, pick widths based on your rendering layout. Example:

- `deck_slide_full_2x` → `tr:w-2560,c-at_max,f-auto,q-80`
- `deck_thumb_2x` → `tr:w-640,h-360,c-at_max,f-auto,q-70`

Note: in mailbot2, **picker thumbnails do NOT rely on named transforms** (to avoid 400s if the named transform wasn’t created yet). It uses raw `tr=` params instead.

---

## Server endpoints to implement (mirror mailbot2)

Mailbot2 implemented these routes under `server/routes/api/media.js` and helpers in `server/media/imagekit.js`.

### 1) Status

`GET /api/media/imagekit/status`

Returns (no secrets):

- `configured`, `issues`, `warnings`
- `uploadFolder`
- `tagPrefix`
- `metadataFields.altSeed` (and other metadata field keys)
- `recommendedNamedTransformations` (for UI dropdown)

### 2) List/search files

`GET /api/media/imagekit/files?q=<term>&limit=<n>&skip=<n>`

or advanced:

`GET /api/media/imagekit/files?searchQuery=<lucene>`

Implementation notes:

- Wrap ImageKit Admin API: `GET https://api.imagekit.io/v1/files`
- Use Basic auth: `Authorization: Basic base64(privateKey + ":")`
- If `searchQuery` is a plain word (e.g. `headset`), convert it into a valid query:
  - `(name HAS "headset" OR tags IN ["headset"])`

### 3) Client upload auth

`GET /api/media/imagekit/upload-auth`

Returns:

- `publicKey`
- `token` (random)
- `expire` (unix seconds, < 1 hour)
- `signature` = `HMAC-SHA1(token + expire, privateKey)` lowercase hex
- `uploadFolder`

### 4) Update file details

`PATCH /api/media/imagekit/files/:fileId/details`

Wraps:

`PATCH https://api.imagekit.io/v1/files/{fileId}/details`

Payload supports:

- `tags` (array or null)
- `customMetadata` (object)
- `description` (string)

Used for:

- writing ALT seed into `customMetadata[ALT_SEED_KEY]`
- tagging assets with `tagPrefix + <docId>`

### 5) Ingest remote URL (optional, but useful)

`POST /api/media/imagekit/ingest`

Wraps ImageKit Upload API with `file=<remote_url>` (server-side Basic auth):

`POST https://upload.imagekit.io/api/v1/files/upload`

Used in mailbot2 to ingest expiring Notion file URLs into ImageKit. For slide decks, this can be used to ingest pasted URLs.

---

## Client-side picker UI (mirror mailbot2)

Mailbot2’s picker is a Shoelace dialog with:

- search input + advanced searchQuery
- grid of results (thumbnail)
- right-side details panel:
  - named transform selector
  - ALT seed textarea
  - “Generate ALT” (calls existing `/api/ai/alt-text` equivalent)
  - “Save ALT” (required if empty or modified; optional write-back to ImageKit)
  - “Use this image” (disabled until ALT confirmed)

Implementation was split into:

- `client/views/imagekit/dialog.js` (orchestrator)
- `client/views/imagekit/dialog-search.js`
- `client/views/imagekit/dialog-upload.js`
- `client/views/imagekit/dialog-utils.js`

To replicate:

- Create a similar module exporting `openImageKitMediaDialog({ els, mode, docId, onSelect })`
- Wire it into your editor so image fields have a **“Choose from ImageKit…”** button.
- Store `{ url, alt, fileId }` in your document model.

---

## Tagging strategy

Mailbot2 tags assets as:

- `newsletter:<newsletterId>` (prefix configurable via `IMAGEKIT_TAG_PREFIX`)

For slide decks:

- set `IMAGEKIT_TAG_PREFIX=deck:` and tag as `deck:<deckId>`

This is done best-effort via the PATCH details endpoint.

---

## Common pitfalls

- If you store `IMAGEKIT_METADATA_FIELD_ALT_SEED=ALT-...` (field id), ImageKit customMetadata updates may fail.
  - Use the **field name/key**.
- Don’t make picker thumbnails depend on named transforms; use raw `tr=w-...` for the UI so missing named transforms don’t cause 400s.
