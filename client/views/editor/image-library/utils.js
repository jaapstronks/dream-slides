import { t } from '../../../lib/ui-i18n.js';

/**
 * Read a file as a data URL
 * @param {File} file - File to read
 * @returns {Promise<string>} Data URL
 */
export const readFileAsDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });

/**
 * Check if an item matches a search query
 * @param {Object} item - Image library item
 * @param {string} query - Search query
 * @param {string} activeTag - Active tag filter
 * @returns {boolean} Whether the item matches
 */
export function matchesSearch(item, query, activeTag) {
  const q = String(query || '').trim().toLowerCase();
  const tags = Array.isArray(item?.tags) ? item.tags : [];
  const alts = item?.alts && typeof item.alts === 'object' ? item.alts : {};

  if (activeTag && !tags.includes(activeTag)) {
    return false;
  }

  if (!q) return true;

  const hay = [
    item?.description,
    item?.photographer,
    item?.url,
    ...tags,
    ...Object.values(alts || {}),
  ]
    .map((x) => String(x || '').toLowerCase())
    .join(' | ');

  return hay.includes(q);
}

/**
 * Get all unique tags from items
 * @param {Array} items - Image library items
 * @returns {Array<string>} Sorted unique tags
 */
export function getAllTags(items) {
  const set = new Set();
  for (const it of items) {
    for (const tg of Array.isArray(it?.tags) ? it.tags : []) {
      const t0 = String(tg || '').trim();
      if (t0) set.add(t0);
    }
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

/**
 * Install autocomplete for tags input
 * @param {HTMLInputElement} inputEl - Input element
 * @param {HTMLDataListElement} datalistEl - Datalist element
 * @param {Function} getTagsFn - Function to get available tags
 * @returns {Function} Cleanup function
 */
export function installTagsAutocomplete(inputEl, datalistEl, getTagsFn) {
  if (!inputEl || !datalistEl) return () => {};

  let prevValue = String(inputEl.value || '');

  const applySelectionIfNeeded = () => {
    const curVal = String(inputEl.value || '');
    const all = getTagsFn();
    if (!all.includes(curVal)) return;
    const prev = String(prevValue || '');
    const idx = prev.lastIndexOf(',');
    if (idx < 0) return;
    const prefix = prev.slice(0, idx + 1) + ' ';
    inputEl.value = `${prefix}${curVal}`;
  };

  const update = () => {
    applySelectionIfNeeded();
    const raw = String(inputEl.value || '');
    const idx = raw.lastIndexOf(',');
    const cur = idx >= 0 ? raw.slice(idx + 1) : raw;
    const q = cur.trim().toLowerCase();

    const all = getTagsFn();
    const filtered = q
      ? all.filter((t0) => String(t0).toLowerCase().startsWith(q))
      : all;

    datalistEl.innerHTML = '';
    for (const tg of filtered.slice(0, 30)) {
      const opt = document.createElement('option');
      opt.value = tg;
      datalistEl.append(opt);
    }

    prevValue = String(inputEl.value || '');
  };

  inputEl.addEventListener('input', update);
  update();
  return () => inputEl.removeEventListener('input', update);
}

/**
 * Create a wrapped field label + input
 * @param {Function} h - DOM factory
 * @param {string} label - Field label
 * @param {HTMLElement} control - Input control
 * @param {Object} opts - Options
 * @returns {HTMLElement} Field wrapper
 */
export function createFieldWrap(h, label, control, opts = {}) {
  const helpText = typeof opts?.helpText === 'string' ? opts.helpText : '';
  return h('label', { class: 'stack is-field' }, [
    h('div', { class: 'field-label', text: label }),
    control,
    helpText ? h('div', { class: 'help', text: helpText }) : null,
  ]);
}
