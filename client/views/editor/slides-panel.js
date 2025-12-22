import { openSlideTypeModal as openSlideTypeModalImpl } from './modals/slide-type-modal.js';
import { createSlideTypePicker } from './slide-type-picker.js';
import { TITLE_BG_PRESETS, makeNewSlide } from './editor-utils.js';

export function createSlidesPanel({
  h,
  root,
  pres,
  user,
  api,
  features,
  theme,
  SLIDE_TYPES,
  markDirty,
  rerenderSlideList,
  rerenderEditor,
  rerenderPreview,
  getSelectedSlideId,
  setSelectedSlideId,
  openOverlayClosers,
  openAiAppendWizardModal,
  isSlidesCollapsed,
  setSlidesCollapsed,
} = {}) {
  const flags = features && typeof features === 'object' ? features : {};
  let slideDrawerOpen = false;
  let slideDrawerAfterId = null;

  const left = h('div', { class: 'panel slides-panel' });
  const leftHeader = h('div', {
    class: 'row spread slides-panel-header',
  });

  const leftScroll = h('div', { class: 'panel-scroll' });

  const drawerEl = h('div', {
    class: 'slide-add-drawer',
    hidden: true,
  });
  const drawerHeader = h('div', {
    class: 'row spread',
  });
  const drawerBody = h('div', { class: 'slide-add' });

  const slideListEl = h('div', { class: 'list' });

  const closeDrawer = () => {
    slideDrawerOpen = false;
    slideDrawerAfterId = null;
    drawerEl.classList.remove('is-open');
    drawerEl.hidden = true;
  };

  drawerHeader.append(
    h('div', {
      class: 'slide-add-title',
      text: 'Slide toevoegen',
    }),
    h('button', {
      class: 'btn btn-secondary',
      text: 'Sluiten',
      onclick: () => closeDrawer(),
    })
  );
  drawerEl.append(drawerHeader, drawerBody);

  const maybeAssignRandomBg = (slide) => {
    // Back-compat: if title slides support bgImage, pick a random stock background.
    if (slide?.type !== 'title-slide') return;
    if (!slide?.content || typeof slide.content !== 'object') return;
    if (!('bgImage' in slide.content)) return;
    const current = String(slide.content?.bgImage || '').trim();
    if (current) return;
    const pool = TITLE_BG_PRESETS;
    slide.content.bgImage = pool[Math.floor(Math.random() * pool.length)];
  };

  const insertSlide = (type, { afterSlideId } = {}) => {
    // This slide is managed automatically (kept right after title-slide)
    // and is not meant to be inserted manually.
    if (type === 'follow-invite-slide') return;
    const s = makeNewSlide(type, SLIDE_TYPES, { lang: pres?.i18n?.active });
    maybeAssignRandomBg(s);

    const slides = pres.slides || [];
    let insertIdx = slides.length;
    if (afterSlideId == null) insertIdx = 0;
    else {
      const afterIdx = slides.findIndex((x) => x.id === afterSlideId);
      insertIdx = afterIdx >= 0 ? afterIdx + 1 : slides.length;
    }
    slides.splice(insertIdx, 0, s);
    setSelectedSlideId?.(s.id);
    markDirty?.();
    rerenderSlideList?.();
    rerenderEditor?.();
    rerenderPreview?.();

    // Keep user oriented: ensure the newly inserted slide is visible in the list.
    requestAnimationFrame(() => {
      const active = slideListEl.querySelector('.list-item.is-active');
      active?.scrollIntoView?.({ block: 'nearest' });
    });
  };

  const { renderSlideTypePicker } = createSlideTypePicker({
    h,
    SLIDE_TYPES,
    theme,
    insertSlide,
  });

  const openSlideDrawer = ({ afterSlideId } = {}) => {
    slideDrawerOpen = true;
    slideDrawerAfterId =
      typeof afterSlideId === 'undefined' ? getSelectedSlideId?.() : afterSlideId;
    drawerEl.hidden = false;
    drawerEl.classList.add('is-open');
    renderSlideTypePicker(drawerBody, {
      afterSlideId: slideDrawerAfterId,
      onPicked: () => closeDrawer(),
    });
  };

  // Drawer contents are re-rendered on open so it always inserts at the intended location.
  const openSlideTypeModal = ({ afterSlideId } = {}) =>
    openSlideTypeModalImpl({
      h,
      root,
      pres,
      afterSlideId,
      openOverlayClosers,
      closeDrawer,
      openAiAppendWizard,
      renderSlideTypePicker,
    });

  const openAiAppendWizard = () => {
    if (flags.disableAi) return;
    return openAiAppendWizardModal({
      root,
      pres,
      getSelectedSlideId,
      setSelectedSlideId,
      markDirty,
      rerenderSlideList,
      rerenderEditor,
      rerenderPreview,
      api,
      h,
      user,
    });
  };

  const updateCollapseBtn = (btn) => {
    const collapsed = isSlidesCollapsed?.() ?? false;
    btn.textContent = collapsed ? '▶' : '◀';
    btn.title = collapsed ? 'Slide-lijst uitklappen' : 'Slide-lijst inklappen';
  };
  const collapseBtn = h('button', {
    class: 'btn btn-secondary slides-collapse-btn',
    text: isSlidesCollapsed?.() ? '▶' : '◀',
    title: isSlidesCollapsed?.()
      ? 'Slide-lijst uitklappen'
      : 'Slide-lijst inklappen',
    onclick: () => {
      const next = !(isSlidesCollapsed?.() ?? false);
      setSlidesCollapsed?.(next);
      updateCollapseBtn(collapseBtn);
      // Ensure tooltips / drag tips reflect the current mode.
      try {
        rerenderSlideList?.();
      } catch {
        // ignore
      }
    },
  });

  leftHeader.append(
    h('h2', { text: 'Slides' }),
    h(
      'div',
      {
        class: 'row',
      },
      [
        collapseBtn,
        h('button', {
          class: 'btn btn-primary slides-add-btn is-compact',
          type: 'button',
          'aria-label': 'Slide toevoegen',
          onclick: () => openSlideTypeModal({ afterSlideId: getSelectedSlideId?.() }),
        }, [h('span', { text: '+ Slide' })]),
      ]
    )
  );

  left.append(leftHeader);
  left.append(drawerEl);
  leftScroll.append(slideListEl);
  left.append(leftScroll);

  return {
    leftEl: left,
    slideListEl,
    openSlideTypeModal,
    openSlideDrawer,
    closeDrawer,
    get slideDrawerOpen() {
      return slideDrawerOpen;
    },
  };
}


