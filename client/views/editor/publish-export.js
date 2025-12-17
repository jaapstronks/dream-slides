import { lockDocumentScroll } from './editor-utils.js';
import { hasLangVersion, normalizeLang, otherLang } from '../../lib/i18n.js';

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
      style: 'margin-bottom: 10px;',
      text: 'Kopieer hieronder de publieke link of embed-code. Tip: de publieke link staat ook op je clipboard.',
    });

    const slugRow = (() => {
      const currentSlug =
        typeof pres?.published?.slug === 'string'
          ? pres.published.slug
          : '';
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
                    body: JSON.stringify({
                      slug: input.value,
                    }),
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
        h('div', { class: 'row', style: 'justify-content:flex-end; margin-top:10px;' }, [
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
                syncPublishUi();
                close();
              } catch (e) {
                // eslint-disable-next-line no-alert
                alert(String(e?.message || e));
              }
            },
          }),
        ]),
      ]);
    })();

    const langLabel = currentLang === 'nl' ? 'NL' : 'EN';
    const otherLabel =
      otherLangCode === 'nl' ? 'NL' : otherLangCode === 'en-GB' ? 'EN' : '';

    const makeRow = ({
      label,
      value,
      openHref,
      kind = 'input', // input | textarea
    }) => {
      const wrap = h('div', { class: 'publish-row' });
      const labelEl = h('div', {
        class: 'publish-row-label',
        text: label,
      });

      const status = h('div', {
        class: 'help publish-row-status',
        style: 'display:none;',
      });

      let fieldEl = null;
      if (kind === 'textarea') {
        const ta = h('textarea', {
          class:
            'form-input publish-row-input publish-row-textarea',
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

      const actions = h('div', {
        class: 'publish-row-actions',
      });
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
    }) => {
      const section = h('div', { class: 'publish-lang' });
      section.append(
        h('div', { class: 'publish-lang-title', text: langShort })
      );
      section.append(
        makeRow({
          label: `Link (${langShort})`,
          value: urlVal,
          openHref: urlVal,
        }),
        makeRow({
          label: `Embed URL (${langShort})`,
          value: embedUrlVal,
        })
      );

      if (showAdvanced) {
        section.append(
          makeRow({
            label: `Iframe (${langShort})`,
            value: iframeVal,
            kind: 'textarea',
          }),
          makeRow({
            label: `SDK (${langShort})`,
            value: sdkVal,
            kind: 'textarea',
          })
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
  };

  const doPublish = async () => {
    // Make sure the latest edits are persisted before publishing.
    await requestSave?.();

    const alreadyPublished = !!(
      typeof pres?.published?.id === 'string' && pres.published.id
    );
    if (!alreadyPublished) {
      const ok = confirm(
        'Publiceren?\n\nDit maakt de presentatie publiek toegankelijk voor iedereen met de link.'
      );
      if (!ok) return null;
    }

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

    const currentLang = normalizeLang(pres?.i18n?.active) || 'nl';
    const other = otherLang(currentLang);
    const hasOther = hasLangVersion(pres, other);

    const url = `${location.origin}${pub.path}?lang=${encodeURIComponent(
      currentLang
    )}`;
    const urlOther = hasOther
      ? `${location.origin}${pub.path}?lang=${encodeURIComponent(other)}`
      : '';

    const embedUrlBase = `${location.origin}/embed/${pub.publishId}-${pub.slug}`;
    const embedUrl = `${embedUrlBase}?lang=${encodeURIComponent(
      currentLang
    )}`;
    const embedUrlOther = hasOther
      ? `${embedUrlBase}?lang=${encodeURIComponent(other)}`
      : '';

    const iframeSnippet = `<iframe src="${embedUrl}&controls=1&ui=default&start=0" style="width:100%;aspect-ratio:16/9;border:0;" allowfullscreen></iframe>`;
    const iframeSnippetOther = embedUrlOther
      ? `<iframe src="${embedUrlOther}&controls=1&ui=default&start=0" style="width:100%;aspect-ratio:16/9;border:0;" allowfullscreen></iframe>`
      : '';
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
      lang: '${currentLang}',
      allowedOrigins: [window.location.origin],
    },
  });
</script>`;

    const sdkSnippetOther = hasOther
      ? `<div id="deck-embed"></div>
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
      lang: '${other}',
      allowedOrigins: [window.location.origin],
    },
  });
</script>`
      : '';

    openPublishModal({
      currentLang,
      otherLang: other,
      url,
      urlOther,
      embedUrl,
      embedUrlOther,
      iframeSnippet,
      iframeSnippetOther,
      sdkSnippet,
      sdkSnippetOther,
    });
    pres.published = pres.published || {};
    pres.published.id = pub.publishId;
    pres.published.slug = pub.slug;
    pres.published.ogImageUrl = pub.ogImageUrl || '';
    return pub;
  };

  const publishBtn = h('button', {
    class: 'btn btn-secondary',
    type: 'button',
    title: 'Publiceren',
    onclick: async () => {
      try {
        // If already published, just open the modal again (no republish needed).
        if (pres?.published?.id) {
          await doPublish();
          syncPublishUi();
          return;
        }
        const pub = await doPublish();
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

  const exportDetails = h('details', { class: 'dropdown' });
  const exportSummary = h(
    'summary',
    {
      class: 'btn btn-secondary dropdown-trigger',
      title: 'Exporteren',
    },
    [
      h('span', { text: 'Exporteren' }),
      h('span', {
        class: 'dropdown-caret',
        text: '▾',
        'aria-hidden': 'true',
      }),
    ]
  );

  const menu = h('div', { class: 'dropdown-menu' }, [
    h('div', {
      class: 'help',
      style: 'padding: 8px 10px; opacity: 0.8;',
      text: (() => {
        const lang = normalizeLang(pres?.i18n?.active) || 'nl';
        return `Export (${lang === 'nl' ? 'NL' : 'EN'})`;
      })(),
    }),
    h('button', {
      class: 'dropdown-item',
      type: 'button',
      text: 'Tekst printen',
      onclick: () => {
        exportDetails.open = false;
        const lang = normalizeLang(pres?.i18n?.active) || 'nl';
        window.open(
          `/api/presentations/${id}/export/pdf?lang=${encodeURIComponent(lang)}`,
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
        exportDetails.open = false;
        const lang = normalizeLang(pres?.i18n?.active) || 'nl';
        window.open(
          `/api/presentations/${id}/export/pdf-slides?lang=${encodeURIComponent(lang)}`,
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
        exportDetails.open = false;
        const lang = normalizeLang(pres?.i18n?.active) || 'nl';
        window.open(
          `/api/presentations/${id}/export/png?lang=${encodeURIComponent(lang)}`,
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
        exportDetails.open = false;
        const lang = normalizeLang(pres?.i18n?.active) || 'nl';
        location.href = `/api/presentations/${id}/export/html?lang=${encodeURIComponent(
          lang
        )}`;
      },
    }),
    h('button', {
      class: 'dropdown-item',
      type: 'button',
      text: 'JSON',
      onclick: () => {
        exportDetails.open = false;
        const lang = normalizeLang(pres?.i18n?.active) || 'nl';
        location.href = `/api/presentations/${id}/export/json?lang=${encodeURIComponent(
          lang
        )}`;
      },
    }),
    (() => {
      const lang = normalizeLang(pres?.i18n?.active) || 'nl';
      const other = otherLang(lang);
      const hasOther = hasLangVersion(pres, other);
      if (!hasOther) return h('div', { style: 'display:none' });
      return h('div', {}, [
        h('div', { class: 'dropdown-sep' }),
        h('div', {
          class: 'help',
          style: 'padding: 8px 10px; opacity: 0.8;',
          text: `Export (${other === 'nl' ? 'NL' : 'EN'})`,
        }),
        h('button', {
          class: 'dropdown-item',
          type: 'button',
          text: 'Tekst printen',
          onclick: () => {
            exportDetails.open = false;
            window.open(
              `/api/presentations/${id}/export/pdf?lang=${encodeURIComponent(other)}`,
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
            exportDetails.open = false;
            window.open(
              `/api/presentations/${id}/export/pdf-slides?lang=${encodeURIComponent(other)}`,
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
            exportDetails.open = false;
            window.open(
              `/api/presentations/${id}/export/png?lang=${encodeURIComponent(other)}`,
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
            exportDetails.open = false;
            location.href = `/api/presentations/${id}/export/html?lang=${encodeURIComponent(
              other
            )}`;
          },
        }),
        h('button', {
          class: 'dropdown-item',
          type: 'button',
          text: 'JSON',
          onclick: () => {
            exportDetails.open = false;
            location.href = `/api/presentations/${id}/export/json?lang=${encodeURIComponent(
              other
            )}`;
          },
        }),
      ]);
    })(),
  ]);

  exportDetails.append(exportSummary, menu);

  const onDocClick = (e) => {
    if (!exportDetails.open) return;
    if (exportDetails.contains(e.target)) return;
    exportDetails.open = false;
  };
  const onDocKey = (e) => {
    if (e.key === 'Escape' && exportDetails.open) exportDetails.open = false;
  };
  document.addEventListener('click', onDocClick);
  document.addEventListener('keydown', onDocKey);

  const detach = () => {
    document.removeEventListener('click', onDocClick);
    document.removeEventListener('keydown', onDocKey);
  };

  return { publishEl: publishBtn, exportEl: exportDetails, syncPublishUi, detach };
}


