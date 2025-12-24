import { installDismissOnOutside } from '../../../lib/dom.js';
import { t } from '../../../lib/ui-i18n.js';

export function createEditorTopbarMoreMenu({
  h,
  root,
  toast,
  api,
  pres,
  id,
  requestSave,
  isDirty,
  rerenderSlideList,
  rerenderEditor,
  rerenderPreview,
  openOverlayClosers,
  openSettings,
  onError,
  nav,
  onTranslateOther,
  canTranslate = true,
  onVersions,
  onLogout,
} = {}) {
  const detachers = [];

  const btnTranslateOther = h('button', {
    class: 'dropdown-item',
    type: 'button',
    text: t('editor.more.translate', 'Translate'),
    title:
      t(
        'editor.more.translate.title',
        'Create (or refresh) the other language version so follow-along and switching are ready.'
      ),
    onclick: () => onTranslateOther?.().catch?.((e) => onError?.(e)),
  });
  btnTranslateOther.style.display = canTranslate ? '' : 'none';

  const btnVersions = h('button', {
    class: 'dropdown-item',
    type: 'button',
    text: t('editor.more.versions', 'Versions…'),
    onclick: () => onVersions?.({ openOverlayClosers }).catch?.((e) => onError?.(e)),
  });

  const btnShareToWorkspace = h('button', {
    class: 'dropdown-item',
    type: 'button',
    text: t('editor.more.shareWorkspace', 'Share to workspace…'),
    title:
      t(
        'editor.more.shareWorkspace.title',
        'Make this presentation available to everyone in the workspace (without realtime collaboration).'
      ),
    onclick: async () => {
      if (String(pres?.scope || 'private') === 'workspace') {
        toast.info(t('editor.more.shareWorkspace.already', 'Already shared to workspace.'), {
          id: 'share-workspace',
          durationMs: 2400,
        });
        return;
      }

      if (isDirty?.()) {
        toast.info(t('common.savingFirst', 'Saving first…'), { id: 'share-workspace', durationMs: 5200 });
        await requestSave?.();
        if (isDirty?.()) {
          toast.error(t('common.saveFailedAborted', 'Could not save; aborted.'), { id: 'share-workspace' });
          return;
        }
      }

      // eslint-disable-next-line no-alert
      const ok = confirm(
        t(
          'editor.more.shareWorkspace.confirm',
          'Share “{title}” to the workspace? Everyone in the workspace will be able to edit it.',
          { title: pres?.title || t('editor.more.shareWorkspace.thisPresentation', 'this presentation') }
        )
      );
      if (!ok) return;

      try {
        const updated = await api(`/api/presentations/${id}/scope`, {
          method: 'PATCH',
          headers: { 'If-Match': String(Number(pres?.revision) || 1) },
          body: JSON.stringify({ scope: 'workspace' }),
        });
        // Keep local in sync without marking dirty (server already persisted).
        if (updated && typeof updated === 'object') {
          if (typeof updated.scope === 'string') pres.scope = updated.scope;
          if (typeof updated.revision === 'number') pres.revision = updated.revision;
          if (typeof updated.updatedBy === 'string') pres.updatedBy = updated.updatedBy;
        }
        toast.success(t('editor.more.shareWorkspace.done', 'Shared to workspace.'), { id: 'share-workspace', durationMs: 2200 });
        rerenderSlideList?.();
        rerenderEditor?.();
        rerenderPreview?.();
      } catch (e) {
        toast.error(String(e?.message || e), { id: 'share-workspace' });
      }
    },
  });

  const btnSettings = h('button', {
    class: 'dropdown-item',
    type: 'button',
    text: t('common.settings', 'Settings'),
    onclick: () => openSettings?.(),
  });

  const btnLogout = h('button', {
    class: 'dropdown-item is-danger',
    type: 'button',
    text: t('common.signOut', 'Sign out'),
    onclick: async () => {
      await onLogout?.().catch?.(() => {});
      nav?.('/login');
    },
  });

  const moreDetails = h('details', { class: 'dropdown' });
  const moreSummary = h(
    'summary',
    {
      class: 'btn btn-secondary btn-icon dropdown-trigger',
      title: t('common.moreOptions', 'More options'),
      'aria-label': t('common.moreOptions', 'More options'),
    },
    [h('span', { text: '⋯', 'aria-hidden': 'true' })]
  );
  const moreMenu = h('div', { class: 'dropdown-menu dropdown-menu-right' }, [
    btnTranslateOther,
    btnVersions,
    // Phase 1: "workspace sharing" is a deck-level action; keep it out of the list UI.
    btnShareToWorkspace,
    btnSettings,
    h('div', { class: 'dropdown-sep' }),
    btnLogout,
  ]);
  moreDetails.append(moreSummary, moreMenu);

  // Close the "more" menu on outside click / Escape (capture-phase; robust against stopPropagation()).
  detachers.push(
    installDismissOnOutside({
      rootEl: moreDetails,
      isOpen: () => !!moreDetails.open,
      close: () => {
        moreDetails.open = false;
      },
    })
  );

  // Ensure menu items close the dropdown before executing actions.
  const closeMoreOnClick = (btn) => {
    const prev = btn.onclick;
    btn.onclick = (e) => {
      try {
        moreDetails.open = false;
      } catch {
        // ignore
      }
      return prev?.(e);
    };
  };
  closeMoreOnClick(btnTranslateOther);
  closeMoreOnClick(btnVersions);
  closeMoreOnClick(btnShareToWorkspace);
  closeMoreOnClick(btnSettings);
  closeMoreOnClick(btnLogout);

  // Warm the notes session or other actions can happen outside; keep module focused.
  // (No-op here.)

  return {
    el: moreDetails,
    detach: () => {
      for (const d of detachers) {
        try {
          if (typeof d === 'function') d();
        } catch {
          // ignore
        }
      }
    },
  };
}


