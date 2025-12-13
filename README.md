# Slide Deck Builder (self-hosted)

This repo contains a **self-hosted web app** for creating and presenting slide decks.

## Run it locally

From the repo root:

- `npm run start` (or `node server/server.js`)
- Open `http://localhost:4177`

## AI Wizard (optional)

To enable the **AI Presentation Wizard**, add the OpenAI key to `.env` (never commit this file):

```bash
OPENAI_API=...
OPENAI_MODEL=gpt-4o-mini
```

Then restart the server and use the **AI Wizard** button on the presentations list.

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
