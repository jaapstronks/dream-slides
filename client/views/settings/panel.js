import { toast } from '../../lib/toast.js';
import {
  defaultLang,
  getSupportedLangs,
  readLangMode,
  setSupportedLangs,
  writeLangMode,
} from '../../lib/i18n.js';
import {
  fetchUiLocaleManifest,
  getUiLocale,
  setUiLocale,
  t,
} from '../../lib/ui-i18n.js';
import {
  fetchAppSettings,
  fetchMySettings,
  invalidateSettingsCache,
  updateAppSettings,
  updateMySettings,
} from '../../lib/settings.js';

export async function createSettingsPanel({
  h,
  user,
  hideTitle = false,
  onDone,
} = {}) {
  const title = h('h2', { text: t('settings.title', 'Settings') });
  const help = h('div', {
    class: 'help',
    text: t(
      'settings.help',
      'Profile and UI language are stored per user. Slide language support is managed centrally (admin).'
    ),
  });

  const profileCard = h('div', { class: 'stack editor-card' });
  profileCard.append(
    h('div', { class: 'field-label', text: t('settings.profile.title', 'Profile') })
  );
  const profileName = h('input', {
    class: 'form-input settings-compact-control',
    placeholder: t('settings.profile.placeholder', 'Display name (optional)'),
    value: '',
  });
  const profileHint = h('div', {
    class: 'help',
    text: t(
      'settings.profile.hint',
      'Used as your name in the app (instead of the auth name).'
    ),
  });
  profileCard.append(profileName, profileHint);

  const uiLocaleCard = h('div', { class: 'stack editor-card' });
  uiLocaleCard.append(
    h('div', {
      class: 'field-label',
      text: t('settings.uiLocale.title', 'Application language'),
    })
  );
  const uiLocaleSelect = h('select', { class: 'form-input settings-compact-control' });
  const uiLocaleHint = h('div', {
    class: 'help',
    text: t(
      'settings.uiLocale.hint',
      "The language of this application's interface, unrelated to the language used in slides."
    ),
  });
  uiLocaleCard.append(uiLocaleSelect, uiLocaleHint);

  const langCard = h('div', { class: 'stack editor-card' });
  langCard.append(
    h('div', {
      class: 'field-label',
      text: t('settings.slideLangMode.title', 'Slides language mode'),
    })
  );
  const langSeg = h('div', {
    class: 'sb-segmented is-toggle',
    title: t(
      'settings.slideLangMode.titleHint',
      'Language mode (default for new presentations and AI)'
    ),
  });
  let langMode = readLangMode();
  const btnNl = h('button', {
    class: 'sb-segmented-btn',
    type: 'button',
    text: t('settings.langMode.nl', 'NL'),
    onclick: () => {
      langMode = 'nl';
      syncLangUi();
    },
  });
  const btnEn = h('button', {
    class: 'sb-segmented-btn',
    type: 'button',
    text: t('settings.langMode.en', 'EN'),
    onclick: () => {
      langMode = 'en-GB';
      syncLangUi();
    },
  });
  langSeg.append(btnNl, btnEn);
  const langHint = h('div', {
    class: 'help',
    text: t(
      'settings.slideLangMode.hint',
      'Used for the editor’s “language mode”, AI output, and slide translation tools.'
    ),
  });
  langCard.append(langSeg, langHint);

  const adminCard = h('div', {
    class: 'stack editor-card',
    style: user?.isAdmin ? '' : 'display:none;',
  });
  adminCard.append(
    h('div', {
      class: 'field-label',
      text: t(
        'settings.admin.supportedSlideLangs.title',
        'Admin: supported slide languages'
      ),
    })
  );
  const adminHint = h('div', {
    class: 'help',
    text: t(
      'settings.admin.supportedSlideLangs.hint',
      'This controls which languages are visible/usable in language mode and translation.'
    ),
  });
  const adminRow = h('div', { class: 'row is-wrap' });
  const chkNl = h('label', { class: 'row is-wrap', style: 'gap:10px;' }, [
    h('input', { type: 'checkbox' }),
    h('span', { text: t('settings.langMode.nl', 'NL') }),
  ]);
  const chkEn = h('label', { class: 'row is-wrap', style: 'gap:10px;' }, [
    h('input', { type: 'checkbox' }),
    h('span', { text: 'EN (UK)' }),
  ]);
  adminRow.append(chkNl, chkEn);
  adminCard.append(adminHint, adminRow);

  // Admin: webhooks
  const webhooksTitle = h('div', {
    class: 'field-label',
    style: 'margin-top:10px;',
    text: t('settings.admin.webhooks.title', 'Admin: webhooks'),
  });
  const webhooksHint = h('div', {
    class: 'help',
    text: t(
      'settings.admin.webhooks.hint',
      'Configure webhook URLs to receive POSTed JSON payloads when certain events happen.'
    ),
  });
  const webhookMovedLabel = h('div', {
    class: 'field-label',
    text: t(
      'settings.admin.webhooks.movedToWorkspace.title',
      'When a presentation is shared to the workspace'
    ),
  });
  const webhookMovedInput = h('input', {
    class: 'form-input',
    placeholder: 'https://…',
    value: '',
  });
  const webhookMovedHint = h('div', {
    class: 'help',
    text: t(
      'settings.admin.webhooks.movedToWorkspace.hint',
      'Event: presentation.moved_to_workspace'
    ),
  });

  const webhookPublishedLabel = h('div', {
    class: 'field-label',
    text: t(
      'settings.admin.webhooks.published.title',
      'When a presentation is published'
    ),
  });
  const webhookPublishedInput = h('input', {
    class: 'form-input',
    placeholder: 'https://…',
    value: '',
  });
  const webhookPublishedHint = h('div', {
    class: 'help',
    text: t(
      'settings.admin.webhooks.published.hint',
      'Event: presentation.published'
    ),
  });

  adminCard.append(
    webhooksTitle,
    webhooksHint,
    webhookMovedLabel,
    webhookMovedInput,
    webhookMovedHint,
    webhookPublishedLabel,
    webhookPublishedInput,
    webhookPublishedHint
  );

  const actions = h('div', { class: 'row is-end is-mt-8' });
  const btnSave = h('button', {
    class: 'btn btn-primary',
    text: t('common.save', 'Save'),
  });
  actions.append(btnSave);

  const cards = h('div', { class: 'settings-cards' }, [
    profileCard,
    uiLocaleCard,
    langCard,
    adminCard,
  ]);

  const el = h('div', { class: 'settings-panel-content' });
  if (!hideTitle) el.append(title);
  el.append(help, cards, actions);

  const syncLangUi = () => {
    btnNl.classList.toggle('is-active', langMode === 'nl');
    btnEn.classList.toggle('is-active', langMode === 'en-GB');
    btnNl.setAttribute('aria-pressed', langMode === 'nl' ? 'true' : 'false');
    btnEn.setAttribute('aria-pressed', langMode === 'en-GB' ? 'true' : 'false');
  };

  const applySupportedUi = (supportedList) => {
    const supported = new Set(Array.isArray(supportedList) ? supportedList : []);
    const hasNl = supported.has('nl');
    const hasEn = supported.has('en-GB');
    btnNl.hidden = !hasNl;
    btnEn.hidden = !hasEn;
    btnNl.disabled = !hasNl;
    btnEn.disabled = !hasEn;
    langSeg.style.display = hasNl && hasEn ? '' : 'none';
    if (!hasNl && !hasEn) {
      // Should never happen (client i18n enforces at least one), but keep UI safe.
      langMode = 'nl';
    } else if (langMode === 'nl' && !hasNl) {
      langMode = hasEn ? 'en-GB' : defaultLang();
    } else if (langMode === 'en-GB' && !hasEn) {
      langMode = hasNl ? 'nl' : defaultLang();
    }
    syncLangUi();
  };

  // Load current settings
  let busy = false;
  const setBusy = (v) => {
    busy = v;
    btnSave.disabled = busy;
    profileName.disabled = busy;
    uiLocaleSelect.disabled = busy;
    btnNl.disabled = busy || btnNl.disabled;
    btnEn.disabled = busy || btnEn.disabled;
    if (user?.isAdmin) {
      chkNl.querySelector('input').disabled = busy;
      chkEn.querySelector('input').disabled = busy;
      webhookMovedInput.disabled = busy;
      webhookPublishedInput.disabled = busy;
    }
  };

  try {
    const [my, app] = await Promise.all([fetchMySettings(), fetchAppSettings()]);
    profileName.value = String(my?.profile?.name || '');
    if (typeof my?.uiLang === 'string') langMode = my.uiLang;
    const myUiLocale =
      typeof my?.uiLocale === 'string' ? my.uiLocale : getUiLocale();

    const supportedSlideLangs = Array.isArray(app?.supportedSlideLangs)
      ? app.supportedSlideLangs
      : getSupportedLangs();
    applySupportedUi(supportedSlideLangs);

    if (user?.isAdmin) {
      chkNl.querySelector('input').checked = supportedSlideLangs.includes('nl');
      chkEn.querySelector('input').checked =
        supportedSlideLangs.includes('en-GB');
      const wh = app?.webhooks && typeof app.webhooks === 'object'
        ? app.webhooks
        : {};
      webhookMovedInput.value = String(wh?.presentationMovedToWorkspaceUrl || '');
      webhookPublishedInput.value = String(wh?.presentationPublishedUrl || '');
    }

    // UI locale selector options
    const manifest = await fetchUiLocaleManifest();
    const locales = Array.isArray(manifest?.locales) ? manifest.locales : [];
    uiLocaleSelect.innerHTML = '';
    if (!locales.length) {
      uiLocaleSelect.append(
        h('option', { value: 'en', text: 'English' }),
        h('option', { value: 'nl', text: 'Nederlands' })
      );
    } else {
      for (const l of locales) {
        const id = String(l?.id || '').trim();
        const label = String(l?.label || '').trim();
        if (!id || !label) continue;
        uiLocaleSelect.append(h('option', { value: id, text: label }));
      }
    }
    uiLocaleSelect.value = String(myUiLocale || 'en');
  } catch (e) {
    toast.error(String(e?.message || e), { id: 'settings-load' });
  }

  btnSave.addEventListener('click', async () => {
    if (busy) return;
    setBusy(true);
    try {
      // Admin (optional)
      if (user?.isAdmin) {
        const nextSupported = [];
        if (chkNl.querySelector('input').checked) nextSupported.push('nl');
        if (chkEn.querySelector('input').checked) nextSupported.push('en-GB');
        const presentationMovedToWorkspaceUrl = String(
          webhookMovedInput.value || ''
        ).trim();
        const presentationPublishedUrl = String(
          webhookPublishedInput.value || ''
        ).trim();
        const updatedApp = await updateAppSettings({
          supportedSlideLangs: nextSupported,
          webhooks: {
            presentationMovedToWorkspaceUrl,
            presentationPublishedUrl,
          },
        });
        const supportedSlideLangs = Array.isArray(updatedApp?.supportedSlideLangs)
          ? updatedApp.supportedSlideLangs
          : null;
        if (supportedSlideLangs) {
          setSupportedLangs(supportedSlideLangs);
          applySupportedUi(supportedSlideLangs);
        }
      }

      // User settings
      const name = String(profileName.value || '').trim();
      const uiLocale = String(uiLocaleSelect.value || '').trim() || 'en';
      const updatedMe = await updateMySettings({
        profile: { name },
        uiLocale,
        uiLang: langMode,
      });

      // Keep local language mode in sync with saved settings (and supported set).
      if (typeof updatedMe?.uiLang === 'string') writeLangMode(updatedMe.uiLang);
      else writeLangMode(defaultLang());

      invalidateSettingsCache();
      toast.success(t('settings.saved', 'Saved.'), {
        id: 'settings-save',
        durationMs: 1800,
      });

      // Apply locale immediately.
      if (typeof updatedMe?.uiLocale === 'string') await setUiLocale(updatedMe.uiLocale);
      if (getUiLocale() !== uiLocale) await setUiLocale(uiLocale);

      onDone?.();
    } catch (e) {
      toast.error(String(e?.message || e), { id: 'settings-save' });
    } finally {
      setBusy(false);
    }
  });

  syncLangUi();

  return {
    el,
    focusEl: profileName,
    canClose: () => !busy,
  };
}


