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
  getSupportedLangs,
  writeLangMode,
} from '../lib/i18n.js';
import { createUiModeSwitcher } from './ui-mode-switcher.js';
import { openAiWizard } from './list/modals/ai-wizard.js';
import { openNewPresentationModal } from './list/modals/new-presentation.js';
import { openSlideLibraryModal } from './list/modals/slide-library.js';
import { openAppSettingsModal } from './list/modals/settings.js';
import { getFeatures } from '../lib/features.js';
import { t } from '../lib/ui-i18n.js';

export async function renderList(root, { nav, user } = {}) {
  const features = getFeatures() || {};
  const shell = h('div', { class: 'app-shell' });
  const detachThumbs = [];
  const aborters = [];
  const detachers = [];
  // Open overlays register a close() here so cleanup can safely close them.
  const openOverlayClosers = new Set();
  const closeAllOverlays = () => {
    for (const close of Array.from(openOverlayClosers)) {
      try {
        close();
      } catch {
        // ignore
      }
    }
    openOverlayClosers.clear();
  };
  const localStorageKeyFilter = 'ps:presentation-list-filter';

  const fmtRelativeTime = (iso) => {
    const d = iso ? new Date(iso) : null;
    if (!d || Number.isNaN(d.getTime())) return String(iso || '');
    const diffMs = Date.now() - d.getTime();
    const diffS = Math.max(0, Math.floor(diffMs / 1000));
    if (diffS < 30) return t('list.time.justNow', 'just now');
    if (diffS < 60)
      return t('list.time.secondsAgo', '{count}s ago', {
        count: diffS,
      });
    const diffM = Math.floor(diffS / 60);
    if (diffM < 60)
      return t('list.time.minutesAgo', '{count} min ago', {
        count: diffM,
      });
    const diffH = Math.floor(diffM / 60);
    if (diffH < 24)
      return t('list.time.hoursAgo', '{count}h ago', {
        count: diffH,
      });
    const diffD = Math.floor(diffH / 24);
    if (diffD < 7)
      return t('list.time.daysAgo', '{count}d ago', {
        count: diffD,
      });
    return fmtDate(iso);
  };

  const displayNameFromEmail = (email) => {
    const raw = String(email || '').trim();
    if (!raw) return t('list.unknownUser', 'Unknown');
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
    if (!s) return t('list.unknownInitials', '??');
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
      getSupportedLangs,
      writeLangMode,
    });

  const openNewPresentationModalWrapper = () =>
    openNewPresentationModal({
      h,
      api,
      root,
      nav,
      readLangMode,
      getSupportedLangs,
      writeLangMode,
      onImportJson: () => importInput.click(),
    });

  const openSettingsModal = () =>
    openAppSettingsModal({
      h,
      root,
      nav,
      user,
      openOverlayClosers,
    });

  const topbarInner = h('div', {
    class: 'row spread presentation-grid-frame',
  });
  const brand = h('div', { class: 'presentation-brand' });
  // App/overview brand mark is UI-chrome, not slide branding.
  // In sandbox mode we show DreamSlides branding so users know where they are.
  const isSandbox = !!features?.sandboxMode;
  const brandLogo = isSandbox
    ? '/assets/images/dreamslides-mark.svg'
    : '/assets/images/logo.svg';
  const brandAlt = isSandbox ? 'DreamSlides' : 'CIIIC';
  brand.append(
    h('img', {
      class: 'presentation-brand-logo',
      src: brandLogo,
      alt: brandAlt,
    }),
    h('span', {
      class: 'presentation-brand-title',
      text: isSandbox ? 'DreamSlides' : t('list.brand', 'Slides'),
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
          text: t('list.aiWizard', 'AI wizard'),
          onclick: () => openAiWizardModal(),
        }),
    h('button', {
      class: 'btn btn-secondary',
      text: t('list.settings', 'Settings'),
      onclick: () => openSettingsModal(),
    }),
    h('button', {
      class: 'btn btn-secondary',
      text: t('list.slideLibrary', 'Slide library'),
      onclick: () =>
        openSlideLibraryModal({
          h,
          api,
          root,
          openOverlayClosers,
        }),
    }),
    h('button', {
      class: 'btn btn-primary',
      text: t('list.new', 'New'),
      onclick: () => openNewPresentationModalWrapper(),
    }),
    h('button', {
      class: 'btn btn-secondary btn-logout is-ml-auto',
      text: t('list.logout', 'Sign out'),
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
      h('h2', { class: 'presentation-grid-title', text: t('list.title', 'Presentations') }),
      h('div', {
        class: 'help',
        text: t('list.empty', 'No presentations yet. Click “New”.'),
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

  // When duplicating from the list view, the API returns a full presentation document.
  // Normalize it into the lightweight "list" shape used by the grid cards.
  const toListItem = (pres) => {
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
  };

  // Late-bound hook (wired further down once lists + counters are available).
  let onDeckDuplicated = null;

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
            text: t('list.thumb.empty', 'No slides yet'),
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
          text: t('list.thumb.loading', 'Loading preview…'),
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
            t(
              'list.deleteConfirm',
              'Delete “{title}”? This can’t be undone.',
              { title: p.title }
            )
          )
        )
          return;
        await api(`/api/presentations/${p.id}`, {
          method: 'DELETE',
        });
        nav?.('/app');
      },
    });

    actionsRow.append(btnOpen, btnDuplicate, btnDelete);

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
              ? h('span', { class: 'presentation-shared-badge', text: t('list.sharedBadge', '👥 Shared') })
              : null,
          ]),
          actionsRow,
        ]
      )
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

  const titleEl = h('h2', { class: 'presentation-grid-title', text: t('list.title', 'Presentations') });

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
    label: t('list.filter.all', 'All'),
    count: workspace.length + priv.length,
  });
  const tabWs = makeTab({
    key: 'workspace',
    label: t('list.filter.workspace', 'Workspace'),
    count: workspace.length,
  });
  const tabPriv = makeTab({
    key: 'private',
    label: t('list.filter.private', 'Private'),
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
          text: t('list.section.count', '{count} presentations', { count }),
        }),
      ]),
      h('button', {
        class: 'presentation-section-link',
        type: 'button',
        text: t('list.section.viewAll', 'View all →'),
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
      title: t('list.filter.workspace', 'Workspace'),
      count: workspace.length,
      onViewAll: () => setFilter('workspace'),
    }),
    workspace.length
      ? workspaceListEl
      : h('div', { class: 'help', text: t('list.section.workspaceEmpty', 'No workspace presentations yet.') })
  );

  const privateSectionEl = h('div', {
    class: 'presentation-section',
    'data-section': 'private',
  });
  privateSectionEl.append(
    buildSectionHeader({
      icon: '🔒',
      title: t('list.filter.private', 'Private'),
      count: priv.length,
      onViewAll: () => setFilter('private'),
    }),
    priv.length
      ? privateListEl
      : h('div', { class: 'help', text: t('list.section.privateEmpty', 'No private presentations yet.') })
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

  const tabAllCountEl = tabAll.querySelector('.presentation-filter-count');
  const tabWsCountEl = tabWs.querySelector('.presentation-filter-count');
  const tabPrivCountEl = tabPriv.querySelector('.presentation-filter-count');
  const wsBadgeEl = workspaceSectionEl.querySelector('.presentation-section-badge');
  const privBadgeEl = privateSectionEl.querySelector('.presentation-section-badge');

  const updateCounts = () => {
    const wsCount = workspace.length;
    const privCount = priv.length;
    const allCount = wsCount + privCount;
    if (tabAllCountEl) tabAllCountEl.textContent = String(allCount);
    if (tabWsCountEl) tabWsCountEl.textContent = String(wsCount);
    if (tabPrivCountEl) tabPrivCountEl.textContent = String(privCount);
    if (wsBadgeEl)
      wsBadgeEl.textContent = t('list.section.count', '{count} presentations', {
        count: wsCount,
      });
    if (privBadgeEl)
      privBadgeEl.textContent = t('list.section.count', '{count} presentations', {
        count: privCount,
      });
  };

  onDeckDuplicated = (createdFull) => {
    const created = toListItem(createdFull);
    if (!created?.id) return;

    // Duplicates are always private (server-enforced).
    priv.unshift(created);
    privateListEl.prepend(
      renderCard(created, { isWorkspace: false, highlight: true })
    );
    updateCounts();

    // If user is filtered to workspace-only, make the private copy visible.
    if (filter === 'workspace') setFilter('all');
  };

  applyFilter();
  updateCounts();

  return () => {
    closeAllOverlays();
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
