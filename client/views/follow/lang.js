export function renderFollowLangButtons({
  h,
  langWrap,
  currentLang,
  availableLangs,
  translatingLang,
  onSelect,
} = {}) {
  langWrap.innerHTML = '';
  const avail = Array.isArray(availableLangs) ? availableLangs : [];
  const langsToShow = avail.length >= 2 ? avail : ['nl', 'en-GB'];

  const makeBtn = (code, label) => {
    const isActive = code === currentLang;
    const isTranslating = code === translatingLang && !isActive;
    const btn = h('button', {
      class: `btn btn-secondary ${isActive ? 'is-active' : ''} ${isTranslating ? 'is-translating' : ''}`,
      onclick: async () => {
        if (code === currentLang) return;
        await onSelect?.(code);
      },
    });
    if (isTranslating) {
      btn.append(
        h('span', { class: 'lang-btn-spinner' }),
        h('span', { text: label })
      );
    } else {
      btn.textContent = label;
    }
    return btn;
  };

  // Keep UI simple: always show NL/EN toggle; meta only influences whether we *should* show the toggle at all.
  void langsToShow;
  langWrap.append(makeBtn('nl', 'NL'), makeBtn('en-GB', 'EN'));
}













