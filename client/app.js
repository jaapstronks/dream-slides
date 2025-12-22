import { $ } from './lib/dom.js';
import {
  route,
  nav,
  setRenderer,
  startRouter,
} from './lib/router.js';
import { meWithMeta } from './lib/auth.js';
import { setFeatures } from './lib/features.js';
import { renderList } from './views/list.js';
import { renderEditor } from './views/editor.js';
import { renderPresenter } from './views/presenter.js';
import { renderLogin } from './views/login.js';
import { renderNotes } from './views/notes.js';
import { renderNotesJoin } from './views/notes-join.js';
import { renderFollow } from './views/follow.js';
import { renderModerate } from './views/moderate.js';
import { initUiMode } from './lib/ui-mode.js';

let cachedMe = null;
let cachedMeAt = 0;
let cleanup = null;
async function getMeCached() {
  const now = Date.now();
  // Avoid spamming /me on every rerender; 10s is plenty.
  if (cachedMe && now - cachedMeAt < 10_000)
    return cachedMe;
  const { user, features } = await meWithMeta();
  setFeatures(features);
  cachedMe = user;
  cachedMeAt = now;
  return user;
}

function renderFatal(root, err) {
  const msg = String(err?.message || err);
  root.innerHTML = `
    <div class="app-shell">
      <div class="panel" style="max-width:820px; margin: 60px auto;">
        <h2>Er is iets misgegaan</h2>
        <div class="help">
          De app kreeg een fout tijdens het laden. Als je net authenticatie hebt ingeschakeld, controleer dan of je server-<code>.env</code>
          <code>AUTH_SECRET</code> en een <code>AUTH_USERS_*</code>-waarde bevat.
        </div>
        <pre style="white-space:pre-wrap; overflow:auto; padding:12px; border-radius:12px; background:rgba(0,0,0,0.25); border:1px solid rgba(255,255,255,0.12);">${msg}</pre>
      </div>
    </div>
  `;
}

async function render() {
  const r = route();
  const root = $('#app');

  // Route-level page layout toggles (CSS-driven).
  // Keep these here so they always get reset correctly, even if a view throws.
  document.documentElement.classList.toggle('is-editor', r.name === 'edit');

  // Unmount previous view (important for global key handlers like the presenter).
  if (typeof cleanup === 'function') {
    try {
      cleanup();
    } catch (e) {
      // eslint-disable-next-line no-console
      console.warn('Cleanup failed', e);
    }
  }
  cleanup = null;

  root.innerHTML = '';

  try {
    if (r.name === 'login') {
      cleanup = (await renderLogin(root, { nav })) || null;
      return;
    }

    // Public routes (no auth)
    if (r.name === 'follow') {
      cleanup =
        (await renderFollow(root, r.presentationId, { nav })) || null;
      return;
    }

    const user = await getMeCached();
    if (!user) {
      const returnTo = `${location.pathname}${
        location.search || ''
      }`;
      return nav(
        `/login?returnTo=${encodeURIComponent(returnTo)}`
      );
    }

    if (r.name === 'list') {
      cleanup =
        (await renderList(root, { nav, user })) || null;
      return;
    }
    if (r.name === 'edit') {
      cleanup =
        (await renderEditor(root, r.id, { nav, user })) ||
        null;
      return;
    }
    if (r.name === 'present') {
      cleanup =
        (await renderPresenter(root, r.id, {
          nav,
          user,
        })) || null;
      return;
    }
    if (r.name === 'notes') {
      cleanup =
        (await renderNotes(root, r.sessionId, {
          nav,
          user,
        })) || null;
      return;
    }
    if (r.name === 'notesJoin') {
      cleanup =
        (await renderNotesJoin(root, r.sessionId, {
          nav,
          user,
        })) || null;
      return;
    }
    if (r.name === 'moderate') {
      cleanup =
        (await renderModerate(root, r.presentationId, {
          nav,
          user,
        })) || null;
      return;
    }
  } catch (err) {
    renderFatal(root, err);
  }
}

// Initialize UI mode as early as possible (bootstrap script in index.html prevents FOUC).
initUiMode();
setRenderer(render);
startRouter();
render();
