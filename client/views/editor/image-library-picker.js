import { lockDocumentScroll } from './editor-utils.js';

export const readFileAsDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });

export function openImageLibraryPicker({
  title = 'Beeldbank',
  allowCaptionCredit = false,
  onPick,
  user,
  api,
  h,
  root,
  openOverlayClosers,
} = {}) {
  const backdrop = h('div', { class: 'modal-backdrop' });
  const modal = h('div', {
    class: 'modal',
    style: 'width: min(980px, 100%); max-height: calc(100vh - 32px); overflow:auto;',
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
    h('h2', { text: title }),
    h('button', {
      class: 'btn btn-secondary',
      text: 'Sluiten',
      onclick: () => close(),
    })
  );

  const status = h('div', {
    class: 'help',
    style: 'min-height:18px',
  });

  const qInput = h('input', {
    class: 'form-input',
    placeholder: 'Zoek op titel, fotograaf, alt-tekst…',
  });

  const creditRow = h('label', {
    class: 'row',
    style: 'gap:10px; align-items:center',
  });
  const creditCb = h('input', { type: 'checkbox' });
  creditCb.checked = true;
  creditRow.append(
    creditCb,
    h('div', {
      class: 'help',
      text: "Vul bijschrift automatisch met 'Foto: <fotograaf>' (alleen als bijschrift leeg is)",
    })
  );

  const grid = h('div', {
    class: 'row',
    style: 'flex-wrap:wrap; gap:12px; align-items:flex-start',
  });

  let items = [];
  let busy = false;

  const setBusy = (v) => {
    busy = v;
    qInput.disabled = busy;
  };

  const matches = (item, query) => {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return true;
    const hay = [item?.title, item?.photographer, item?.altNl, item?.altEn, item?.url]
      .map((x) => String(x || '').toLowerCase())
      .join(' | ');
    return hay.includes(q);
  };

  const renderGrid = () => {
    grid.innerHTML = '';
    const q = qInput.value || '';
    const filtered = items.filter((it) => matches(it, q));
    if (!filtered.length) {
      grid.append(
        h('div', {
          class: 'help',
          text: q.trim() ? 'Geen resultaten.' : 'Nog geen items in de beeldbank.',
        })
      );
      return;
    }
    for (const it of filtered) {
      const btn = h('button', {
        class: 'btn btn-secondary',
        style:
          'padding:10px; width:220px; border-radius:12px; text-align:left; overflow:hidden;',
        onclick: () => {
          try {
            onPick?.(it, {
              applyCaptionCredit: allowCaptionCredit && creditCb.checked,
            });
          } finally {
            close();
          }
        },
      });
      btn.append(
        h('img', {
          src: it.url,
          alt: '',
          style:
            'display:block; width:100%; height:120px; object-fit:cover; border-radius:10px; border:1px solid rgba(255,255,255,0.12); background: rgba(0,0,0,0.2);',
          loading: 'lazy',
        }),
        h('div', { style: 'margin-top:8px' }, [
          h('div', {
            style: 'font-weight:650; font-size:14px; line-height:1.2',
            text: it.title || '(Zonder titel)',
            title: it.title || '',
          }),
          h('div', {
            class: 'help',
            text: it.photographer ? `Fotograaf: ${it.photographer}` : 'Fotograaf: —',
          }),
        ])
      );
      grid.append(btn);
    }
  };

  const load = async () => {
    setBusy(true);
    status.textContent = 'Beeldbank laden…';
    try {
      const resp = await api('/api/image-library');
      items = Array.isArray(resp?.items) ? resp.items : [];
      status.textContent = `${items.length} items`;
      renderGrid();
    } catch (e) {
      status.textContent = String(e?.message || e);
    } finally {
      setBusy(false);
    }
  };

  qInput.addEventListener('input', () => renderGrid());

  // Optional: add new image (admin only)
  const addWrap = h('div', {
    class: 'stack',
    style:
      'margin-top:14px; padding-top:14px; border-top: 1px solid rgba(255,255,255,0.10);',
  });
  if (user?.isAdmin) {
    addWrap.append(
      h('div', { class: 'field-label', text: 'Nieuw toevoegen' }),
      h('div', {
        class: 'help',
        text: 'Upload een foto en vul titel/alt/credit in. Daarna verschijnt hij in de beeldbank voor iedereen.',
      })
    );

    let newUrl = '';
    const preview = h('div', { class: 'help' });
    const inputUrl = h('input', {
      class: 'form-input',
      placeholder: 'Of plak een bestaande URL (bijv. /uploads/...)',
    });
    const inputFile = h('input', {
      type: 'file',
      class: 'form-input',
      accept: 'image/*,.svg',
    });
    const inTitle = h('input', { class: 'form-input', placeholder: 'Titel (optioneel)' });
    const inPhotographer = h('input', { class: 'form-input', placeholder: 'Fotograaf (optioneel)' });
    const inAltNl = h('input', { class: 'form-input', placeholder: 'Alt-tekst (NL)' });
    const inAltEn = h('input', { class: 'form-input', placeholder: 'Alt-tekst (EN)' });
    const btnCreate = h('button', {
      class: 'btn btn-primary',
      text: 'Toevoegen aan beeldbank',
      onclick: async () => {
        if (!newUrl) {
          status.textContent = 'Upload eerst een afbeelding.';
          return;
        }
        setBusy(true);
        status.textContent = 'Opslaan…';
        try {
          const created = await api('/api/image-library', {
            method: 'POST',
            body: JSON.stringify({
              url: newUrl,
              title: inTitle.value || '',
              photographer: inPhotographer.value || '',
              altNl: inAltNl.value || '',
              altEn: inAltEn.value || '',
            }),
          });
          items = [created, ...items];
          status.textContent = 'Toegevoegd.';
          renderGrid();
          // Immediately pick it for the current slide.
          onPick?.(created, {
            applyCaptionCredit: allowCaptionCredit && creditCb.checked,
          });
          close();
        } catch (e) {
          status.textContent = String(e?.message || e);
        } finally {
          setBusy(false);
        }
      },
    });

    inputFile.addEventListener('change', async () => {
      const file = inputFile.files?.[0];
      if (!file) return;
      setBusy(true);
      status.textContent = 'Uploaden…';
      try {
        const dataUrl = await readFileAsDataUrl(file);
        const saved = await api('/api/uploads', {
          method: 'POST',
          body: JSON.stringify({
            dataUrl,
            originalName: file.name,
          }),
        });
        newUrl = saved.url;
        inputUrl.value = newUrl;
        preview.innerHTML = '';
        preview.append(
          h('img', {
            src: newUrl,
            alt: '',
            style:
              'display:block; width:240px; height:140px; object-fit:cover; border-radius:12px; border:1px solid rgba(255,255,255,0.12)',
          })
        );
        status.textContent = 'Geüpload.';
      } catch (e) {
        status.textContent = String(e?.message || e);
      } finally {
        setBusy(false);
      }
    });

    inputUrl.addEventListener('input', () => {
      newUrl = String(inputUrl.value || '').trim();
    });

    addWrap.append(
      preview,
      h('div', { class: 'help', text: 'Upload een bestand of plak een URL:' }),
      inputFile,
      inputUrl,
      inTitle,
      inPhotographer,
      inAltNl,
      inAltEn,
      btnCreate
    );
  }

  modal.append(
    header,
    status,
    qInput,
    allowCaptionCredit ? creditRow : null,
    grid,
    addWrap
  );
  backdrop.append(modal);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop && !busy) close();
  });
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape' && !busy) close();
    },
    { once: true }
  );
  root.append(backdrop);
  qInput.focus();
  load();
}


