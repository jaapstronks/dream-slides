import {
  PHOSPHOR_ICON_NAMES,
  phosphorIconUrl,
} from '../../../../shared/phosphor-icons.js';
import { t } from '../../../lib/ui-i18n.js';

export function createIconFields({ h } = {}) {
  const ensureIconDatalist = (() => {
    let el = null;
    return () => {
      if (el && document.body.contains(el)) return el;
      el = h('datalist', { id: 'phosphor-icon-options' });
      for (const name of PHOSPHOR_ICON_NAMES || []) {
        el.append(h('option', { value: name }));
      }
      document.body.append(el);
      return el;
    };
  })();

  const fieldIconPicker = (
    label,
    value,
    onChange,
    { helpText = t('editor.iconPicker.help', 'Type to search (e.g. “lightbulb”)') } = {}
  ) => {
    ensureIconDatalist();
    const v = String(value || '').trim();

    const previewImg = h('img', {
      class: 'icon-picker-preview-img',
      alt: '',
    });
    const previewFallback = h('div', {
      class: 'icon-picker-preview-fallback',
      'aria-hidden': 'true',
    });

    const setPreview = (name) => {
      const url = phosphorIconUrl(String(name || '').trim());
      if (url) {
        previewImg.src = url;
        previewImg.style.display = 'block';
        previewFallback.style.display = 'none';
      } else {
        previewImg.removeAttribute('src');
        previewImg.style.display = 'none';
        previewFallback.style.display = 'block';
      }
    };
    setPreview(v);

    const input = h('input', {
      class: 'form-input',
      value: v,
      placeholder: t('editor.iconPicker.placeholder', 'Search icon…'),
      list: 'phosphor-icon-options',
    });
    input.addEventListener('input', () => {
      const next = String(input.value || '');
      setPreview(next);
      onChange(next);
    });

    return h('div', { class: 'stack' }, [
      h('div', { class: 'field-label', text: label }),
      h(
        'div',
        {
          class: 'row',
        },
        [previewImg, previewFallback, input]
      ),
      h('div', { class: 'help', text: helpText }),
    ]);
  };

  return { fieldIconPicker };
}






