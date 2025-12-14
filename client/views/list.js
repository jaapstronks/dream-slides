import { api } from '../lib/api.js';
import { logout } from '../lib/auth.js';
import { h } from '../lib/dom.js';
import { fmtDate } from '../lib/format.js';

export async function renderList(root, { nav, user } = {}) {
  const shell = h('div', { class: 'app-shell' });
  const importInput = h('input', { type: 'file', accept: 'application/json,.json', style: 'display:none' });
  importInput.addEventListener('change', async () => {
    const file = importInput.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const deck = JSON.parse(text);
      const created = await api('/api/presentations/import/json', { method: 'POST', body: JSON.stringify(deck) });
      nav?.(`/app/${created.id}`);
    } catch (e) {
      alert(String(e.message || e));
    } finally {
      importInput.value = '';
    }
  });

  const openAiWizard = () => {
    const backdrop = h('div', { class: 'modal-backdrop' });
    const modal = h('div', { class: 'modal' });
    const title = h('h2', { text: 'AI Presentation Wizard' });
    const help = h('div', {
      class: 'help',
      text:
        'Paste raw notes or a brief. The wizard will generate a new presentation using our slide types (starts with a title slide, then content/quote slides).',
    });
    const ta = h('textarea', { class: 'form-input', style: 'min-height:240px; resize:vertical' });
    const status = h('div', { class: 'help', style: 'min-height:18px' });
    const actions = h('div', { class: 'row', style: 'justify-content:flex-end; margin-top:10px' });

    let busy = false;
    const close = () => backdrop.remove();
    const setBusy = (v) => {
      busy = v;
      btnCreate.disabled = busy;
      btnCancel.disabled = busy;
      ta.disabled = busy;
    };

    const btnCancel = h('button', { class: 'btn btn-secondary', text: 'Cancel', onclick: close });
    const btnCreate = h('button', {
      class: 'btn btn-primary',
      text: 'Generate',
      onclick: async () => {
        const raw = ta.value || '';
        if (!raw.trim()) {
          status.textContent = 'Please paste some content first.';
          return;
        }
        status.textContent = 'Generating…';
        setBusy(true);
        try {
          const created = await api('/api/ai/wizard', { method: 'POST', body: JSON.stringify({ raw }) });
          close();
          nav?.(`/app/${created.id}`);
        } catch (e) {
          status.textContent = String(e.message || e);
        } finally {
          setBusy(false);
        }
      },
    });

    actions.append(btnCancel, btnCreate);
    modal.append(title, help, ta, status, actions);
    backdrop.append(modal);
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop && !busy) close();
    });
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Escape' && !busy) close();
      },
      { once: true }
    );
    root.append(backdrop);
    ta.focus();
  };

  shell.append(
    h('div', { class: 'topbar' }, [
      h('div', { class: 'pill', text: 'Slide Deck Builder' }),
      h('div', { class: 'pill', text: user?.email ? `Signed in: ${user.email}` : 'Signed in' }),
      h('div', { style: 'flex:1' }),
      h('button', {
        class: 'btn btn-secondary',
        text: 'Sign out',
        onclick: async () => {
          await logout();
          nav?.('/login');
        },
      }),
      h('button', { class: 'btn btn-secondary', text: 'AI Wizard', onclick: () => openAiWizard() }),
      h('button', {
        class: 'btn btn-secondary',
        text: 'Import JSON',
        onclick: () => importInput.click(),
      }),
      h('button', {
        class: 'btn btn-primary',
        text: 'Create new',
        onclick: async () => {
          const created = await api('/api/presentations', { method: 'POST', body: JSON.stringify({}) });
          nav?.(`/app/${created.id}`);
        },
      }),
    ])
  );

  const panel = h('div', { class: 'panel' });
  panel.append(h('h2', { text: 'Presentations' }));
  const listEl = h('div', { class: 'list' });
  panel.append(listEl);

  shell.append(panel);
  root.append(shell);
  root.append(importInput);

  const list = await api('/api/presentations');
  if (!list.length) {
    listEl.append(h('div', { class: 'help', text: 'No presentations yet. Click “Create new”.' }));
    return;
  }

  for (const p of list) {
    const item = h('div', {
      class: 'list-item',
      onclick: () => nav?.(`/app/${p.id}`),
    });
    item.append(h('div', { text: p.title }), h('div', { class: 'small', text: `Modified: ${fmtDate(p.modified)}` }));
    item.append(
      h('div', { class: 'row', style: 'margin-top:10px' }, [
        h('button', {
          class: 'btn btn-secondary',
          text: 'Present',
          onclick: (e) => {
            e.stopPropagation();
            window.open(`/present/${p.id}`, '_blank', 'noopener,noreferrer');
          },
        }),
        h('button', {
          class: 'btn btn-secondary',
          text: 'Export HTML',
          onclick: (e) => {
            e.stopPropagation();
            location.href = `/api/presentations/${p.id}/export/html`;
          },
        }),
        h('button', {
          class: 'btn btn-secondary',
          text: 'Export JSON',
          onclick: (e) => {
            e.stopPropagation();
            location.href = `/api/presentations/${p.id}/export/json`;
          },
        }),
        h('button', {
          class: 'btn btn-danger',
          text: 'Delete',
          onclick: async (e) => {
            e.stopPropagation();
            if (!confirm(`Delete "${p.title}"? This cannot be undone.`)) return;
            await api(`/api/presentations/${p.id}`, { method: 'DELETE' });
            nav?.('/app');
          },
        }),
      ])
    );
    listEl.append(item);
  }
}


