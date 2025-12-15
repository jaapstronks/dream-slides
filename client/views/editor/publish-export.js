export function setupPublishExportDropdown({
  h,
  api,
  pres,
  id,
  requestSave,
  onError,
} = {}) {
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
    try {
      await navigator.clipboard?.writeText?.(url);
    } catch {
      // ignore
    }

    // eslint-disable-next-line no-alert
    prompt('Publieke link (gedeeld op het open web):', url);
    // eslint-disable-next-line no-alert
    prompt('Embed URL:', embedUrl);
    // eslint-disable-next-line no-alert
    prompt('Embed code (iframe):', iframeSnippet);
    // eslint-disable-next-line no-alert
    prompt('Embed code (SDK):', sdkSnippet);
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


