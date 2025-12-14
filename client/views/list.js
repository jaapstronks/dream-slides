import { api } from '../lib/api.js';
import { logout } from '../lib/auth.js';
import { h } from '../lib/dom.js';
import { fmtDate } from '../lib/format.js';
import { attachThumbScale } from '../lib/thumb-scale.js';
import { renderSlideElement } from '../lib/slide-render.js';

export async function renderList(root, { nav, user } = {}) {
  const shell = h('div', { class: 'app-shell' });
  const detachThumbs = [];
  const aborters = [];
  const importInput = h('input', {
    type: 'file',
    accept: 'application/json,.json',
    style: 'display:none',
  });
  importInput.addEventListener('change', async () => {
    const file = importInput.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const deck = JSON.parse(text);
      const created = await api(
        '/api/presentations/import/json',
        { method: 'POST', body: JSON.stringify(deck) }
      );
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
    const title = h('h2', {
      text: 'AI Presentation Wizard',
    });
    const help = h('div', {
      class: 'help',
      text: 'Paste raw notes or a brief. The wizard will generate a new presentation using our slide types (starts with a title slide, then content/quote slides).',
    });
    const ta = h('textarea', {
      class: 'form-input',
      style: 'min-height:240px; resize:vertical',
    });
    const status = h('div', {
      class: 'help',
      style: 'min-height:18px',
    });
    const actions = h('div', {
      class: 'row',
      style: 'justify-content:flex-end; margin-top:10px',
    });

    let busy = false;
    const close = () => backdrop.remove();
    const setBusy = (v) => {
      busy = v;
      btnCreate.disabled = busy;
      btnCancel.disabled = busy;
      ta.disabled = busy;
    };

    const btnCancel = h('button', {
      class: 'btn btn-secondary',
      text: 'Cancel',
      onclick: close,
    });
    const btnCreate = h('button', {
      class: 'btn btn-primary',
      text: 'Generate',
      onclick: async () => {
        const raw = ta.value || '';
        if (!raw.trim()) {
          status.textContent =
            'Please paste some content first.';
          return;
        }
        status.textContent = 'Generating…';
        setBusy(true);
        try {
          const created = await api('/api/ai/wizard', {
            method: 'POST',
            body: JSON.stringify({ raw }),
          });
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
      h('div', {
        class: 'pill',
        text: 'Slide Deck Builder',
      }),
      h('div', {
        class: 'pill',
        text: user?.email
          ? `Signed in: ${user.email}`
          : 'Signed in',
      }),
      h('div', { style: 'flex:1' }),
      h('button', {
        class: 'btn btn-secondary',
        text: 'Sign out',
        onclick: async () => {
          await logout();
          nav?.('/login');
        },
      }),
      h('button', {
        class: 'btn btn-secondary',
        text: 'AI Wizard',
        onclick: () => openAiWizard(),
      }),
      h('button', {
        class: 'btn btn-secondary',
        text: 'Import JSON',
        onclick: () => importInput.click(),
      }),
      h('button', {
        class: 'btn btn-primary',
        text: 'Create new',
        onclick: async () => {
          const created = await api('/api/presentations', {
            method: 'POST',
            body: JSON.stringify({}),
          });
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
    listEl.append(
      h('div', {
        class: 'help',
        text: 'No presentations yet. Click “Create new”.',
      })
    );
    return;
  }

  for (const p of list) {
    const item = h('div', {
      class: 'list-item',
      onclick: () => nav?.(`/app/${p.id}`),
    });

    const thumb = h('div', {
      class: 'thumb',
      style: 'flex:0 0 260px; width:260px;',
    });
    detachThumbs.push(
      attachThumbScale(thumb, { virtualWidth: 1600 })
    );
    const showThumbSlide = (slide) => {
      thumb.innerHTML = '';
      if (!slide) {
        thumb.append(
          h('div', {
            class: 'help',
            style:
              'padding:12px; color: rgba(255,255,255,0.65);',
            text: 'No slides yet',
          })
        );
        return;
      }
      try {
        thumb.append(renderSlideElement(slide));
      } catch {
        // ignore thumbnail rendering errors; keep the list usable
      }
    };

    // Prefer server-provided firstSlide for speed, but fall back to fetching
    // the presentation so thumbnails always work (and reflect edits).
    if (p.firstSlide) showThumbSlide(p.firstSlide);
    else {
      showThumbSlide(null);
      thumb.append(
        h('div', {
          class: 'help',
          style:
            'position:absolute; inset:auto 10px 10px 10px; color: rgba(255,255,255,0.7);',
          text: 'Loading preview…',
        })
      );
      const ac = new AbortController();
      aborters.push(ac);
      api(`/api/presentations/${p.id}`, {
        signal: ac.signal,
      })
        .then((full) => {
          const first = full?.slides?.[0] || null;
          showThumbSlide(first);
        })
        .catch(() => {
          // ignore
        });
    }

    const meta = h('div', {
      class: 'stack',
      style: 'flex:1; min-width:0',
    });
    meta.append(
      h('div', { text: p.title }),
      h('div', {
        class: 'small',
        text: `Modified: ${fmtDate(p.modified)}`,
      })
    );
    meta.append(
      h(
        'div',
        {
          class: 'row',
          style: 'margin-top:10px; flex-wrap:wrap',
        },
        [
          h('button', {
            class: 'btn btn-secondary',
            text: 'Present',
            onclick: (e) => {
              e.stopPropagation();
              window.open(
                `/present/${p.id}`,
                '_blank',
                'noopener,noreferrer'
              );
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
              if (
                !confirm(
                  `Delete "${p.title}"? This cannot be undone.`
                )
              )
                return;
              await api(`/api/presentations/${p.id}`, {
                method: 'DELETE',
              });
              nav?.('/app');
            },
          }),
        ]
      )
    );

    const topRow = h('div', {
      class: 'row',
      style: 'gap:16px; align-items:flex-start',
    });
    topRow.append(thumb, meta);
    item.prepend(topRow);
    listEl.append(item);
  }

  return () => {
    for (const d of detachThumbs) {
      try {
        if (typeof d === 'function') d();
      } catch {
        // ignore
      }
    }
    for (const a of aborters) {
      try {
        a?.abort?.();
      } catch {
        // ignore
      }
    }
  };
}
