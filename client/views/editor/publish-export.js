import { hasLangVersion, normalizeLang, otherLang } from '../../lib/i18n.js';
import { lockDocumentScroll } from './editor-utils.js';
import { buildExportUrl } from './publish-export/urls.js';
import { copyToClipboard } from './publish-export/clipboard.js';
import { openPublishModal } from './publish-export/publish-modal.js';
import { doPublish } from './publish-export/publish.js';
import { installDismissOnOutside } from '../../lib/dom.js';

export function setupPublishExportDropdown({
  h,
  api,
  pres,
  id,
  requestSave,
  onError,
  root,
  openOverlayClosers,
} = {}) {
  // Will be assigned after the publish dropdown is created.
  // Kept as a function reference so the publish modal can update the topbar.
  let syncPublishUi = () => {};

  const doPublishWithModal = async () =>
    doPublish({
      api,
      pres,
      id,
      requestSave,
      openPublishModal: (data) =>
        openPublishModal({
          ...data,
          h,
          api,
          pres,
          id,
          root,
          openOverlayClosers,
          lockDocumentScroll,
          copyToClipboard,
          syncPublishUi,
        }),
    });

  const publishDetails = h('details', { class: 'dropdown' });
  const summaryLabel = h('span', { text: 'Publiceren' });
  const publishSummary = h(
    'summary',
    {
      class: 'btn btn-secondary dropdown-trigger',
      title: 'Publiceren',
    },
    [
      summaryLabel,
      h('span', {
        class: 'dropdown-caret',
        text: '▾',
        'aria-hidden': 'true',
      }),
    ]
  );

  const menu = h('div', { class: 'dropdown-menu' });

  const publishItem = h('button', {
    class: 'dropdown-item',
    type: 'button',
    text: 'Publiceren',
    onclick: async () => {
      publishDetails.open = false;
      try {
        // If already published, just open the modal again (no republish needed).
        if (pres?.published?.id) {
          await doPublishWithModal();
          syncPublishUi();
          return;
        }
        const pub = await doPublishWithModal();
        if (!pub) return;
        syncPublishUi();
      } catch (e) {
        onError?.(e);
      }
    },
  });

  const depublishItem = h('button', {
    class: 'dropdown-item is-danger',
    type: 'button',
    text: 'Depubliceren',
    onclick: async () => {
      publishDetails.open = false;
      const publishId =
        typeof pres?.published?.id === 'string' ? pres.published.id : '';
      if (!publishId) return;
      const ok = confirm(
        'Depubliceren?\n\nDit maakt de publieke link en embed-links ongeldig. Iedereen met een gedeelde /p/ of /embed/ link kan de presentatie dan niet meer openen.\n\nAls je deze link gebruikt in een website, uitnodiging, follow-along, notes/QR of andere tooling, zal dat ook niet meer werken.'
      );
      if (!ok) return;
      try {
        await api(`/api/presentations/${id}/publish`, {
          method: 'DELETE',
        });
        delete pres.published;
        syncPublishUi();
      } catch (e) {
        onError?.(e);
      }
    },
  });

  const exportHeader = h('div', {
    class: 'help dropdown-help',
    text: (() => {
      const lang = normalizeLang(pres?.i18n?.active) || 'nl';
      return `Export (${lang === 'nl' ? 'NL' : 'EN'})`;
    })(),
  });

  const exportButtons = [
    h('button', {
      class: 'dropdown-item',
      type: 'button',
      text: 'Tekst printen',
      onclick: () => {
        publishDetails.open = false;
        const lang = normalizeLang(pres?.i18n?.active) || 'nl';
        window.open(
          buildExportUrl(`/api/presentations/${id}/export/pdf`, lang),
          '_blank',
          'noopener,noreferrer'
        );
      },
    }),
    h('button', {
      class: 'dropdown-item',
      type: 'button',
      text: 'PDF',
      onclick: () => {
        publishDetails.open = false;
        const lang = normalizeLang(pres?.i18n?.active) || 'nl';
        window.open(
          buildExportUrl(`/api/presentations/${id}/export/pdf-slides`, lang),
          '_blank',
          'noopener,noreferrer'
        );
      },
    }),
    h('button', {
      class: 'dropdown-item',
      type: 'button',
      text: 'PNG',
      onclick: () => {
        publishDetails.open = false;
        const lang = normalizeLang(pres?.i18n?.active) || 'nl';
        window.open(
          buildExportUrl(`/api/presentations/${id}/export/png`, lang),
          '_blank',
          'noopener,noreferrer'
        );
      },
    }),
    h('button', {
      class: 'dropdown-item',
      type: 'button',
      text: 'PPTX',
      onclick: () => {
        publishDetails.open = false;
        const lang = normalizeLang(pres?.i18n?.active) || 'nl';
        window.open(
          buildExportUrl(`/api/presentations/${id}/export/pptx`, lang),
          '_blank',
          'noopener,noreferrer'
        );
      },
    }),
    h('button', {
      class: 'dropdown-item',
      type: 'button',
      text: 'Handoff ZIP',
      onclick: () => {
        publishDetails.open = false;
        const lang = normalizeLang(pres?.i18n?.active) || 'nl';
        window.open(
          buildExportUrl(`/api/presentations/${id}/export/handoff.zip`, lang),
          '_blank',
          'noopener,noreferrer'
        );
      },
    }),
    h('button', {
      class: 'dropdown-item',
      type: 'button',
      text: 'Notes (MD)',
      onclick: () => {
        publishDetails.open = false;
        const lang = normalizeLang(pres?.i18n?.active) || 'nl';
        window.open(
          buildExportUrl(`/api/presentations/${id}/export/notes.md`, lang),
          '_blank',
          'noopener,noreferrer'
        );
      },
    }),
    h('button', {
      class: 'dropdown-item',
      type: 'button',
      text: 'Notes (DOCX)',
      onclick: () => {
        publishDetails.open = false;
        const lang = normalizeLang(pres?.i18n?.active) || 'nl';
        window.open(
          buildExportUrl(`/api/presentations/${id}/export/notes.docx`, lang),
          '_blank',
          'noopener,noreferrer'
        );
      },
    }),
    h('button', {
      class: 'dropdown-item',
      type: 'button',
      text: 'HTML',
      onclick: () => {
        publishDetails.open = false;
        const lang = normalizeLang(pres?.i18n?.active) || 'nl';
        location.href = buildExportUrl(`/api/presentations/${id}/export/html`, lang);
      },
    }),
    h('button', {
      class: 'dropdown-item',
      type: 'button',
      text: 'JSON',
      onclick: () => {
        publishDetails.open = false;
        const lang = normalizeLang(pres?.i18n?.active) || 'nl';
        location.href = buildExportUrl(`/api/presentations/${id}/export/json`, lang);
      },
    }),
  ];

  const maybeOtherLangExports = (() => {
    const lang = normalizeLang(pres?.i18n?.active) || 'nl';
    const other = otherLang(lang);
    const hasOther = hasLangVersion(pres, other);
    if (!hasOther) return null;
    return h('div', {}, [
      h('div', { class: 'dropdown-sep' }),
      h('div', {
        class: 'help dropdown-help',
        text: `Export (${other === 'nl' ? 'NL' : 'EN'})`,
      }),
      h('button', {
        class: 'dropdown-item',
        type: 'button',
        text: 'Tekst printen',
        onclick: () => {
          publishDetails.open = false;
          window.open(
            buildExportUrl(`/api/presentations/${id}/export/pdf`, other),
            '_blank',
            'noopener,noreferrer'
          );
        },
      }),
      h('button', {
        class: 'dropdown-item',
        type: 'button',
        text: 'PDF',
        onclick: () => {
          publishDetails.open = false;
          window.open(
            buildExportUrl(`/api/presentations/${id}/export/pdf-slides`, other),
            '_blank',
            'noopener,noreferrer'
          );
        },
      }),
      h('button', {
        class: 'dropdown-item',
        type: 'button',
        text: 'PNG',
        onclick: () => {
          publishDetails.open = false;
          window.open(
            buildExportUrl(`/api/presentations/${id}/export/png`, other),
            '_blank',
            'noopener,noreferrer'
          );
        },
      }),
      h('button', {
        class: 'dropdown-item',
        type: 'button',
        text: 'PPTX',
        onclick: () => {
          publishDetails.open = false;
          window.open(
            buildExportUrl(`/api/presentations/${id}/export/pptx`, other),
            '_blank',
            'noopener,noreferrer'
          );
        },
      }),
      h('button', {
        class: 'dropdown-item',
        type: 'button',
        text: 'Handoff ZIP',
        onclick: () => {
          publishDetails.open = false;
          window.open(
            buildExportUrl(`/api/presentations/${id}/export/handoff.zip`, other),
            '_blank',
            'noopener,noreferrer'
          );
        },
      }),
      h('button', {
        class: 'dropdown-item',
        type: 'button',
        text: 'Notes (MD)',
        onclick: () => {
          publishDetails.open = false;
          window.open(
            buildExportUrl(`/api/presentations/${id}/export/notes.md`, other),
            '_blank',
            'noopener,noreferrer'
          );
        },
      }),
      h('button', {
        class: 'dropdown-item',
        type: 'button',
        text: 'Notes (DOCX)',
        onclick: () => {
          publishDetails.open = false;
          window.open(
            buildExportUrl(`/api/presentations/${id}/export/notes.docx`, other),
            '_blank',
            'noopener,noreferrer'
          );
        },
      }),
      h('button', {
        class: 'dropdown-item',
        type: 'button',
        text: 'HTML',
        onclick: () => {
          publishDetails.open = false;
          location.href = buildExportUrl(`/api/presentations/${id}/export/html`, other);
        },
      }),
      h('button', {
        class: 'dropdown-item',
        type: 'button',
        text: 'JSON',
        onclick: () => {
          publishDetails.open = false;
          location.href = buildExportUrl(`/api/presentations/${id}/export/json`, other);
        },
      }),
    ]);
  })();

  menu.append(
    publishItem,
    depublishItem,
    h('div', { class: 'dropdown-sep' }),
    exportHeader,
    ...exportButtons
  );
  if (maybeOtherLangExports) menu.append(maybeOtherLangExports);
  publishDetails.append(publishSummary, menu);

  syncPublishUi = () => {
    const isPublished = !!(
      typeof pres?.published?.id === 'string' && pres.published.id
    );
    depublishItem.disabled = !isPublished;
    publishItem.textContent = isPublished ? 'Gepubliceerd (beheer…)' : 'Publiceren';

    // Summary label: keep short for toolbar; show live dot when published.
    summaryLabel.textContent = isPublished ? 'Gepubliceerd' : 'Publiceren';
    publishSummary.title = isPublished
      ? 'Gepubliceerd (beheer links en instellingen)'
      : 'Publiceren (maak publiek via een link)';
    publishSummary.classList.toggle('btn-published', isPublished);
    // Optional visual dot for published state
    try {
      const existingDot = publishSummary.querySelector('.live-dot');
      if (isPublished && !existingDot) {
        publishSummary.insertBefore(
          h('span', { class: 'live-dot', 'aria-hidden': 'true', text: '●' }),
          summaryLabel
        );
      } else if (!isPublished && existingDot) {
        existingDot.remove();
      }
    } catch {
      // ignore
    }
  };
  syncPublishUi();

  const detach = installDismissOnOutside({
    rootEl: publishDetails,
    isOpen: () => !!publishDetails.open,
    close: () => {
      publishDetails.open = false;
    },
  });

  return { publishEl: publishDetails, syncPublishUi, detach };
}


