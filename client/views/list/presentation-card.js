import { h } from '../../lib/dom.js';
import { attachThumbScale } from '../../lib/thumb-scale.js';
import { renderSlideElement } from '../../lib/slide-render.js';
import { loadThemeById } from '../../lib/theme.js';
import { toast } from '../../lib/toast.js';
import { displayNameFromEmail, initialsForName, fmtRelativeTime } from '../../lib/user-format.js';
import { t } from '../../lib/ui-i18n.js';

/**
 * Creates a presentation card renderer with shared context
 * @param {Object} ctx - Context with dependencies and callbacks
 * @returns {Object} Card renderer utilities
 */
export function createCardRenderer({
  api,
  nav,
  onDeckDuplicated,
  detachThumbs,
  aborters,
}) {
  const authorEmailForPresentation = (p) =>
    String(p?.updatedBy || p?.createdBy || p?.ownerEmail || '').trim();

  const openPresentation = (id) => nav?.(`/app/${id}`);

  /**
   * Render a presentation card
   * @param {Object} p - Presentation data
   * @param {Object} options - Render options
   * @returns {HTMLElement} Card element
   */
  const renderCard = (p, { isWorkspace, highlight = false } = {}) => {
    const item = h('div', {
      class: 'list-item presentation-card',
      tabindex: '0',
      onclick: (e) => {
        if (e?.target?.closest?.('button,a')) return;
        openPresentation(p.id);
      },
      onkeydown: (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openPresentation(p.id);
        }
      },
    });

    const thumb = h('div', { class: 'thumb' });
    detachThumbs.push(attachThumbScale(thumb, { virtualWidth: 1600 }));

    const showThumbSlide = async (slide, themeId) => {
      thumb.innerHTML = '';
      if (!slide) {
        thumb.append(
          h('div', {
            class: 'help thumb-overlay is-muted',
            text: t('list.thumb.empty', 'No slides yet'),
          })
        );
        return;
      }
      try {
        const theme = await loadThemeById(themeId);
        thumb.append(renderSlideElement(slide, { mode: 'thumb', theme }));
      } catch {
        // ignore thumbnail rendering errors; keep the list usable
      }
    };

    // Prefer server-provided firstSlide for speed, but fall back to fetching
    // the presentation so thumbnails always work (and reflect edits).
    if (p.firstSlide) {
      showThumbSlide(p.firstSlide, p.theme);
    } else {
      showThumbSlide(null, p.theme);
      thumb.append(
        h('div', {
          class: 'help thumb-overlay is-bottom',
          text: t('list.thumb.loading', 'Loading preview…'),
        })
      );
      const ac = new AbortController();
      aborters.push(ac);
      api(`/api/presentations/${p.id}`, { signal: ac.signal })
        .then((full) => {
          const first = full?.slides?.[0] || null;
          showThumbSlide(first, full?.theme);
        })
        .catch(() => {
          // ignore
        });
    }

    const authorEmail = authorEmailForPresentation(p);
    const authorName = displayNameFromEmail(authorEmail);
    const initials = initialsForName(authorName);
    const when = fmtRelativeTime(p?.modified);

    const actionsRow = h('div', { class: 'row presentation-card-actions' });
    const btnOpen = h('button', {
      class: 'btn btn-primary',
      text: t('list.open', 'Open'),
      onclick: (e) => {
        e.stopPropagation();
        openPresentation(p.id);
      },
    });
    const btnDuplicate = h('button', {
      class: 'btn btn-secondary',
      text: t('list.duplicate', 'Duplicate'),
      onclick: async (e) => {
        e.stopPropagation();
        try {
          const created = await api(`/api/presentations/${p.id}/duplicate`, {
            method: 'POST',
          });
          toast.success(t('list.duplicate.done', 'Duplicated.'), {
            id: 'list-duplicate',
            durationMs: 1800,
          });
          onDeckDuplicated?.(created);
        } catch (err) {
          toast.error(String(err?.message || err), { id: 'list-duplicate' });
        }
      },
    });
    const btnDelete = h('button', {
      class: 'btn btn-danger',
      text: t('list.delete', 'Delete'),
      onclick: async (e) => {
        e.stopPropagation();
        if (
          !confirm(
            t('list.deleteConfirm', 'Delete "{title}"? This can\'t be undone.', {
              title: p.title,
            })
          )
        )
          return;
        await api(`/api/presentations/${p.id}`, { method: 'DELETE' });
        nav?.('/app');
      },
    });

    actionsRow.append(btnOpen, btnDuplicate, btnDelete);

    item.append(
      thumb,
      h('div', { class: 'stack is-gap-sm presentation-card-meta' }, [
        h('div', { class: 'presentation-title', text: p.title }),
        h('div', { class: 'presentation-author-row' }, [
          h('div', { class: 'presentation-avatar', text: initials }),
          h('div', { class: 'presentation-author-info' }, [
            h('span', { class: 'presentation-author-name', text: authorName }),
            h('span', { class: 'presentation-author-divider', text: '·' }),
            h('span', { text: when }),
          ]),
          isWorkspace
            ? h('span', {
                class: 'presentation-shared-badge',
                text: t('list.sharedBadge', '👥 Shared'),
              })
            : null,
        ]),
        actionsRow,
      ])
    );

    if (highlight) {
      item.classList.add('is-highlight');
      try {
        item.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } catch {
        // ignore
      }
      setTimeout(() => {
        try {
          item.classList.remove('is-highlight');
        } catch {
          // ignore
        }
      }, 2200);
    }

    return item;
  };

  return { renderCard };
}

/**
 * Convert a full presentation document to a lightweight list item
 * @param {Object} pres - Full presentation object
 * @returns {Object} List item shape
 */
export function toListItem(pres) {
  const p = pres && typeof pres === 'object' ? pres : {};
  const slides = Array.isArray(p.slides) ? p.slides : [];
  const first = slides[0] && typeof slides[0] === 'object' ? slides[0] : null;
  const theme = typeof p.theme === 'string' && p.theme ? p.theme : 'default';
  return {
    id: p.id,
    title: p.title,
    modified: p.modified,
    created: p.created,
    theme,
    ownerEmail: p.ownerEmail || null,
    createdBy: p.createdBy || null,
    updatedBy: p.updatedBy || null,
    scope: p.scope || 'private',
    revision: Number(p.revision) || 1,
    i18n: p.i18n || null,
    firstSlide:
      first && typeof first.id === 'string' && typeof first.type === 'string'
        ? { id: first.id, type: first.type, content: first.content || {} }
        : null,
  };
}
