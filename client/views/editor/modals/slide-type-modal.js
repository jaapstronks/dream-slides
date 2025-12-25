import { t } from '../../../lib/ui-i18n.js';

export function openSlideTypeModal({
  h,
  root,
  pres,
  afterSlideId,
  openOverlayClosers,
  closeDrawer,
  openAiAppendWizard,
  renderSlideTypePicker,
  renderSlideLibraryPicker,
} = {}) {
  closeDrawer?.();

  const slides = pres?.slides || [];
  const afterIdxFor = (id) =>
    id == null ? -1 : slides.findIndex((s) => s?.id === id);
  const afterIdForSlideNumber = (n) => {
    const num = Number(n || 0) || 0;
    if (num <= 0) return null;
    if (!slides.length) return null;
    // If the number is higher than we have, insert at the end.
    const clamped = Math.min(slides.length, Math.floor(num));
    return slides[clamped - 1]?.id || null;
  };
  let insertAfterSlideId = afterSlideId ?? null;

  const backdrop = h('div', { class: 'modal-backdrop ps-modal-overlay' });
  const modal = h('div', { class: 'modal ps-modal slide-type-modal' });
  const header = h('div', { class: 'ps-modal-header' });
  const title = h('h2', {
    text: t('editor.slideTypeModal.title', 'Insert slide'),
  });
  const closeBtn = h(
    'button',
    {
      class: 'btn btn-secondary btn-icon ps-modal-close',
      type: 'button',
        'aria-label': t('common.close', 'Close'),
      onclick: () => close(),
    },
    [
      h(
        'svg',
        {
          width: '16',
          height: '16',
          viewBox: '0 0 24 24',
          fill: 'none',
          stroke: 'currentColor',
          'stroke-width': '2',
        },
        [h('path', { d: 'M18 6L6 18M6 6l12 12' })]
      ),
    ]
  );
  header.append(title, closeBtn);

  const body = h('div', { class: 'ps-modal-body' });

  // Allow overriding insert position by slide number.
  const insertControls = h('div', { class: 'ps-insert-controls' });
  const posWrap = h('div', { class: 'ps-insert-row' });
  const posLabel = h('div', {
    class: 'field-label',
    text: t('editor.slideTypeModal.insertAfter', 'Insert after slide'),
  });
  const posInput = h('input', {
    class: 'form-input ps-insert-input',
    type: 'number',
    min: '0',
    step: '1',
    inputmode: 'numeric',
    placeholder: t('editor.slideTypeModal.exampleN', 'e.g. 3'),
    value: (() => {
      const idx = afterIdxFor(insertAfterSlideId);
      return String(idx >= 0 ? idx + 1 : 0);
    })(),
  });
  const applyInsertNumber = () => {
    const n = Number(String(posInput.value || '').trim());
    insertAfterSlideId = afterIdForSlideNumber(n);
    renderActive?.();
  };
  posInput.addEventListener('change', applyInsertNumber);
  posInput.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    applyInsertNumber();
  });
  const endBtn = h('button', {
    class: 'btn btn-secondary',
    type: 'button',
    text: t('editor.slideTypeModal.atEnd', 'At end'),
    onclick: () => {
      if (!slides.length) return;
      posInput.value = String(slides.length);
      applyInsertNumber();
    },
  });
  if (!slides.length) {
    posInput.disabled = true;
    endBtn.disabled = true;
  }
  posWrap.append(posLabel, posInput, endBtn);

  const aiBtn =
    typeof openAiAppendWizard === 'function'
      ? h('button', {
          class: 'btn btn-ai',
          type: 'button',
          text: t('editor.slideTypeModal.aiAdd', '✨ Add with AI…'),
          onclick: () => {
            // Close the picker first (modal/drawer), then open the AI flow.
            close();
            setTimeout(() => {
              try {
                openAiAppendWizard?.();
              } catch {
                // ignore
              }
            }, 0);
          },
        })
      : null;

  if (aiBtn) posWrap.append(aiBtn);
  insertControls.append(posWrap);

  const typesMount = h('div', { class: 'ps-slide-types-mount' });
  const libraryMount = h('div', { class: 'ps-slide-library-mount' });
  let activeTab = 'types'; // types | library

  const renderActive = () => {
    if (activeTab === 'library' && typeof renderSlideLibraryPicker === 'function') {
      typesMount.hidden = true;
      libraryMount.hidden = false;
      renderSlideLibraryPicker?.(libraryMount, {
        afterSlideId: insertAfterSlideId,
        onPicked: () => close(),
      });
      return;
    }
    libraryMount.hidden = true;
    typesMount.hidden = false;
    renderSlideTypePicker?.(typesMount, {
      afterSlideId: insertAfterSlideId,
      onPicked: () => close(),
    });
  };

  const tabs =
    typeof renderSlideLibraryPicker === 'function'
      ? (() => {
          const seg = h('div', { class: 'sb-segmented is-toggle ps-insert-tabs' });
          const btnTypes = h('button', {
            class: `sb-segmented-btn ${activeTab === 'types' ? 'is-active' : ''}`,
            type: 'button',
            text: t('editor.slideTypeModal.tab.types', 'Slide types'),
            onclick: () => {
              activeTab = 'types';
              btnTypes.classList.add('is-active');
              btnLibrary.classList.remove('is-active');
              renderActive();
            },
          });
          const btnLibrary = h('button', {
            class: `sb-segmented-btn ${activeTab === 'library' ? 'is-active' : ''}`,
            type: 'button',
            text: t('editor.slideTypeModal.tab.library', 'Slide library'),
            onclick: () => {
              activeTab = 'library';
              btnLibrary.classList.add('is-active');
              btnTypes.classList.remove('is-active');
              renderActive();
            },
          });
          seg.append(btnTypes, btnLibrary);
          return seg;
        })()
      : null;

  const onKey = (e) => {
    if (e.key === 'Escape') close();
  };

  const close = () => {
    try {
      document.removeEventListener('keydown', onKey);
      backdrop.remove();
    } finally {
      openOverlayClosers?.delete(close);
    }
  };

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });

  renderActive();

  body.append(insertControls, tabs, typesMount, libraryMount);
  modal.append(header, body);
  backdrop.append(modal);
  root.append(backdrop);
  openOverlayClosers?.add(close);
  document.addEventListener('keydown', onKey);
}


