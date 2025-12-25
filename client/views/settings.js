import { h } from '../lib/dom.js';
import { t } from '../lib/ui-i18n.js';
import { createSettingsPanel } from './settings/panel.js';

export async function renderSettings(root, { nav, user } = {}) {
  const url = new URL(location.href);
  const returnToRaw = url.searchParams.get('returnTo') || '';
  const returnTo =
    returnToRaw.startsWith('/') && !returnToRaw.startsWith('//')
      ? returnToRaw
      : '/app';

  const shell = h('div', { class: 'app-shell' });
  const panel = h('div', {
    class: 'panel settings-panel',
    style: 'max-width:860px; margin: 28px auto;',
  });

  const topbar = h('div', { class: 'topbar' }, [
    h('button', {
      class: 'btn btn-secondary btn-icon',
      'aria-label': t('common.back', 'Back'),
      title: t('common.back', 'Back'),
      text: '←',
      onclick: () => nav?.(returnTo),
    }),
    h('div', { class: 'title-input' }, [
      h('div', { class: 'help', text: t('settings.title', 'Settings') }),
    ]),
  ]);

  const panelInner = await createSettingsPanel({
    h,
    user,
    onDone: () => nav?.(returnTo),
  });
  panel.append(panelInner.el);
  shell.append(topbar, panel);
  root.append(shell);
  return null;
}


