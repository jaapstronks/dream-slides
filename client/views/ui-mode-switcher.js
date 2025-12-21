import {
  getUiModePreference,
  setUiModePreference,
  subscribeUiMode,
} from '../lib/ui-mode.js';
import { phosphorIconUrl } from '../../shared/phosphor-icons.js';

function prefLabel(p) {
  if (p === 'light') return 'Licht';
  if (p === 'dark') return 'Donker';
  return 'Systeem';
}

export function createUiModeSwitcher({ h, className = '' } = {}) {
  const wrap = h('div', {
    class: `sb-segmented is-toggle is-compact ui-mode-switcher ${className}`.trim(),
    title: 'UI thema (Systeem/Licht/Donker)',
    role: 'radiogroup',
    'aria-label': 'UI thema',
  });

  const mkBtn = (value, iconName, ariaLabel) => {
    const btn = h('button', {
      class: 'sb-segmented-btn',
      type: 'button',
      role: 'radio',
      'aria-checked': 'false',
      'aria-label': ariaLabel,
      title: ariaLabel,
      onclick: () => setUiModePreference(value),
    });

    const icon = h('span', {
      class: `ui-mode-icon is-${value}`,
      'aria-hidden': 'true',
      style: `--ui-mode-icon-url: url("${phosphorIconUrl(iconName)}");`,
    });
    btn.append(icon);
    return btn;
  };

  const btnSystem = mkBtn('system', 'desktop', 'Systeem');
  const btnLight = mkBtn('light', 'sun', 'Licht');
  const btnDark = mkBtn('dark', 'moon', 'Donker');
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


