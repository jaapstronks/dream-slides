import { hasLangVersion, normalizeLang, otherLang } from '../../lib/i18n.js';
import { lockDocumentScroll } from './editor-utils.js';
import { buildExportUrl } from './publish-export/urls.js';
import { copyToClipboard } from './publish-export/clipboard.js';
import { openPublishModal } from './publish-export/publish-modal.js';
import { doPublish } from './publish-export/publish.js';
import { createExportDropdown } from './publish-export/export-dropdown.js';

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
  // Will be assigned after the publish button is created.
  // Kept as a function reference so the publish modal can update the topbar button.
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

  const publishBtn = h('button', {
    class: 'btn btn-secondary',
    type: 'button',
    title: 'Publiceren',
    onclick: async () => {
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

  syncPublishUi = () => {
    const isPublished = !!(
      typeof pres?.published?.id === 'string' && pres.published.id
    );
    if (isPublished) {
      publishBtn.classList.add('btn-published');
      publishBtn.innerHTML = '';
      publishBtn.append(
        h('span', { class: 'live-dot', 'aria-hidden': 'true', text: '●' }),
        h('span', { text: 'Gepubliceerd' })
      );
      publishBtn.title = 'Gepubliceerd (klik voor links en instellingen)';
    } else {
      publishBtn.classList.remove('btn-published');
      publishBtn.textContent = 'Publiceren';
      publishBtn.title = 'Publiceren (maak publiek via een link)';
    }
  };
  syncPublishUi();

  const { exportEl: exportDetails, detach } = createExportDropdown({
    h,
    pres,
    id,
    buildExportUrl,
    normalizeLang,
    otherLang,
    hasLangVersion,
  });

  return { publishEl: publishBtn, exportEl: exportDetails, syncPublishUi, detach };
}


