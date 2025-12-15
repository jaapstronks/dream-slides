# Slide Deck Builder (self-hosted)

This repo contains a **self-hosted web app** for creating and presenting slide decks.

ip address of vps is 51.158.116.31

## Run it locally

### Start

From the repo root:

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

Create a local `.env` (never commit) to enable auth:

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

## Deploy on Scaleway (recommended)

This app is simplest to run on a small VPS because it uses:

- **file-based JSON** storage: `server/data/presentations/`
- **local uploads**: `server/uploads/`

On a VPS, those directories can live on disk and you get predictable behavior, easy backups, and no storage refactors.

### Day‑to‑day operations (the part you’ll actually use)

SSH in:

```bash
ssh root@51.158.116.31
cd /opt/slidecreator
```

then:

```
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
bash scripts/scaleway-bootstrap.sh --host 51.158.116.31 --user root --repo <YOUR_GITHUB_REPO_SSH_URL> --domain slides.ciiic.nl --email you@ciiic.nl
```

- Deploy/update (pull + rebuild):

```bash
bash scripts/scaleway-deploy.sh --host 51.158.116.31 --user root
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
  - Query params: `controls=0|1`, `start=<index>`, `loop=0|1`, `ui=min|default`, `allowFullscreen=0|1`
  - Optional JS SDK (no bundler): `GET /client/embed-sdk.js` → `window.PresentationSystemEmbed.createDeckEmbed(...)`
- **Export HTML**: downloads a standalone `.html` file that works offline (images embedded)
- **Export JSON / Import JSON**: portable deck format (readable `slides[]` objects) for building future import pipelines
- **Print/PDF**: opens a print-friendly page (use browser “Print → Save as PDF”)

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

## CIIIC Website Foundation

This foundation provides the essential design elements and assets for creating new CIIIC websites / applications with consistent branding and styling.

## 📁 Folder Structure

```
ciiic-website-foundation/
├── assets/
│   ├── fonts/           # GT America Extended font files
│   └── images/          # Logo and brand assets (add as needed)
├── css/
│   ├── ciiic-base.css   # Core CIIIC styles and components
│   └── video-player.css # Video player specific styles
├── templates/
│   ├── base.html        # Base
└── README.md
```

## 🎨 Brand Colors

The CIIIC brand uses the following color palette:

- **Primary Green**: `#4CAF50`
- **Background Dark Green**: `#2d5752`
- **Background Darker Green**: `#18221f`
- **White**: `#ffffff`
- **Various white opacity levels**: 10%, 15%, 20%, 30%, 60%, 70%

These are available as CSS custom properties in `ciiic-base.css`:

```css
--ciiic-primary-green: #4caf50;
--ciiic-bg-dark-green: #2d5752;
--ciiic-bg-darker-green: #18221f;
/* etc... */
```

## 🔤 Typography

- **Heading Font**: GT America Extended (500 weight)
- **Body Font**: Arial, sans-serif
- Font files are included in `assets/fonts/`
- captions / labels: JetBrainsMono-Medium
