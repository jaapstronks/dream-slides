export function createBasicFields({ h } = {}) {
  const fieldText = (label, value, onChange) => {
    const input = h('input', {
      class: 'form-input',
      value,
    });
    input.addEventListener('input', () => onChange(input.value));
    return h('div', { class: 'stack' }, [
      h('div', { class: 'field-label', text: label }),
      input,
    ]);
  };

  const fieldTextarea = (label, value, helpText, onChange) => {
    const ta = h('textarea', {
      class: 'form-input',
      style: 'min-height:220px; resize:vertical',
    });
    ta.value = value;
    ta.addEventListener('input', () => onChange(ta.value));
    return h('div', { class: 'stack' }, [
      h('div', { class: 'field-label', text: label }),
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




