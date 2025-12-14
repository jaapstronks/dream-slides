import { $ } from './lib/dom.js';
import { route, nav, setRenderer, startRouter } from './lib/router.js';
import { me } from './lib/auth.js';
import { renderList } from './views/list.js';
import { renderEditor } from './views/editor.js';
import { renderPresenter } from './views/presenter.js';
import { renderLogin } from './views/login.js';

let cachedMe = null;
let cachedMeAt = 0;
async function getMeCached() {
  const now = Date.now();
  // Avoid spamming /me on every rerender; 10s is plenty.
  if (cachedMe && now - cachedMeAt < 10_000) return cachedMe;
  const u = await me();
  cachedMe = u;
  cachedMeAt = now;
  return u;
}

function renderFatal(root, err) {
  const msg = String(err?.message || err);
  root.innerHTML = `
    <div class="app-shell">
      <div class="panel" style="max-width:820px; margin: 60px auto;">
        <h2>Something went wrong</h2>
        <div class="help">
          The app hit an error while loading. If you just enabled auth, double-check your server <code>.env</code>
          contains <code>AUTH_SECRET</code> and your <code>AUTH_USERS_*</code> value.
        </div>
        <pre style="white-space:pre-wrap; overflow:auto; padding:12px; border-radius:12px; background:rgba(0,0,0,0.25); border:1px solid rgba(255,255,255,0.12);">${msg}</pre>
      </div>
    </div>
  `;
}

async function render() {
  const r = route();
  const root = $('#app');
  root.innerHTML = '';

  try {
    if (r.name === 'login') return await renderLogin(root, { nav });

    const user = await getMeCached();
    if (!user) return nav('/login');

    if (r.name === 'list') return await renderList(root, { nav, user });
    if (r.name === 'edit') return await renderEditor(root, r.id, { nav, user });
    if (r.name === 'present') return await renderPresenter(root, r.id, { nav, user });
  } catch (err) {
    renderFatal(root, err);
  }
}

setRenderer(render);
startRouter();
render();


