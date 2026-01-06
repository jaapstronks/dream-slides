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
    const helpCopyExample =
      typeof opts?.helpCopyExample === 'string' ? opts.helpCopyExample : '';
    const labelRightEl = opts?.labelRightEl || null;

    // Build help element with optional copy button
    let helpEl = null;
    if (helpText || helpCopyExample) {
      const helpChildren = [];
      if (helpText) {
        helpChildren.push(h('span', { text: helpText }));
      }
      if (helpCopyExample) {
        const copyBtn = h('button', {
          class: 'btn-copy-example',
          type: 'button',
          title: 'Copy example to clipboard',
          text: 'Copy example',
        });
        copyBtn.addEventListener('click', async (e) => {
          e.preventDefault();
          try {
            await navigator.clipboard.writeText(helpCopyExample);
            copyBtn.textContent = 'Copied!';
            setTimeout(() => {
              copyBtn.textContent = 'Copy example';
            }, 1500);
          } catch {
            // Fallback: paste into input
            input.value = helpCopyExample;
            onChange(helpCopyExample);
          }
        });
        helpChildren.push(copyBtn);
      }
      helpEl = h('div', { class: 'help help-with-action' }, helpChildren);
    }

    return h('div', { class: 'stack is-field' }, [
      labelRightEl
        ? h('div', { class: 'field-head' }, [
            h('div', { class: 'field-label', text: label }),
            h('div', { class: 'field-actions' }, [labelRightEl]),
          ])
        : h('div', { class: 'field-label', text: label }),
      input,
      helpEl,
    ]);
  };

  const fieldNumber = (label, value, onChange, opts = {}) => {
    const input = h('input', {
      class: 'form-input',
      type: 'number',
      value: value == null ? '' : String(value),
    });
    if (opts?.required) input.required = true;
    if (opts?.min != null) input.min = String(opts.min);
    if (opts?.max != null) input.max = String(opts.max);
    if (opts?.step != null) input.step = String(opts.step);
    if (typeof opts?.placeholder === 'string')
      input.placeholder = opts.placeholder;
    input.addEventListener('input', () => {
      const raw = String(input.value ?? '');
      if (!raw.trim()) {
        onChange('');
        return;
      }
      const n = Number(raw);
      if (Number.isNaN(n)) {
        onChange('');
        return;
      }
      onChange(n);
    });
    const helpText =
      typeof opts?.helpText === 'string' ? opts.helpText : '';
    const labelRightEl = opts?.labelRightEl || null;
    return h('div', { class: 'stack is-field' }, [
      labelRightEl
        ? h('div', { class: 'field-head' }, [
            h('div', { class: 'field-label', text: label }),
            h('div', { class: 'field-actions' }, [labelRightEl]),
          ])
        : h('div', { class: 'field-label', text: label }),
      input,
      helpText ? h('div', { class: 'help', text: helpText }) : null,
    ]);
  };

  const fieldTextarea = (label, value, helpText, onChange, opts = {}) => {
    const ta = h('textarea', {
      class: 'form-input form-textarea-lg',
    });
    ta.value = value;
    const maxLength = Number(opts?.maxLength || 0) || 0;
    if (maxLength > 0) ta.maxLength = maxLength;
    if (opts?.required) ta.required = true;
    if (typeof opts?.placeholder === 'string')
      ta.placeholder = opts.placeholder;
    ta.addEventListener('input', () => onChange(ta.value));
    const labelRightEl = opts?.labelRightEl || null;
    return h('div', { class: 'stack is-field' }, [
      labelRightEl
        ? h('div', { class: 'field-head' }, [
            h('div', { class: 'field-label', text: label }),
            h('div', { class: 'field-actions' }, [labelRightEl]),
          ])
        : h('div', { class: 'field-label', text: label }),
      ta,
      h('div', { class: 'help', text: helpText }),
    ]);
  };

  const fieldSelect = (label, value, options, onChange) => {
    const sel = h('select', { class: 'form-input' });
    for (const o of options) {
      const opt =
        typeof o === 'string'
          ? { value: o, label: o }
          : o && typeof o === 'object'
          ? {
              value: String(o.value ?? ''),
              label: String(o.label ?? o.value ?? ''),
            }
          : { value: '', label: '' };
      sel.append(h('option', { value: opt.value, text: opt.label }));
    }
    sel.value = String(value ?? '');
    sel.addEventListener('change', () => onChange(sel.value));
    return h('div', { class: 'stack is-field' }, [
      h('div', { class: 'field-label', text: label }),
      sel,
    ]);
  };

  return { fieldText, fieldNumber, fieldTextarea, fieldSelect };
}




