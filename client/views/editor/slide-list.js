import { oneLine, slideLabel, slidePrimaryLabel } from './editor-utils.js';
import { attachSlideListKeyNavigation } from './slide-list/keyboard-nav.js';
import { makeDragGhost } from './slide-list/drag-ghost.js';
import { createInsertRow } from './slide-list/insert-row.js';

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
    const slides = pres.slides || [];
    const selectedSlideId = getSelectedSlideId?.();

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

    // Insert at the very start (before slide 1)
    slideListEl.append(insertRow(null));

    for (let idx = 0; idx < slides.length; idx += 1) {
      const s = slides[idx];
      const item = h('div', { class: 'list-item slide-item' });
      item.dataset.slideId = s.id;
      if (s.id === selectedSlideId) item.classList.add('is-active');
      // Make items programmatically focusable for arrow-key navigation,
      // without adding them to the tab order.
      item.tabIndex = -1;
      item.setAttribute('role', 'button');
      item.setAttribute('aria-label', `Selecteer slide ${idx + 1}`);
      const isDisabled =
        s?.type === 'follow-invite-slide' &&
        s?.content &&
        typeof s.content === 'object' &&
        s.content.enabled === false;
      if (isDisabled) item.classList.add('is-disabled');

      const fullTitle = slideLabel(s, SLIDE_TYPES);
      const primary = slidePrimaryLabel(s, SLIDE_TYPES);
      const num = h('div', { class: 'slide-num', text: String(idx + 1) });
      const isCollapsed = document.documentElement.classList.contains(
        'is-slides-collapsed'
      );
      const leftCol = h('div', {
        class: 'slide-left',
        'data-drag-tip': (() => {
          if (!isCollapsed) return 'Sleep om te herschikken';
          const t = String(primary || '').trim();
          // Keep it short-ish; this is a hover tooltip in collapsed rail mode.
          const label = t.length > 70 ? `${t.slice(0, 67).trim()}…` : t;
          return label
            ? `${idx + 1}. ${label} • Sleep om te herschikken`
            : `${idx + 1}. Slide • Sleep om te herschikken`;
        })(),
      });
      leftCol.append(
        num,
        h('div', {
          class: 'drag-handle slide-drag-hint',
          'aria-hidden': 'true',
          title: 'Sleep om te herschikken',
        })
      );

      const thumbMini = h('div', { class: 'thumb thumb-mini' });
      try {
        thumbMini.append(renderSlideElement(s, { mode: 'thumb' }));
      } catch {
        // ignore render errors in list
      }
      const meta = h('div', { class: 'slide-meta' }, [
        h('div', {
          class: 'slide-title-line',
          text: primary,
          title: oneLine(fullTitle),
        }),
        h('div', { class: 'slide-subline' }, [
          h('div', {
            class: 'slide-type-pill',
            text: SLIDE_TYPES[s.type]?.label || s.type,
          }),
          isDisabled
            ? h('div', {
                class: 'slide-type-pill',
                text: 'Niet gebruikt',
                title: 'Deze slide wordt overgeslagen tijdens presenteren',
              })
            : null,
        ]),
      ]);

      item.append(leftCol, thumbMini, meta);
      item.addEventListener('click', () => {
        setSelectedSlideId?.(s.id);
        rerenderSlideList();
        rerenderEditor?.();
        rerenderPreview?.();
        // Keep keyboard navigation anchored in the list.
        requestAnimationFrame(() => {
          const el = slideListEl.querySelector(
            `.list-item.slide-item[data-slide-id="${s.id}"]`
          );
          el?.focus?.();
        });
      });

      item.setAttribute('draggable', 'true');
      item.addEventListener('dragstart', (e) => {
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
          typeLabel: SLIDE_TYPES[s.type]?.label || s.type,
        });
        try {
          e.dataTransfer.setDragImage(ghost, 18, 18);
        } catch {
          // ignore
        }
        setTimeout(() => ghost.remove(), 0);
      });
      item.addEventListener('dragover', (e) => {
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
      item.addEventListener('dragleave', (e) => {
        if (e.currentTarget?.contains?.(e.relatedTarget)) return;
        if (dropTargetId === item.dataset.slideId) clearDropIndicators();
      });
      item.addEventListener('drop', (e) => {
        e.preventDefault();
        const fromId = e.dataTransfer.getData('text/plain') || draggingSlideId;
        const toId = s.id;
        const pos = dropTargetPos || 'before';
        clearDropIndicators();
        draggingSlideId = null;
        clearDraggingVisuals();
        moveSlide({ fromId, toId, pos });
      });
      item.addEventListener('dragend', () => {
        draggingSlideId = null;
        clearDropIndicators();
        clearDraggingVisuals();
      });

      slideListEl.append(item);
      // Insert after this slide (between idx and idx+1, and also after the last slide)
      slideListEl.append(insertRow(s.id));
    }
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

  const { selectSlideByIndex, detach } = attachSlideListKeyNavigation({
    slideListEl,
    pres,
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


