# DreamSlides

A self-hosted, open-source presentation system built with plain Node.js and vanilla ESM (no bundler required). Create, edit, and present slide decks directly from your browser with real-time preview, speaker notes, and audience follow-along capabilities.

## Features

- **AI-powered slide generation** - Use the built-in wizard (OpenAI, Claude, or Mistral) to generate slide content
- **Live presenting** - Full-screen presenter mode with keyboard navigation and speaker notes
- **Companion views** - Presenter notes on your phone + audience follow-along with Q&A
- **Bilingual support** - Create and present in Dutch (nl) or English (en-GB)
- **Multiple export formats** - HTML (offline), JSON, and PDF via print
- **Embeddable** - Iframe-friendly embed player with JS SDK
- **Simple deployment** - File-based JSON storage, runs on any VPS with Docker
- **No external dependencies** - Plain JavaScript on both client and server
- **Fully customizable** - Add your own themes, slide types, and branding

## Quick Start

```bash
# Clone the repository
git clone https://github.com/jaapstronks/dream-slides.git
cd dream-slides

# Install dependencies
npm install

# Start the server
npm run start

# Open http://localhost:4177
```

## Customization

DreamSlides is designed to be easily customized for your organization. All customizations live in dedicated directories that won't conflict with upstream updates.

### Custom Themes

Create organization-specific themes in `custom-themes/`:

```json
{
  "id": "my-org",
  "label": "My Organization",
  "assets": {
    "logo": "/custom-assets/images/my-logo.svg",
    "logoAlt": "My Organization"
  },
  "cssVars": {
    "--t-color-accent": "#007bff",
    "--t-font-heading": "'Inter', sans-serif"
  }
}
```

See `themes/dreamslides.json` for a complete example.

### Custom Slide Types

Add organization-specific slide types in `custom-slide-types/`:

```javascript
// custom-slide-types/my-slide-type.js
import { esc } from '../shared/slide-types/helpers.js';

export default {
  label: 'My Custom Slide',
  fields: [
    { key: 'title', label: 'Title', type: 'string', required: true }
  ],
  defaults: { title: 'New slide' },
  renderHtml: (content) => `
    <div class="slide slide-custom">
      <h1>${esc(content?.title)}</h1>
    </div>
  `
};
```

### Custom Assets

Add logos, fonts, and images in `custom-assets/`:

```
custom-assets/
├── images/
│   └── my-logo.svg
└── fonts/
    └── MyFont.woff2
```

Reference them in your theme: `"/custom-assets/images/my-logo.svg"`

### For Forks

If you're creating a fork with your customizations:

1. Remove the custom directories from `.gitignore`
2. Commit your themes, slide types, and assets
3. Set up upstream tracking to receive updates:

```bash
git remote add upstream https://github.com/jaapstronks/dream-slides.git
git fetch upstream
git merge upstream/main
```

## Configuration

### Environment Variables

Copy `env.example` to `.env` and configure:

```bash
# Default theme (optional, defaults to 'dreamslides')
DEFAULT_THEME=dreamslides

# AI Wizard (choose one or more)
OPENAI_API=sk-...
CLAUDE_API=sk-ant-...
MISTRAL_API=...

# Authentication (optional)
AUTH_SECRET=change-me-to-a-long-random-string
AUTH_USERS_JSON={"user@example.com":{"password":"secret","role":"admin"}}
```

### Authentication

Auth is **disabled by default**. Enable it by setting both:
- `AUTH_SECRET` - A random secret for session signing
- `AUTH_USERS_JSON` or `AUTH_USERS_B64` - User credentials

## Deployment

### Docker (Recommended)

```bash
docker compose up -d --build
```

The app runs on port 4177 by default. Use the included Caddy configuration for HTTPS.

### Manual

```bash
npm install --omit=dev
node server/server.js
```

### Data Storage

- Presentations: `server/data/presentations/`
- Uploads: `server/uploads/`

Back up these directories regularly.

## Documentation

- **Product docs**: `docs/product/README.md`
- **Developer docs**: `docs/developer/README.md`
- **Theme reference**: `docs/developer/themes.md`

## Project Structure

```
dream-slides/
├── client/              # Frontend (browser)
├── server/              # Backend (Node.js)
├── shared/              # Shared code (slide types, markdown)
├── themes/              # Built-in themes
├── assets/              # Built-in assets
├── custom-themes/       # Your themes (gitignored)
├── custom-slide-types/  # Your slide types (gitignored)
├── custom-assets/       # Your assets (gitignored)
└── docs/                # Documentation
```

## Adding a New Slide Type

1. Create a file in `custom-slide-types/` (for your fork) or `shared/slide-types/types/` (for core)
2. Export a slide type definition with `label`, `fields`, `defaults`, and `renderHtml`
3. Style it in `client/styles/slides.css`
4. Optionally add theme variables in `client/styles/theme.css`

## Contributing

Contributions are welcome! Please see `CONTRIBUTING.md` for guidelines.

## License

MIT License - see `LICENSE` for details.
