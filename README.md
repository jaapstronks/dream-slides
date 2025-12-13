# Slide Deck Builder (self-hosted)

This repo contains a **self-hosted web app** for creating and presenting slide decks.

## Run it locally

From the repo root:

- `npm run start` (or `node server/server.js`)
- Open `http://localhost:4177`

## Deploy on Scaleway (recommended)

This app is simplest to run on a small VPS because it uses:

- **file-based JSON** storage: `server/data/presentations/`
- **local uploads**: `server/uploads/`

On a VPS, those directories can live on disk and you get predictable behavior, easy backups, and no storage refactors.

### 1) Create a Scaleway Instance

- Go to Scaleway → **Instances** → **Create Instance**
- Pick an image: **Ubuntu 22.04 LTS**
- Pick a size: a small dev/prod instance is fine to start (1–2 vCPU, 2GB RAM)
- Enable / add your **SSH key**
- Create the instance and note its **public IPv4**

### 2) Point a domain to the VPS (recommended)

- Create a DNS **A record**: `slides.yourdomain.com` → your VPS IPv4

### 3) SSH into the VPS and install Docker

On your machine:

```bash
ssh root@<YOUR_VPS_IP>
```

On the VPS:

```bash
apt-get update -y
apt-get install -y ca-certificates curl gnupg
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | gpg --dearmor -o /etc/apt/keyrings/docker.gpg
chmod a+r /etc/apt/keyrings/docker.gpg
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo $VERSION_CODENAME) stable" > /etc/apt/sources.list.d/docker.list
apt-get update -y
apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
```

### 4) Deploy the app with Docker Compose

On the VPS:

```bash
mkdir -p /opt/slidecreator
cd /opt/slidecreator
git clone <YOUR_GITHUB_REPO_SSH_URL> .
```

Create `/opt/slidecreator/.env` (this stays on the server; **do not commit**):

```bash
cat > .env <<'EOF'
DOMAIN=slides.yourdomain.com
LETSENCRYPT_EMAIL=you@yourdomain.com

# Optional (AI Wizard):
OPENAI_API=...
OPENAI_MODEL=gpt-4o-mini
EOF
```

Start:

```bash
docker compose up -d --build
docker compose logs -f --tail=200
```

If DNS is set correctly and ports 80/443 are open, Caddy will automatically get TLS certs and you can open:

- `https://slides.yourdomain.com`

### 5) Persisted data + backups

Data lives on the VPS in:

- `/opt/slidecreator/server/data/`
- `/opt/slidecreator/server/uploads/`

Back up that folder (or attach a separate volume and back it up via Scaleway snapshots).

### 6) Updating

```bash
cd /opt/slidecreator
git pull
docker compose up -d --build
```

## Optional: Deploy via GitHub Actions

If you want “push to main → deploy”, the usual pattern is:

- Build on GitHub
- SSH to the VPS and run `git pull` + `docker compose up -d --build`

This repo includes `.github/workflows/deploy-scaleway.yml`.

### Required GitHub repo secrets

- `SSH_HOST` (e.g. `51.158.116.31`)
- `SSH_USER` (e.g. `root`)
- `SSH_PRIVATE_KEY` (the private key contents for your `scaleway_server` key)

After setting secrets, pushing to `main` will deploy automatically.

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

## AI Wizard (optional)

To enable the **AI Presentation Wizard**, add the OpenAI key to `.env` (never commit this file):

```bash
OPENAI_API=...
OPENAI_MODEL=gpt-4o-mini
```

Then restart the stack and use the **AI Wizard** button on the presentations list:

```bash
cd /opt/slidecreator
docker compose up -d --build
```

## What you can do

- **Create/edit** presentations (saved as JSON files under `server/data/presentations/`)
- **Add/edit/reorder/delete** slides (title/content/image)
- **Present** in full screen with keyboard navigation (open “Present”)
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
