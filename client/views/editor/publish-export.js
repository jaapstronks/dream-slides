import { hasLangVersion, normalizeLang, otherLang } from '../../lib/i18n.js';
import { lockDocumentScroll } from './editor-utils.js';
import { buildExportUrl } from './publish-export/urls.js';
import { copyToClipboard } from './publish-export/clipboard.js';
import { openPublishModal } from './publish-export/publish-modal.js';
import { doPublish } from './publish-export/publish.js';
import { installDismissOnOutside } from '../../lib/dom.js';
import { t } from '../../lib/ui-i18n.js';

export function setupPublishExportDropdown({
  h,
  api,
  toast,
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
      h,
      root,
      api,
      toast,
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
      openOverlayClosers,
    });

  const publishDetails = h('details', { class: 'dropdown' });
  const summaryLabel = h('span', { text: t('editor.publish.publish', 'Publish') });
  const publishSummary = h(
    'summary',
    {
      class: 'btn btn-secondary dropdown-trigger',
      title: t('editor.publish.publish.title', 'Publish (make public via a link)'),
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
    text: t('editor.publish.publish', 'Publish'),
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
    text: t('editor.publish.unpublish', 'Unpublish'),
    onclick: async () => {
      publishDetails.open = false;
      const publishId =
        typeof pres?.published?.id === 'string' ? pres.published.id : '';
      if (!publishId) return;
      const ok = confirm(
        t(
          'editor.publish.unpublish.confirm',
          'Unpublish?\n\nThis will invalidate the public link and embed links. Anyone with a shared /p/ or /embed/ link will no longer be able to open the presentation.\n\nIf you use this link in a website, invite, follow-along, notes/QR or other tooling, it will stop working there too.'
        )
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
      return t('editor.export.header', 'Export ({lang})', {
        lang: lang === 'nl' ? 'NL' : 'EN',
      });
    })(),
  });

  const exportButtons = [
    h('button', {
      class: 'dropdown-item',
      type: 'button',
      text: t('editor.export.printText', 'Print text'),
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
        text: t('editor.export.header', 'Export ({lang})', {
          lang: other === 'nl' ? 'NL' : 'EN',
        }),
      }),
      h('button', {
        class: 'dropdown-item',
        type: 'button',
        text: t('editor.export.printText', 'Print text'),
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
    publishItem.textContent = isPublished
      ? t('editor.publish.manage', 'Published (manage…)')
      : t('editor.publish.publish', 'Publish');

    // Summary label: keep short for toolbar; show live dot when published.
    summaryLabel.textContent = isPublished
      ? t('editor.publish.published', 'Published')
      : t('editor.publish.publish', 'Publish');
    publishSummary.title = isPublished
      ? t(
          'editor.publish.published.title',
          'Published (manage links and settings)'
        )
      : t('editor.publish.publish.title', 'Publish (make public via a link)');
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


