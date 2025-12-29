export function renderFollowLangButtons({
  h,
  langWrap,
  currentLang,
  availableLangs,
  onSelect,
} = {}) {
  langWrap.innerHTML = '';
  const avail = Array.isArray(availableLangs) ? availableLangs : [];
  const langsToShow = avail.length >= 2 ? avail : ['nl', 'en-GB'];

  const makeBtn = (code, label) =>
    h('button', {
      class: `btn btn-secondary ${code === currentLang ? 'is-active' : ''}`,
      text: label,
      onclick: async () => {
        if (code === currentLang) return;
        await onSelect?.(code);
      },
    });

  // Keep UI simple: always show NL/EN toggle; meta only influences whether we *should* show the toggle at all.
  void langsToShow;
  langWrap.append(makeBtn('nl', 'NL'), makeBtn('en-GB', 'EN'));
}













