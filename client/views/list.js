import { api } from '../lib/api.js';
import { logout } from '../lib/auth.js';
import { h } from '../lib/dom.js';
import { fmtDate } from '../lib/format.js';
import { attachThumbScale } from '../lib/thumb-scale.js';
import { renderSlideElement } from '../lib/slide-render.js';
import { toast } from '../lib/toast.js';
import { loadThemeById } from '../lib/theme.js';
import {
  readLangMode,
  writeLangMode,
} from '../lib/i18n.js';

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

    // Theme is chosen at creation time (no theme switching later).
    let themeId = 'ciiic';
    const themeWrap = h('div', {
      class: 'stack',
      style: 'margin-top: 8px; max-width: 320px;',
    });
    const themeLabel = h('div', {
      class: 'field-label',
      text: 'Thema',
    });
    const themeSelect = h('select', {
      class: 'form-input is-compact',
    });
    themeSelect.append(
      h('option', { value: 'ciiic', text: 'CIIIC' }),
      h('option', { value: 'clicknl', text: 'ClickNL' })
    );
    themeSelect.value = themeId;
    themeSelect.addEventListener('change', () => {
      themeId =
        String(themeSelect.value || 'ciiic') || 'ciiic';
    });
    themeWrap.append(themeLabel, themeSelect);
    // Populate from server so adding themes doesn't require UI changes.
    api('/api/themes')
      .then((resp) => {
        const themes = Array.isArray(resp?.themes)
          ? resp.themes
          : [];
        if (!themes.length) return;
        themeSelect.innerHTML = '';
        for (const t of themes) {
          const id = String(t?.id || '').trim();
          if (!id) continue;
          const label = String(t?.label || id).trim() || id;
          themeSelect.append(
            h('option', { value: id, text: label })
          );
        }
        const wanted = String(themeId || '').trim();
        const hasWanted = Array.from(
          themeSelect.options
        ).some((o) => o.value === wanted);
        themeId = hasWanted
          ? wanted
          : String(
              themeSelect.options?.[0]?.value || 'ciiic'
            ) || 'ciiic';
        themeSelect.value = themeId;
      })
      .catch(() => {});

    let langMode = readLangMode();
    const langHelp = h('div', {
      class: 'help',
      text:
        langMode === 'nl'
          ? 'Taalmodus: Nederlands (AI output wordt Nederlands).'
          : 'Language mode: English (UK) (AI output will be English).',
    });
    const langSeg = h('div', {
      class: 'sb-segmented',
      style: 'width: 220px; margin-top: 6px;',
      title: 'Taalmodus (bewerken + presenteren)',
    });
    const btnNl = h('button', {
      class: 'sb-segmented-btn',
      type: 'button',
      text: 'NL',
      onclick: () => {
        langMode = 'nl';
        writeLangMode(langMode);
        syncLangUi();
      },
    });
    const btnEn = h('button', {
      class: 'sb-segmented-btn',
      type: 'button',
      text: 'EN',
      onclick: () => {
        langMode = 'en-GB';
        writeLangMode(langMode);
        syncLangUi();
      },
    });
    langSeg.append(btnNl, btnEn);
    const syncLangUi = () => {
      btnNl.classList.toggle(
        'is-active',
        langMode === 'nl'
      );
      btnEn.classList.toggle(
        'is-active',
        langMode === 'en-GB'
      );
      langHelp.textContent =
        langMode === 'nl'
          ? 'Taalmodus: Nederlands (AI output wordt Nederlands).'
          : 'Language mode: English (UK) (AI output will be English).';
    };
    syncLangUi();

    let busy = false;
    let onKey = null;
    const close = () => {
      try {
        if (onKey)
          window.removeEventListener('keydown', onKey);
      } catch {
        // ignore
      }
      backdrop.remove();
    };
    const isDirty = () => !!String(ta.value || '').trim();
    const requestClose = () => {
      if (busy) return;
      if (
        isDirty() &&
        !confirm(
          'Je hebt tekst ingevuld. Wil je de wizard sluiten en je invoer weggooien?'
        )
      ) {
        ta.focus();
        return;
      }
      close();
    };
    const setBusy = (v) => {
      busy = v;
      btnCreate.disabled = busy;
      btnCancel.disabled = busy;
      ta.disabled = busy;
      themeSelect.disabled = busy;
      btnNl.disabled = busy;
      btnEn.disabled = busy;
    };

    const btnCancel = h('button', {
      class: 'btn btn-secondary',
      text: 'Annuleren',
      onclick: requestClose,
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
            body: JSON.stringify({
              raw,
              lang: langMode,
              theme: themeId,
            }),
          });
          close();
          nav?.(
            `/app/${created.id}?lang=${encodeURIComponent(
              langMode
            )}`
          );
        } catch (e) {
          status.textContent = String(e.message || e);
        } finally {
          setBusy(false);
        }
      },
    });

    actions.append(btnCancel, btnCreate);
    modal.append(
      title,
      help,
      themeWrap,
      langSeg,
      langHelp,
      ta,
      status,
      actions
    );
    backdrop.append(modal);
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) requestClose();
    });
    onKey = (e) => {
      if (e.key === 'Escape') requestClose();
    };
    window.addEventListener('keydown', onKey);
    root.append(backdrop);
    ta.focus();
  };

  const openNewPresentationModal = () => {
    const backdrop = h('div', { class: 'modal-backdrop' });
    const modal = h('div', { class: 'modal' });
    const title = h('h2', { text: 'Nieuwe presentatie' });
    const help = h('div', {
      class: 'help',
      text: 'Kies een titel en taal. Daarna ga je direct naar de editor in die taal.',
    });

    const input = h('input', {
      class: 'form-input',
      placeholder: 'Titel…',
      value: '',
      style: 'width:100%; box-sizing:border-box;',
    });

    // Theme is chosen at creation time (no theme switching later).
    let themeId = 'ciiic';
    const themeWrap = h('div', {
      class: 'stack',
      style: 'margin-top: 8px; max-width: 320px;',
    });
    const themeLabel = h('div', {
      class: 'field-label',
      text: 'Thema',
    });
    const themeSelect = h('select', {
      class: 'form-input is-compact',
    });
    themeSelect.append(
      h('option', { value: 'ciiic', text: 'CIIIC' }),
      h('option', { value: 'clicknl', text: 'ClickNL' })
    );
    themeSelect.value = themeId;
    themeSelect.addEventListener('change', () => {
      themeId =
        String(themeSelect.value || 'ciiic') || 'ciiic';
    });
    themeWrap.append(themeLabel, themeSelect);
    // Populate from server so adding themes doesn't require UI changes.
    api('/api/themes')
      .then((resp) => {
        const themes = Array.isArray(resp?.themes)
          ? resp.themes
          : [];
        if (!themes.length) return;
        themeSelect.innerHTML = '';
        for (const t of themes) {
          const id = String(t?.id || '').trim();
          if (!id) continue;
          const label = String(t?.label || id).trim() || id;
          themeSelect.append(
            h('option', { value: id, text: label })
          );
        }
        // Keep current selection if still available; otherwise pick first.
        const wanted = String(themeId || '').trim();
        const hasWanted = Array.from(
          themeSelect.options
        ).some((o) => o.value === wanted);
        themeId = hasWanted
          ? wanted
          : String(
              themeSelect.options?.[0]?.value || 'ciiic'
            ) || 'ciiic';
        themeSelect.value = themeId;
      })
      .catch(() => {});

    let langMode = readLangMode();
    const langSeg = h('div', {
      class: 'sb-segmented is-toggle',
      style: 'width: fit-content; margin-top: 8px;',
      title: 'Taal',
    });
    const btnNl = h('button', {
      class: 'sb-segmented-btn',
      type: 'button',
      text: 'NL',
      onclick: () => {
        langMode = 'nl';
        writeLangMode(langMode);
        syncLangUi();
      },
    });
    const btnEn = h('button', {
      class: 'sb-segmented-btn',
      type: 'button',
      text: 'EN',
      onclick: () => {
        langMode = 'en-GB';
        writeLangMode(langMode);
        syncLangUi();
      },
    });
    langSeg.append(btnNl, btnEn);
    const syncLangUi = () => {
      btnNl.classList.toggle(
        'is-active',
        langMode === 'nl'
      );
      btnEn.classList.toggle(
        'is-active',
        langMode === 'en-GB'
      );
    };
    syncLangUi();

    const status = h('div', {
      class: 'help',
      style: 'min-height:18px; margin-top:8px;',
      text: '',
    });
    const actions = h('div', {
      class: 'row',
      style: 'justify-content:flex-end; margin-top:10px',
    });

    let busy = false;
    let onKey = null;
    const close = () => {
      try {
        if (onKey)
          window.removeEventListener('keydown', onKey);
      } catch {
        // ignore
      }
      backdrop.remove();
    };
    const setBusy = (v) => {
      busy = v;
      btnCancel.disabled = busy;
      btnCreate.disabled = busy;
      input.disabled = busy;
      themeSelect.disabled = busy;
      btnNl.disabled = busy;
      btnEn.disabled = busy;
    };

    const btnCancel = h('button', {
      class: 'btn btn-secondary',
      text: 'Annuleren',
      onclick: () => {
        if (busy) return;
        close();
      },
    });
    const btnCreate = h('button', {
      class: 'btn btn-primary',
      text: 'Maken',
      onclick: async () => {
        const t = String(input.value || '').trim();
        if (!t) {
          status.textContent = 'Vul een titel in.';
          input.focus();
          return;
        }
        const lang = langMode === 'en-GB' ? 'en-GB' : 'nl';
        setBusy(true);
        status.textContent = 'Aanmaken…';
        try {
          const created = await api('/api/presentations', {
            method: 'POST',
            body: JSON.stringify({
              title: t,
              lang,
              theme: themeId,
            }),
          });
          close();
          nav?.(
            `/app/${created.id}?lang=${encodeURIComponent(
              lang
            )}`
          );
        } catch (e) {
          status.textContent = String(e?.message || e);
          setBusy(false);
        }
      },
    });
    actions.append(btnCancel, btnCreate);

    modal.append(
      title,
      help,
      input,
      themeWrap,
      langSeg,
      status,
      actions
    );
    backdrop.append(modal);
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop && !busy) close();
    });
    onKey = (e) => {
      if (e.key === 'Escape' && !busy) close();
      if (e.key === 'Enter' && !busy) btnCreate.click();
    };
    window.addEventListener('keydown', onKey);
    root.append(backdrop);
    input.focus();
  };

  const topbarInner = h('div', {
    class: 'row spread presentation-grid-frame',
    style: 'width:100%',
  });
  const brand = h('div', { class: 'presentation-brand' });
  // Keep CIIIC as the app/overview brand mark for now (separate from slide themes).
  const brandLogo = '/assets/images/logo.svg';
  const brandAlt = 'CIIIC';
  brand.append(
    h('img', {
      class: 'presentation-brand-logo',
      src: brandLogo,
      alt: brandAlt,
    }),
    h('span', {
      class: 'presentation-brand-title',
      text: 'Slides',
    })
  );
  const topbarActions = h('div', {
    class: 'row',
    style: 'flex-wrap:wrap',
  });
  topbarActions.append(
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
      onclick: () => openNewPresentationModal(),
    })
  );
  topbarInner.append(brand, topbarActions);
  shell.append(
    h('div', { class: 'topbar presentation-topbar' }, [
      topbarInner,
    ])
  );

  const panel = h('div', { class: 'panel' });
  panel.append(
    h('div', { class: 'presentation-grid-frame' }, [
      h('h2', {
        class: 'presentation-grid-title',
        text: 'Presentaties',
      }),
    ])
  );
  const listEl = h('div', {
    class: 'list presentation-grid',
  });
  panel.append(
    h('div', { class: 'presentation-grid-frame' }, [listEl])
  );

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
      class: 'list-item presentation-card',
      onclick: () => nav?.(`/app/${p.id}`),
    });

    const thumb = h('div', {
      class: 'thumb',
    });
    detachThumbs.push(
      attachThumbScale(thumb, { virtualWidth: 1600 })
    );
    const showThumbSlide = async (slide, themeId) => {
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
        const theme = await loadThemeById(themeId);
        thumb.append(
          renderSlideElement(slide, {
            mode: 'thumb',
            theme,
          })
        );
      } catch {
        // ignore thumbnail rendering errors; keep the list usable
      }
    };

    // Prefer server-provided firstSlide for speed, but fall back to fetching
    // the presentation so thumbnails always work (and reflect edits).
    if (p.firstSlide) showThumbSlide(p.firstSlide, p.theme);
    else {
      showThumbSlide(null, p.theme);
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
          showThumbSlide(first, full?.theme);
        })
        .catch(() => {
          // ignore
        });
    }

    const hasNl = !!p?.i18n?.hasNl;
    const hasEnGb = !!p?.i18n?.hasEnGb;

    const actionsRow = h('div', {
      class: 'row',
      style:
        'gap:10px; align-items:center; margin-top:10px; flex-wrap:wrap',
    });
    const runTranslate = async ({
      from,
      to,
      btn,
      hint,
    }) => {
      const fromLang =
        from === 'nl' || from === 'en-GB' ? from : null;
      const toLang =
        to === 'nl' || to === 'en-GB' ? to : null;
      if (!fromLang || !toLang || fromLang === toLang)
        return;

      // UX: show busy state while translation runs
      const prevText = btn.textContent;
      btnNl.disabled = true;
      btnEn.disabled = true;
      btnDelete.disabled = true;
      btn.textContent =
        toLang === 'nl' ? 'Bezig…' : 'Translating…';
      if (hint)
        hint.textContent =
          toLang === 'nl' ? 'Vertalen…' : 'Translating…';
      toast.info(
        toLang === 'nl'
          ? 'Bezig met vertalen…'
          : 'Translating…',
        {
          id: `translate-${p.id}`,
          durationMs: 5200,
        }
      );

      try {
        await api(`/api/presentations/${p.id}/translate`, {
          method: 'POST',
          body: JSON.stringify({
            from: fromLang,
            to: toLang,
            overwrite: false,
            // Default is fillMissing=true; keep explicit to make intent clear.
            fillMissing: true,
          }),
        });
        toast.success(
          toLang === 'nl'
            ? 'Vertaling klaar.'
            : 'Translation complete.',
          {
            id: `translate-${p.id}`,
            durationMs: 2400,
          }
        );
        nav?.('/app');
      } catch (err) {
        toast.error(String(err?.message || err), {
          id: `translate-${p.id}`,
        });
        btn.textContent = prevText;
        if (hint) hint.textContent = '';
        btnNl.disabled = false;
        btnEn.disabled = false;
        btnDelete.disabled = false;
      }
    };

    const btnNl = h('button', {
      class: 'btn btn-primary',
      text: hasNl ? 'Bewerk NL' : 'Vertaal → NL',
      onclick: async (e) => {
        e.stopPropagation();
        if (hasNl) {
          nav?.(`/app/${p.id}?lang=nl`);
          return;
        }
        // NL missing: translate from EN if available
        if (!hasEnGb) return;
        await runTranslate({
          from: 'en-GB',
          to: 'nl',
          btn: btnNl,
          hint: nlHint,
        });
      },
    });

    const btnEn = h('button', {
      class: 'btn btn-primary',
      text: hasEnGb ? 'Bewerk EN' : 'Translate → EN',
      onclick: async (e) => {
        e.stopPropagation();
        if (hasEnGb) {
          nav?.(`/app/${p.id}?lang=en-GB`);
          return;
        }
        // EN missing: translate from NL if available
        if (!hasNl) return;
        await runTranslate({
          from: 'nl',
          to: 'en-GB',
          btn: btnEn,
          hint: enHint,
        });
      },
    });

    const btnDelete = h('button', {
      class: 'btn btn-danger',
      text: 'Verwijder',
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
    });

    actionsRow.append(btnNl, btnEn, btnDelete);

    item.append(
      thumb,
      h(
        'div',
        { class: 'stack', style: 'gap:8px; min-width:0' },
        [
          h('div', {
            class: 'presentation-title',
            text: p.title,
          }),
          h('div', {
            class: 'small',
            text: `Gewijzigd: ${fmtDate(p.modified)}`,
          }),
          actionsRow,
        ]
      )
    );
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
