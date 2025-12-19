export function createBackgroundFields({ h, theme } = {}) {
  const themeVars =
    theme?.cssVars && typeof theme.cssVars === 'object'
      ? theme.cssVars
      : {};

  const labelFor = (opt) => {
    const o = String(opt || '').trim();
    // Important: stored values are legacy ("lime"/"mist"), but themes may map them to anything
    // (e.g. ClickNL uses white for "lime"). Use neutral labels.
    if (o === 'lime') return 'Achtergrond 1';
    if (o === 'mist') return 'Achtergrond 2';
    if (o === 'transparent') return 'Transparant';
    return o || '—';
  };

  const swatchFor = (opt) => {
    const o = String(opt || '').trim();
    if (!o) return null;
    if (o === 'transparent') return 'transparent';
    // Convention: background option names map to `--t-slide-bg-${name}` theme vars.
    const key = `--t-slide-bg-${o}`;
    const raw = String(themeVars?.[key] || '').trim();
    return raw || null;
  };

  const fieldBackground = (field, value, onChange) => {
    const options = Array.isArray(field?.options) ? field.options : [];
    const v = String(value ?? '');
    // Local UI state: the editor form doesn't re-render this field on every change,
    // so we must update the trigger/menu immediately when an option is picked.
    let current = options.includes(v) ? v : String(options?.[0] ?? '');

    let open = false;
    const wrap = h('div', { class: 'stack' });
    const label = h('div', {
      class: 'field-label',
      text: field?.label || '',
    });

    const trigger = h('button', {
      type: 'button',
      class: 'bg-picker-trigger',
      'aria-label': field?.label || field?.key || 'Achtergrond',
    });
    const menu = h('div', { class: 'bg-picker-menu', style: 'display:none' });

    // Safari can fire focus changes on trackpad "click-down" in a way that makes
    // focusout-driven dropdowns close before option clicks run.
    // Use pointerdown (outside-click) to close, and pointerdown on options to commit.
    const onDocPointerDown = (e) => {
      const t = e?.target;
      if (t && wrap.contains(t)) return;
      close();
    };
    const attachOutsideClose = () => {
      try {
        document.addEventListener('pointerdown', onDocPointerDown, true);
      } catch {
        // ignore
      }
    };
    const detachOutsideClose = () => {
      try {
        document.removeEventListener('pointerdown', onDocPointerDown, true);
      } catch {
        // ignore
      }
    };

    const renderTrigger = () => {
      trigger.innerHTML = '';
      const sw = h('span', {
        class: 'bg-picker-swatch',
        style: swatchFor(current)
          ? `background:${swatchFor(current)}`
          : '',
      });
      sw.classList.toggle('is-transparent', current === 'transparent');
      trigger.append(
        sw,
        h('span', { class: 'bg-picker-label', text: labelFor(current) })
      );
    };

    const close = () => {
      open = false;
      menu.style.display = 'none';
      trigger.setAttribute('aria-expanded', 'false');
      detachOutsideClose();
    };
    const openMenu = () => {
      open = true;
      menu.style.display = 'block';
      trigger.setAttribute('aria-expanded', 'true');
      attachOutsideClose();
    };

    trigger.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        trigger.focus?.();
      } catch {
        // ignore
      }
      if (open) close();
      else openMenu();
    });
    wrap.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') close();
    });

    const renderMenu = () => {
      menu.innerHTML = '';
      for (const oRaw of options) {
        const o = String(oRaw ?? '');
        const btn = h('button', {
          type: 'button',
          class: 'bg-picker-option',
        });
        // Commit on pointerdown so Safari trackpad "press" can't close the menu
        // before the selection is applied.
        btn.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          e.stopPropagation();
          current = o;
          renderTrigger();
          renderMenu();
          onChange(o);
          close();
          try {
            trigger.focus?.();
          } catch {
            // ignore
          }
        });
        const sw = h('span', {
          class: 'bg-picker-swatch',
          style: swatchFor(o) ? `background:${swatchFor(o)}` : '',
        });
        sw.classList.toggle('is-transparent', o === 'transparent');
        btn.classList.toggle('is-active', o === current);
        btn.append(sw, h('span', { text: labelFor(o) }));
        menu.append(btn);
      }
    };

    renderTrigger();
    renderMenu();

    wrap.append(label, h('div', { class: 'bg-picker' }, [trigger, menu]));
    return wrap;
  };

  return { fieldBackground };
}


