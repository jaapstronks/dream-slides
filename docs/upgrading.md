## Upgrading (operator notes)

This project aims to keep upgrades boring: small changes, clear boundaries, and easy rollback.

Because storage is file-based, the most important rule is:

**Back up `server/data/` and `server/uploads/` before upgrading.**

---

### Before you upgrade (checklist)

- [ ] Back up:
  - `server/data/`
  - `server/uploads/`
- [ ] Read `README.md` for any new required env vars.
- [ ] If you use Docker: pull latest and rebuild:
  - `git pull`
  - `docker compose up -d --build`

---

### After you upgrade (checklist)

- [ ] Open the app and load the presentations list.
- [ ] Open one existing presentation:
  - verify slides render
  - verify exporting (HTML/PDF) still works (if you rely on it)
- [ ] If auth is enabled, verify login/session cookies.

---

### Rollback

If something breaks:

- Roll back to the previous commit/tag.
- Restore your `server/data/` + `server/uploads/` backup if needed.

---

### Upgrade notes (keep this short over time)

Add notes here when we introduce changes that operators need to know about, e.g.:

- new env vars
- storage structure changes
- changes that affect published URLs

#### 2025-12 — Workspace collaboration foundations

- Added new persisted storage dir: `server/data/presentation-versions/` (bounded snapshot history for restore).
- Added in-memory advisory edit presence/locks (no persistent storage; expires automatically).
