# Starter Kit: Internal Tool Applications

This document defines the standards, patterns, and technology choices for building internal tool applications (editors, dashboards, content management systems). These applications prioritize robustness, accessibility, and maintainability over visual polish.

**Philosophy:** "Boring" UI that just works. The application chrome should be invisible - users focus on the content they're creating, not the tool itself.

---

## Table of Contents

1. [Core Principles](#core-principles)
2. [Technology Stack](#technology-stack)
3. [Project Structure](#project-structure)
4. [TypeScript Patterns](#typescript-patterns)
5. [UI Components (Shoelace)](#ui-components-shoelace)
6. [CSS Organization](#css-organization)
7. [Server Patterns](#server-patterns)
8. [Testing](#testing)
9. [Code Quality](#code-quality)
10. [Accessibility Standards](#accessibility-standards)
11. [Configuration & Feature Flags](#configuration--feature-flags)
12. [Documentation Structure](#documentation-structure)

---

## Core Principles

### 1. Minimal Dependencies
Every dependency is a liability. Prefer:
- Native browser APIs over polyfills
- Standard library over utility packages
- Single-purpose packages over frameworks

Before adding a dependency, ask: "Can I write this in <100 lines?"

### 2. No Build Step for Client (Where Possible)
Modern browsers support ESM natively. Prefer:
- Direct ESM imports in browser
- TypeScript only where it adds value (server, complex logic)
- Build step only for: TypeScript compilation, Shoelace bundling

### 3. Transparent Architecture
Code should be readable by someone unfamiliar with the codebase:
- No magic (decorators, DI frameworks, meta-programming)
- Explicit over implicit
- Flat over nested

### 4. File-Based Everything
Avoid external services where possible:
- JSON files for data storage
- Environment variables for configuration
- File system for uploads

### 5. Progressive Enhancement
Core functionality should work without JavaScript where feasible. For SPAs, ensure:
- Meaningful loading states
- Graceful degradation on errors
- Server-side rendering for SEO-critical pages (if applicable)

---

## Technology Stack

| Layer | Choice | Rationale |
|-------|--------|-----------|
| **Language** | TypeScript | Type safety, IDE support, documentation |
| **UI Components** | Shoelace | Accessible web components, framework-agnostic |
| **Styling** | CSS Variables + Layers | Themeable, no runtime, cascade control |
| **Server** | Node.js + native http | Minimal, fast, no framework overhead |
| **Testing** | Vitest + Playwright | Fast unit tests, real browser E2E |
| **Linting** | ESLint + Prettier | Industry standard, consistent formatting |
| **Storage** | File-based JSON | Simple, portable, no database setup |

### Version Requirements
- Node.js: 20+ (LTS)
- TypeScript: 5.0+
- Shoelace: 2.x

---

## Project Structure

```
project/
├── client/                    # Browser code
│   ├── index.html            # Single entry point
│   ├── app.ts                # Main application bootstrap
│   ├── components/           # Application-specific components
│   │   └── [component]/
│   │       ├── [component].ts
│   │       └── [component].css
│   ├── lib/                  # Utilities and helpers
│   │   ├── api.ts           # API client
│   │   ├── dom.ts           # DOM utilities
│   │   ├── router.ts        # Client-side routing
│   │   └── state.ts         # Simple state management
│   ├── views/               # Route handlers / page controllers
│   │   └── [view]/
│   │       ├── [view].ts
│   │       └── [view].css
│   ├── styles/              # Global styles
│   │   ├── tokens.css       # Design tokens
│   │   ├── base.css         # Reset and base styles
│   │   ├── shoelace.css     # Shoelace theme overrides
│   │   └── utilities.css    # Utility classes
│   └── i18n/                # Translations (if needed)
│
├── server/                   # Server code
│   ├── server.ts            # Entry point
│   ├── config/              # Configuration loaders
│   │   ├── env.ts          # Environment variables
│   │   ├── paths.ts        # Directory paths
│   │   └── features.ts     # Feature flags
│   ├── routes/              # HTTP handlers
│   │   ├── api/            # API endpoints
│   │   │   ├── index.ts   # Router / handler chain
│   │   │   └── [resource].ts
│   │   └── static.ts       # Static file serving
│   ├── utils/              # Server utilities
│   │   ├── http.ts         # Request/response helpers
│   │   └── errors.ts       # Error handling
│   └── storage/            # Data access layer
│       └── [entity].ts
│
├── shared/                  # Code used by both client and server
│   ├── types/              # Shared TypeScript types
│   └── utils/              # Shared utilities
│
├── data/                    # Runtime data (gitignored)
│   └── [entity]/           # JSON storage
│
├── docs/                    # Documentation
│   ├── README.md           # Overview
│   ├── ARCHITECTURE.md     # System design
│   ├── API.md              # API reference
│   └── CONTRIBUTING.md     # Development guide
│
├── tests/                   # Test files
│   ├── unit/               # Vitest unit tests
│   └── e2e/                # Playwright E2E tests
│
├── scripts/                 # Build and utility scripts
│
├── .env.example            # Environment template
├── .eslintrc.json          # ESLint configuration
├── .prettierrc             # Prettier configuration
├── tsconfig.json           # TypeScript configuration
├── vitest.config.ts        # Vitest configuration
├── playwright.config.ts    # Playwright configuration
└── package.json
```

---

## TypeScript Patterns

### Configuration (tsconfig.json)

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitReturns": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "outDir": "./dist",
    "rootDir": ".",
    "declaration": true
  },
  "include": ["server/**/*", "shared/**/*"],
  "exclude": ["node_modules", "dist"]
}
```

### Type Patterns

**1. Prefer interfaces for objects, types for unions/primitives:**
```typescript
// Good
interface User {
  id: string;
  email: string;
  role: UserRole;
}

type UserRole = 'admin' | 'editor' | 'viewer';

// Avoid
type User = { id: string; ... }  // Use interface instead
```

**2. Use branded types for IDs:**
```typescript
type PresentationId = string & { readonly brand: unique symbol };
type UserId = string & { readonly brand: unique symbol };

function createPresentationId(id: string): PresentationId {
  return id as PresentationId;
}
```

**3. Discriminated unions for state:**
```typescript
type AsyncState<T> =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'success'; data: T }
  | { status: 'error'; error: Error };
```

**4. Zod for runtime validation at boundaries:**
```typescript
import { z } from 'zod';

const CreatePresentationSchema = z.object({
  title: z.string().min(1).max(200),
  theme: z.string().optional(),
});

type CreatePresentationInput = z.infer<typeof CreatePresentationSchema>;

// In handler
const input = CreatePresentationSchema.parse(await json(req));
```

---

## UI Components (Shoelace)

### Setup

```html
<!-- index.html -->
<link rel="stylesheet" href="/vendor/shoelace/themes/light.css" />
<script type="module" src="/vendor/shoelace/shoelace-autoloader.js"></script>
```

### Theme Integration

Override Shoelace tokens to match your design system:

```css
/* styles/shoelace.css */
:root {
  /* Map your tokens to Shoelace tokens */
  --sl-color-primary-50: var(--app-color-primary-50);
  --sl-color-primary-600: var(--app-color-primary);

  --sl-font-sans: var(--app-font-sans);
  --sl-font-mono: var(--app-font-mono);

  --sl-spacing-small: var(--app-space-2);
  --sl-spacing-medium: var(--app-space-3);

  /* Boring, functional focus ring */
  --sl-focus-ring-width: 3px;
  --sl-focus-ring-color: var(--app-focus-color);
}
```

### Component Usage Patterns

**1. Prefer Shoelace components for standard UI elements:**
```html
<!-- Instead of custom buttons -->
<sl-button variant="primary">Save</sl-button>
<sl-button variant="default">Cancel</sl-button>

<!-- Instead of custom inputs -->
<sl-input label="Title" required></sl-input>

<!-- Instead of custom modals -->
<sl-dialog label="Confirm Delete">
  <p>Are you sure?</p>
  <sl-button slot="footer" variant="danger">Delete</sl-button>
</sl-dialog>
```

**2. Wrap Shoelace when you need custom behavior:**
```typescript
// components/confirm-dialog/confirm-dialog.ts
export class ConfirmDialog {
  private dialog: SlDialog;

  constructor(private options: ConfirmOptions) {
    this.dialog = document.createElement('sl-dialog');
    this.dialog.label = options.title;
    // ... setup
  }

  async show(): Promise<boolean> {
    // Return promise resolved on confirm/cancel
  }
}
```

**3. Create thin wrappers for repeated patterns:**
```typescript
// lib/ui.ts
export function showToast(message: string, variant: 'success' | 'warning' | 'danger' = 'success') {
  const alert = Object.assign(document.createElement('sl-alert'), {
    variant,
    closable: true,
    duration: 3000,
    innerHTML: message,
  });
  document.body.append(alert);
  alert.toast();
}
```

### What NOT to Use Shoelace For

- Complex data grids (use a dedicated library)
- Rich text editing (use Tiptap, ProseMirror, etc.)
- Custom visualizations (use Canvas/SVG)
- Layout (use CSS Grid/Flexbox)

---

## CSS Organization

### File Structure

```
styles/
├── 00-tokens.css          # Design tokens (CSS variables)
├── 01-reset.css           # Minimal reset
├── 02-base.css            # Base element styles
├── 03-shoelace.css        # Shoelace overrides
├── 04-layout.css          # Layout utilities
├── 05-utilities.css       # Utility classes
└── app.css                # Main import file
```

### Design Tokens

```css
/* 00-tokens.css */
:root {
  /* Spacing scale (based on 4px) */
  --app-space-1: 0.25rem;   /* 4px */
  --app-space-2: 0.5rem;    /* 8px */
  --app-space-3: 0.75rem;   /* 12px */
  --app-space-4: 1rem;      /* 16px */
  --app-space-6: 1.5rem;    /* 24px */
  --app-space-8: 2rem;      /* 32px */

  /* Typography */
  --app-font-sans: system-ui, -apple-system, sans-serif;
  --app-font-mono: ui-monospace, 'SF Mono', monospace;

  --app-text-xs: 0.75rem;
  --app-text-sm: 0.875rem;
  --app-text-base: 1rem;
  --app-text-lg: 1.125rem;

  /* Colors - semantic */
  --app-color-text: #1a1a1a;
  --app-color-text-muted: #666;
  --app-color-bg: #fff;
  --app-color-bg-subtle: #f5f5f5;
  --app-color-border: #ddd;
  --app-color-primary: #0066cc;
  --app-color-focus: rgba(0, 102, 204, 0.5);

  /* Shadows */
  --app-shadow-sm: 0 1px 2px rgba(0,0,0,0.05);
  --app-shadow-md: 0 4px 6px rgba(0,0,0,0.1);

  /* Radii */
  --app-radius-sm: 4px;
  --app-radius-md: 8px;
}

/* Dark mode */
@media (prefers-color-scheme: dark) {
  :root {
    --app-color-text: #e5e5e5;
    --app-color-text-muted: #999;
    --app-color-bg: #1a1a1a;
    --app-color-bg-subtle: #262626;
    --app-color-border: #404040;
  }
}

/* Explicit dark mode class */
.dark {
  --app-color-text: #e5e5e5;
  /* ... */
}
```

### CSS Naming Convention

Use a simplified BEM-like approach:

```css
/* Component */
.card { }

/* Component element */
.card-header { }
.card-body { }
.card-footer { }

/* Component modifier (using data attributes or .is-*) */
.card.is-selected { }
.card[data-variant="compact"] { }

/* State classes */
.is-loading { }
.is-disabled { }
.is-active { }
```

### Minimal Utilities

Only create utilities that are used frequently:

```css
/* 05-utilities.css */
.sr-only {
  position: absolute !important;
  width: 1px !important;
  height: 1px !important;
  padding: 0 !important;
  margin: -1px !important;
  overflow: hidden !important;
  clip: rect(0, 0, 0, 0) !important;
  white-space: nowrap !important;
  border: 0 !important;
}

.hidden { display: none !important; }
.flex { display: flex; }
.flex-col { flex-direction: column; }
.items-center { align-items: center; }
.justify-between { justify-content: space-between; }
.gap-2 { gap: var(--app-space-2); }
.gap-4 { gap: var(--app-space-4); }
```

---

## Server Patterns

### Handler Chain Pattern

The server uses a sequence of handler functions that each try to handle the request:

```typescript
// server/routes/api/index.ts
import type { IncomingMessage, ServerResponse } from 'node:http';

interface HandlerContext {
  req: IncomingMessage;
  res: ServerResponse;
  url: URL;
  user: User | null;
}

export async function handleApi(ctx: HandlerContext): Promise<void> {
  const { url } = ctx;

  // Public routes (no auth required)
  if (await handleAuth(ctx)) return;
  if (await handlePublicEndpoints(ctx)) return;

  // Auth check
  const user = getUserFromRequest(ctx.req);
  if (!user) {
    return unauthorized(ctx.res);
  }
  ctx.user = user;

  // Protected routes
  if (await handlePresentations(ctx)) return;
  if (await handleExport(ctx)) return;
  if (await handleMedia(ctx)) return;

  // Fallback
  return notFound(ctx.res);
}
```

### HTTP Utilities

```typescript
// server/utils/http.ts
import type { IncomingMessage, ServerResponse } from 'node:http';

export async function json<T>(req: IncomingMessage): Promise<T> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(chunk as Buffer);
  }
  return JSON.parse(Buffer.concat(chunks).toString());
}

export function ok(res: ServerResponse, body?: unknown): void {
  if (body === undefined) {
    res.writeHead(204);
    res.end();
  } else {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(body));
  }
}

export function badRequest(res: ServerResponse, message = 'Bad request'): void {
  res.writeHead(400, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: message }));
}

export function unauthorized(res: ServerResponse): void {
  res.writeHead(401, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Unauthorized' }));
}

export function notFound(res: ServerResponse): void {
  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Not found' }));
}

export function serverError(res: ServerResponse, error: Error): void {
  console.error(error);
  res.writeHead(500, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({
    error: process.env.NODE_ENV === 'development' ? error.message : 'Server error'
  }));
}
```

### Route Handler Pattern

Each route file exports a handler function:

```typescript
// server/routes/api/presentations.ts
import { ok, notFound, badRequest, json } from '../../utils/http.js';
import { listPresentations, getPresentation, createPresentation } from '../../storage/presentations.js';

export async function handlePresentations(ctx: HandlerContext): Promise<boolean> {
  const { req, res, url, user } = ctx;
  const path = url.pathname;

  // GET /api/presentations
  if (path === '/api/presentations' && req.method === 'GET') {
    const presentations = await listPresentations(user.id);
    ok(res, presentations);
    return true;
  }

  // GET /api/presentations/:id
  const getMatch = path.match(/^\/api\/presentations\/([^/]+)$/);
  if (getMatch && req.method === 'GET') {
    const pres = await getPresentation(getMatch[1]);
    if (!pres) {
      notFound(res);
      return true;
    }
    ok(res, pres);
    return true;
  }

  // POST /api/presentations
  if (path === '/api/presentations' && req.method === 'POST') {
    const body = await json<CreatePresentationInput>(req);
    const pres = await createPresentation(body, user);
    ok(res, pres);
    return true;
  }

  return false; // Not handled
}
```

### Error Handling Pattern

```typescript
// server/utils/errors.ts
export class AppError extends Error {
  constructor(
    message: string,
    public statusCode: number = 500,
    public code?: string
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Not found') {
    super(message, 404, 'NOT_FOUND');
  }
}

export class ValidationError extends AppError {
  constructor(message: string) {
    super(message, 400, 'VALIDATION_ERROR');
  }
}

// In handler
try {
  // ... handler logic
} catch (error) {
  if (error instanceof AppError) {
    res.writeHead(error.statusCode, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: error.message, code: error.code }));
  } else {
    serverError(res, error as Error);
  }
}
```

---

## Testing

### Vitest Configuration

```typescript
// vitest.config.ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['tests/unit/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      include: ['server/**/*.ts', 'shared/**/*.ts'],
    },
  },
});
```

### Unit Test Pattern

```typescript
// tests/unit/storage/presentations.test.ts
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createPresentation, getPresentation, deletePresentation } from '../../../server/storage/presentations.js';

describe('presentations storage', () => {
  let testId: string;

  beforeEach(async () => {
    const pres = await createPresentation({ title: 'Test' }, { id: 'user-1' });
    testId = pres.id;
  });

  afterEach(async () => {
    await deletePresentation(testId);
  });

  it('retrieves a presentation by id', async () => {
    const pres = await getPresentation(testId);
    expect(pres).toBeDefined();
    expect(pres?.title).toBe('Test');
  });

  it('returns null for non-existent id', async () => {
    const pres = await getPresentation('non-existent');
    expect(pres).toBeNull();
  });
});
```

### Playwright Configuration

```typescript
// playwright.config.ts
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: 'html',
  use: {
    baseURL: 'http://localhost:3000',
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: {
    command: 'npm run start',
    url: 'http://localhost:3000',
    reuseExistingServer: !process.env.CI,
  },
});
```

### E2E Test Pattern

```typescript
// tests/e2e/presentations.test.ts
import { test, expect } from '@playwright/test';

test.describe('Presentations', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    // Login if needed
  });

  test('creates a new presentation', async ({ page }) => {
    await page.click('[data-testid="new-presentation"]');
    await page.fill('[data-testid="title-input"]', 'My Presentation');
    await page.click('[data-testid="create-button"]');

    await expect(page).toHaveURL(/\/edit\//);
    await expect(page.locator('h1')).toContainText('My Presentation');
  });

  test('deletes a presentation', async ({ page }) => {
    // ... test deletion flow
  });
});
```

### What to Test

**Unit tests (Vitest):**
- Storage layer functions
- Utility functions
- Validation logic
- State transformations

**E2E tests (Playwright):**
- Critical user flows (create, edit, delete, export)
- Authentication flows
- Error states

**Not worth testing:**
- Shoelace components (tested by library)
- Simple getters/setters
- Obvious implementations

---

## Code Quality

### ESLint Configuration

```json
// .eslintrc.json
{
  "root": true,
  "parser": "@typescript-eslint/parser",
  "parserOptions": {
    "ecmaVersion": 2022,
    "sourceType": "module",
    "project": "./tsconfig.json"
  },
  "plugins": ["@typescript-eslint"],
  "extends": [
    "eslint:recommended",
    "plugin:@typescript-eslint/recommended",
    "plugin:@typescript-eslint/recommended-requiring-type-checking",
    "prettier"
  ],
  "rules": {
    "@typescript-eslint/no-unused-vars": ["error", { "argsIgnorePattern": "^_" }],
    "@typescript-eslint/explicit-function-return-type": ["warn", {
      "allowExpressions": true,
      "allowTypedFunctionExpressions": true
    }],
    "@typescript-eslint/no-floating-promises": "error",
    "no-console": ["warn", { "allow": ["warn", "error"] }],
    "eqeqeq": ["error", "always", { "null": "ignore" }]
  },
  "ignorePatterns": ["dist/", "node_modules/", "vendor/"]
}
```

### Prettier Configuration

```json
// .prettierrc
{
  "semi": true,
  "singleQuote": true,
  "tabWidth": 2,
  "trailingComma": "es5",
  "printWidth": 100,
  "bracketSpacing": true
}
```

### Pre-commit Hooks (package.json)

```json
{
  "scripts": {
    "lint": "eslint . --ext .ts,.js",
    "format": "prettier --write .",
    "format:check": "prettier --check .",
    "typecheck": "tsc --noEmit",
    "test": "vitest run",
    "test:e2e": "playwright test",
    "precommit": "npm run typecheck && npm run lint && npm run format:check"
  }
}
```

---

## Accessibility Standards

### Minimum Requirements

Every application MUST have:

1. **Skip link** - First focusable element skips to main content
2. **Focus indicators** - Visible focus ring on all interactive elements
3. **Semantic structure** - Proper heading hierarchy (h1 > h2 > h3)
4. **ARIA labels** - All interactive elements have accessible names
5. **Keyboard navigation** - All functionality accessible via keyboard

### Implementation Checklist

```css
/* Focus indicators */
:focus-visible {
  outline: 3px solid var(--app-color-focus);
  outline-offset: 2px;
}

/* Skip link */
.skip-link {
  position: absolute;
  top: -40px;
  left: 0;
  padding: var(--app-space-2) var(--app-space-4);
  background: var(--app-color-bg);
  z-index: 100;
}
.skip-link:focus {
  top: 0;
}
```

```html
<!-- Skip link (first in body) -->
<a href="#main" class="skip-link">Skip to main content</a>

<!-- Main content landmark -->
<main id="main">...</main>

<!-- Screen reader announcements -->
<div role="status" aria-live="polite" class="sr-only" id="announcer"></div>
```

### Testing Accessibility

Run automated checks:
```bash
npx @axe-core/cli http://localhost:3000
```

Manual testing:
- Tab through entire page - is focus order logical?
- Use screen reader (VoiceOver/NVDA) - is content announced correctly?
- Zoom to 200% - is content still usable?

---

## Configuration & Feature Flags

### Environment Variables

```bash
# .env.example

# Server
PORT=3000
NODE_ENV=development

# Auth
AUTH_SECRET=your-secret-here
AUTH_USERS_JSON='{"admin@example.com":"hashed-password"}'

# Features
DEMO_MODE=false
DISABLE_UPLOADS=false
ENABLE_AI=true

# External Services (optional)
LLM_VENDOR=claude
CLAUDE_API_KEY=sk-...
```

### Feature Flags Pattern

```typescript
// server/config/features.ts
export interface FeatureFlags {
  demoMode: boolean;
  enableAi: boolean;
  enableUploads: boolean;
  enableExport: boolean;
}

function truthy(val: string | undefined): boolean {
  return val === '1' || val === 'true';
}

let cached: FeatureFlags | null = null;

export function getFeatureFlags(): FeatureFlags {
  if (cached) return cached;

  const demoMode = truthy(process.env.DEMO_MODE);

  cached = {
    demoMode,
    enableAi: !demoMode && truthy(process.env.ENABLE_AI),
    enableUploads: !demoMode && !truthy(process.env.DISABLE_UPLOADS),
    enableExport: true,
  };

  return cached;
}

// Expose to client via API
// GET /api/me returns { user, features }
```

---

## Documentation Structure

Every project should have:

```
docs/
├── README.md            # Quick start, what this does
├── ARCHITECTURE.md      # System design, data flow
├── API.md               # API endpoint reference
├── CONTRIBUTING.md      # Development setup, conventions
└── DEPLOYMENT.md        # How to deploy
```

### README.md Template

```markdown
# Project Name

One-line description of what this does.

## Quick Start

\`\`\`bash
npm install
cp .env.example .env
npm run dev
\`\`\`

## Features

- Feature 1
- Feature 2

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [API Reference](docs/API.md)
- [Contributing](docs/CONTRIBUTING.md)
```

### ARCHITECTURE.md Template

```markdown
# Architecture

## Overview

Brief description of the system.

## Data Flow

How data moves through the system.

## Key Components

### Server

Description of server architecture.

### Client

Description of client architecture.

## Directory Structure

Explanation of why things are where they are.
```

---

## Appendix: Quick Reference

### npm Scripts

```json
{
  "dev": "node --watch server/server.ts",
  "start": "node dist/server/server.js",
  "build": "tsc",
  "lint": "eslint .",
  "format": "prettier --write .",
  "test": "vitest run",
  "test:watch": "vitest",
  "test:e2e": "playwright test",
  "typecheck": "tsc --noEmit"
}
```

### New Project Checklist

- [ ] Copy this starter kit structure
- [ ] Update package.json with project name
- [ ] Configure .env
- [ ] Set up Shoelace theme
- [ ] Create initial routes
- [ ] Add skip link and focus styles
- [ ] Write first E2E test for happy path
- [ ] Document in README

### Shoelace Components to Know

| Need | Shoelace Component |
|------|-------------------|
| Button | `<sl-button>` |
| Text input | `<sl-input>` |
| Select | `<sl-select>` + `<sl-option>` |
| Checkbox | `<sl-checkbox>` |
| Modal | `<sl-dialog>` |
| Dropdown | `<sl-dropdown>` + `<sl-menu>` |
| Toast | `<sl-alert>.toast()` |
| Loading | `<sl-spinner>` |
| Tooltip | `<sl-tooltip>` |
| Tabs | `<sl-tab-group>` + `<sl-tab>` + `<sl-tab-panel>` |
| Icon | `<sl-icon>` (or Phosphor) |

---

*Last updated: January 2026*
