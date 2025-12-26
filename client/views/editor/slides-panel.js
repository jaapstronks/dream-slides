import { openSlideTypeModal as openSlideTypeModalImpl } from './modals/slide-type-modal.js';
import { openSlideLibraryModal as openSlideLibraryModalImpl } from './modals/slide-library-modal.js';
import { createSlideTypePicker } from './slide-type-picker.js';
import { TITLE_BG_PRESETS, deepClone, makeNewSlide } from './editor-utils.js';
import { t } from '../../lib/ui-i18n.js';
import { newId } from '../../lib/id.js';
import { createSlideLibraryPicker } from './slide-library-picker.js';
import { toast } from '../../lib/toast.js';
import { isInsertableSlideType } from './slide-types-policy.js';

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
  let searchQuery = '';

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

  const searchInput = h('input', {
    class: 'form-input slides-search-input',
    type: 'search',
    placeholder: t('editor.slides.search.placeholder', 'Search slides…'),
    value: '',
    'aria-label': t('editor.slides.search.aria', 'Search slides'),
  });
  const searchClearBtn = h('button', {
    class: 'btn btn-secondary is-compact slides-search-clear',
    type: 'button',
    text: '×',
    title: t('editor.slides.search.clear', 'Clear search'),
  });
  const searchStatsEl = h('div', {
    class: 'slides-search-stats',
    text: '',
  });
  const searchRow = h('div', { class: 'slides-search-row' }, [
    searchInput,
    searchClearBtn,
    searchStatsEl,
  ]);

  const setSearchStats = (stats) => {
    const q = String(stats?.query ?? searchQuery ?? '').trim();
    const total = Number(stats?.total ?? (pres?.slides || []).length) || 0;
    const shown =
      typeof stats?.shown === 'number'
        ? stats.shown
        : q
        ? 0
        : total;
    if (!q) searchStatsEl.textContent = `${total}`;
    else searchStatsEl.textContent = `${shown}/${total}`;
  };

  const applySearch = (q, { autoSelect = true } = {}) => {
    searchQuery = String(q ?? '').trim();
    searchInput.value = searchQuery;
    const stats = rerenderSlideList?.() || null;
    setSearchStats(stats);

    // If the current selection is hidden by the filter, auto-select the first match.
    const qNow = String(stats?.query ?? searchQuery ?? '').trim();
    const matchedIds = Array.isArray(stats?.matchedIds) ? stats.matchedIds : [];
    if (autoSelect && qNow && matchedIds.length) {
      const cur = getSelectedSlideId?.();
      if (!matchedIds.includes(cur)) {
        setSelectedSlideId?.(matchedIds[0]);
        rerenderSlideList?.();
        rerenderEditor?.();
        rerenderPreview?.();
      }
    }
  };

  searchInput.addEventListener('input', () => applySearch(searchInput.value));
  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      applySearch('', { autoSelect: false });
      try {
        searchInput.blur();
      } catch {
        // ignore
      }
    }
  });
  searchClearBtn.addEventListener('click', () => {
    applySearch('', { autoSelect: false });
    searchInput.focus?.();
  });

  const closeDrawer = () => {
    slideDrawerOpen = false;
    slideDrawerAfterId = null;
    drawerEl.classList.remove('is-open');
    drawerEl.hidden = true;
  };

  drawerHeader.append(
    h('div', {
      class: 'slide-add-title',
      text: t('editor.slides.add', 'Add slide'),
    }),
    h('button', {
      class: 'btn btn-secondary',
      text: t('common.close', 'Close'),
      onclick: () => closeDrawer(),
    })
  );
  drawerEl.append(drawerHeader, drawerBody);

  const maybeAssignRandomBg = (slide) => {
    // Back-compat: if title slides support bgImage, pick a random stock background.
    if (slide?.type !== 'ciiic-title-slide') return;
    if (!slide?.content || typeof slide.content !== 'object') return;
    if (!('bgImage' in slide.content)) return;
    const current = String(slide.content?.bgImage || '').trim();
    if (current) return;
    const pool = TITLE_BG_PRESETS;
    slide.content.bgImage = pool[Math.floor(Math.random() * pool.length)];
  };

  const insertSlideObject = (s, { afterSlideId } = {}) => {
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

  const insertSlide = (type, { afterSlideId } = {}) => {
    // This slide is managed automatically (kept right after title-slide)
    // and is not meant to be inserted manually.
    if (type === 'follow-invite-slide') return;
    if (
      !isInsertableSlideType({
        type,
        def: SLIDE_TYPES?.[type],
        theme,
      })
    ) {
      toast?.error?.('This slide type is not available for the active theme.');
      return;
    }
    const s = makeNewSlide(type, SLIDE_TYPES, { lang: pres?.i18n?.active });
    maybeAssignRandomBg(s);
    insertSlideObject(s, { afterSlideId });
  };

  const { renderSlideTypePicker } = createSlideTypePicker({
    h,
    SLIDE_TYPES,
    theme,
    insertSlide,
  });

  const insertFromLibraryItem = (item, { afterSlideId } = {}) => {
    const type = String(item?.slideType || '').trim();
    if (!type) return;
    if (type === 'follow-invite-slide') return;
    if (
      !isInsertableSlideType({
        type,
        def: SLIDE_TYPES?.[type],
        theme,
      })
    ) {
      toast?.error?.('This slide type is not available for the active theme.');
      return;
    }
    const s = makeNewSlide(type, SLIDE_TYPES, { lang: pres?.i18n?.active });
    const nextContent =
      item?.content && typeof item.content === 'object'
        ? deepClone(item.content)
        : {};
    // Ensure interaction IDs don't collide across reused slides.
    if (type === 'poll-slide') {
      delete nextContent.pollId;
      s.content = { ...s.content, ...nextContent, pollId: newId() };
    } else {
      s.content = { ...s.content, ...nextContent };
    }
    maybeAssignRandomBg(s);
    insertSlideObject(s, { afterSlideId });
  };

  const { renderSlideLibraryPicker } = createSlideLibraryPicker({
    h,
    api,
    pres,
    SLIDE_TYPES,
    insertFromLibraryItem,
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
      renderSlideLibraryPicker,
    });

  const openSlideLibraryModal = ({
    initialScope = 'personal',
    initialQuery = '',
    afterSlideId,
    allowInsert = true,
  } = {}) =>
    openSlideLibraryModalImpl({
      h,
      root,
      api,
      pres,
      SLIDE_TYPES,
      afterSlideId:
        typeof afterSlideId === 'undefined' ? getSelectedSlideId?.() : afterSlideId,
      insertFromLibraryItem,
      openOverlayClosers,
      initialScope,
      initialQuery,
      allowInsert,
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
    btn.title = collapsed
      ? t('editor.slides.expand', 'Expand slide list')
      : t('editor.slides.collapse', 'Collapse slide list');
  };
  const collapseBtn = h('button', {
    class: 'btn btn-secondary slides-collapse-btn',
    text: isSlidesCollapsed?.() ? '▶' : '◀',
    title: isSlidesCollapsed?.()
      ? t('editor.slides.expand', 'Expand slide list')
      : t('editor.slides.collapse', 'Collapse slide list'),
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
          class: 'btn btn-secondary slides-library-btn is-compact',
          type: 'button',
          'aria-label': t('editor.slides.library', 'Slide library'),
          title: t('editor.slides.library', 'Slide library'),
          onclick: () =>
            openSlideLibraryModal({
              afterSlideId: getSelectedSlideId?.(),
              allowInsert: true,
            }),
          text: t('editor.slides.library', 'Slide library'),
        }),
        h('button', {
          class: 'btn btn-primary slides-add-btn is-compact',
          type: 'button',
          'aria-label': t('editor.slides.add', 'Add slide'),
          onclick: () => openSlideTypeModal({ afterSlideId: getSelectedSlideId?.() }),
        }, [h('span', { text: t('editor.slides.addPlus', '+ Slide') })]),
      ]
    )
  );

  left.append(leftHeader);
  left.append(searchRow);
  left.append(drawerEl);
  leftScroll.append(slideListEl);
  left.append(leftScroll);

  return {
    leftEl: left,
    slideListEl,
    openSlideTypeModal,
    openSlideLibraryModal,
    openSlideDrawer,
    closeDrawer,
    getSearchQuery: () => searchQuery,
    setSearchQuery: (q, opts) => applySearch(q, opts),
    setSearchStats,
    focusSearch: () => {
      try {
        searchInput.focus();
        searchInput.select?.();
      } catch {
        // ignore
      }
    },
    get slideDrawerOpen() {
      return slideDrawerOpen;
    },
  };
}


