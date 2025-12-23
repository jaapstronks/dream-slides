import { installDismissOnOutside } from '../../../lib/dom.js';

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
  onVersions,
  onLogout,
} = {}) {
  const detachers = [];

  const btnTranslateOther = h('button', {
    class: 'dropdown-item',
    type: 'button',
    text: 'Vertalen',
    title:
      'Maak (of ververs) de andere taalversie zodat follow-along en wisselen klaar staan.',
    onclick: () => onTranslateOther?.().catch?.((e) => onError?.(e)),
  });

  const btnVersions = h('button', {
    class: 'dropdown-item',
    type: 'button',
    text: 'Versies…',
    onclick: () => onVersions?.({ openOverlayClosers }).catch?.((e) => onError?.(e)),
  });

  const btnShareToWorkspace = h('button', {
    class: 'dropdown-item',
    type: 'button',
    text: 'Delen met workspace…',
    title:
      'Maak deze presentatie beschikbaar voor iedereen in de workspace (zonder realtime samenwerking).',
    onclick: async () => {
      if (String(pres?.scope || 'private') === 'workspace') {
        toast.info('Deze presentatie is al gedeeld met de workspace.', {
          id: 'share-workspace',
          durationMs: 2400,
        });
        return;
      }

      if (isDirty?.()) {
        toast.info('Eerst opslaan…', { id: 'share-workspace', durationMs: 5200 });
        await requestSave?.();
        if (isDirty?.()) {
          toast.error('Kon niet opslaan; delen afgebroken.', { id: 'share-workspace' });
          return;
        }
      }

      // eslint-disable-next-line no-alert
      const ok = confirm(
        `"${pres?.title || 'Deze presentatie'}" delen met de workspace? Iedereen in de workspace kan dit daarna bewerken.`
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
        toast.success('Gedeeld met workspace.', { id: 'share-workspace', durationMs: 2200 });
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
    text: 'Instellingen',
    onclick: () => openSettings?.(),
  });

  const btnLogout = h('button', {
    class: 'dropdown-item is-danger',
    type: 'button',
    text: 'Uitloggen',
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
      title: 'Meer opties',
      'aria-label': 'Meer opties',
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


