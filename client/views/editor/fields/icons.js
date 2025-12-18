import {
  PHOSPHOR_ICON_NAMES,
  phosphorIconUrl,
} from '../../../../shared/phosphor-icons.js';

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
    { helpText = 'Typ om te zoeken (bijv. “lightbulb”)' } = {}
  ) => {
    ensureIconDatalist();
    const v = String(value || '').trim();

    const previewImg = h('img', {
      alt: '',
      style:
        'width:42px; height:42px; display:block; border-radius:10px; background: rgba(219,255,0,0.9); padding:8px; box-sizing:border-box;',
    });
    const previewFallback = h('div', {
      style:
        'width:42px; height:42px; border-radius:10px; background: rgba(255,255,255,0.08); border: 1px dashed rgba(255,255,255,0.18);',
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
      placeholder: 'Zoek pictogram…',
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
          style: 'gap:10px; align-items:center',
        },
        [previewImg, previewFallback, input]
      ),
      h('div', { class: 'help', text: helpText }),
    ]);
  };

  return { fieldIconPicker };
}





