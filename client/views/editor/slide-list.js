import { oneLine, slideLabel, slidePrimaryLabel } from './editor-utils.js';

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

  const makeDragGhost = ({ num, title, typeLabel }) => {
    const ghost = document.createElement('div');
    ghost.className = 'drag-ghost';
    ghost.innerHTML = `
      <div class="row" style="align-items:center;">
        <div class="ghost-num">${String(num)}</div>
        <div class="ghost-title">${String(title)}</div>
      </div>
      <div class="ghost-type">${String(typeLabel)}</div>
    `;
    document.body.appendChild(ghost);
    return ghost;
  };

  const rerenderSlideList = () => {
    slideListEl.innerHTML = '';
    const slides = pres.slides || [];
    const selectedSlideId = getSelectedSlideId?.();

    const insertRow = (afterSlideId) => {
      const wrap = h('div', { class: 'slide-insert' });
      const btn = h('button', {
        class: 'btn btn-secondary slide-insert-btn',
        text: '+',
        title:
          afterSlideId == null
            ? 'Slide invoegen aan het begin'
            : 'Slide invoegen tussen slides',
        onclick: (e) => {
          e?.preventDefault?.();
          e?.stopPropagation?.();
          onRequestInsert?.({ afterSlideId });
        },
      });
      wrap.append(btn);

      // Drag-over UX: allow drop indicators even when hovering the "+" insert button.
      // Top half => line above the "+" (after the previous slide)
      // Bottom half => line below the "+" (before the next slide)
      const getNeighborTargets = () => {
        const prevItem = wrap.previousElementSibling?.classList?.contains?.('slide-item')
          ? wrap.previousElementSibling
          : null;
        const nextItem = wrap.nextElementSibling?.classList?.contains?.('slide-item')
          ? wrap.nextElementSibling
          : null;
        return { prevItem, nextItem };
      };
      const setIndicatorFromPointer = (e) => {
        if (!draggingSlideId) return;
        const { prevItem, nextItem } = getNeighborTargets();
        const r = wrap.getBoundingClientRect();
        const mid = r.top + r.height / 2;
        const y = e?.clientY ?? mid;

        // Start gap: only "before next"
        if (!prevItem && nextItem) {
          setDropIndicator(nextItem, 'before');
          return;
        }
        // End gap: only "after prev"
        if (prevItem && !nextItem) {
          setDropIndicator(prevItem, 'after');
          return;
        }
        // Middle gap: choose based on pointer position within the insert row
        if (prevItem && nextItem) {
          if (y < mid) setDropIndicator(prevItem, 'after');
          else setDropIndicator(nextItem, 'before');
        }
      };
      const onDragOver = (e) => {
        e.preventDefault();
        try {
          e.dataTransfer.dropEffect = 'move';
        } catch {
          // ignore
        }
        setIndicatorFromPointer(e);
      };
      const onDragLeave = (e) => {
        if (e.currentTarget?.contains?.(e.relatedTarget)) return;
        // Don't aggressively clear; leaving the insert row often means entering a neighbor slide.
      };
      const onDrop = (e) => {
        e.preventDefault();
        const fromId =
          e.dataTransfer?.getData?.('text/plain') || draggingSlideId;
        const { prevItem, nextItem } = getNeighborTargets();
        const r = wrap.getBoundingClientRect();
        const mid = r.top + r.height / 2;
        const y = e?.clientY ?? mid;

        let toId = null;
        let pos = 'before';
        if (!prevItem && nextItem) {
          toId = nextItem.dataset.slideId;
          pos = 'before';
        } else if (prevItem && !nextItem) {
          toId = prevItem.dataset.slideId;
          pos = 'after';
        } else if (prevItem && nextItem) {
          if (y < mid) {
            toId = prevItem.dataset.slideId;
            pos = 'after';
          } else {
            toId = nextItem.dataset.slideId;
            pos = 'before';
          }
        }

        clearDropIndicators();
        draggingSlideId = null;
        if (!fromId || !toId) return;
        moveSlide({ fromId, toId, pos });
      };

      // Attach to both the wrapper and the button, since drag events may target the button directly.
      wrap.addEventListener('dragover', onDragOver);
      wrap.addEventListener('dragleave', onDragLeave);
      wrap.addEventListener('drop', onDrop);
      btn.addEventListener('dragover', onDragOver);
      btn.addEventListener('dragleave', onDragLeave);
      btn.addEventListener('drop', onDrop);

      return wrap;
    };

    // Insert at the very start (before slide 1)
    slideListEl.append(insertRow(null));

    for (let idx = 0; idx < slides.length; idx += 1) {
      const s = slides[idx];
      const item = h('div', { class: 'list-item slide-item' });
      item.dataset.slideId = s.id;
      if (s.id === selectedSlideId) item.classList.add('is-active');
      const isDisabled =
        s?.type === 'follow-invite-slide' &&
        s?.content &&
        typeof s.content === 'object' &&
        s.content.enabled === false;
      if (isDisabled) item.classList.add('is-disabled');

      const num = h('div', { class: 'slide-num', text: String(idx + 1) });
      const leftCol = h('div', {
        class: 'slide-left',
        'data-drag-tip': 'Sleep om te herschikken',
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

      const fullTitle = slideLabel(s, SLIDE_TYPES);
      const primary = slidePrimaryLabel(s, SLIDE_TYPES);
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
      });

      item.setAttribute('draggable', 'true');
      item.addEventListener('dragstart', (e) => {
        e.dataTransfer.setData('text/plain', s.id);
        e.dataTransfer.effectAllowed = 'move';
        draggingSlideId = s.id;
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
        moveSlide({ fromId, toId, pos });
      });
      item.addEventListener('dragend', () => {
        draggingSlideId = null;
        clearDropIndicators();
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

  const selectSlideByIndex = (idx, { scroll = true } = {}) => {
    const slides = pres.slides || [];
    if (!slides.length) return;
    const nextIdx = Math.max(0, Math.min(slides.length - 1, idx));
    const next = slides[nextIdx];
    if (!next) return;
    setSelectedSlideId?.(next.id);
    rerenderSlideList();
    rerenderEditor?.();
    rerenderPreview?.();
    if (scroll) {
      const active = slideListEl.querySelector('.list-item.is-active');
      active?.scrollIntoView?.({ block: 'nearest' });
    }
  };

  const shouldIgnoreKeyEvent = (e) => {
    const el = e?.target;
    if (!el || typeof el !== 'object') return false;
    const tag = String(el.tagName || '').toUpperCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') return true;
    if (el.isContentEditable) return true;
    return false;
  };

  const keyHandler = (e) => {
    if (shouldIgnoreKeyEvent(e)) return;
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    const slides = pres.slides || [];
    const curIdx = slides.findIndex((s) => s.id === getSelectedSlideId?.());
    if (curIdx < 0) return;
    if (e.key === 'ArrowUp') selectSlideByIndex(curIdx - 1);
    if (e.key === 'ArrowDown') selectSlideByIndex(curIdx + 1);
  };
  window.addEventListener('keydown', keyHandler);

  const detach = () => window.removeEventListener('keydown', keyHandler);

  return {
    rerenderSlideList,
    updateSelectedSlideListItem,
    selectSlideByIndex,
    detach,
  };
}


