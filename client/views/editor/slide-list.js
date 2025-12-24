import { oneLine, slideLabel, slidePrimaryLabel } from './editor-utils.js';
import { attachSlideListKeyNavigation } from './slide-list/keyboard-nav.js';
import { makeDragGhost } from './slide-list/drag-ghost.js';
import { createInsertRow } from './slide-list/insert-row.js';
import { t } from '../../lib/ui-i18n.js';
import {
  findFirstMatchInSlide,
  normalizeQuery,
  renderHighlightedText,
} from './slide-list/search.js';

export function setupSlideList({
  h,
  slideListEl,
  pres,
  getSelectedSlideId,
  setSelectedSlideId,
  SLIDE_TYPES,
  renderSlideElement,
  markDirty,
  rerenderEditor,
  rerenderPreview,
  onRequestInsert,
  getSearchQuery,
  onAfterSelectSlide,
} = {}) {
  let draggingSlideId = null;
  let dropTargetId = null;
  let dropTargetPos = null;

  const clearDraggingVisuals = () => {
    try {
      for (const el of slideListEl.querySelectorAll('.slide-item.is-dragging')) {
        el.classList.remove('is-dragging');
      }
    } catch {
      // ignore
    }
  };

  const flashReorder = (slideId) => {
    const sid = String(slideId || '').trim();
    if (!sid) return;
    requestAnimationFrame(() => {
      const el = slideListEl.querySelector(
        `.list-item.slide-item[data-slide-id="${sid}"]`
      );
      if (!el) return;
      el.classList.remove('is-reorder-flash');
      // Force reflow so re-adding the class retriggers the animation.
      // eslint-disable-next-line no-unused-expressions
      el.offsetWidth;
      el.classList.add('is-reorder-flash');
      setTimeout(() => {
        try {
          el.classList.remove('is-reorder-flash');
        } catch {
          // ignore
        }
      }, 650);
    });
  };

  const moveSlide = ({ fromId, toId, pos }) => {
    if (!fromId || !toId || fromId === toId) return;
    const fromIdx = pres.slides.findIndex((x) => x.id === fromId);
    const toIdxRaw = pres.slides.findIndex((x) => x.id === toId);
    if (fromIdx < 0 || toIdxRaw < 0) return;

    let insertIdx = pos === 'after' ? toIdxRaw + 1 : toIdxRaw;
    const [moved] = pres.slides.splice(fromIdx, 1);
    if (fromIdx < insertIdx) insertIdx -= 1;
    pres.slides.splice(insertIdx, 0, moved);
    markDirty?.();
    rerenderSlideList();
    flashReorder(fromId);
  };

  const clearDropIndicators = () => {
    for (const el of slideListEl.querySelectorAll('.list-item.is-drop-before, .list-item.is-drop-after')) {
      el.classList.remove('is-drop-before');
      el.classList.remove('is-drop-after');
    }
    dropTargetId = null;
    dropTargetPos = null;
  };

  const setDropIndicator = (itemEl, pos) => {
    if (!itemEl) return;
    if (dropTargetId === itemEl.dataset.slideId && dropTargetPos === pos) return;
    clearDropIndicators();
    dropTargetId = itemEl.dataset.slideId;
    dropTargetPos = pos;
    itemEl.classList.toggle('is-drop-before', pos === 'before');
    itemEl.classList.toggle('is-drop-after', pos === 'after');
  };

  const rerenderSlideList = () => {
    slideListEl.innerHTML = '';
    const allSlides = pres.slides || [];
    const selectedSlideId = getSelectedSlideId?.();
    const q = normalizeQuery(getSearchQuery?.());
    const searchActive = !!q;

    const indexById = new Map();
    for (let i = 0; i < allSlides.length; i += 1) {
      const sid = allSlides[i]?.id;
      if (sid != null) indexById.set(sid, i);
    }

    const matches = [];
    for (let i = 0; i < allSlides.length; i += 1) {
      const s = allSlides[i];
      if (!s) continue;
      if (!searchActive) {
        matches.push({ slide: s, match: null });
        continue;
      }
      const m = findFirstMatchInSlide(s, q);
      if (m) matches.push({ slide: s, match: m });
    }

    const slides = matches.map((x) => x.slide);
    const matchedIds = slides.map((s) => s.id);

    const insertRow = (afterSlideId) =>
      createInsertRow({
        h,
        afterSlideId,
        onRequestInsert,
        getDraggingSlideId: () => draggingSlideId,
        setDraggingSlideId: (id) => {
          draggingSlideId = id;
        },
        setDropIndicator,
        clearDropIndicators,
        moveSlide,
      });

    if (searchActive) {
      slideListEl.append(
        h('div', {
          class: 'help slides-search-hint',
          text: t(
            'editor.slideList.searchHint',
            'Search results — clear the search box to reorder or add slides.'
          ),
        })
      );
    } else {
      // Insert at the very start (before slide 1)
      slideListEl.append(insertRow(null));
    }

    if (searchActive && !slides.length) {
      slideListEl.append(
        h('div', {
          class: 'help slides-search-empty',
          text: t('editor.slideList.empty', 'No slides found.'),
        })
      );
      return {
        total: allSlides.length,
        shown: 0,
        query: q,
        matchedIds: [],
      };
    }

    for (let idx = 0; idx < slides.length; idx += 1) {
      const s = slides[idx];
      const match = matches[idx]?.match || null;
      const item = h('div', { class: 'list-item slide-item' });
      item.dataset.slideId = s.id;
      if (s.id === selectedSlideId) item.classList.add('is-active');
      // Make items programmatically focusable for arrow-key navigation,
      // without adding them to the tab order.
      item.tabIndex = -1;
      item.setAttribute('role', 'button');
      const originalIdx = indexById.has(s.id) ? indexById.get(s.id) : idx;
      item.setAttribute(
        'aria-label',
        t('editor.slideList.selectSlideN', 'Select slide {n}', {
          n: Number(originalIdx) + 1,
        })
      );
      const isDisabled =
        s?.type === 'follow-invite-slide' &&
        s?.content &&
        typeof s.content === 'object' &&
        s.content.enabled === false;
      if (isDisabled) item.classList.add('is-disabled');

      const fullTitle = slideLabel(s, SLIDE_TYPES);
      const primary = slidePrimaryLabel(s, SLIDE_TYPES);
      const num = h('div', {
        class: 'slide-num',
        text: String(Number(originalIdx) + 1),
      });
      const isCollapsed = document.documentElement.classList.contains(
        'is-slides-collapsed'
      );
      const leftCol = h('div', {
        class: 'slide-left',
        'data-drag-tip': (() => {
          if (searchActive) return '';
          if (!isCollapsed)
            return t('editor.slideList.dragToReorder', 'Drag to reorder');
          const primaryText = String(primary || '').trim();
          // Keep it short-ish; this is a hover tooltip in collapsed rail mode.
          const label =
            primaryText.length > 70
              ? `${primaryText.slice(0, 67).trim()}…`
              : primaryText;
          return label
            ? `${Number(originalIdx) + 1}. ${label} • ${t('editor.slideList.dragToReorder', 'Drag to reorder')}`
            : `${Number(originalIdx) + 1}. ${t('editor.slideList.slide', 'Slide')} • ${t('editor.slideList.dragToReorder', 'Drag to reorder')}`;
        })(),
      });
      leftCol.append(
        num,
        searchActive
          ? null
          : h('div', {
              class: 'drag-handle slide-drag-hint',
              'aria-hidden': 'true',
              title: t('editor.slideList.dragToReorder', 'Drag to reorder'),
            })
      );

      const thumbMini = h('div', { class: 'thumb thumb-mini' });
      try {
        thumbMini.append(renderSlideElement(s, { mode: 'thumb' }));
      } catch {
        // ignore render errors in list
      }
      const titleLine = h(
        'div',
        {
          class: 'slide-title-line',
          title: oneLine(fullTitle),
        },
        searchActive
          ? renderHighlightedText(h, primary, q)
          : [String(primary ?? '')]
      );

      const snippetLine =
        searchActive && match?.snippet
          ? h(
              'div',
              {
                class: 'slide-search-snippet',
                title: oneLine(match.snippet),
              },
              [
                h('span', {
                  class: 'slide-search-src',
                  text:
                    match.source === 'notes'
                      ? t('editor.slideList.src.notes', 'Notes: ')
                      : t('editor.slideList.src.text', 'Text: '),
                }),
                ...renderHighlightedText(h, match.snippet, q),
              ]
            )
          : null;

      const meta = h('div', { class: 'slide-meta' }, [
        titleLine,
        h('div', { class: 'slide-subline' }, [
          h('div', {
            class: 'slide-type-pill',
            text: t(
              SLIDE_TYPES[s.type]?.labelKey || `slideType.${s.type}.label`,
              SLIDE_TYPES[s.type]?.label || s.type
            ),
          }),
          isDisabled
            ? h('div', {
                class: 'slide-type-pill',
                text: t('editor.slide.disabled', 'Not used'),
                title: t(
                  'editor.slide.disabled.title',
                  'This slide is skipped during presenting.'
                ),
              })
            : null,
        ]),
        snippetLine,
      ]);

      item.append(leftCol, thumbMini, meta);
      item.addEventListener('click', () => {
        const qNow = normalizeQuery(getSearchQuery?.());
        const searchNow = !!qNow;
        setSelectedSlideId?.(s.id);
        rerenderSlideList();
        rerenderEditor?.();
        rerenderPreview?.();
        if (searchNow) {
          requestAnimationFrame(() => {
            onAfterSelectSlide?.({ slideId: s.id, query: qNow });
          });
        } else {
          // Keep keyboard navigation anchored in the list.
          requestAnimationFrame(() => {
            const el = slideListEl.querySelector(
              `.list-item.slide-item[data-slide-id="${s.id}"]`
            );
            el?.focus?.();
          });
        }
      });

      if (!searchActive) item.setAttribute('draggable', 'true');
      if (!searchActive) item.addEventListener('dragstart', (e) => {
        e.dataTransfer.setData('text/plain', s.id);
        e.dataTransfer.effectAllowed = 'move';
        draggingSlideId = s.id;
        clearDraggingVisuals();
        item.classList.add('is-dragging');
        clearDropIndicators();

        // Use a custom drag image so the browser doesn't snapshot our big scaled thumbnails.
        const ghost = makeDragGhost({
          num: idx + 1,
          title: slidePrimaryLabel(s, SLIDE_TYPES),
          typeLabel: t(
            SLIDE_TYPES[s.type]?.labelKey || `slideType.${s.type}.label`,
            SLIDE_TYPES[s.type]?.label || s.type
          ),
        });
        try {
          e.dataTransfer.setDragImage(ghost, 18, 18);
        } catch {
          // ignore
        }
        setTimeout(() => ghost.remove(), 0);
      });
      if (!searchActive) item.addEventListener('dragover', (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        if (!draggingSlideId) return;
        if (draggingSlideId === s.id) {
          clearDropIndicators();
          return;
        }
        const r = item.getBoundingClientRect();
        const mid = r.top + r.height / 2;
        const pos = e.clientY < mid ? 'before' : 'after';
        setDropIndicator(item, pos);
      });
      if (!searchActive) item.addEventListener('dragleave', (e) => {
        if (e.currentTarget?.contains?.(e.relatedTarget)) return;
        if (dropTargetId === item.dataset.slideId) clearDropIndicators();
      });
      if (!searchActive) item.addEventListener('drop', (e) => {
        e.preventDefault();
        const fromId = e.dataTransfer.getData('text/plain') || draggingSlideId;
        const toId = s.id;
        const pos = dropTargetPos || 'before';
        clearDropIndicators();
        draggingSlideId = null;
        clearDraggingVisuals();
        moveSlide({ fromId, toId, pos });
      });
      if (!searchActive) item.addEventListener('dragend', () => {
        draggingSlideId = null;
        clearDropIndicators();
        clearDraggingVisuals();
      });

      slideListEl.append(item);
      // Insert after this slide (between idx and idx+1, and also after the last slide)
      if (!searchActive) slideListEl.append(insertRow(s.id));
    }

    return {
      total: allSlides.length,
      shown: slides.length,
      query: q,
      matchedIds,
    };
  };

  const updateSelectedSlideListItem = () => {
    const selectedSlideId = getSelectedSlideId?.();
    const slide = pres.slides.find((s) => s.id === selectedSlideId);
    if (!slide) return;
    const item = slideListEl.querySelector(`.list-item[data-slide-id="${selectedSlideId}"]`);
    if (!item) return;
    const titleEl = item.querySelector('.slide-title-line');
    if (titleEl) {
      const fullTitle = slideLabel(slide, SLIDE_TYPES);
      titleEl.textContent = slidePrimaryLabel(slide, SLIDE_TYPES);
      titleEl.title = oneLine(fullTitle);
    }
  };

  const getSlidesForNav = () => {
    const q = normalizeQuery(getSearchQuery?.());
    if (!q) return pres?.slides || [];
    return (pres?.slides || []).filter((s) => !!findFirstMatchInSlide(s, q));
  };

  const { selectSlideByIndex, detach } = attachSlideListKeyNavigation({
    slideListEl,
    pres,
    getSlides: () => getSlidesForNav(),
    getSelectedSlideId,
    setSelectedSlideId,
    rerenderSlideList,
    rerenderEditor,
    rerenderPreview,
  });

  return {
    rerenderSlideList,
    updateSelectedSlideListItem,
    selectSlideByIndex,
    detach,
  };
}


