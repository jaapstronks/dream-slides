export function openPublishModal({
  h,
  api,
  pres,
  id,
  root,
  openOverlayClosers,
  lockDocumentScroll,
  copyToClipboard,
  syncPublishUi,
  currentLang,
  otherLang: otherLangCode,
  url,
  urlOther,
  embedUrl,
  embedUrlOther,
  iframeSnippet,
  iframeSnippetOther,
  sdkSnippet,
  sdkSnippetOther,
} = {}) {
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
    style: 'margin-bottom: 10px;',
    text: 'Kopieer hieronder de publieke link of embed-code. Tip: de publieke link staat ook op je clipboard.',
  });

  const slugRow = (() => {
    const currentSlug =
      typeof pres?.published?.slug === 'string' ? pres.published.slug : '';
    const publishId =
      typeof pres?.published?.id === 'string' ? pres.published.id : '';
    if (!publishId) return h('div', { style: 'display:none' });

    const wrap = h('div', { class: 'publish-field' });
    const head = h('div', { class: 'publish-field-head' });
    head.append(
      h('div', { class: 'publish-field-label', text: 'Slug' }),
      h('div', { class: 'publish-field-actions' }, [
        h('button', {
          class: 'btn btn-secondary',
          type: 'button',
          text: 'Opslaan',
          onclick: async () => {
            try {
              const resp = await api(
                `/api/presentations/${id}/publish/slug`,
                {
                  method: 'PATCH',
                  body: JSON.stringify({ slug: input.value }),
                }
              );
              pres.published = pres.published || {};
              pres.published.slug = resp.slug;
              status.textContent = 'Opgeslagen.';
              input.value = resp.slug;
            } catch (e) {
              status.textContent = String(e?.message || e);
            }
          },
        }),
      ])
    );
    const input = h('input', {
      class: 'form-input publish-field-input',
      value: currentSlug,
      placeholder: 'bijv. mijn-presentatie',
    });
    const status = h('div', {
      class: 'help publish-field-status',
      style: 'min-height:18px',
      text:
        'Tip: bestaande links blijven werken (ze redirecten naar de nieuwe slug).',
    });
    wrap.append(head, input, status);
    return wrap;
  })();

  const dangerRow = (() => {
    const publishId =
      typeof pres?.published?.id === 'string' ? pres.published.id : '';
    if (!publishId) return h('div', { style: 'display:none' });
    return h('div', { class: 'publish-field' }, [
      h('div', { class: 'publish-field-head' }, [
        h('div', { class: 'publish-field-label', text: 'Publicatie' }),
      ]),
      h('div', { class: 'help', text: 'Je kunt de publicatie ook weer intrekken.' }),
      h(
        'div',
        {
          class: 'row',
          style: 'justify-content:flex-end; margin-top:10px;',
        },
        [
          h('button', {
            class: 'btn btn-danger',
            type: 'button',
            text: 'Depubliceren',
            onclick: async () => {
              const ok = confirm(
                'Depubliceren?\n\nDit maakt de publieke link en embed-links ongeldig. Iedereen met een gedeelde /p/ of /embed/ link kan de presentatie dan niet meer openen.\n\nAls je deze link gebruikt in een website, uitnodiging, follow-along, notes/QR of andere tooling, zal dat ook niet meer werken.'
              );
              if (!ok) return;
              try {
                await api(`/api/presentations/${id}/publish`, {
                  method: 'DELETE',
                });
                delete pres.published;
                syncPublishUi?.();
                close();
              } catch (e) {
                // eslint-disable-next-line no-alert
                alert(String(e?.message || e));
              }
            },
          }),
        ]
      ),
    ]);
  })();

  const langLabel = currentLang === 'nl' ? 'NL' : 'EN';
  const otherLabel =
    otherLangCode === 'nl' ? 'NL' : otherLangCode === 'en-GB' ? 'EN' : '';

  const makeRow = ({ label, value, openHref, kind = 'input' } = {}) => {
    const wrap = h('div', { class: 'publish-row' });
    const labelEl = h('div', { class: 'publish-row-label', text: label });

    const status = h('div', {
      class: 'help publish-row-status',
      style: 'display:none;',
    });

    let fieldEl = null;
    if (kind === 'textarea') {
      const ta = h('textarea', {
        class: 'form-input publish-row-input publish-row-textarea',
        readonly: true,
      });
      ta.value = String(value ?? '');
      fieldEl = ta;
    } else {
      fieldEl = h('input', {
        class: 'form-input publish-row-input',
        readonly: true,
        value: String(value ?? ''),
      });
    }

    const showStatus = (msg) => {
      const m = String(msg || '').trim();
      status.textContent = m;
      status.style.display = m ? 'block' : 'none';
      if (!m) return;
      clearTimeout(showStatus._t);
      showStatus._t = setTimeout(() => {
        status.textContent = '';
        status.style.display = 'none';
      }, 1500);
    };

    const actions = h('div', { class: 'publish-row-actions' });
    actions.append(
      h('button', {
        class: 'btn btn-secondary',
        type: 'button',
        text: 'Kopieer',
        onclick: async () => {
          const ok = await copyToClipboard(value);
          showStatus(
            ok
              ? 'Gekopieerd.'
              : 'Kopiëren mislukt (selecteer en kopieer handmatig).'
          );
          try {
            fieldEl.focus?.();
            fieldEl.select?.();
          } catch {
            // ignore
          }
        },
      })
    );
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

    const mainRow = h('div', { class: 'publish-row-main' });
    mainRow.append(labelEl, fieldEl, actions);

    wrap.append(mainRow, status);
    return wrap;
  };

  const makeLangSection = ({
    langShort,
    urlVal,
    embedUrlVal,
    iframeVal,
    sdkVal,
    showAdvanced = false,
  } = {}) => {
    const section = h('div', { class: 'publish-lang' });
    section.append(h('div', { class: 'publish-lang-title', text: langShort }));
    section.append(
      makeRow({ label: `Link (${langShort})`, value: urlVal, openHref: urlVal }),
      makeRow({ label: `Embed URL (${langShort})`, value: embedUrlVal })
    );

    if (showAdvanced) {
      section.append(
        makeRow({ label: `Iframe (${langShort})`, value: iframeVal, kind: 'textarea' }),
        makeRow({ label: `SDK (${langShort})`, value: sdkVal, kind: 'textarea' })
      );
    }
    return section;
  };

  const main = h('div', { class: 'publish-sections' });
  main.append(
    makeLangSection({
      langShort: langLabel,
      urlVal: url,
      embedUrlVal: embedUrl,
      iframeVal: iframeSnippet,
      sdkVal: sdkSnippet,
      showAdvanced: false,
    })
  );
  if (urlOther) {
    main.append(
      makeLangSection({
        langShort: otherLabel || '—',
        urlVal: urlOther,
        embedUrlVal: embedUrlOther,
        iframeVal: iframeSnippetOther,
        sdkVal: sdkSnippetOther,
        showAdvanced: false,
      })
    );
  }

  const advanced = h('details', { class: 'publish-advanced' });
  advanced.append(
    h('summary', {
      class: 'publish-advanced-summary',
      text: 'Geavanceerd (iframe / SDK)',
    })
  );
  const advBody = h('div', { class: 'publish-advanced-body' });
  advBody.append(
    makeLangSection({
      langShort: langLabel,
      urlVal: url,
      embedUrlVal: embedUrl,
      iframeVal: iframeSnippet,
      sdkVal: sdkSnippet,
      showAdvanced: true,
    })
  );
  if (urlOther) {
    advBody.append(
      makeLangSection({
        langShort: otherLabel || '—',
        urlVal: urlOther,
        embedUrlVal: embedUrlOther,
        iframeVal: iframeSnippetOther,
        sdkVal: sdkSnippetOther,
        showAdvanced: true,
      })
    );
  }
  advanced.append(advBody);

  const grid = h('div', { class: 'publish-grid' }, [main, advanced]);

  // Put "Publicatie" controls at the top (most important + potentially destructive),
  // then the slug, then the link guidance + link sections.
  modal.append(header, dangerRow, slugRow, topHelp, grid);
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
}


