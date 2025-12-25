import { t } from './ui-i18n.js';
import { toast } from './toast.js';
import { renderSlideElement } from './slide-render.js';
import { loadThemeById } from './theme.js';

function cleanStr(v) {
  return typeof v === 'string' ? v.trim() : '';
}

function lower(v) {
  return cleanStr(v).toLowerCase();
}

function sortByPinnedThenName(items) {
  return [...items].sort((a, b) => {
    const ap = !!(a?.favorite || a?.isFavorite);
    const bp = !!(b?.favorite || b?.isFavorite);
    if (ap !== bp) return ap ? -1 : 1;
    const an = lower(a?.name);
    const bn = lower(b?.name);
    return an.localeCompare(bn);
  });
}

function sortByTrashedThenName(items) {
  return [...items].sort((a, b) => {
    const at = String(a?.trashedAt || '');
    const bt = String(b?.trashedAt || '');
    if (at && bt && at !== bt) return bt.localeCompare(at); // newest first
    if (at !== bt) return at ? -1 : 1;
    const an = lower(a?.name);
    const bn = lower(b?.name);
    return an.localeCompare(bn);
  });
}

function filterItems(items, q, { labelForType } = {}) {
  const query = lower(q);
  if (!query) return items;
  return items.filter((it) => {
    const n = lower(it?.name);
    const type = lower(it?.slideType);
    const typeLabel = lower(labelForType?.(it?.slideType) || '');
    return n.includes(query) || type.includes(query) || typeLabel.includes(query);
  });
}

export function createSlideLibraryPicker({
  h,
  api,
  themeId = '',
  theme: themeObj = null,
  SLIDE_TYPES = null,
  insertFromLibraryItem,
  allowInsert = true,
  initialScope = 'personal',
  initialQuery = '',
} = {}) {
  const themeIdNorm = cleanStr(themeId);
  const themeCache = new Map(); // themeId -> theme object
  let activeScope = initialScope === 'team' ? 'team' : 'personal'; // personal | team
  let activeView = 'library'; // library | trash
  let q = String(initialQuery || '');

  /** @type {{ personal: any[], team: any[] }} */
  const cache = { personal: [], team: [] };
  const loading = new Set();

  const typeLabel = (type) => {
    const def = SLIDE_TYPES?.[type];
    return t(def?.labelKey || `slideType.${type}.label`, def?.label || type);
  };

  const resolveThemeForItem = async (it) => {
    // Prefer explicitly provided theme (editor context) for consistent look.
    if (themeObj && typeof themeObj === 'object') return themeObj;
    const tid = cleanStr(it?.themeId || '');
    const key = tid || themeIdNorm || 'ciiic';
    if (themeCache.has(key)) return themeCache.get(key);
    const loaded = await loadThemeById(key);
    themeCache.set(key, loaded);
    return loaded;
  };

  const makeThumbEl = async (it) => {
    const type = cleanStr(it?.slideType);
    if (!type) return null;
    const slide = {
      id: 'lib-thumb',
      type,
      content: it?.content && typeof it.content === 'object' ? it.content : {},
      notes: '',
    };
    const th = document.createElement('div');
    th.className = 'thumb ps-lib-thumb';
    const thTheme = await resolveThemeForItem(it);
    const el = renderSlideElement(slide, { mode: 'thumb', theme: thTheme });
    th.appendChild(el);
    return th;
  };

  const fetchScope = async (scope) => {
    if (!api) throw new Error('Missing api');
    const s = scope === 'team' ? 'team' : 'personal';
    if (loading.has(s)) return;
    loading.add(s);
    try {
      const qs = themeIdNorm ? `?theme=${encodeURIComponent(themeIdNorm)}` : '';
      const r = await api(`/api/slide-library/${s}${qs}`);
      cache[s] = Array.isArray(r?.items) ? r.items : [];
    } finally {
      loading.delete(s);
    }
  };

  const patchInCache = (scope, id, updater) => {
    const s = scope === 'team' ? 'team' : 'personal';
    const arr = cache[s];
    const idx = arr.findIndex((x) => String(x?.id || '') === id);
    if (idx < 0) return { ok: false };
    const prev = arr[idx];
    const next = updater(prev);
    arr[idx] = next;
    return { ok: true, prev, next };
  };

  const toggleFavorite = async (scope, item, { rerender } = {}) => {
    const s = scope === 'team' ? 'team' : 'personal';
    const id = cleanStr(item?.id);
    if (!id) return;
    const current = s === 'team' ? !!item?.isFavorite : !!item?.favorite;
    const optimistic = !current;
    // Optimistic UI: update immediately, then reconcile with server response.
    const snap = patchInCache(s, id, (prev) => {
      if (s === 'team') return { ...prev, isFavorite: optimistic };
      return { ...prev, favorite: optimistic };
    });
    rerender?.();
    try {
      const updated = await api(`/api/slide-library/${s}/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ favorite: !current }),
      });
      const arr = cache[s];
      const idx = arr.findIndex((x) => String(x?.id || '') === id);
      if (idx >= 0) arr[idx] = updated;
      else cache[s] = [updated, ...arr];
      rerender?.();
    } catch (e) {
      // Revert optimistic update
      if (snap?.ok) {
        patchInCache(s, id, () => snap.prev);
        rerender?.();
      }
      toast.error(String(e?.message || e));
    }
  };

  const setTrashed = async (scope, item, trashed, { rerender } = {}) => {
    const s = scope === 'team' ? 'team' : 'personal';
    const id = cleanStr(item?.id);
    if (!id) return;
    const snap = patchInCache(s, id, (prev) => ({
      ...prev,
      trashedAt: trashed ? new Date().toISOString() : '',
      trashedBy: trashed ? 'you' : '',
      isTrashed: !!trashed,
    }));
    rerender?.();
    try {
      const updated = await api(`/api/slide-library/${s}/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ trashed: !!trashed }),
      });
      const arr = cache[s];
      const idx = arr.findIndex((x) => String(x?.id || '') === id);
      if (idx >= 0) arr[idx] = updated;
      rerender?.();
    } catch (e) {
      if (snap?.ok) {
        patchInCache(s, id, () => snap.prev);
        rerender?.();
      }
      toast.error(String(e?.message || e));
    }
  };

  const pushToTeam = async (item) => {
    const name = cleanStr(item?.name);
    const slideType = cleanStr(item?.slideType);
    if (!name || !slideType) return;
    try {
      await api('/api/slide-library/team', {
        method: 'POST',
        body: JSON.stringify({
          name,
          slideType,
          content: item?.content || {},
          themeId: cleanStr(item?.themeId || themeIdNorm),
        }),
      });
      toast.success(t('slideLibrary.pushToTeam.done', 'Added to team library.'));
      await fetchScope('team');
    } catch (e) {
      toast.error(String(e?.message || e));
    }
  };

  const renderScopeControls = (mount, rerender) => {
    const seg = h('div', { class: 'sb-segmented is-toggle ps-lib-scope' });
    const mkBtn = (scope, labelKey, fallback) =>
      h('button', {
        class: `sb-segmented-btn ${activeScope === scope ? 'is-active' : ''}`,
        type: 'button',
        text: t(labelKey, fallback),
        onclick: async () => {
          activeScope = scope;
          await fetchScope(scope);
          rerender?.();
        },
      });
    seg.append(
      mkBtn('personal', 'slideLibrary.scope.personal', 'Personal'),
      mkBtn('team', 'slideLibrary.scope.team', 'Team')
    );
    mount.append(seg);
  };

  const renderViewControls = (mount, rerender) => {
    const seg = h('div', { class: 'sb-segmented is-toggle ps-lib-scope' });
    const mkBtn = (view, labelKey, fallback) =>
      h('button', {
        class: `sb-segmented-btn ${activeView === view ? 'is-active' : ''}`,
        type: 'button',
        text: t(labelKey, fallback),
        onclick: async () => {
          activeView = view;
          rerender?.();
        },
      });
    seg.append(
      mkBtn('library', 'slideLibrary.view.library', 'Library'),
      mkBtn('trash', 'slideLibrary.view.trash', 'Trash')
    );
    mount.append(seg);
  };

  const renderSearch = (mount, rerender) => {
    const input = h('input', {
      class: 'form-input ps-lib-search',
      type: 'search',
      placeholder: t('slideLibrary.search.placeholder', 'Search slide library…'),
      value: q,
      'aria-label': t('slideLibrary.search.aria', 'Search slide library'),
    });
    input.addEventListener('input', () => {
      q = String(input.value || '');
      rerender?.();
    });
    mount.append(input);
  };

  const renderList = async (mount, scope, { afterSlideId, onPicked, rerender } = {}) => {
    const items = Array.isArray(cache[scope]) ? cache[scope] : [];
    const inView = items.filter((it) => {
      const isTrashed = !!(it?.isTrashed || it?.trashedAt);
      return activeView === 'trash' ? isTrashed : !isTrashed;
    });
    const filtered = filterItems(
      (activeView === 'trash' ? sortByTrashedThenName(inView) : sortByPinnedThenName(inView)),
      q,
      {
        labelForType: typeLabel,
      }
    );

    if (!filtered.length) {
      mount.append(
        h('div', {
          class: 'help ps-lib-empty',
          text:
            activeView === 'trash'
              ? t('slideLibrary.empty.trash', 'Trash is empty.')
              : scope === 'team'
                ? t('slideLibrary.empty.team', 'No slides in the team library yet.')
                : t('slideLibrary.empty.personal', 'No slides in your personal library yet.'),
        })
      );
      return;
    }

    const grid = h('div', { class: 'ps-lib-grid' });
    for (const it of filtered) {
      const fav = scope === 'team' ? !!it?.isFavorite : !!it?.favorite;
      const type = cleanStr(it?.slideType);
      const insertDisabled = type === 'follow-invite-slide';
      const card = h('div', {
        class: `ps-lib-card ${fav ? 'is-favorite' : ''}`,
      });

      // Thumbnail preview
      try {
        const thumb = await makeThumbEl(it);
        if (thumb) card.append(thumb);
      } catch {
        // ignore thumb render errors (never block library usage)
      }

      const top = h('div', { class: 'ps-lib-card-top' });
      const meta = h('div', { class: 'ps-lib-meta' });
      meta.append(
        h('div', { class: 'ps-lib-name', text: cleanStr(it?.name) || 'Untitled' }),
        h('div', {
          class: 'ps-lib-sub',
          text: typeLabel(type || ''),
        })
      );
      const favBtn = h('button', {
        class: `btn btn-secondary btn-icon ps-lib-fav ${fav ? 'is-on' : ''}`,
        type: 'button',
        title: fav
          ? t('slideLibrary.action.unfavorite', 'Unfavorite')
          : t('slideLibrary.action.favorite', 'Favorite'),
        'aria-label': fav
          ? t('slideLibrary.action.unfavorite', 'Unfavorite')
          : t('slideLibrary.action.favorite', 'Favorite'),
        text: fav ? '★' : '☆',
        onclick: () => toggleFavorite(scope, it, { rerender }),
      });
      top.append(meta, favBtn);

      const actions = h('div', { class: 'ps-lib-actions' });
      if (allowInsert && activeView !== 'trash') {
        const insertBtn = h('button', {
          class: 'btn btn-primary is-compact',
          type: 'button',
          text: t('slideLibrary.action.insert', 'Insert'),
          disabled: insertDisabled,
          title: insertDisabled
            ? t(
                'slideLibrary.action.insert.disabled',
                'This slide is managed automatically and can’t be inserted manually.'
              )
            : '',
          onclick: () => {
            if (insertDisabled) return;
            insertFromLibraryItem?.(it, { afterSlideId });
            onPicked?.();
          },
        });
        actions.append(insertBtn);
      }

      if (scope === 'personal' && activeView !== 'trash') {
        const pushBtn = h('button', {
          class: 'btn btn-secondary is-compact',
          type: 'button',
          text: t('slideLibrary.action.pushToTeam', 'Add to team library'),
          onclick: () => pushToTeam(it),
        });
        actions.append(pushBtn);
      }

      // Trash actions (soft delete / restore)
      if (activeView === 'trash') {
        const restoreBtn = h('button', {
          class: 'btn btn-secondary is-compact',
          type: 'button',
          text: t('slideLibrary.action.restore', 'Restore'),
          onclick: () => setTrashed(scope, it, false, { rerender }),
        });
        actions.append(restoreBtn);
      } else {
        const delBtn = h('button', {
          class: 'btn btn-secondary is-compact',
          type: 'button',
          text: t('slideLibrary.action.trash', 'Move to trash'),
          onclick: async () => {
            const ok = confirm(
              t(
                'slideLibrary.action.trash.confirm',
                'Move this slide to trash? (You can restore it from Trash.)'
              )
            );
            if (!ok) return;
            await setTrashed(scope, it, true, { rerender });
          },
        });
        actions.append(delBtn);
      }

      card.append(top, actions);
      grid.append(card);
    }
    mount.append(grid);
  };

  const renderSlideLibraryPicker = async (mount, { afterSlideId, onPicked } = {}) => {
    mount.innerHTML = '';

    const header = h('div', { class: 'ps-lib-header' });
    const rerender = () => renderSlideLibraryPicker(mount, { afterSlideId, onPicked });

    renderScopeControls(header, rerender);
    renderViewControls(header, rerender);
    renderSearch(header, rerender);
    mount.append(header);

    const scope = activeScope === 'team' ? 'team' : 'personal';
    const isLoading = loading.has(scope);
    if (!cache[scope].length && !isLoading) {
      try {
        await fetchScope(scope);
      } catch {
        // ignore
      }
    }

    if (loading.has(scope)) {
      mount.append(
        h('div', {
          class: 'help',
          text: t('common.loading', 'Loading…'),
        })
      );
      return;
    }

    await renderList(mount, scope, { afterSlideId, onPicked, rerender });
  };

  const setState = ({ scope, query } = {}) => {
    if (scope === 'team' || scope === 'personal') activeScope = scope;
    if (typeof query === 'string') q = query;
  };

  return { renderSlideLibraryPicker, setState };
}


