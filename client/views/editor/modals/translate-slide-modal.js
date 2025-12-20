export async function openTranslateSlideModal({
  slideId,
  h,
  api,
  id,
  pres,
  SLIDE_TYPES,
  toast,
  root,
  lockDocumentScroll,
  openOverlayClosers,
  normalizeLang,
  otherLang,
  translatableKeysForType,
  markDirty,
  rerenderEditor,
  rerenderPreview,
  requestSave,
} = {}) {
  const sid = String(slideId || '').trim();
  if (!sid) return;
  const targetLang = normalizeLang?.(pres?.i18n?.active) || 'nl';
  const sourceLang = otherLang?.(targetLang);
  const slide = (pres?.slides || []).find((s) => s?.id === sid);
  if (!slide) return;
  const srcVersion = pres?.i18n?.versions?.[sourceLang];
  const srcSlide = Array.isArray(srcVersion?.slides)
    ? srcVersion.slides.find((s) => s?.id === sid)
    : null;
  if (!srcSlide) {
    toast?.info(
      sourceLang === 'nl'
        ? 'Bronversie (NL) ontbreekt voor deze slide. Gebruik “Vertalen” om die te maken.'
        : 'Source version (EN) is missing for this slide. Use “Vertalen” to create it.',
      { id: 'slide-translate', durationMs: 2600 }
    );
    return;
  }

  const keys = translatableKeysForType?.(slide?.type) || [];
  const srcContent =
    srcSlide?.content && typeof srcSlide.content === 'object'
      ? srcSlide.content
      : {};
  const fields = {};
  for (const k of keys) {
    const v = srcContent[k];
    if (typeof v === 'string' && v.trim()) fields[k] = v;
  }
  if (Object.keys(fields).length === 0) {
    toast?.info('Geen brontekst gevonden om te vertalen op deze slide.', {
      id: 'slide-translate',
      durationMs: 2200,
    });
    return;
  }

  let translations = {};
  try {
    const resp = await api?.(
      `/api/presentations/${id}/translate/fields`,
      {
        method: 'POST',
        body: JSON.stringify({
          from: sourceLang,
          to: targetLang,
          fields,
        }),
      }
    );
    translations =
      resp?.translations && typeof resp.translations === 'object'
        ? resp.translations
        : {};
  } catch (e) {
    toast?.error(String(e?.message || e), {
      id: 'slide-translate',
    });
    return;
  }

  const backdrop = h('div', { class: 'modal-backdrop' });
  const modal = h('div', {
    class: 'modal',
    style: 'max-width: 880px;',
  });
  const unlockScroll = lockDocumentScroll?.();

  const close = () => {
    try {
      unlockScroll?.();
    } catch {}
    try {
      backdrop.remove();
    } finally {
      openOverlayClosers?.delete(close);
    }
  };
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });

  const header = h('div', {
    class: 'row spread',
    style: 'align-items:center',
  });
  header.append(
    h('h2', {
      text:
        targetLang === 'nl'
          ? 'Vul slide (vertaling) → NL'
          : 'Fill slide (translation) → EN',
    }),
    h('button', {
      class: 'btn btn-secondary',
      text: 'Sluiten',
      onclick: () => close(),
    })
  );

  const hint = h('div', {
    class: 'help',
    style: 'margin-bottom: 10px;',
    text:
      targetLang === 'nl'
        ? 'Preview van de vertaling. Klik “Toepassen” om deze (NL) slide te vullen vanuit de andere taal.'
        : 'Preview of the translation. Click “Apply” to fill this (EN) slide from the other language.',
  });

  const def = SLIDE_TYPES?.[slide?.type];
  const labelForKey = (k) => {
    const f = Array.isArray(def?.fields)
      ? def.fields.find((x) => x?.key === k)
      : null;
    return String(f?.label || k);
  };

  const list = h('div', {
    class: 'stack',
    style: 'gap:12px; margin-top: 10px;',
  });
  for (const k of keys) {
    if (!(k in fields)) continue;
    const fromText = String(fields[k] || '');
    const toText =
      typeof translations?.[k] === 'string' ? translations[k] : '';
    list.append(
      h(
        'div',
        {
          class: 'stack',
          style:
            'padding:12px; border-radius:12px; border:1px solid rgba(255,255,255,0.12); background: rgba(0,0,0,0.16);',
        },
        [
          h('div', {
            class: 'field-label',
            text: labelForKey(k),
          }),
          h('div', {
            class: 'help',
            text: sourceLang === 'nl' ? 'NL (bron)' : 'EN (source)',
          }),
          h('div', {
            style: 'white-space: pre-wrap;',
            text: fromText,
          }),
          h('div', {
            class: 'help',
            style: 'margin-top: 8px;',
            text: targetLang === 'nl' ? 'NL (doel)' : 'EN (target)',
          }),
          h('div', {
            style: 'white-space: pre-wrap;',
            text: toText || '—',
          }),
        ]
      )
    );
  }

  const btnRow = h('div', {
    class: 'row',
    style:
      'gap:10px; justify-content:flex-end; margin-top: 14px;',
  });
  const btnApply = h('button', {
    class: 'btn btn-primary',
    text: 'Toepassen',
  });
  btnApply.addEventListener('click', async () => {
    try {
      for (const [k, v] of Object.entries(translations)) {
        if (typeof v !== 'string') continue;
        slide.content[k] = v;
      }

      markDirty?.();
      rerenderEditor?.();
      rerenderPreview?.();
      await requestSave?.();
      close();
      toast?.success('Slide gevuld.', {
        id: 'slide-translate',
        durationMs: 1800,
      });
    } catch (e) {
      toast?.error(String(e?.message || e), {
        id: 'slide-translate',
      });
    }
  });
  btnRow.append(btnApply);

  modal.append(header, hint, list, btnRow);
  backdrop.append(modal);
  root.append(backdrop);
  openOverlayClosers?.add(close);
}


