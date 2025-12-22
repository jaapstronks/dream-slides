import { api } from '../lib/api.js';
import { logout } from '../lib/auth.js';
import { h } from '../lib/dom.js';
import { fmtDate } from '../lib/format.js';
import { attachThumbScale } from '../lib/thumb-scale.js';
import { renderSlideElement } from '../lib/slide-render.js';
import { toast } from '../lib/toast.js';
import { loadThemeById } from '../lib/theme.js';
import {
  readLangMode,
  writeLangMode,
} from '../lib/i18n.js';
import { createUiModeSwitcher } from './ui-mode-switcher.js';
import { openAiWizard } from './list/modals/ai-wizard.js';
import { openNewPresentationModal } from './list/modals/new-presentation.js';
import { getFeatures } from '../lib/features.js';

export async function renderList(root, { nav, user } = {}) {
  const features = getFeatures() || {};
  const shell = h('div', { class: 'app-shell' });
  const detachThumbs = [];
  const aborters = [];
  const detachers = [];
  const localStorageKeyFilter = 'ps:presentation-list-filter';

  const fmtRelativeTime = (iso) => {
    const d = iso ? new Date(iso) : null;
    if (!d || Number.isNaN(d.getTime())) return String(iso || '');
    const diffMs = Date.now() - d.getTime();
    const diffS = Math.max(0, Math.floor(diffMs / 1000));
    if (diffS < 30) return 'zojuist';
    if (diffS < 60) return `${diffS}s geleden`;
    const diffM = Math.floor(diffS / 60);
    if (diffM < 60) return `${diffM} min geleden`;
    const diffH = Math.floor(diffM / 60);
    if (diffH < 24) return `${diffH} uur geleden`;
    const diffD = Math.floor(diffH / 24);
    if (diffD < 7) return `${diffD} dagen geleden`;
    return fmtDate(iso);
  };

  const displayNameFromEmail = (email) => {
    const raw = String(email || '').trim();
    if (!raw) return 'Onbekend';
    const local = raw.includes('@') ? raw.split('@')[0] : raw;
    const cleaned = local
      .replaceAll('.', ' ')
      .replaceAll('_', ' ')
      .replaceAll('-', ' ');
    const parts = cleaned.split(/\s+/).filter(Boolean);
    if (!parts.length) return raw;
    const cap = (s) => s.slice(0, 1).toUpperCase() + s.slice(1);
    return parts.slice(0, 3).map(cap).join(' ');
  };

  const initialsForName = (name) => {
    const s = String(name || '').trim();
    if (!s) return '??';
    const parts = s.split(/\s+/).filter(Boolean);
    const first = parts[0]?.[0] || '?';
    const second = parts.length > 1 ? parts[1]?.[0] : parts[0]?.[1];
    return (first + (second || '')).toUpperCase();
  };

  const authorEmailForPresentation = (p) =>
    String(p?.updatedBy || p?.createdBy || p?.ownerEmail || '').trim();
  const importInput = h('input', {
    type: 'file',
    accept: 'application/json,.json',
    class: 'is-hidden',
  });
  importInput.addEventListener('change', async () => {
    const file = importInput.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const deck = JSON.parse(text);
      const created = await api(
        '/api/presentations/import/json',
        { method: 'POST', body: JSON.stringify(deck) }
      );
      nav?.(`/app/${created.id}`);
    } catch (e) {
      alert(String(e.message || e));
    } finally {
      importInput.value = '';
    }
  });

  const openAiWizardModal = () =>
    openAiWizard({
      h,
      api,
      root,
      nav,
      readLangMode,
      writeLangMode,
    });

  const openNewPresentationModalWrapper = () =>
    openNewPresentationModal({
      h,
      api,
      root,
      nav,
      readLangMode,
      writeLangMode,
    });

  const topbarInner = h('div', {
    class: 'row spread presentation-grid-frame',
  });
  const brand = h('div', { class: 'presentation-brand' });
  // Keep CIIIC as the app/overview brand mark for now (separate from slide themes).
  const brandLogo = '/assets/images/logo.svg';
  const brandAlt = 'CIIIC';
  brand.append(
    h('img', {
      class: 'presentation-brand-logo',
      src: brandLogo,
      alt: brandAlt,
    }),
    h('span', {
      class: 'presentation-brand-title',
      text: 'Slides',
    })
  );
  const topbarActions = h('div', {
    class: 'row is-wrap',
  });
  const uiMode = createUiModeSwitcher({ h });
  detachers.push(uiMode.detach);
  topbarActions.append(
    uiMode.el,
    features.disableAi
      ? null
      : h('button', {
          class: 'btn btn-secondary',
          text: 'AI-wizard',
          onclick: () => openAiWizardModal(),
        }),
    h('button', {
      class: 'btn btn-secondary',
      text: 'JSON importeren',
      onclick: () => importInput.click(),
    }),
    h('button', {
      class: 'btn btn-primary',
      text: 'Nieuw maken',
      onclick: () => openNewPresentationModalWrapper(),
    }),
    h('button', {
      class: 'btn btn-secondary btn-logout is-ml-auto',
      text: 'Uitloggen',
      onclick: async () => {
        await logout();
        nav?.('/login');
      },
    })
  );
  topbarInner.append(brand, topbarActions);
  shell.append(
    h('div', { class: 'topbar presentation-topbar' }, [
      topbarInner,
    ])
  );

  const content = h('div', { class: 'presentation-grid-content' });
  const frame = h('div', { class: 'presentation-grid-frame' });
  content.append(frame);
  shell.append(content);
  root.append(shell);
  root.append(importInput);

  const list = await api('/api/presentations');
  if (!list.length) {
    frame.append(
      h('h2', { class: 'presentation-grid-title', text: 'Presentaties' }),
      h('div', {
        class: 'help',
        text: 'Nog geen presentaties. Klik op “Nieuw maken”.',
      })
    );
    return;
  }

  const workspace = [];
  const priv = [];
  for (const p of Array.isArray(list) ? list : []) {
    if (p?.scope === 'workspace') workspace.push(p);
    else priv.push(p);
  }

  let filter = (() => {
    const raw = String(localStorage.getItem(localStorageKeyFilter) || '').trim();
    return raw === 'workspace' || raw === 'private' ? raw : 'all';
  })();

  const openPresentation = (id) => nav?.(`/app/${id}`);

  const renderCard = (p, { isWorkspace }) => {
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

    const thumb = h('div', {
      class: 'thumb',
    });
    detachThumbs.push(
      attachThumbScale(thumb, { virtualWidth: 1600 })
    );
    const showThumbSlide = async (slide, themeId) => {
      thumb.innerHTML = '';
      if (!slide) {
        thumb.append(
          h('div', {
            class: 'help thumb-overlay is-muted',
            text: 'Nog geen dia’s',
          })
        );
        return;
      }
      try {
        const theme = await loadThemeById(themeId);
        thumb.append(
          renderSlideElement(slide, {
            mode: 'thumb',
            theme,
          })
        );
      } catch {
        // ignore thumbnail rendering errors; keep the list usable
      }
    };

    // Prefer server-provided firstSlide for speed, but fall back to fetching
    // the presentation so thumbnails always work (and reflect edits).
    if (p.firstSlide) showThumbSlide(p.firstSlide, p.theme);
    else {
      showThumbSlide(null, p.theme);
      thumb.append(
        h('div', {
          class: 'help thumb-overlay is-bottom',
          text: 'Voorbeeld laden…',
        })
      );
      const ac = new AbortController();
      aborters.push(ac);
      api(`/api/presentations/${p.id}`, {
        signal: ac.signal,
      })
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

    const actionsRow = h('div', {
      class: 'row presentation-card-actions',
    });
    const btnOpen = h('button', {
      class: 'btn btn-primary',
      text: 'Open',
      onclick: (e) => {
        e.stopPropagation();
        openPresentation(p.id);
      },
    });
    const btnDelete = h('button', {
      class: 'btn btn-danger',
      text: 'Verwijder',
      onclick: async (e) => {
        e.stopPropagation();
        if (
          !confirm(
            `"${p.title}" verwijderen? Dit kan niet ongedaan worden gemaakt.`
          )
        )
          return;
        await api(`/api/presentations/${p.id}`, {
          method: 'DELETE',
        });
        nav?.('/app');
      },
    });

    actionsRow.append(btnOpen, btnDelete);

    item.append(
      thumb,
      h(
        'div',
        { class: 'stack is-gap-sm presentation-card-meta' },
        [
          h('div', {
            class: 'presentation-title',
            text: p.title,
          }),
          h('div', { class: 'presentation-author-row' }, [
            h('div', { class: 'presentation-avatar', text: initials }),
            h('div', { class: 'presentation-author-info' }, [
              h('span', { class: 'presentation-author-name', text: authorName }),
              h('span', { class: 'presentation-author-divider', text: '·' }),
              h('span', { text: when }),
            ]),
            isWorkspace
              ? h('span', { class: 'presentation-shared-badge', text: '👥 Gedeeld' })
              : null,
          ]),
          actionsRow,
        ]
      )
    );
    return item;
  };

  const titleEl = h('h2', { class: 'presentation-grid-title', text: 'Presentaties' });

  const tabsEl = h('div', { class: 'presentation-filter-tabs' });
  const makeTab = ({ key, label, count }) => {
    const btn = h('button', {
      class: 'presentation-filter-tab',
      type: 'button',
      onclick: () => setFilter(key),
    });
    btn.append(
      document.createTextNode(label + ' '),
      h('span', { class: 'presentation-filter-count', text: String(count) })
    );
    return btn;
  };
  const tabAll = makeTab({
    key: 'all',
    label: 'Alles',
    count: workspace.length + priv.length,
  });
  const tabWs = makeTab({
    key: 'workspace',
    label: 'Workspace',
    count: workspace.length,
  });
  const tabPriv = makeTab({
    key: 'private',
    label: 'Privé',
    count: priv.length,
  });
  tabsEl.append(tabAll, tabWs, tabPriv);

  const workspaceListEl = h('div', { class: 'list presentation-grid' });
  const privateListEl = h('div', { class: 'list presentation-grid' });

  const buildSectionHeader = ({ icon, title, count, onViewAll }) =>
    h('div', { class: 'presentation-section-header' }, [
      h('div', { class: 'presentation-section-title' }, [
        h('span', { class: 'presentation-section-icon', text: icon }),
        document.createTextNode(title + ' '),
        h('span', {
          class: 'presentation-section-badge',
          text: `${count} presentaties`,
        }),
      ]),
      h('button', {
        class: 'presentation-section-link',
        type: 'button',
        text: 'Bekijk alle →',
        onclick: () => onViewAll?.(),
      }),
    ]);

  const workspaceSectionEl = h('div', {
    class: 'presentation-section',
    'data-section': 'workspace',
  });
  workspaceSectionEl.append(
    buildSectionHeader({
      icon: '👥',
      title: 'Workspace',
      count: workspace.length,
      onViewAll: () => setFilter('workspace'),
    }),
    workspace.length
      ? workspaceListEl
      : h('div', { class: 'help', text: 'Nog geen workspace presentaties.' })
  );

  const privateSectionEl = h('div', {
    class: 'presentation-section',
    'data-section': 'private',
  });
  privateSectionEl.append(
    buildSectionHeader({
      icon: '🔒',
      title: 'Privé',
      count: priv.length,
      onViewAll: () => setFilter('private'),
    }),
    priv.length
      ? privateListEl
      : h('div', { class: 'help', text: 'Nog geen privé presentaties.' })
  );

  for (const p of workspace)
    workspaceListEl.append(renderCard(p, { isWorkspace: true }));
  for (const p of priv)
    privateListEl.append(renderCard(p, { isWorkspace: false }));

  frame.append(titleEl, tabsEl, workspaceSectionEl, privateSectionEl);

  const applyFilter = () => {
    tabAll.classList.toggle('is-active', filter === 'all');
    tabWs.classList.toggle('is-active', filter === 'workspace');
    tabPriv.classList.toggle('is-active', filter === 'private');

    workspaceSectionEl.style.display = filter === 'private' ? 'none' : 'block';
    privateSectionEl.style.display = filter === 'workspace' ? 'none' : 'block';

    // Hide "Bekijk alle" links when we're already filtered.
    const showLinks = filter === 'all';
    for (const el of frame.querySelectorAll('.presentation-section-link')) {
      el.style.display = showLinks ? '' : 'none';
    }

    // Workspace: show as a single horizontal row in "Alles", full grid otherwise.
    workspaceListEl.classList.toggle('is-row', filter === 'all');
  };

  const setFilter = (next) => {
    const n = next === 'workspace' || next === 'private' ? next : 'all';
    filter = n;
    try {
      localStorage.setItem(localStorageKeyFilter, n);
    } catch {
      // ignore
    }
    applyFilter();
  };

  applyFilter();

  return () => {
    for (const d of detachThumbs) {
      try {
        if (typeof d === 'function') d();
      } catch {
        // ignore
      }
    }
    for (const d of detachers) {
      try {
        if (typeof d === 'function') d();
      } catch {
        // ignore
      }
    }
    for (const a of aborters) {
      try {
        a?.abort?.();
      } catch {
        // ignore
      }
    }
  };
}
