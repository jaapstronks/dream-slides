import { lockDocumentScroll } from './editor-utils.js';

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
  const copyToClipboard = async (text) => {
    const t = String(text ?? '');
    try {
      await navigator.clipboard?.writeText?.(t);
      return true;
    } catch {
      // Fallback: execCommand (best-effort for older Safari / blocked clipboard API)
      try {
        const ta = document.createElement('textarea');
        ta.value = t;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        ta.style.top = '0';
        document.body.append(ta);
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        return Boolean(ok);
      } catch {
        return false;
      }
    }
  };

  const openPublishModal = ({
    url,
    embedUrl,
    iframeSnippet,
    sdkSnippet,
  } = {}) => {
    if (!root) {
      // Back-compat (shouldn't happen in the editor): just open the public URL.
      window.open(url, '_blank', 'noopener,noreferrer');
      return;
    }

    const backdrop = h('div', { class: 'modal-backdrop' });
    const modal = h('div', {
      class: 'modal publish-modal',
      style:
        'width: min(920px, 100%); max-height: calc(100vh - 32px); overflow:auto;',
    });

    const unlockScroll = lockDocumentScroll();
    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      unlockScroll();
      openOverlayClosers?.delete?.(close);
      backdrop.remove();
    };
    openOverlayClosers?.add?.(close);

    const header = h('div', {
      class: 'row spread',
      style: 'align-items:center; gap:10px;',
    });
    header.append(
      h('h2', { text: 'Gepubliceerd' }),
      h('button', {
        class: 'btn btn-secondary',
        text: 'Sluiten',
        onclick: () => close(),
      })
    );

    const topHelp = h('div', {
      class: 'help',
      text: 'Kopieer hieronder de publieke link of embed-code. Tip: de publieke link staat ook op je clipboard.',
    });

    const makeField = ({
      label,
      value,
      kind = 'input', // 'input' | 'textarea'
      openHref,
    }) => {
      const wrap = h('div', { class: 'publish-field' });
      const head = h('div', { class: 'publish-field-head' });
      const labelEl = h('div', { class: 'publish-field-label', text: label });
      const actions = h('div', { class: 'publish-field-actions' });
      const status = h('div', {
        class: 'help publish-field-status',
        style: 'min-height:18px',
      });

      let fieldEl = null;
      if (kind === 'textarea') {
        const ta = h('textarea', {
          class: 'form-input publish-field-input publish-field-textarea',
          readonly: true,
        });
        ta.value = String(value ?? '');
        fieldEl = ta;
      } else {
        fieldEl = h('input', {
          class: 'form-input publish-field-input',
          readonly: true,
          value: String(value ?? ''),
        });
      }

      const showStatus = (msg) => {
        status.textContent = msg || '';
        if (msg) {
          clearTimeout(showStatus._t);
          showStatus._t = setTimeout(() => {
            status.textContent = '';
          }, 1500);
        }
      };

      const btnCopy = h('button', {
        class: 'btn btn-secondary',
        type: 'button',
        text: 'Kopieer',
        onclick: async () => {
          const ok = await copyToClipboard(value);
          showStatus(ok ? 'Gekopieerd.' : 'Kopiëren mislukt (selecteer en kopieer handmatig).');
          try {
            fieldEl.focus?.();
            fieldEl.select?.();
          } catch {
            // ignore
          }
        },
      });
      actions.append(btnCopy);

      if (openHref) {
        actions.append(
          h('a', {
            class: 'btn btn-secondary',
            href: openHref,
            target: '_blank',
            rel: 'noopener noreferrer',
            text: 'Open',
          })
        );
      }

      head.append(labelEl, actions);
      wrap.append(head, fieldEl, status);
      return wrap;
    };

    const grid = h('div', { class: 'publish-grid' }, [
      makeField({
        label: 'Publieke link (open web)',
        value: url,
        kind: 'input',
        openHref: url,
      }),
      makeField({
        label: 'Embed URL',
        value: embedUrl,
        kind: 'input',
      }),
      makeField({
        label: 'Embed code (iframe)',
        value: iframeSnippet,
        kind: 'textarea',
      }),
      makeField({
        label: 'Embed code (SDK)',
        value: sdkSnippet,
        kind: 'textarea',
      }),
    ]);

    modal.append(header, topHelp, grid);
    backdrop.append(modal);
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) close();
    });
    document.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Escape') close();
      },
      { once: true }
    );
    root.append(backdrop);

    // Convenience: copy the public URL on open, but never block the UI if it fails.
    copyToClipboard(url).catch(() => {});
  };

  const doPublish = async () => {
    // Make sure the latest edits are persisted before publishing.
    await requestSave?.();

    const first = pres?.slides?.[0];
    if (!first) throw new Error('Geen slides om te publiceren');

    // Hint about missing alt text on image-based slides (non-blocking, but recommended).
    const slides = Array.isArray(pres?.slides) ? pres.slides : [];
    const missingAlt = [];
    for (let i = 0; i < slides.length; i += 1) {
      const s = slides[i];
      if (!s || typeof s !== 'object') continue;
      if (s.type !== 'image-slide' && s.type !== 'image-text-slide')
        continue;
      const c = s.content && typeof s.content === 'object' ? s.content : {};
      const img = typeof c.image === 'string' ? c.image.trim() : '';
      if (!img) continue;
      const altNl = typeof c.altNl === 'string' ? c.altNl.trim() : '';
      const altEn = typeof c.altEn === 'string' ? c.altEn.trim() : '';
      if (!altNl && !altEn) missingAlt.push(i + 1);
    }
    if (missingAlt.length) {
      const msg = `Let op: deze slides hebben een afbeelding zonder alt-tekst (NL/EN): ${missingAlt.join(
        ', '
      )}\n\nWil je toch publiceren?`;
      // eslint-disable-next-line no-alert
      const ok = confirm(msg);
      if (!ok) return;
    }

    const pub = await api(`/api/presentations/${id}/publish`, {
      method: 'POST',
      body: JSON.stringify({}),
    });

    const url = `${location.origin}${pub.path}`;
    const embedUrl = `${location.origin}/embed/${pub.publishId}-${pub.slug}`;
    const iframeSnippet = `<iframe src="${embedUrl}?controls=1&ui=default&start=0" style="width:100%;aspect-ratio:16/9;border:0;" allowfullscreen></iframe>`;
    const sdkSnippet = `<div id="deck-embed"></div>
<script src="${location.origin}/client/embed-sdk.js"></script>
<script>
  window.PresentationSystemEmbed.createDeckEmbed({
    el: document.getElementById('deck-embed'),
    publishId: '${pub.publishId}',
    options: {
      baseUrl: '${location.origin}',
      controls: true,
      ui: 'default',
      start: 0,
      allowedOrigins: [window.location.origin],
    },
  });
</script>`;

    openPublishModal({ url, embedUrl, iframeSnippet, sdkSnippet });
  };

  const details = h('details', { class: 'dropdown' });
  const summary = h(
    'summary',
    {
      class: 'btn btn-secondary dropdown-trigger',
      title: 'Publiceren, exporteren en printen',
    },
    [
      h('span', { text: 'Delen & exporteren' }),
      h('span', {
        class: 'dropdown-caret',
        text: '▾',
        'aria-hidden': 'true',
      }),
    ]
  );

  const menu = h('div', { class: 'dropdown-menu' }, [
    h('button', {
      class: 'dropdown-item',
      type: 'button',
      text: 'Publiceren',
      onclick: async () => {
        details.open = false;
        try {
          await doPublish();
        } catch (e) {
          onError?.(e);
        }
      },
    }),
    h('div', { class: 'dropdown-sep' }),
    h('button', {
      class: 'dropdown-item',
      type: 'button',
      text: 'Printen (tekst)',
      onclick: () => {
        details.open = false;
        window.open(`/api/presentations/${id}/export/pdf`, '_blank', 'noopener,noreferrer');
      },
    }),
    h('button', {
      class: 'dropdown-item',
      type: 'button',
      text: 'PDF exporteren (slides, A4 liggend)',
      onclick: () => {
        details.open = false;
        window.open(`/api/presentations/${id}/export/pdf-slides`, '_blank', 'noopener,noreferrer');
      },
    }),
    h('button', {
      class: 'dropdown-item',
      type: 'button',
      text: 'PNG exporteren (slides)',
      onclick: () => {
        details.open = false;
        window.open(`/api/presentations/${id}/export/png`, '_blank', 'noopener,noreferrer');
      },
    }),
    h('button', {
      class: 'dropdown-item',
      type: 'button',
      text: 'HTML exporteren',
      onclick: () => {
        details.open = false;
        location.href = `/api/presentations/${id}/export/html`;
      },
    }),
    h('button', {
      class: 'dropdown-item',
      type: 'button',
      text: 'JSON exporteren',
      onclick: () => {
        details.open = false;
        location.href = `/api/presentations/${id}/export/json`;
      },
    }),
  ]);

  details.append(summary, menu);

  const onDocClick = (e) => {
    if (!details.open) return;
    if (details.contains(e.target)) return;
    details.open = false;
  };
  const onDocKey = (e) => {
    if (e.key === 'Escape' && details.open) details.open = false;
  };
  document.addEventListener('click', onDocClick);
  document.addEventListener('keydown', onDocKey);

  const detach = () => {
    document.removeEventListener('click', onDocClick);
    document.removeEventListener('keydown', onDocKey);
  };

  return { el: details, detach };
}


