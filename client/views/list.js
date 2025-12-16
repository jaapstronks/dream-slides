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
      text: 'AI-presentatiewizard',
    });
    const help = h('div', {
      class: 'help',
      text: 'Plak ruwe notities of een brief. De wizard maakt een nieuwe presentatie op basis van onze diatypen (begint met een titeldia, daarna inhoud-/citaatdia’s). Tip: als je 4 of 6 dingen van hetzelfde type hebt (bijv. fases, pijlers, doelen), kan de wizard ook “4 kaarten” of “Iconen kaarten” gebruiken.',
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
      text: 'Annuleren',
      onclick: close,
    });
    const btnCreate = h('button', {
      class: 'btn btn-primary',
      text: 'Genereren',
      onclick: async () => {
        const raw = ta.value || '';
        if (!raw.trim()) {
          status.textContent = 'Plak eerst inhoud.';
          return;
        }
        status.textContent = 'Bezig met genereren…';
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
        text: 'Presentatiebouwer',
      }),
      h('div', {
        class: 'pill',
        text: user?.email
          ? `Ingelogd: ${user.email}`
          : 'Ingelogd',
      }),
      h('div', { style: 'flex:1' }),
      h('button', {
        class: 'btn btn-secondary',
        text: 'Uitloggen',
        onclick: async () => {
          await logout();
          nav?.('/login');
        },
      }),
      h('button', {
        class: 'btn btn-secondary',
        text: 'AI-wizard',
        onclick: () => openAiWizard(),
      }),
      h('button', {
        class: 'btn btn-secondary',
        text: 'JSON importeren',
        onclick: () => importInput.click(),
      }),
      h('button', {
        class: 'btn btn-primary',
        text: 'Nieuw maken',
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
  panel.append(h('h2', { text: 'Presentaties' }));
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
        text: 'Nog geen presentaties. Klik op “Nieuw maken”.',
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
            text: 'Nog geen dia’s',
          })
        );
        return;
      }
      try {
        thumb.append(
          renderSlideElement(slide, { mode: 'thumb' })
        );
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
          text: 'Voorbeeld laden…',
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
        text: `Gewijzigd: ${fmtDate(p.modified)}`,
      })
    );

    const supported = [
      { value: 'nl', label: 'Nederlands' },
      { value: 'en-GB', label: 'English (UK)' },
    ];
    const dominantLang =
      p?.i18n?.dominant === 'en-GB' || p?.i18n?.dominant === 'nl'
        ? p.i18n.dominant
        : 'nl';
    const hasNl = !!p?.i18n?.hasNl;
    const hasEnGb = !!p?.i18n?.hasEnGb;

    const langRow = h('div', {
      class: 'row',
      style: 'gap:10px; align-items:center; margin-top:10px; flex-wrap:wrap',
    });
    const langLabel = h('div', { class: 'small', text: 'Taal:' });
    const langSelect = h(
      'select',
      {
        class: 'form-input',
        style: 'max-width:190px; padding:8px 10px;',
        onchange: async (e) => {
          e.stopPropagation();
          const v = String(langSelect.value || 'nl');
          if (v !== 'nl' && v !== 'en-GB') return;
          try {
            const full = await api(`/api/presentations/${p.id}`);
            full.i18n = full.i18n && typeof full.i18n === 'object' ? full.i18n : {};
            full.i18n.versions =
              full.i18n.versions && typeof full.i18n.versions === 'object'
                ? full.i18n.versions
                : {};
            if (!full.i18n.versions.nl && v === 'nl')
              full.i18n.versions.nl = { title: full.title, slides: full.slides };
            if (!full.i18n.versions['en-GB'] && v === 'en-GB')
              full.i18n.versions['en-GB'] = {
                title: full.title,
                slides: full.slides,
              };
            full.i18n.dominant = v;
            // Keep active as-is; overview is just setting dominance.
            await api(`/api/presentations/${p.id}`, {
              method: 'PUT',
              body: JSON.stringify(full),
            });
            nav?.('/app');
          } catch (err) {
            // eslint-disable-next-line no-alert
            alert(String(err?.message || err));
          }
        },
        onclick: (e) => e.stopPropagation(),
      },
      supported.map((opt) =>
        h('option', {
          value: opt.value,
          text: opt.label,
          selected: opt.value === dominantLang,
        })
      )
    );

    const btnEditDominant = h('button', {
      class: 'btn btn-secondary',
      text:
        dominantLang === 'nl'
          ? 'Bewerk NL'
          : 'Bewerk EN',
      onclick: (e) => {
        e.stopPropagation();
        nav?.(`/app/${p.id}?lang=${encodeURIComponent(dominantLang)}`);
      },
    });

    const otherLang = dominantLang === 'nl' ? 'en-GB' : 'nl';
    const hasOther = otherLang === 'nl' ? hasNl : hasEnGb;
    const btnOther = h('button', {
      class: 'btn btn-secondary',
      text: hasOther
        ? otherLang === 'nl'
          ? 'Bewerk NL'
          : 'Bewerk EN'
        : otherLang === 'nl'
        ? 'Vertaal → NL'
        : 'Translate → EN',
      onclick: async (e) => {
        e.stopPropagation();
        if (hasOther) {
          nav?.(`/app/${p.id}?lang=${encodeURIComponent(otherLang)}`);
          return;
        }
        try {
          await api(`/api/presentations/${p.id}/translate/missing`, {
            method: 'POST',
            body: JSON.stringify({ from: dominantLang, to: otherLang, mode: 'wait' }),
          });
          nav?.('/app');
        } catch (err) {
          // eslint-disable-next-line no-alert
          alert(String(err?.message || err));
        }
      },
    });

    langRow.append(langLabel, langSelect, btnEditDominant, btnOther);
    meta.append(langRow);

    // Translation completeness hint (based on server-side missing count)
    const otherMissing =
      typeof p?.i18n?.otherMissingCount === 'number'
        ? p.i18n.otherMissingCount
        : null;
    if (otherMissing != null) {
      meta.append(
        h('div', {
          class: 'small',
          text:
            otherMissing > 0
              ? `Andere taal mist ${otherMissing} veld(en) (nog niet vertaald).`
              : 'Andere taal is compleet.',
        })
      );
    } else if (p?.i18n?.otherLang) {
      meta.append(
        h('div', {
          class: 'small',
          text: 'Andere taalversie bestaat nog niet.',
        })
      );
    }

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
            text: 'Presenteren',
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
            text: 'HTML exporteren',
            onclick: (e) => {
              e.stopPropagation();
              location.href = `/api/presentations/${p.id}/export/html`;
            },
          }),
          h('button', {
            class: 'btn btn-secondary',
            text: 'JSON exporteren',
            onclick: (e) => {
              e.stopPropagation();
              location.href = `/api/presentations/${p.id}/export/json`;
            },
          }),
          h('button', {
            class: 'btn btn-danger',
            text: 'Verwijderen',
            onclick: async (e) => {
              e.stopPropagation();
              if (
                !confirm(
                  `"${p.title}" verwijderen? Dit kan niet ongedaan worden gemaakt.`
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
