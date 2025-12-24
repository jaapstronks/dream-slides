## Workspaces & collaboration plan (Phase 1 implementation)

Status: **DONE (Phase 1 shipped)** (Dec 2025)

Roadmap note: the roadmap index is `docs/roadmap/roadmap.md`.

This repo is intentionally simple (plain Node + vanilla ESM, file-based JSON persistence). The goal is to add **workspace sharing** for a small set of configured users, without real-time co-editing, while staying compatible with the product roadmap in `docs/roadmap/product-development-roadmap.md` (especially ACL sharing + collaboration polish).

---

### Goals (what we are shipping first)

- **Workspace shared presentations** as a first-class concept (a single shared source of truth).
- **List UX**: show **Workspace** presentations separately from **Private** ones.
- **Move to workspace**: allow a private presentation to be moved into the shared workspace.
- **Conflict safety**: prevent silent overwrites via **optimistic concurrency** (revision / 409 conflicts).

Non-goals (Phase 1):

- Real-time simultaneous editing (CRDT/OT).
- Per-user sharing / ACL beyond “everyone in the workspace”.
- Rich conflict merge UI (we’ll do “reload” first).
- Full version history (snapshots come later, Project G).

---

### Data model (Phase 1)

Add minimal, forward-compatible metadata to the presentation JSON:

- **`scope`**: `'private' | 'workspace'` (default `'private'`)
- **`revision`**: integer, increments on each successful write (used for optimistic concurrency)
- **`createdBy`**: email of creator (immutable)
- **`updatedBy`**: email of last editor (server-set on write)

Notes:

- Keep existing fields (`ownerEmail`, `created`, `modified`, `theme`) for back-compat.
- No schema hardening needed: `validatePresentation()` ignores unknown fields today.

---

### Authorization rules (Phase 1)

Given the current single-instance auth model (configured user list):

- **Admin**: can read/write any presentation.
- **Private** (`scope=private`): only `ownerEmail === user.email` can read/write.
- **Workspace** (`scope=workspace`): any authenticated workspace user can read/write.

Scope changes:

- **Move private → workspace**: allowed by the presentation creator/owner (or admin).
- (Optional in Phase 1) **Move workspace → private**: admin-only (or not exposed in UI).

We’ll implement these checks **server-side** and reuse them across routes (presentations, publish, export, moderation that mutates a deck).

---

### Concurrency (Phase 1)

Implement **optimistic concurrency**:

- Each presentation has a `revision`.
- On update, client sends `If-Match: <revision>`.
- Server compares to current `revision`:
  - match → accept, write, increment revision
  - mismatch → **409 Conflict** (include latest revision + modified + updatedBy)

Client behavior (first iteration):

- On 409: show toast “updated elsewhere”, require reload.

---

### API changes (Phase 1)

- **List**: `GET /api/presentations`
  - non-admin receives: (workspace) + (their private)
  - include `scope`, `revision`, `updatedBy`, `createdBy` in list items
- **Update**: `PUT /api/presentations/:id`
  - requires `If-Match` for non-admin updates (admin may bypass)
- **Move to workspace**: `PATCH /api/presentations/:id/scope`
  - `{ scope: "workspace" }`

---

### UI changes (Phase 1)

- List screen:
  - Tabs: “Alles / Workspace / Privé” with counts
  - Workspace shown as a single-row strip in “Alles”
  - Cards show: thumbnail, title, author, last edit, “Open” + “Verwijder”
- Editor:
  - “Delen met workspace…” lives in the topbar “Meer opties” menu

---

### Phasing (ties to roadmap)

- **Phase 1 (now)**: scope + list separation + move-to-workspace + optimistic concurrency
- **Phase 2 (next)**: soft locks / edit presence (TTL) to reduce collisions for small teams
- **Phase 3 (next, roadmap Project G)**: bounded snapshots + restore/download (lightweight version history)
- **Phase 4 (roadmap Project D)**: proper ACL (owner/editors/viewers) + share UI

---

### Next steps (implementing now)

#### A) Lightweight version history (snapshots) + restore (Project G foundation)

- **Storage**: keep bounded snapshots per presentation (e.g. last 50) in a separate data dir (no bloat in the main presentation JSON).
- **Auto snapshots**: snapshot on successful updates, but throttle (avoid writing a snapshot on every autosave tick).
- **Manual snapshot**: explicit “Save point” from the editor.
- **Restore**: always create a “pre-restore” snapshot, then restore via the normal update pipeline, guarded by `If-Match`.

API:

- `GET /api/presentations/:id/versions`
- `POST /api/presentations/:id/versions` (manual snapshot)
- `POST /api/presentations/:id/versions/:versionId/restore`

UI:

- Editor topbar menu: “Versies…” modal → list snapshots → “Herstel”

#### B) Presence / soft locking (advisory, TTL-based)

- **Goal**: reduce collisions by showing “Edited by X” when someone else has the editor open.
- **Advisory only**: do not hard-block edits; optimistic concurrency remains the backstop.
- **TTL lock**: acquire + refresh periodically; server expires stale locks; editor releases on detach/beforeunload.

API:

- `GET /api/presentations/:id/lock`
- `POST /api/presentations/:id/lock/acquire`
- `POST /api/presentations/:id/lock/refresh`
- `POST /api/presentations/:id/lock/release`

---

### Progress log

- **2025-12-22**
  - [x] Drafted plan doc (this file)
  - [x] Implemented server model changes (`scope`, `revision`, `createdBy`, `updatedBy`) with back-compat defaults
  - [x] Enforced authz across routes (presentations, publish, export, question-promotion)
  - [x] Implemented optimistic concurrency support (storage-level 409 conflicts via `expectedRevision`; API uses `If-Match` for non-admin users)
  - [x] List UI: split into “Workspace presentaties” and “Mijn privé presentaties”
  - [x] Added “Delen met workspace” action (PATCH `/api/presentations/:id/scope`)
  - [x] Smoke-tested:
    - `/api/presentations` returns `scope`, `revision`, `createdBy`, `updatedBy`
    - storage-layer conflict behavior: mismatch → 409, match → revision increments
  - [x] Follow-up: add a small UI affordance on 409 (“Reload” button / auto-reload prompt) in the editor
  - [x] UX tweak: moved “Delen met workspace” from list cards into the editor topbar (Meer opties menu)
  - [x] Next: implement snapshot version history + restore UI
  - [x] Next: implement advisory presence/soft-lock (TTL)
  - [x] Added: bounded snapshot storage + restore endpoints + editor “Versies…” modal + advisory presence pill (TTL locks)

---

## What’s next (Phase 2+)

Phase 1 made collaboration workable for small teams without CRDT. Next steps should focus on **sharing granularity** and **polish**, not “more clever syncing”:

- **Per-deck sharing / ACL** (owner/editor/viewer) + share UI (ties to roadmap “Project A”)
- **Conflict UX**:
  - on 409, show a clear “Reload / Compare / Copy my changes” flow (even “copy to clipboard” is helpful)
- **Presence UX polish**:
  - surface “Edited by X” in more places (slide list, topbar), but keep it advisory
- **Version history polish**:
  - better snapshot labeling, “restore preview”, and “download version JSON” affordances
