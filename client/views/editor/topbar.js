import { openSettingsModal as openSettingsModalImpl } from './modals/settings-modal.js';
import { openVersionsModal as openVersionsModalImpl } from './modals/versions-modal.js';
import { createUiModeSwitcher } from '../ui-mode-switcher.js';
import { logout } from '../../lib/auth.js';
import { installDismissOnOutside } from '../../lib/dom.js';

export function createEditorTopbar({
  h,
  api,
  toast,
  root,
  nav,
  pres,
  id,
  requestSave,
  isDirty,
  getSelectedSlideId,
  setSelectedSlideId,
  rerenderSlideList,
  rerenderEditor,
  rerenderPreview,
  openTitleModal,
  ensureNotesSession,
  getNotesSessionId,
  onError,
  normalizeLang,
  otherLang,
  topbarPublishEl,
  syncPublishUi,
  openOverlayClosers,
  markDirty,
  setPresenceText,
} = {}) {
  // Optional presence pill (filled by editor controller runtime)
  const presenceEl = h('div', {
    class: 'topbar-presence',
    text: '',
  });
  const setPresence = (t) => {
    const s = String(t || '').trim();
    presenceEl.textContent = s;
    presenceEl.style.display = s ? '' : 'none';
  };
  // allow controller injection as well
  if (typeof setPresenceText === 'function') {
    try {
      setPresenceText(setPresence);
    } catch {
      // ignore
    }
  }
  setPresence('');

  let translateBusy = false;
  const detachers = [];

  const openSettings = () =>
    openSettingsModalImpl({
      h,
      root,
      pres,
      openOverlayClosers,
      markDirty,
      requestSave,
    });

  const ensureVersionBuffers = (lang) => {
    pres.i18n.versions =
      pres.i18n.versions && typeof pres.i18n.versions === 'object'
        ? pres.i18n.versions
        : {};
    return !!pres.i18n.versions[lang];
  };

  const setUrlLangParam = (lang) => {
    const next = normalizeLang(lang);
    if (!next) return;
    try {
      const u = new URL(location.href);
      u.searchParams.set('lang', next);
      history.replaceState(null, '', u.toString());
    } catch {
      // ignore
    }
  };

  const toastStatus = (msg) => {
    const m = String(msg || '').trim();
    if (!m) return;
    const lower = m.toLowerCase();
    if (lower.includes('klaar')) {
      toast.success(m, { id: 'editor-translate', durationMs: 2200 });
      return;
    }
    if (
      lower.includes('kon niet') ||
      lower.includes('afgebroken') ||
      lower.includes('error') ||
      lower.includes('failed')
    ) {
      toast.error(m, { id: 'editor-translate' });
      return;
    }
    toast.info(m, { id: 'editor-translate', durationMs: 5200 });
  };

  const syncLangUi = () => {
    const a = normalizeLang(pres?.i18n?.active) || 'nl';
    btnNl.classList.toggle('is-active', a === 'nl');
    btnEn.classList.toggle('is-active', a === 'en-GB');
  };

  const switchLanguageMode = async (nextLang, { onStatus } = {}) => {
    const next = normalizeLang(nextLang);
    if (!next) return;
    if (next === pres.i18n.active) return;
    if (translateBusy) {
      onStatus?.('Bezig met vertalen…');
      return;
    }
    const prevSelectedSlideId = String(getSelectedSlideId?.() || '');
    if (isDirty?.()) {
      onStatus?.('Eerst opslaan…');
      await requestSave?.();
      if (isDirty?.()) {
        onStatus?.('Kon niet opslaan; taal wisselen afgebroken.');
        return;
      }
    }

    // No implicit creation: user must explicitly translate to create/fill a language.
    if (!ensureVersionBuffers(next)) {
      onStatus?.(
        next === 'nl'
          ? 'Nederlandse versie bestaat nog niet. Gebruik “Vertalen” om die te maken.'
          : 'English version does not exist yet. Use “Vertalen” to create it.'
      );
      return;
    }

    // Always fetch the authoritative language projection from the server when switching.
    // This avoids stale local buffers (especially when background translation updated the other lang).
    try {
      const refreshed = await api?.(
        `/api/presentations/${id}?lang=${encodeURIComponent(next)}`
      );
      pres.i18n = refreshed.i18n;
      pres.title = refreshed.title;
      pres.slides = refreshed.slides;
      pres.theme = refreshed.theme;
    } catch (e) {
      onStatus?.(String(e?.message || e));
      return;
    }

    pres.i18n.active = next;
    pres.i18n.dominant = next;
    pres.i18n.versions[next].title = pres.title;
    pres.i18n.versions[next].slides = pres.slides;
    if (topbarTitleEl) {
      topbarTitleEl.textContent = pres.title;
      topbarTitleEl.title = pres.title;
    }

    // Keep the same slide selected across language switches when possible.
    const sameSlideExists = prevSelectedSlideId
      ? (pres.slides || []).some((s) => s?.id === prevSelectedSlideId)
      : false;
    setSelectedSlideId?.(
      sameSlideExists ? prevSelectedSlideId : pres.slides?.[0]?.id || null
    );
    setUrlLangParam(next);
    rerenderSlideList?.();
    rerenderEditor?.();
    rerenderPreview?.();
    syncLangUi();
    onStatus?.('');
  };

  const translateOtherLanguage = async ({ onStatus } = {}) => {
    const from = normalizeLang(pres.i18n.active) || 'nl';
    const to = otherLang(from);
    const overwrite = !!pres.i18n.versions?.[to];
    if (overwrite) {
      const ok = confirm(
        `De ${to === 'nl' ? 'Nederlandse' : 'Engelse (UK)'} versie bestaat al. Overschrijven?`
      );
      if (!ok) return;
    }
    if (isDirty?.()) {
      onStatus?.('Eerst opslaan…');
      await requestSave?.();
      if (isDirty?.()) {
        onStatus?.('Kon niet opslaan; vertalen afgebroken.');
        return;
      }
    }
    onStatus?.('Bezig met vertalen…');
    try {
      translateBusy = true;
      const backdrop = h('div', { class: 'modal-backdrop' });
      const modal = h('div', { class: 'modal' });
      modal.append(
        h('h2', { text: 'Vertalen…' }),
        h('div', {
          class: 'help is-mt-8',
          text: 'Even geduld. Je kunt de editor gebruiken zodra de vertaling klaar is.',
        })
      );
      backdrop.append(modal);
      root.append(backdrop);

      const resp = await api?.(`/api/presentations/${id}/translate`, {
        method: 'POST',
        body: JSON.stringify({
          from,
          to,
          overwrite,
          fillMissing: !overwrite,
        }),
      });
      const updated = resp?.presentation;
      if (updated?.i18n) pres.i18n = updated.i18n;
      onStatus?.('Vertaling klaar.');
      try {
        backdrop.remove();
      } catch {}
    } catch (e) {
      onStatus?.(String(e?.message || e));
    } finally {
      translateBusy = false;
    }
  };

  const langSeg = h('div', {
    class: 'sb-segmented is-toggle is-compact',
    title: 'Taalmodus (bewerken + presenteren)',
  });
  const btnNl = h('button', {
    class: 'sb-segmented-btn',
    type: 'button',
    text: 'NL',
    onclick: () =>
      switchLanguageMode('nl', { onStatus: toastStatus }).catch((e) =>
        onError?.(e)
      ),
  });
  const btnEn = h('button', {
    class: 'sb-segmented-btn',
    type: 'button',
    text: 'EN',
    onclick: () =>
      switchLanguageMode('en-GB', { onStatus: toastStatus }).catch((e) =>
        onError?.(e)
      ),
  });
  langSeg.append(btnNl, btnEn);

  const uiMode = createUiModeSwitcher({ h });
  detachers.push(uiMode.detach);

  // Title in topbar: truncated, clickable, opens modal.
  const topbarTitleEl = h('button', {
    class: 'topbar-pres-title',
    type: 'button',
    title: pres.title,
    onclick: () => openTitleModal?.({ mode: 'edit' }),
  });
  topbarTitleEl.append(
    h('span', { text: pres.title }),
    h('span', { text: '✎', 'aria-hidden': 'true' })
  );

  const btnTranslateOther = h('button', {
    class: 'dropdown-item',
    type: 'button',
    text: 'Vertalen',
    title:
      'Maak (of ververs) de andere taalversie zodat follow-along en wisselen klaar staan.',
    onclick: () =>
      translateOtherLanguage({ onStatus: toastStatus }).catch((e) => onError?.(e)),
  });

  const btnVersions = h('button', {
    class: 'dropdown-item',
    type: 'button',
    text: 'Versies…',
    onclick: () =>
      openVersionsModalImpl({
        h,
        api,
        root,
        pres,
        id,
        requestSave,
        isDirty,
        openOverlayClosers,
      }),
  });

  const btnShareToWorkspace = h('button', {
    class: 'dropdown-item',
    type: 'button',
    text: 'Delen met workspace…',
    title:
      'Maak deze presentatie beschikbaar voor iedereen in de workspace (zonder realtime samenwerking).',
    onclick: async () => {
      if (String(pres?.scope || 'private') === 'workspace') {
        toast.info('Deze presentatie is al gedeeld met de workspace.', {
          id: 'share-workspace',
          durationMs: 2400,
        });
        return;
      }

      if (isDirty?.()) {
        toast.info('Eerst opslaan…', { id: 'share-workspace', durationMs: 5200 });
        await requestSave?.();
        if (isDirty?.()) {
          toast.error('Kon niet opslaan; delen afgebroken.', {
            id: 'share-workspace',
          });
          return;
        }
      }

      const ok = confirm(
        `"${pres?.title || 'Deze presentatie'}" delen met de workspace? Iedereen in de workspace kan dit daarna bewerken.`
      );
      if (!ok) return;

      try {
        const updated = await api(`/api/presentations/${id}/scope`, {
          method: 'PATCH',
          headers: {
            'If-Match': String(Number(pres?.revision) || 1),
          },
          body: JSON.stringify({ scope: 'workspace' }),
        });
        // Keep local in sync without marking dirty (server already persisted).
        if (updated && typeof updated === 'object') {
          if (typeof updated.scope === 'string') pres.scope = updated.scope;
          if (typeof updated.revision === 'number') pres.revision = updated.revision;
          if (typeof updated.updatedBy === 'string') pres.updatedBy = updated.updatedBy;
        }
        toast.success('Gedeeld met workspace.', {
          id: 'share-workspace',
          durationMs: 2200,
        });
        rerenderSlideList?.();
        rerenderEditor?.();
        rerenderPreview?.();
      } catch (e) {
        toast.error(String(e?.message || e), { id: 'share-workspace' });
      }
    },
  });

  const btnSettings = h('button', {
    class: 'dropdown-item',
    type: 'button',
    text: 'Instellingen',
    onclick: () => openSettings(),
  });

  // Quick access: deck settings are used often while iterating (e.g. presenter transitions),
  // so keep them one click away.
  const btnSettingsQuick = h('button', {
    class: 'btn btn-secondary btn-icon',
    type: 'button',
    text: '⚙',
    title: 'Instellingen',
    'aria-label': 'Instellingen',
    onclick: () => openSettings(),
  });

  const btnLogout = h('button', {
    class: 'dropdown-item is-danger',
    type: 'button',
    text: 'Uitloggen',
    onclick: async () => {
      try {
        await logout();
      } catch {
        // ignore
      }
      nav?.('/login');
    },
  });

  const moreDetails = h('details', { class: 'dropdown' });
  const moreSummary = h(
    'summary',
    {
      class: 'btn btn-secondary btn-icon dropdown-trigger',
      title: 'Meer opties',
      'aria-label': 'Meer opties',
    },
    [
      h('span', { text: '⋯', 'aria-hidden': 'true' }),
    ]
  );
  const moreMenu = h('div', { class: 'dropdown-menu dropdown-menu-right' }, [
    btnTranslateOther,
    btnVersions,
    // Phase 1: "workspace sharing" is a deck-level action; keep it out of the list UI.
    btnShareToWorkspace,
    btnSettings,
    h('div', { class: 'dropdown-sep' }),
    btnLogout,
  ]);
  moreDetails.append(moreSummary, moreMenu);

  // Close the "more" menu on outside click / Escape (capture-phase; robust against stopPropagation()).
  detachers.push(
    installDismissOnOutside({
      rootEl: moreDetails,
      isOpen: () => !!moreDetails.open,
      close: () => {
        moreDetails.open = false;
      },
    })
  );

  // Ensure menu items close the dropdown before executing actions.
  const closeMoreOnClick = (btn) => {
    const prev = btn.onclick;
    btn.onclick = (e) => {
      try {
        moreDetails.open = false;
      } catch {
        // ignore
      }
      return prev?.(e);
    };
  };
  closeMoreOnClick(btnTranslateOther);
  closeMoreOnClick(btnVersions);
  closeMoreOnClick(btnShareToWorkspace);
  closeMoreOnClick(btnSettings);
  closeMoreOnClick(btnLogout);

  const topbarEl = h('div', { class: 'topbar' }, [
    h('button', {
      class: 'btn btn-secondary btn-icon',
      'aria-label': 'Terug',
      title: 'Terug',
      text: '←',
      onclick: () => nav?.('/app'),
    }),
    topbarTitleEl,
    langSeg,
    uiMode.el,
    h('div', { class: 'title-input' }, [presenceEl]),
    topbarPublishEl,
    btnSettingsQuick,
    h('button', {
      class: 'btn btn-primary',
      text: 'Presenteren',
      onclick: async () => {
        // Ensure presenter opens with the latest deck-level settings (like transitions),
        // otherwise users can toggle a setting and immediately open a presenter tab that
        // still reflects the previous saved state.
        if (isDirty?.()) {
          toast.info('Eerst opslaan…', {
            id: 'editor-present',
            durationMs: 5200,
          });
          await requestSave?.();
          if (isDirty?.()) {
            toast.error('Kon niet opslaan; presenteren afgebroken.', {
              id: 'editor-present',
            });
            return;
          }
        }

        const sid = getSelectedSlideId?.();
        const idx = (pres.slides || []).findIndex((s) => s.id === sid);
        const slideId = idx >= 0 ? pres.slides[idx].id : null;
        const u = new URL(`/present/${id}`, location.origin);
        if (slideId) u.searchParams.set('slideId', slideId);
        if (pres?.i18n?.active === 'nl' || pres?.i18n?.active === 'en-GB')
          u.searchParams.set('lang', pres.i18n.active);
        window.open(u.pathname + u.search, '_blank', 'noopener,noreferrer');

        // If publish state changed elsewhere, keep UI consistent.
        try {
          syncPublishUi?.();
        } catch {
          // ignore
        }
      },
    }),
    h('button', {
      class: 'btn btn-secondary',
      text: 'Notes (QR)',
      title:
        'Maak/hergebruik een notes-sessie en toon de QR-code (vooraf, zonder te presenteren)',
      onclick: () => {
        const existing = getNotesSessionId?.();
        if (existing) {
          const u = new URL(`/notes-join/${existing}`, location.origin);
          window.open(u.pathname + u.search, '_blank', 'noopener,noreferrer');
          return;
        }

        // Safari blocks popups if window.open happens after an await. Open a blank
        // tab synchronously, then navigate it once the session is ready.
        const w = window.open('about:blank', '_blank');
        try {
          if (w) w.opener = null;
        } catch {}

        ensureNotesSession?.()
          .then((sid) => {
            const u = new URL(`/notes-join/${sid}`, location.origin);
            const path = u.pathname + u.search;
            try {
              if (w && !w.closed) w.location.href = path;
              else window.open(path, '_blank', 'noopener,noreferrer');
            } catch {
              // Last-resort: hard navigate the current tab.
              location.href = path;
            }
          })
          .catch((e) => {
            try {
              if (w && !w.closed) w.close();
            } catch {}
            // eslint-disable-next-line no-alert
            alert(String(e?.message || e));
          });
      },
    }),
    moreDetails,
  ]);

  // Warm the notes session in the background so the first click is instant.
  // Errors are non-fatal; the click handler can still retry.
  ensureNotesSession?.().catch(() => {});

  syncLangUi();

  const detach = () => {
    for (const d of detachers) {
      try {
        if (typeof d === 'function') d();
      } catch {
        // ignore
      }
    }
  };

  return { topbarEl, topbarTitleEl, syncLangUi, detach };
}


