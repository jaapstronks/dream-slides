export function createPresenterLangSeg({
  h,
  modeLang,
  getCurrentSlideId,
} = {}) {
  const langSeg = h('div', {
    class: 'sb-segmented presenter-lang-seg',
    title: 'Taalmodus (presenteren)',
  });

  const btnNl = h('button', {
    class: 'sb-segmented-btn',
    type: 'button',
    text: 'NL',
    onclick: () => {
      if (modeLang === 'nl') return;
      const currentId = getCurrentSlideId?.() || '';
      const u = new URL(location.href);
      u.searchParams.set('lang', 'nl');
      if (currentId) u.searchParams.set('slideId', currentId);
      else u.searchParams.delete('slideId');
      location.href = `${u.pathname}?${u.searchParams.toString()}`;
    },
  });

  const btnEn = h('button', {
    class: 'sb-segmented-btn',
    type: 'button',
    text: 'EN',
    onclick: () => {
      if (modeLang === 'en-GB') return;
      const currentId = getCurrentSlideId?.() || '';
      const u = new URL(location.href);
      u.searchParams.set('lang', 'en-GB');
      if (currentId) u.searchParams.set('slideId', currentId);
      else u.searchParams.delete('slideId');
      location.href = `${u.pathname}?${u.searchParams.toString()}`;
    },
  });

  langSeg.append(btnNl, btnEn);

  const syncUi = () => {
    btnNl.classList.toggle('is-active', modeLang === 'nl');
    btnEn.classList.toggle('is-active', modeLang === 'en-GB');
  };
  syncUi();

  return { el: langSeg, syncUi };
}


