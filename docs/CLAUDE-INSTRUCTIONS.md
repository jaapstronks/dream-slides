# Claude Instructions: Internal Tool Applications

Use these instructions when building internal tool applications (editors, dashboards, content management systems).

---

## Technology Decisions (Already Made)

- **TypeScript** for server and shared code
- **Shoelace** web components for UI (buttons, inputs, modals, dropdowns)
- **CSS Variables + Layers** for styling (no Tailwind, no CSS-in-JS)
- **Native Node.js http** for server (no Express, no Hono)
- **Vitest + Playwright** for testing
- **ESLint + Prettier** for code quality
- **File-based JSON storage** (no database unless specifically needed)

---

## Project Structure

Always organize projects like this:

```
project/
├── client/           # Browser code (ESM)
│   ├── components/   # App-specific components
│   ├── lib/          # Utilities (api.ts, dom.ts, router.ts)
│   ├── views/        # Route controllers
│   └── styles/       # CSS (tokens, base, shoelace, utilities)
├── server/           # Node.js server
│   ├── config/       # Env, paths, feature flags
│   ├── routes/api/   # Handler chain pattern
│   ├── storage/      # Data access layer
│   └── utils/        # HTTP helpers, errors
├── shared/           # Types and utils shared by both
├── tests/            # unit/ and e2e/
└── docs/             # README, ARCHITECTURE, API, CONTRIBUTING
```

---

## Coding Patterns

### Server: Handler Chain

Use a sequence of handler functions, not a framework:

```typescript
export async function handleApi(ctx: HandlerContext): Promise<void> {
  if (await handleAuth(ctx)) return;
  if (await handlePresentations(ctx)) return;
  if (await handleExport(ctx)) return;
  return notFound(ctx.res);
}
```

Each handler returns `true` if it handled the request, `false` to pass to next.

### HTTP Utilities

Use these helpers consistently:

```typescript
import { ok, badRequest, unauthorized, notFound, json } from '../utils/http.js';

// Parse request body
const body = await json<CreateInput>(req);

// Send responses
ok(res, data);           // 200 with JSON
ok(res);                 // 204 no content
badRequest(res, 'msg');  // 400
unauthorized(res);       // 401
notFound(res);          // 404
```

### Validation at Boundaries

Use Zod for runtime validation of external input:

```typescript
import { z } from 'zod';

const CreateSchema = z.object({
  title: z.string().min(1).max(200),
  theme: z.string().optional(),
});

// In handler
const input = CreateSchema.parse(await json(req));
```

### TypeScript Types

- Interfaces for objects, types for unions
- Branded types for IDs: `type PresentationId = string & { brand: unique symbol }`
- Discriminated unions for state: `{ status: 'loading' } | { status: 'success'; data: T }`

---

## UI Guidelines

### Use Shoelace Components

Do NOT create custom buttons, inputs, modals, or dropdowns. Use Shoelace:

```html
<sl-button variant="primary">Save</sl-button>
<sl-input label="Title" required></sl-input>
<sl-dialog label="Confirm">...</sl-dialog>
<sl-dropdown>
  <sl-button slot="trigger">Menu</sl-button>
  <sl-menu>
    <sl-menu-item>Option 1</sl-menu-item>
  </sl-menu>
</sl-dropdown>
```

### Create Thin Wrappers for Patterns

```typescript
// For repeated patterns, create helpers
export function showToast(message: string, variant = 'success') {
  const alert = document.createElement('sl-alert');
  alert.variant = variant;
  alert.innerHTML = message;
  document.body.append(alert);
  alert.toast();
}
```

### CSS Organization

1. Design tokens in `tokens.css` (spacing, colors, typography as CSS variables)
2. Shoelace theme overrides in `shoelace.css`
3. Component styles use BEM-like naming: `.card`, `.card-header`, `.card.is-selected`
4. Minimal utilities only

---

## Accessibility Requirements

Every application MUST have:

1. Skip link as first focusable element
2. Visible focus indicators (`:focus-visible` with 3px outline)
3. Proper heading hierarchy
4. ARIA labels on all interactive elements
5. Keyboard-only navigation must work

```html
<a href="#main" class="skip-link">Skip to main content</a>
<main id="main">...</main>
```

---

## Testing Requirements

### Unit Tests (Vitest)
- Storage layer functions
- Validation logic
- Utilities

### E2E Tests (Playwright)
- Critical user flows (create, edit, delete, export)
- Auth flows
- Error states

Write tests for new features. Use `data-testid` for E2E selectors.

---

## What NOT to Do

- Do NOT use Express, Fastify, Hono, or other HTTP frameworks
- Do NOT use Tailwind CSS
- Do NOT create custom button/input/modal components (use Shoelace)
- Do NOT add dependencies without strong justification
- Do NOT skip accessibility requirements
- Do NOT use `any` type (use `unknown` and narrow)
- Do NOT use console.log in production code (use proper logging)

---

## Quick Decisions

| Question | Answer |
|----------|--------|
| How to make HTTP requests from client? | `fetch` with a thin `api()` wrapper |
| How to handle client routing? | `history.pushState` with simple router |
| Where to store user preferences? | `localStorage` |
| Where to store application data? | File-based JSON in `data/` directory |
| How to handle file uploads? | Disk storage in `uploads/` |
| How to do authentication? | Signed cookies, simple password or OAuth |
| How to do authorization? | Check `ctx.user` in handlers |
| How to handle feature flags? | Environment variables via `config/features.ts` |

---

## Starting a New Project

1. Create directory structure as shown above
2. Set up TypeScript, ESLint, Prettier configs
3. Install Shoelace, copy to `vendor/`
4. Create design tokens in `tokens.css`
5. Set up Shoelace theme overrides
6. Create HTTP utilities and handler chain
7. Add skip link and focus styles
8. Write first E2E test for happy path

Reference the full STARTER-KIT.md for detailed patterns and examples.
