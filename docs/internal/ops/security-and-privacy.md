## Security & privacy notes (operator-facing)

Roadmap note: this doc is part of the ops set; the canonical roadmap index is `docs/roadmap/roadmap.md`.

This project is designed to be **self-hosted** with **minimal dependencies** and a **data-minimizing** posture.

This doc is intentionally practical: it answers “what data exists”, “where it lives”, and “how to run it safely”.

---

### Threat model (what we assume)

- You operate the app on infrastructure you control (VPS/container).
- You terminate TLS (HTTPS) at a reverse proxy (recommended).
- Attackers may have:
  - network access to the public web endpoints
  - links to published decks
  - the ability to upload files if you allow it

Non-goals:

- The app does not aim to be safe if the host machine is compromised.

---

### Data storage (what is persisted)

The app uses **file-based JSON storage** and local uploads on disk:

- `server/data/` (JSON data)
- `server/uploads/` (uploaded media)

Backups should include both folders.

---

### Authentication

- Auth is disabled by default.
- When enabled, access is controlled by a configured users list (see `README.md` and `env.example`).

Operational recommendations:

- Always run behind HTTPS.
- Set `SECURE_COOKIES=1` in production.
- Use long, random `AUTH_SECRET`.
- Prefer `AUTH_USERS_B64` over `AUTH_USERS_JSON` in `.env` to avoid quoting mistakes.

---

### Publishing / embedding

Publishing and embed links are designed to be shareable.

Operational recommendations:

- Treat publish IDs as public links; rotate/re-publish if a link leaks.
- If you need strict access control for published decks, consider:
  - private network hosting, or
  - putting the app behind an auth gate at the reverse proxy level.

---

### Uploads

Uploads are stored on disk under `server/uploads/`.

Operational recommendations:

- Put the app behind auth before allowing uploads on the public internet.
- Consider size limits and rate limits if you run a public demo.

---

### Logs / telemetry

Default stance:

- No third-party analytics by default (data minimization).
- Server logs may include request metadata; do not log sensitive secrets.

If you add analytics, prefer privacy-preserving/self-hostable options and document it.

---

### Deletion & retention

Because data is stored on disk, deletion is operationally straightforward:

- delete a presentation JSON file from `server/data/presentations/`
- delete uploads from `server/uploads/`

If you host multi-user orgs later, add explicit “export all” and “delete all” admin actions.


