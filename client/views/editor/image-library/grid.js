import { t } from '../../../lib/ui-i18n.js';
import { matchesSearch, getAllTags } from './utils.js';

/**
 * Creates the image library grid component
 * @param {Object} options - Component options
 * @returns {Object} Grid component API
 */
export function createImageLibraryGrid({
  h,
  items,
  onSelectItem,
  getActiveTag,
  setActiveTag,
} = {}) {
  const filtersRow = h('div', { class: 'image-lib-filters' });
  const grid = h('div', {
    class: 'row is-wrap is-start is-gap-lg image-library-grid',
  });

  const qInput = h('input', {
    class: 'form-input',
    placeholder: t(
      'imageLibrary.search.placeholder',
      'Search description, tags, photographer, alt text…'
    ),
  });

  const searchField = h('label', { class: 'stack is-field' }, [
    h('div', { class: 'field-label', text: t('imageLibrary.search.label', 'Search') }),
    qInput,
  ]);

  const renderTagFilters = () => {
    filtersRow.innerHTML = '';
    const allTags = getAllTags(items());
    const activeTag = getActiveTag();

    const mkChip = (label, tagValue) => {
      const isActive = activeTag === tagValue;
      const btn = h('button', {
        class: `btn btn-secondary is-compact-sm is-pill image-lib-tag-chip${
          isActive ? ' is-active' : ''
        }`,
        type: 'button',
        text: label,
        onclick: () => {
          setActiveTag(activeTag === tagValue ? '' : tagValue);
          renderTagFilters();
          renderGrid();
        },
      });
      return btn;
    };

    filtersRow.append(
      mkChip(t('imageLibrary.tags.all', 'All'), ''),
      ...allTags.map((tg) => mkChip(`#${tg}`, tg))
    );
  };

  const renderGrid = () => {
    grid.innerHTML = '';
    const q = qInput.value || '';
    const activeTag = getActiveTag();
    const filtered = items().filter((it) => matchesSearch(it, q, activeTag));

    if (!filtered.length) {
      grid.append(
        h('div', {
          class: 'help',
          text: q.trim()
            ? t('imageLibrary.noResults', 'No results.')
            : t('imageLibrary.empty', 'No items in the library yet.'),
        })
      );
      return;
    }

    for (const it of filtered) {
      const btn = h('button', {
        class: 'btn btn-secondary image-lib-item-btn',
        onclick: () => onSelectItem(it),
      });

      const tags = Array.isArray(it?.tags) ? it.tags : [];
      const tagsEl =
        tags.length > 0
          ? h(
              'div',
              { class: 'image-lib-tags' },
              tags.slice(0, 6).map((tg) =>
                h('span', { class: 'image-lib-tag', text: `#${tg}` })
              )
            )
          : null;

      btn.append(
        h('img', {
          src: it.url,
          alt: '',
          class: 'image-lib-thumb',
          loading: 'lazy',
        }),
        h('div', { class: 'image-lib-meta' }, [
          h('div', {
            class: 'image-lib-title',
            text: it.description || t('imageLibrary.untitled', '(No description)'),
            title: it.description || '',
          }),
          h('div', {
            class: 'help',
            text: it.photographer
              ? t('imageLibrary.photographer', 'Photographer: {name}', {
                  name: it.photographer,
                })
              : t('imageLibrary.photographerEmpty', 'Photographer: —'),
          }),
          tagsEl,
        ])
      );
      grid.append(btn);
    }
  };

  qInput.addEventListener('input', () => renderGrid());

  const setDisabled = (disabled) => {
    qInput.disabled = disabled;
  };

  const focus = () => {
    qInput.focus();
  };

  return {
    searchField,
    filtersRow,
    grid,
    renderTagFilters,
    renderGrid,
    setDisabled,
    focus,
  };
}
