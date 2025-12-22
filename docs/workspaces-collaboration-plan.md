## Workspaces & collaboration plan (Phase 1 implementation)

Status: **in progress** (Dec 2025)

This repo is intentionally simple (plain Node + vanilla ESM, file-based JSON persistence). The goal is to add **workspace sharing** for a small set of configured users, without real-time co-editing, while staying compatible with the OSS roadmap in `docs/product-development-roadmap.md` (Projects **D** and **G**).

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
  - “Workspace presentaties”
  - “Mijn privé presentaties”
  - On private cards: action “Delen met workspace…”
  - On workspace cards: show a small “Workspace” label (readability)

---

### Phasing (ties to roadmap)

- **Phase 1 (now)**: scope + list separation + move-to-workspace + optimistic concurrency
- **Phase 2 (later)**: soft locks / edit presence (TTL) to reduce collisions for small teams
- **Phase 3 (roadmap Project G)**: bounded snapshots + restore/download
- **Phase 4 (roadmap Project D)**: proper ACL (owner/editors/viewers) + share UI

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
  - [ ] Follow-up: add a small UI affordance on 409 (“Reload” button / auto-reload prompt) in the editor
  - [x] UX tweak: moved “Delen met workspace” from list cards into the editor topbar (Meer opties menu)


