import {
  getUiModePreference,
  setUiModePreference,
  subscribeUiMode,
} from '../lib/ui-mode.js';

function prefLabel(p) {
  if (p === 'light') return 'Licht';
  if (p === 'dark') return 'Donker';
  return 'Systeem';
}

export function createUiModeSwitcher({ h, className = '' } = {}) {
  const wrap = h('div', {
    class: `sb-segmented is-toggle is-compact ${className}`.trim(),
    title: 'UI thema (Systeem/Licht/Donker)',
    role: 'radiogroup',
    'aria-label': 'UI thema',
  });

  const mkBtn = (value, text) =>
    h('button', {
      class: 'sb-segmented-btn',
      type: 'button',
      text,
      role: 'radio',
      'aria-checked': 'false',
      onclick: () => setUiModePreference(value),
    });

  const btnSystem = mkBtn('system', 'Sys');
  const btnLight = mkBtn('light', 'Licht');
  const btnDark = mkBtn('dark', 'Donker');
  wrap.append(btnSystem, btnLight, btnDark);

  const sync = ({ preference } = {}) => {
    const p = preference || getUiModePreference();
    const s = p === 'system';
    const l = p === 'light';
    const d = p === 'dark';
    btnSystem.classList.toggle('is-active', s);
    btnLight.classList.toggle('is-active', l);
    btnDark.classList.toggle('is-active', d);
    btnSystem.setAttribute('aria-checked', s ? 'true' : 'false');
    btnLight.setAttribute('aria-checked', l ? 'true' : 'false');
    btnDark.setAttribute('aria-checked', d ? 'true' : 'false');
    wrap.title = `UI thema: ${prefLabel(p)}`;
  };

  const detach = subscribeUiMode(sync);
  sync({ preference: getUiModePreference() });

  return { el: wrap, detach };
}


