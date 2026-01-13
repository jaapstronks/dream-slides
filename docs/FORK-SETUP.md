# Fork Setup Guide

This guide explains how to set up your own fork of DreamSlides with custom themes, slide types, and branding.

## For OSS Maintainers: Initial Repository Setup

After cloning the OSS repository for the first time, run these commands to ensure the custom directories are properly gitignored:

```bash
# Remove any tracked custom content (keeps files locally but stops tracking)
git rm -r --cached custom-themes custom-slide-types custom-assets 2>/dev/null || true

# Commit the clean state
git commit -m "Ensure custom directories are gitignored" --allow-empty

# Push to origin
git push origin main
```

This ensures the OSS repo only contains `.gitkeep` placeholder files in the custom directories.

---

## For Fork Users: Setting Up Your Fork

### Step 1: Fork the Repository

1. Go to https://github.com/jaapstronks/dream-slides
2. Click "Fork" to create your own copy
3. Clone your fork locally:
   ```bash
   git clone https://github.com/YOUR-ORG/YOUR-FORK.git
   cd YOUR-FORK
   ```

### Step 2: Enable Custom Content Tracking

Edit `.gitignore` and remove or comment out these lines:

```gitignore
# Custom themes (organization branding, colors, fonts)
# custom-themes/             # <-- comment out or remove
# !custom-themes/.gitkeep

# Custom slide types (organization-specific slide layouts)
# custom-slide-types/        # <-- comment out or remove
# !custom-slide-types/.gitkeep

# Custom assets (logos, fonts, images)
# custom-assets/             # <-- comment out or remove
# !custom-assets/.gitkeep
```

### Step 3: Add Your Custom Content

1. **Add your theme** in `custom-themes/your-org.json`:
   ```json
   {
     "id": "your-org",
     "label": "Your Organization",
     "assets": {
       "logo": "/custom-assets/images/your-logo.svg",
       "logoAlt": "Your Organization"
     },
     "cssVars": {
       "--t-color-accent": "#your-brand-color"
     }
   }
   ```

2. **Add your assets** in `custom-assets/`:
   ```
   custom-assets/
   ├── images/
   │   └── your-logo.svg
   └── fonts/
       └── YourFont.woff2
   ```

3. **Optionally add custom slide types** in `custom-slide-types/`

### Step 4: Set Your Default Theme

Create or edit `.env`:
```bash
DEFAULT_THEME=your-org
```

### Step 5: Commit Your Customizations

```bash
git add custom-themes/ custom-slide-types/ custom-assets/ .gitignore
git commit -m "Add organization branding and themes"
git push origin main
```

### Step 6: Set Up Upstream Tracking

To receive updates from the main DreamSlides project:

```bash
# Add upstream remote
git remote add upstream https://github.com/jaapstronks/dream-slides.git

# Fetch upstream changes
git fetch upstream

# Merge upstream updates (when you want to update)
git merge upstream/main
```

Because your customizations live in `custom-*` directories that the upstream doesn't modify, merges should be conflict-free.

---

## Updating Your Fork

When DreamSlides releases updates:

```bash
# Fetch the latest from upstream
git fetch upstream

# Merge into your branch
git merge upstream/main

# If there are conflicts (rare), resolve them
# Then push to your fork
git push origin main
```

## Deployment

Your fork deploys exactly like the OSS version:

```bash
docker compose up -d --build
```

Make sure your `.env` file on the server has:
- `DEFAULT_THEME=your-org` (your theme ID)
- Any API keys (OpenAI, ImageKit, etc.)
