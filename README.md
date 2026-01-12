# Slide Deck Builder (self-hosted)

This repo contains a **self-hosted web app** for creating and presenting slide decks.

## Overview

A lightweight, self-hosted presentation system built with plain Node.js and vanilla ESM (no bundler required). Create, edit, and present slide decks directly from your browser with real-time preview, speaker notes, and audience follow-along capabilities.

**Key features:**

- **AI-powered slide generation** — Use the built-in wizard (OpenAI integration) to generate slide content
- **Live presenting** — Full-screen presenter mode with keyboard navigation and speaker notes
- **Companion views** — Presenter notes on your phone + audience follow-along with Q&A
- **Bilingual support** — Create and present in Dutch (nl) or English (en-GB)
- **Multiple export formats** — HTML (offline), JSON, and PDF via print
- **Embeddable** — Iframe-friendly embed player with JS SDK
- **Simple deployment** — File-based JSON storage, runs on any VPS with Docker
- **No external dependencies** — Plain JavaScript on both client and server

## Docs (where to find what)

- **Product docs (self-hosting)**: `docs/product/README.md`
- **Developer docs (contributors)**: `docs/developer/README.md`
- **Internal notes (planning/spec/ops scratchpad)**: `docs/internal/README.md`
- **Docs index**: `docs/README.md`

## Website (marketing + docs)

Public site lives in `website/` (Astro + Starlight). See `website/README.md`.

## Companion terminology (convention)

We use **two “companion” views** during a live session:

- **Presenter companion**: the presenter’s private notes view (speaker notes, optional remote control). URL pattern: `/notes/<sessionId>`
- **Audience companion**: the public follow-along view for the audience (slides + Q&A + interactions). URL pattern: `/follow/<presentationId>?lang=...`

In Presenter mode, the **Tools** popover is organized into **two sections** (one per companion). Each section offers:

- **Open ↗**: opens the companion in a new tab
- **Copy link**: copies the companion URL to share

Additionally, the Tools popover can show a short **`/go ABCD`** follow-code for the Audience companion.

## Run it locally

### Start

From the repo root:

- `npm install`
- `npm run start` (or `node server/server.js`)
- Open `http://localhost:4177`

### Stop / restart (most common “I see a blank page” fix)

- **If it’s running in your terminal**: press **Ctrl+C** to stop, then start again.
- **If you started it elsewhere and port 4177 is “stuck”**:

```bash
# Find the process using the port
lsof -iTCP:4177 -sTCP:LISTEN

# Kill it (replace <PID>)
kill <PID>

# Start again
node server/server.js
```

### Auth locally (optional)

You **do not** need auth env vars locally unless you want to test login.

- **No auth configured** → app runs “open” (no login)
- **Auth configured** → app requires login at `/login`

Create a local `.env` (never commit) to enable auth.

Tip: copy `env.example` to `.env` as a starting point.

```bash
AUTH_ADMIN_EMAIL=jaap@ciiic.nl
AUTH_SECRET=change-me-to-a-long-random-string
AUTH_USERS_JSON={"jaap@ciiic.nl":{"password":"CHANGE_ME","role":"admin"}}
SECURE_COOKIES=0
```

### Local dev: bypass login (easy testing)

If you **do** have auth configured locally (or in your shell environment) but you still want to use the web UI without credentials, set:

```bash
AUTH_DEV_BYPASS=1
```

Then open `/login` and click **“Doorgaan zonder inloggen (local dev)”**.

## Debugging (general)

This project intentionally keeps debugging simple: **no bundler**, so you can rely on server logs + browser devtools.

### Enable debug logs (server + client)

- **Server debug logs**: set `DEBUG_LOG=1`
- **Client debug logs (browser console)**: set `DEBUG_LOG_CLIENT=1` (or `DEBUG_LOG=1`)

Example (local):

```bash
DEBUG_LOG=1 DEBUG_LOG_CLIENT=1 npm run start
```

### Enable client debug logs without server changes

If you can’t (or don’t want to) touch server env vars, you can enable extra client logs per session:

- Add `?debugLog=1` to the URL, **or**
- In devtools console: `localStorage.DEBUG_LOG = "1"` (refresh afterwards)

When enabled, some intentionally-silent `catch {}` blocks will still stay silent for users, but will emit helpful `console.log(...)` entries for maintainers.

## Deploy on Scaleway (recommended)

This app is simplest to run on a small VPS because it uses:

- **file-based JSON** storage: `server/data/presentations/`
- **local uploads**: `server/uploads/`

On a VPS, those directories can live on disk and you get predictable behavior, easy backups, and no storage refactors.

### Day‑to‑day operations (the part you’ll actually use)

ssh root@51.158.116.31
SSH in:

```bash
ssh root@<VPS_HOST>
cd /opt/slidecreator
```

then:

```
cd /opt/slidecreator
git pull
docker compose build --no-cache
docker compose up -d
docker compose logs -f --tail=200 app
```

Update to latest code:

```bash
git pull
docker compose up -d --build
```

View logs:

```bash
docker compose logs -f --tail=200
```

Restart:

```bash
docker compose restart
```

### Persisted data + backups

Data lives on the VPS in:

- `/opt/slidecreator/server/data/`
- `/opt/slidecreator/server/uploads/`

Back up that folder (or attach a separate volume and back it up via Scaleway snapshots).

## Production configuration (`/opt/slidecreator/.env`)

This file lives on the VPS only (never commit it). After editing, run:

```bash
cd /opt/slidecreator
docker compose up -d --build
```

### AI Wizard (optional)

```bash
OPENAI_API=...
OPENAI_MODEL=gpt-4o-mini
```

### Auth (recommended)

Auth is **disabled by default**. It becomes active when:

- `AUTH_SECRET` is set **and**
- one of `AUTH_USERS_JSON` or `AUTH_USERS_B64` is set
  - If you use `AUTH_USERS_B64`, it’s fine for `AUTH_USERS_JSON` to be unset/empty (Compose may otherwise print a harmless “not set” warning).

Minimal VPS config:

```bash
AUTH_ADMIN_EMAIL=jaap@ciiic.nl
AUTH_SECRET=change-me-to-a-long-random-string
SECURE_COOKIES=1
```

#### Users list

Safest option is `AUTH_USERS_B64` (avoids `.env` quoting problems). On the VPS you can generate it like this:

```bash
node -e "console.log(Buffer.from(JSON.stringify({
  'jaap@ciiic.nl': { password: 'CHANGE_ME', role: 'admin' },
  'annemaryn@ciiic.nl': { password: 'CHANGE_ME' },
  'heleen@ciiic.nl': { password: 'CHANGE_ME' },
  'dominique@ciiic.nl': { password: 'CHANGE_ME' },
  'christel@ciiic.nl': { password: 'CHANGE_ME' },
  'ferry@ciiic.nl': { password: 'CHANGE_ME' },
  'joram.nauta@tno.nl': { password: 'CHANGE_ME' },
  'gjalt.loots@tno.nl': { password: 'CHANGE_ME' }
})).toString('base64'))"
```

Then paste the output into `/opt/slidecreator/.env` as:

```bash
AUTH_USERS_B64=PASTE_BASE64_HERE
```

Notes:

- There is **no password recovery**. If someone forgets it, update `AUTH_USERS_B64` and restart.
- Presentations created _before_ enabling auth won’t have an `ownerEmail`. Only the admin can see those.

## Optional: Deploy via GitHub Actions

If you want “push to main → deploy”, the usual pattern is:

- Build on GitHub
- SSH to the VPS and run `git pull` + `docker compose up -d --build`

This repo includes `.github/workflows/deploy-scaleway.yml`.

### Required GitHub repo secrets

- `SSH_HOST` (e.g. `51.158.116.31`)
- `SSH_USER` (e.g. `root`)
- `SSH_PRIVATE_KEY` (the private key contents for your `scaleway_server` key)

After setting secrets, pushing to `main` will deploy automatically (or use “Run workflow”).

## Helper scripts

From your laptop:

- One-time bootstrap (installs Docker, clones repo, writes `.env`, starts stack):

```bash
bash scripts/scaleway-bootstrap.sh --host <VPS_HOST> --user root --repo <YOUR_GITHUB_REPO_SSH_URL> --domain slides.ciiic.nl --email you@ciiic.nl
```

- Deploy/update (pull + rebuild):

```bash
bash scripts/scaleway-deploy.sh --host <VPS_HOST> --user root
```

## Appendix: One‑time VPS bootstrap (only if you ever create a new VPS)

If you spin up a fresh VPS later, you can still use:

- `scripts/scaleway-bootstrap.sh` (installs Docker, clones repo to `/opt/slidecreator`, writes `.env`, starts stack)

### Private GitHub repo? Add a Deploy Key to the VPS (required)

If your repo is private, `git clone`/`git pull` on the VPS will fail unless the VPS has GitHub credentials.
The cleanest approach is a **GitHub Deploy Key** (read-only).

On the VPS:

```bash
mkdir -p ~/.ssh
chmod 700 ~/.ssh
ssh-keygen -t ed25519 -f ~/.ssh/slidecreator_deploy -N ""
cat ~/.ssh/slidecreator_deploy.pub
```

In GitHub: Repo → **Settings → Deploy keys → Add deploy key**

- Paste the public key
- Enable **Allow read access**

Then on the VPS create `~/.ssh/config`:

```bash
cat >> ~/.ssh/config <<'EOF'
Host github.com
  IdentityFile ~/.ssh/slidecreator_deploy
  IdentitiesOnly yes
EOF
chmod 600 ~/.ssh/config
```

Now you can use the SSH repo URL:

- `git@github.com:CIIICnl/slidecreator.git`

I can also add a workflow file for you if you tell me:

- which branch should deploy (e.g. `main`)
- your VPS SSH user (root or a deploy user)
- the host (IP or domain)

## What you can do

- **Create/edit** presentations (saved as JSON files under `server/data/presentations/`)
- **Add/edit/reorder/delete** slides (title/content/image)
- **Present** in full screen with keyboard navigation (open “Present”)
- **Speaker notes + mobile companion**:
  - Add per-slide notes in the editor (`slide.notes`, Markdown string).
  - Generate a “Notes companion” session **before presenting** (Editor → **Notes (QR)**) and open `/notes/<sessionId>` on a phone to follow slide changes (slide identity only; no fragment/step sync).
  - Optional: enable **remote control** in the presenter, then the phone can send explicit Next/Prev/Goto commands.
  - Sessions use unguessable IDs, are persisted under `server/data/present-sessions/`, and expire after **~24 hours of inactivity**. Joining `/notes/...` requires auth (same as the rest of the app).
- **Embed (public, iframe-friendly)**:
  - Open an embed player at `GET /embed/:publishId` (optional `-:slug`)
  - Query params:
    - `controls=0|1`, `start=<index>`, `loop=0|1`, `ui=min|default`, `allowFullscreen=0|1`
    - `lang=nl|en-GB` (serve a specific language version, if available)
    - `langSwitch=0|1` (optional: show an in-iframe NL/EN toggle; only appears if the other language exists)
  - Optional JS SDK (no bundler): `GET /client/embed-sdk.js` → `window.PresentationSystemEmbed.createDeckEmbed(...)`
    - `options.lang = "nl" | "en-GB"` to pick which language to embed (useful for bilingual sites)
    - `options.langSwitch = true` to show the in-iframe toggle (usually keep this off if your site already has separate NL/EN pages)
- **Export HTML**: downloads a standalone `.html` file that works offline (images embedded)
- **Export JSON / Import JSON**: portable deck format (readable `slides[]` objects) for building future import pipelines
- **Print/PDF**: opens a print-friendly page (use browser “Print → Save as PDF”)

### Bilingual mode + exports

- The app uses a **single language mode** (`nl` / `en-GB`) for both **editing and presenting**.
- Published pages support `?lang=nl|en-GB` and show a small **NL/EN switch** when the other language exists.
- Export endpoints support `?lang=nl|en-GB` so you can export **each language separately** (keeps native in-browser PDF/PNG preview UX, especially in Safari).

## Theming (admin)

Edit `client/styles/theme.css` to override CSS custom properties (fonts, sizes, colors).

## Code structure (for maintainers)

This project intentionally uses **plain Node.js + vanilla ESM** (no bundler, no external deps).

- **Client**
  - `client/app.js`: small entrypoint (router → views)
  - `client/lib/`: small shared utilities (DOM helpers, API, routing, preview scaling)
  - `client/views/`: UI screens (`list`, `editor`, `presenter`)
  - `client/styles/`: app + slide styling (theme via CSS variables)
- **Shared**
  - `shared/slide-types.js`: single source of truth for slide type registry, defaults, validation, and HTML rendering
  - `shared/markdown.js`: shared “safe markdown subset” implementation (used by client + server)
  - `shared/slide-schemas.js`: back-compat re-export (older imports still work)
- **Server**
  - `server/server.js`: HTTP server entrypoint (dispatches to route handlers)
  - `server/routes/`: request handlers (`api`, `static`)
  - `server/storage/`: file-based persistence + uploads
  - `server/utils/`: helpers (export builders, http helpers, filename helpers)

### Quick refactor snapshot

To list the largest hand-written files and see where refactoring will pay off fastest:

```bash
npm run audit
```

## Adding a new slide type

1. **Register the type** in `shared/slide-types.js`:
   - Add an entry to `SLIDE_TYPES` with:
     - `label`
     - `fields` (controls what the editor renders and what gets validated)
     - `defaults`
     - `renderHtml(content)` (controls preview/presenter/export markup)
2. **Style it** in `client/styles/slides.css` (use a predictable class like `.slide-mytype`).
3. **(Optional) Add theme variables** in `client/styles/theme.css` if the slide needs tunable sizes/colors.

Because the editor fields, validation, preview/presenter rendering, and exports all pull from `shared/slide-types.js`, you typically only need those two files (registry + CSS) to add a new slide type cleanly.

---

## Brand assets + base CSS

See `docs/brand-foundation.md`.
and wah
