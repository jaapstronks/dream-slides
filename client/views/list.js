import { api } from '../lib/api.js';
import { logout } from '../lib/auth.js';
import { h } from '../lib/dom.js';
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
import { openFileConverter } from './list/modals/file-converter.js';
import { createCardRenderer, toListItem } from './list/presentation-card.js';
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

  const openFileConverterModal = () =>
    openFileConverter({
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
    features.disableAi
      ? null
      : h('button', {
          class: 'btn btn-secondary',
          text: t('list.fileConverter', 'Convert file'),
          onclick: () => openFileConverterModal(),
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

  // Late-bound hook (wired further down once lists + counters are available).
  let onDeckDuplicated = null;

  const { renderCard } = createCardRenderer({
    api,
    nav,
    onDeckDuplicated: (created) => onDeckDuplicated?.(created),
    detachThumbs,
    aborters,
  });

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
