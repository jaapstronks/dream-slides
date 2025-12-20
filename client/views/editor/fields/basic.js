export function createBasicFields({ h } = {}) {
  const fieldText = (label, value, onChange, opts = {}) => {
    const input = h('input', {
      class: 'form-input',
      value,
    });
    const maxLength = Number(opts?.maxLength || 0) || 0;
    if (maxLength > 0) input.maxLength = maxLength;
    if (opts?.required) input.required = true;
    if (typeof opts?.placeholder === 'string')
      input.placeholder = opts.placeholder;
    input.addEventListener('input', () => onChange(input.value));
    const helpText =
      typeof opts?.helpText === 'string' ? opts.helpText : '';
    const labelRightEl = opts?.labelRightEl || null;
    return h('div', { class: 'stack' }, [
      labelRightEl
        ? h(
            'div',
            {
              class: 'field-label row spread',
              style: 'align-items:center; gap:10px;',
            },
            [h('div', { text: label }), labelRightEl]
          )
        : h('div', { class: 'field-label', text: label }),
      input,
      helpText ? h('div', { class: 'help', text: helpText }) : null,
    ]);
  };

  const fieldTextarea = (label, value, helpText, onChange, opts = {}) => {
    const ta = h('textarea', {
      class: 'form-input',
      style: 'min-height:220px; resize:vertical',
    });
    ta.value = value;
    const maxLength = Number(opts?.maxLength || 0) || 0;
    if (maxLength > 0) ta.maxLength = maxLength;
    if (opts?.required) ta.required = true;
    if (typeof opts?.placeholder === 'string')
      ta.placeholder = opts.placeholder;
    ta.addEventListener('input', () => onChange(ta.value));
    const labelRightEl = opts?.labelRightEl || null;
    return h('div', { class: 'stack' }, [
      labelRightEl
        ? h(
            'div',
            {
              class: 'field-label row spread',
              style: 'align-items:center; gap:10px;',
            },
            [h('div', { text: label }), labelRightEl]
          )
        : h('div', { class: 'field-label', text: label }),
      ta,
      h('div', { class: 'help', text: helpText }),
    ]);
  };

  const fieldSelect = (label, value, options, onChange) => {
    const sel = h('select', { class: 'form-input' });
    for (const o of options) sel.append(h('option', { value: o, text: o }));
    sel.value = value;
    sel.addEventListener('change', () => onChange(sel.value));
    return h('div', { class: 'stack' }, [
      h('div', { class: 'field-label', text: label }),
      sel,
    ]);
  };

  return { fieldText, fieldTextarea, fieldSelect };
}




