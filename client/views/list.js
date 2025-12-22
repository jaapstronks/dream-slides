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
import { createUiModeSwitcher } from './ui-mode-switcher.js';
import { openAiWizard } from './list/modals/ai-wizard.js';
import { openNewPresentationModal } from './list/modals/new-presentation.js';
import { getFeatures } from '../lib/features.js';

export async function renderList(root, { nav, user } = {}) {
  const features = getFeatures() || {};
  const shell = h('div', { class: 'app-shell' });
  const detachThumbs = [];
  const aborters = [];
  const detachers = [];
  const importInput = h('input', {
    type: 'file',
    accept: 'application/json,.json',
    class: 'is-hidden',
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

  const openAiWizardModal = () =>
    openAiWizard({
      h,
      api,
      root,
      nav,
      readLangMode,
      writeLangMode,
    });

  const openNewPresentationModalWrapper = () =>
    openNewPresentationModal({
      h,
      api,
      root,
      nav,
      readLangMode,
      writeLangMode,
    });

  const topbarInner = h('div', {
    class: 'row spread presentation-grid-frame',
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
    class: 'row is-wrap',
  });
  const uiMode = createUiModeSwitcher({ h });
  detachers.push(uiMode.detach);
  topbarActions.append(
    uiMode.el,
    features.disableAi
      ? null
      : h('button', {
          class: 'btn btn-secondary',
          text: 'AI-wizard',
          onclick: () => openAiWizardModal(),
        }),
    h('button', {
      class: 'btn btn-secondary',
      text: 'JSON importeren',
      onclick: () => importInput.click(),
    }),
    h('button', {
      class: 'btn btn-primary',
      text: 'Nieuw maken',
      onclick: () => openNewPresentationModalWrapper(),
    }),
    h('button', {
      class: 'btn btn-secondary btn-logout is-ml-auto',
      text: 'Uitloggen',
      onclick: async () => {
        await logout();
        nav?.('/login');
      },
    })
  );
  topbarInner.append(brand, topbarActions);
  shell.append(
    h('div', { class: 'topbar presentation-topbar' }, [
      topbarInner,
    ])
  );

  const panel = h('div', {
    class: 'panel presentation-list-panel',
  });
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
            class: 'help thumb-overlay is-muted',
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
          class: 'help thumb-overlay is-bottom',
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
      class: 'row is-wrap presentation-card-actions',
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
      class: hasNl
        ? 'btn btn-primary'
        : 'btn btn-secondary',
      text: hasNl ? 'Bewerk NL' : 'Vertaal → NL',
      disabled: !!features.disableAi && !hasNl,
      onclick: async (e) => {
        e.stopPropagation();
        if (features.disableAi) return;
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
      class: hasEnGb
        ? 'btn btn-primary'
        : 'btn btn-secondary',
      text: hasEnGb ? 'Bewerk EN' : 'Translate → EN',
      disabled: !!features.disableAi && !hasEnGb,
      onclick: async (e) => {
        e.stopPropagation();
        if (features.disableAi) return;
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
        { class: 'stack is-gap-sm presentation-card-meta' },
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
    for (const d of detachers) {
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
