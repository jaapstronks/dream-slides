export function createEnumFields({ h, fieldSelect } = {}) {
  const iconEl = (cls) =>
    h('span', {
      class: `sb-icon ${cls}`,
      'aria-hidden': 'true',
    });

  const swatchEl = (cssVar) =>
    h('span', {
      class: 'sb-swatch',
      style: `--sb-swatch:${cssVar}`,
      'aria-hidden': 'true',
    });

  const swatchTransparentEl = () =>
    h('span', {
      class: 'sb-swatch sb-swatch-transparent',
      'aria-hidden': 'true',
    });

  const enumButtonContent = (field, option) => {
    const key = String(field?.key || '');
    if (key === 'background') {
      if (option === 'lime') return swatchEl('var(--slide-bg-lime)');
      if (option === 'mist') return swatchEl('var(--slide-bg-mist)');
      if (option === 'transparent') return swatchTransparentEl();
      return h('span', { text: option });
    }
    if (key === 'imageSide') {
      if (option === 'left') return iconEl('sb-icon-side-left');
      if (option === 'right') return iconEl('sb-icon-side-right');
      return h('span', { text: option });
    }
    if (key === 'imageFit') {
      if (option === 'cover') return iconEl('sb-icon-fit-cover');
      if (option === 'contain') return iconEl('sb-icon-fit-contain');
      return h('span', { text: option });
    }
    if (key === 'layout') {
      if (option === 'two-column') return iconEl('sb-icon-cols-2');
      if (option === 'one-column') return iconEl('sb-icon-cols-1');
      return h('span', { text: option });
    }
    if (key === 'autoplay') {
      if (option === 'on')
        return h('span', { class: 'sb-toggle-text', text: 'On' });
      if (option === 'off')
        return h('span', { class: 'sb-toggle-text', text: 'Off' });
      return h('span', { class: 'sb-toggle-text', text: String(option) });
    }
    if (key === 'lang') {
      return h('span', {
        class: 'sb-chip-text',
        text: String(option).toUpperCase(),
      });
    }
    return h('span', { text: option });
  };

  const fieldSegmented = (field, value, options, onChange) => {
    const key = String(field?.key || '');
    const isToggle = key === 'autoplay' && options.length === 2;
    const isHalf = key === 'background' && options.length === 2;
    const group = h('div', {
      class: `sb-segmented${isToggle ? ' is-toggle' : ''}${
        isHalf ? ' is-half' : ''
      }`,
      role: 'radiogroup',
      'aria-label': field?.label || field?.key || 'Options',
    });

    const setActive = (opt) => {
      for (const child of group.children) {
        const is =
          child?.dataset?.value != null && child.dataset.value === String(opt);
        child.classList.toggle('is-active', !!is);
        child.setAttribute('aria-pressed', is ? 'true' : 'false');
      }
    };

    for (const opt of options) {
      const btn = h('button', {
        type: 'button',
        class: 'sb-segmented-btn',
        title:
          key === 'autoplay'
            ? opt === 'on'
              ? 'On'
              : opt === 'off'
              ? 'Off'
              : String(opt)
            : String(opt),
        'aria-label':
          key === 'autoplay'
            ? opt === 'on'
              ? 'On'
              : opt === 'off'
              ? 'Off'
              : String(opt)
            : String(opt),
        'aria-pressed': value === opt ? 'true' : 'false',
        onclick: () => {
          setActive(opt);
          onChange(opt);
        },
      });
      btn.dataset.value = String(opt);
      if (value === opt) btn.classList.add('is-active');
      btn.append(enumButtonContent(field, opt));
      group.append(btn);
    }
    return h('div', { class: 'stack' }, [
      h('div', { class: 'field-label', text: field?.label || '' }),
      group,
    ]);
  };

  const fieldEnum = (field, value, onChange) => {
    const options = Array.isArray(field?.options) ? field.options : [];
    const v = value ?? '';
    if (options.length > 0 && options.length <= 6) {
      return fieldSegmented(field, v, options, onChange);
    }
    return fieldSelect(field?.label || '', v, options, onChange);
  };

  const fieldGrid = (children, cols) => {
    const nodes = (Array.isArray(children) ? children : []).filter(Boolean);
    if (!nodes.length) return null;
    const c = Number(cols || nodes.length) || nodes.length;
    return h('div', { class: `field-grid cols-${c}` }, nodes);
  };

  return { fieldEnum, fieldGrid };
}




