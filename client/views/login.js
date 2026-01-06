import { h } from '../lib/dom.js';
import { login, me } from '../lib/auth.js';
import { t } from '../lib/ui-i18n.js';
import { createBusyManager } from '../lib/busy.js';

export async function renderLogin(root, { nav } = {}) {
  const url = new URL(location.href);
  const returnToRaw =
    url.searchParams.get('returnTo') || '';
  const returnTo =
    returnToRaw.startsWith('/') &&
    !returnToRaw.startsWith('//')
      ? returnToRaw
      : '/app';
  const shell = h('div', { class: 'app-shell' });
  const panel = h('div', { class: 'panel login-panel' });

  const title = h('h2', { text: t('login.title', 'Sign in') });
  const help = h('div', {
    class: 'help',
    text: t(
      'login.help',
      'Use your CIIIC/TNO account email address and password.'
    ),
  });

  const row = h('div', { class: 'stack login-form' });
  const email = h('input', {
    class: 'form-input',
    type: 'email',
    placeholder: t('login.email', 'Email'),
    autocomplete: 'username',
  });
  const password = h('input', {
    class: 'form-input',
    type: 'password',
    placeholder: t('login.password', 'Password'),
    autocomplete: 'current-password',
  });
  const status = h('div', { class: 'help login-status' });

  const btn = h('button', {
    class: 'btn btn-primary',
    text: t('login.submit', 'Sign in'),
  });

  const btnDev = h('button', {
    class: 'btn btn-secondary',
    text: t(
      'login.devContinue',
      'Continue without signing in (local dev)'
    ),
    hidden: true,
  });

  const busyManager = createBusyManager({
    elements: [email, password, btn, btnDev],
  });

  const submit = async () => {
    if (busyManager.isBusy()) return;
    const e = (email.value || '').trim();
    const p = password.value || '';
    if (!e || !p) {
      status.textContent = t(
        'login.missingFields',
        'Enter email and password.'
      );
      return;
    }
    status.textContent = t('login.busy', 'Signing in…');
    busyManager.setBusy(true);
    try {
      await login(e, p);
      nav?.(returnTo);
    } catch (err) {
      status.textContent = String(err?.message || err);
      busyManager.setBusy(false);
    }
  };

  btn.onclick = submit;

  btnDev.onclick = async () => {
    if (busyManager.isBusy()) return;
    status.textContent = t('login.devBusy', 'Dev login…');
    busyManager.setBusy(true);
    try {
      const res = await fetch('/api/auth/dev-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      if (!res.ok)
        throw new Error(
          (await res.text()) || `Dev login failed (${res.status})`
        );
      // Confirm session / user and proceed.
      await me();
      nav?.(returnTo);
    } catch (err) {
      status.textContent = String(err?.message || err);
      busyManager.setBusy(false);
    }
  };

  row.append(email, password, btn, btnDev, status);

  panel.append(title, help, row);
  shell.append(panel);
  root.append(shell);

  // If already logged in (or auth disabled), immediately continue.
  try {
    const u = await me();
    if (u) {
      nav?.(returnTo);
      return;
    }
  } catch {
    // ignore
  }

  // Show dev bypass button only if server has it enabled.
  try {
    const resp = await fetch('/api/auth/dev-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ probe: true }),
    });
    if (resp.ok) btnDev.hidden = false;
  } catch {
    // ignore
  }

  email.addEventListener(
    'keydown',
    (ev) => ev.key === 'Enter' && submit()
  );
  password.addEventListener(
    'keydown',
    (ev) => ev.key === 'Enter' && submit()
  );
  email.focus();
}
