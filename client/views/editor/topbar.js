import { openSettingsModal as openSettingsModalImpl } from './modals/settings-modal.js';
import { openVersionsModal as openVersionsModalImpl } from './modals/versions-modal.js';
import { createUiModeSwitcher } from '../ui-mode-switcher.js';
import {
  getUiModePreference,
  setUiModePreference,
} from '../../lib/ui-mode.js';
import { logout } from '../../lib/auth.js';
import { createEditorTopbarMoreMenu } from './topbar/more-menu.js';
import { getSupportedLangs, isSupportedLang } from '../../lib/i18n.js';
import { t } from '../../lib/ui-i18n.js';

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

  const toastStatus = (payload) => {
    const p =
      typeof payload === 'string'
        ? { level: 'info', msg: payload }
        : payload && typeof payload === 'object'
          ? payload
          : null;
    const msg = String(p?.msg || '').trim();
    if (!msg) return;
    const level = p?.level === 'success' || p?.level === 'error' ? p.level : 'info';
    const durationMs = typeof p?.durationMs === 'number' ? p.durationMs : 5200;
    if (level === 'success') toast.success(msg, { id: 'editor-translate', durationMs });
    else if (level === 'error') toast.error(msg, { id: 'editor-translate' });
    else toast.info(msg, { id: 'editor-translate', durationMs });
  };

  const syncLangUi = () => {
    const a = normalizeLang(pres?.i18n?.active) || 'nl';
    btnNl.classList.toggle('is-active', a === 'nl');
    btnEn.classList.toggle('is-active', a === 'en-GB');
  };

  const switchLanguageMode = async (nextLang, { onStatus } = {}) => {
    const next = normalizeLang(nextLang);
    if (!next) return;
    if (!isSupportedLang(next) && next !== pres?.i18n?.active) {
      onStatus?.({
        level: 'info',
        msg: t(
          'editor.lang.disabledByAdmin',
          'This language is disabled in admin settings.'
        ),
      });
      return;
    }
    if (next === pres.i18n.active) return;
    if (translateBusy) {
      onStatus?.({ level: 'info', msg: t('editor.translate.busy', 'Translating…') });
      return;
    }
    const prevSelectedSlideId = String(getSelectedSlideId?.() || '');
    if (isDirty?.()) {
      onStatus?.({ level: 'info', msg: t('common.savingFirst', 'Saving first…') });
      await requestSave?.();
      if (isDirty?.()) {
        onStatus?.({
          level: 'error',
          msg: t(
            'editor.lang.switchAborted',
            'Could not save; language switch aborted.'
          ),
        });
        return;
      }
    }

    // No implicit creation: user must explicitly translate to create/fill a language.
    if (!ensureVersionBuffers(next)) {
      onStatus?.(
        next === 'nl'
          ? {
              level: 'info',
              msg: t(
                'editor.lang.noNlYet',
                'Dutch version does not exist yet. Use “Translate” to create it.'
              ),
            }
          : {
              level: 'info',
              msg: t(
                'editor.lang.noEnYet',
                'English version does not exist yet. Use “Translate” to create it.'
              ),
            }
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
    onStatus?.({ level: 'info', msg: '' });
  };

  const translateOtherLanguage = async ({ onStatus } = {}) => {
    const from = normalizeLang(pres.i18n.active) || 'nl';
    const to = otherLang(from);
    if (!to) {
      onStatus?.({
        level: 'info',
        msg: t(
          'editor.translate.disabled',
          'Translation is disabled (only one language enabled).'
        ),
      });
      return;
    }
    const overwrite = !!pres.i18n.versions?.[to];
    if (overwrite) {
      const ok = confirm(
        t(
          'editor.translate.overwriteConfirm',
          'The {lang} version already exists. Overwrite?',
          { lang: to === 'nl' ? 'NL' : 'EN' }
        )
      );
      if (!ok) return;
    }
    if (isDirty?.()) {
      onStatus?.({ level: 'info', msg: t('common.savingFirst', 'Saving first…') });
      await requestSave?.();
      if (isDirty?.()) {
        onStatus?.({
          level: 'error',
          msg: t(
            'editor.translate.abortedSaveFailed',
            'Could not save; translation aborted.'
          ),
        });
        return;
      }
    }
    onStatus?.({ level: 'info', msg: t('editor.translate.busy', 'Translating…') });
    try {
      translateBusy = true;
      const backdrop = h('div', { class: 'modal-backdrop' });
      const modal = h('div', { class: 'modal' });
      modal.append(
        h('h2', { text: t('editor.translate.modalTitle', 'Translating…') }),
        h('div', {
          class: 'help is-mt-8',
          text: t(
            'editor.translate.modalHelp',
            'Please wait. You can keep using the editor once translation is done.'
          ),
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
      onStatus?.({ level: 'success', msg: t('editor.translate.done', 'Translation ready.') });
      try {
        backdrop.remove();
      } catch {}
    } catch (e) {
      onStatus?.(String(e?.message || e));
    } finally {
      translateBusy = false;
    }
  };

  // Popover for "version does not exist" message
  const langPopoverMsg = h('div', { class: 'lang-popover-msg' });
  const langPopoverBtn = h('button', {
    class: 'btn btn-primary btn-sm lang-popover-btn',
    type: 'button',
    text: t('editor.translate', 'Translate'),
  });
  const langPopover = h('div', { class: 'lang-popover' }, [langPopoverMsg, langPopoverBtn]);
  let langPopoverTimeout = null;
  const showLangPopover = (msg) => {
    if (langPopoverTimeout) clearTimeout(langPopoverTimeout);
    langPopoverMsg.textContent = msg;
    langPopover.classList.add('is-visible');
    langPopoverTimeout = setTimeout(() => {
      langPopover.classList.remove('is-visible');
    }, 6000);
  };
  const hideLangPopover = () => {
    if (langPopoverTimeout) clearTimeout(langPopoverTimeout);
    langPopover.classList.remove('is-visible');
  };
  langPopoverBtn.onclick = () => {
    hideLangPopover();
    translateOtherLanguage({ onStatus: toastStatus });
  };

  const langSegWrapper = h('div', { class: 'lang-seg-wrapper' });
  const langSeg = h('div', {
    class: 'sb-segmented is-toggle is-compact',
    title: t('editor.langMode.title', 'Language mode (edit + present)'),
  });
  const btnNl = h('button', {
    class: 'sb-segmented-btn',
    type: 'button',
    text: 'NL',
    onclick: () =>
      switchLanguageMode('nl', {
        onStatus: (s) => {
          // Show popover for "does not exist" messages, toast for others
          if (s?.msg?.includes('does not exist') || s?.msg?.includes('bestaat nog niet')) {
            showLangPopover(s.msg);
          } else {
            hideLangPopover();
            toastStatus(s);
          }
        },
      }).catch((e) => onError?.(e)),
  });
  const btnEn = h('button', {
    class: 'sb-segmented-btn',
    type: 'button',
    text: 'EN',
    onclick: () =>
      switchLanguageMode('en-GB', {
        onStatus: (s) => {
          // Show popover for "does not exist" messages, toast for others
          if (s?.msg?.includes('does not exist') || s?.msg?.includes('bestaat nog niet')) {
            showLangPopover(s.msg);
          } else {
            hideLangPopover();
            toastStatus(s);
          }
        },
      }).catch((e) => onError?.(e)),
  });
  langSeg.append(btnNl, btnEn);
  langSegWrapper.append(langSeg, langPopover);
  const supported = new Set(getSupportedLangs());
  const active = normalizeLang(pres?.i18n?.active);
  btnNl.hidden = !(supported.has('nl') || active === 'nl');
  btnEn.hidden = !(supported.has('en-GB') || active === 'en-GB');
  btnNl.disabled = !supported.has('nl');
  btnEn.disabled = !supported.has('en-GB');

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

  // Quick access: deck settings are used often while iterating (e.g. presenter transitions),
  // so keep them one click away.
  const btnSettingsQuick = h('button', {
    class: 'btn btn-secondary btn-icon topbar-settings-btn',
    type: 'button',
    text: '⚙',
    title: t('common.settings', 'Settings'),
    'aria-label': t('common.settings', 'Settings'),
    onclick: () => openSettings(),
  });

  // Cycle through theme modes: system → light → dark → system
  const toggleTheme = () => {
    const current = getUiModePreference();
    const next = current === 'system' ? 'light' : current === 'light' ? 'dark' : 'system';
    setUiModePreference(next);
  };

  // Notes QR handler for responsive overflow
  const openNotesQr = () => {
    const existing = getNotesSessionId?.();
    if (existing) {
      const u = new URL(`/notes-join/${existing}`, location.origin);
      window.open(u.pathname + u.search, '_blank', 'noopener,noreferrer');
      return;
    }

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
  };

  const moreMenu = createEditorTopbarMoreMenu({
    h,
    root,
    toast,
    api,
    pres,
    id,
    requestSave,
    isDirty,
    rerenderSlideList,
    rerenderEditor,
    rerenderPreview,
    openOverlayClosers,
    openSettings,
    onError,
    nav,
    onTranslateOther: () => translateOtherLanguage({ onStatus: toastStatus }),
    canTranslate: !!otherLang(normalizeLang(pres?.i18n?.active) || 'nl'),
    onVersions: () =>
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
    onLogout: () => logout(),
    // Responsive overflow handlers
    onToggleTheme: toggleTheme,
    onNotesQr: openNotesQr,
  });
  detachers.push(moreMenu.detach);
  const moreDetails = moreMenu.el;

  const topbarEl = h('div', { class: 'topbar' }, [
    h('button', {
      class: 'btn btn-secondary btn-icon',
      'aria-label': t('common.back', 'Back'),
      title: t('common.back', 'Back'),
      text: '←',
      onclick: () => nav?.('/app'),
    }),
    topbarTitleEl,
    langSegWrapper,
    uiMode.el,
    h('div', { class: 'title-input' }, [presenceEl]),
    topbarPublishEl,
    btnSettingsQuick,
    h('button', {
      class: 'btn btn-primary',
      text: t('editor.present', 'Present'),
      onclick: async () => {
        // Ensure presenter opens with the latest deck-level settings (like transitions),
        // otherwise users can toggle a setting and immediately open a presenter tab that
        // still reflects the previous saved state.
        if (isDirty?.()) {
          toast.info(t('common.savingFirst', 'Saving first…'), {
            id: 'editor-present',
            durationMs: 5200,
          });
          await requestSave?.();
          if (isDirty?.()) {
            toast.error(t('editor.present.abortedSaveFailed', 'Could not save; presenting aborted.'), {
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
      class: 'btn btn-secondary topbar-notes-qr-btn',
      text: t('editor.notesQr', 'Notes (QR)'),
      title:
        t(
          'editor.notesQr.title',
          'Create/reuse a notes session and show the QR code (ahead of time, without presenting).'
        ),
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


