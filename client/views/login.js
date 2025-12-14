import { h } from '../lib/dom.js';
import { login } from '../lib/auth.js';

export async function renderLogin(root, { nav } = {}) {
  const shell = h('div', { class: 'app-shell' });
  const panel = h('div', { class: 'panel login-panel' });

  const title = h('h2', { text: 'Sign in' });
  const help = h('div', { class: 'help', text: 'Use your CIIIC/TNO account email and password.' });

  const row = h('div', { class: 'stack login-form' });
  const email = h('input', { class: 'form-input', type: 'email', placeholder: 'Email', autocomplete: 'username' });
  const password = h('input', { class: 'form-input', type: 'password', placeholder: 'Password', autocomplete: 'current-password' });
  const status = h('div', { class: 'help login-status' });

  let busy = false;
  const setBusy = (v) => {
    busy = v;
    email.disabled = busy;
    password.disabled = busy;
    btn.disabled = busy;
  };

  const submit = async () => {
    if (busy) return;
    const e = (email.value || '').trim();
    const p = password.value || '';
    if (!e || !p) {
      status.textContent = 'Please enter email + password.';
      return;
    }
    status.textContent = 'Signing in…';
    setBusy(true);
    try {
      await login(e, p);
      nav?.('/app');
    } catch (err) {
      status.textContent = String(err?.message || err);
      setBusy(false);
    }
  };

  const btn = h('button', { class: 'btn btn-primary', text: 'Sign in', onclick: submit });
  row.append(email, password, btn, status);

  panel.append(title, help, row);
  shell.append(panel);
  root.append(shell);

  email.addEventListener('keydown', (ev) => ev.key === 'Enter' && submit());
  password.addEventListener('keydown', (ev) => ev.key === 'Enter' && submit());
  email.focus();
}


