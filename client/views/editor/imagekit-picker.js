import { lockDocumentScroll } from './editor-utils.js';
import { t } from '../../lib/ui-i18n.js';

function cleanStr(v) {
  return typeof v === 'string' ? v.trim() : '';
}

function uniq(arr) {
  const out = [];
  for (const v of Array.isArray(arr) ? arr : []) {
    const s = cleanStr(v);
    if (!s) continue;
    if (!out.includes(s)) out.push(s);
  }
  return out;
}

function addTr(url, tr) {
  const u = cleanStr(url);
  if (!u) return '';
  const sep = u.includes('?') ? '&' : '?';
  return `${u}${sep}tr=${encodeURIComponent(tr)}`;
}

function addNamedTr(url, name) {
  const u = cleanStr(url);
  if (!u) return '';
  const tr = cleanStr(name) ? `n-${cleanStr(name)}` : '';
  if (!tr) return u;
  const sep = u.includes('?') ? '&' : '?';
  return `${u}${sep}tr=${encodeURIComponent(tr)}`;
}

export function openImageKitPicker({
  title = t('imagekit.title', 'ImageKit'),
  api,
  h,
  root,
  openOverlayClosers,
  context = null,
  docId = '',
  onPick,
} = {}) {
  if (typeof api !== 'function') throw new Error('openImageKitPicker: api is required');
  if (typeof h !== 'function') throw new Error('openImageKitPicker: h is required');
  if (!root) throw new Error('openImageKitPicker: root is required');

  const backdrop = h('div', { class: 'modal-backdrop' });
  const modal = h('div', { class: 'modal imagekit-modal' });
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

  const statusLine = h('div', { class: 'help ui-status-line' });

  let cfg = null;
  let items = [];
  let selected = null;
  let busy = false;

  const setBusy = (v) => {
    busy = !!v;
    qInput.disabled = busy;
    advInput.disabled = busy;
    uploadInput.disabled = busy;
    btnSearch.disabled = busy;
    btnUpload.disabled = busy;
  };

  const header = h('div', { class: 'row spread' });
  header.append(
    h('h2', { text: title }),
    h('button', {
      class: 'btn btn-secondary',
      text: t('common.close', 'Close'),
      onclick: () => close(),
    })
  );

  const qInput = h('input', {
    class: 'form-input',
    placeholder: t('imagekit.search.placeholder', 'Search name or tags…'),
  });
  const advInput = h('input', {
    class: 'form-input',
    placeholder: t('imagekit.search.advanced.placeholder', 'Advanced searchQuery (optional)…'),
  });

  const btnSearch = h('button', {
    class: 'btn btn-secondary',
    text: t('common.search', 'Search'),
    onclick: async () => {
      await reload();
    },
  });

  const uploadInput = h('input', {
    type: 'file',
    class: 'form-input',
    accept: 'image/*,.svg',
  });

  const btnUpload = h('button', {
    class: 'btn btn-secondary',
    text: t('imagekit.upload', 'Upload to ImageKit'),
    onclick: async () => {
      const file = uploadInput.files?.[0];
      if (!file) return;
      await uploadFile(file);
    },
  });

  const topControls = h('div', { class: 'stack' }, [
    statusLine,
    h('div', { class: 'image-lib-filters' }, [
      h('label', { class: 'stack is-field' }, [
        h('div', { class: 'field-label', text: t('imagekit.search.label', 'Search') }),
        qInput,
      ]),
      h('label', { class: 'stack is-field' }, [
        h('div', { class: 'field-label', text: t('imagekit.search.advanced.label', 'Advanced') }),
        advInput,
      ]),
      h('div', { class: 'row is-wrap is-start is-gap' }, [btnSearch]),
    ]),
    h('div', { class: 'row is-wrap is-start is-gap' }, [
      uploadInput,
      btnUpload,
      h('div', {
        class: 'help',
        text: t(
          'imagekit.upload.help',
          'Uploads go directly to ImageKit (not /uploads on this server).'
        ),
      }),
    ]),
  ]);

  const grid = h('div', { class: 'imagekit-grid' });
  const detail = h('div', { class: 'imagekit-detail' });

  const renderGrid = () => {
    grid.innerHTML = '';
    const list = Array.isArray(items) ? items : [];
    if (!list.length) {
      grid.append(
        h('div', {
          class: 'help',
          text: t('imagekit.noResults', 'No results.'),
        })
      );
      return;
    }

    for (const it of list) {
      const fileId = cleanStr(it?.fileId);
      const isActive = selected && cleanStr(selected?.fileId) === fileId;
      const thumbUrl = addTr(it?.thumbnailUrl || it?.url || '', 'w-520,h-320,c-at_max,f-auto,q-70');
      const tags = uniq(it?.tags).slice(0, 3);
      grid.append(
        h(
          'button',
          {
            type: 'button',
            class: `imagekit-card${isActive ? ' is-active' : ''}`,
            onclick: () => {
              selected = it;
              renderGrid();
              renderDetail();
            },
          },
          [
            h('img', {
              class: 'imagekit-thumb',
              src: thumbUrl,
              alt: '',
              loading: 'lazy',
            }),
            h('div', { class: 'imagekit-card-meta' }, [
              h('div', { class: 'imagekit-card-name', text: cleanStr(it?.name) || '(unnamed)' }),
              h('div', {
                class: 'imagekit-card-tags',
                text: tags.length ? tags.map((t0) => `#${t0}`).join(' ') : '',
              }),
            ]),
          ]
        )
      );
    }
  };

  const renderDetail = () => {
    detail.innerHTML = '';
    if (!selected) {
      detail.append(
        h('div', { class: 'help', text: t('imagekit.pickHint', 'Select an image to view details.') })
      );
      return;
    }

    const altKey = cleanStr(cfg?.metadataFields?.altSeed);
    const cm = selected?.customMetadata && typeof selected.customMetadata === 'object' ? selected.customMetadata : {};
    const existingAltSeed = altKey ? cleanStr(cm?.[altKey]) : '';

    let chosenTransform = '';
    const transformSel = h('select', { class: 'form-input' });
    const mkOpt = (value, label) => h('option', { value, text: label });
    transformSel.append(mkOpt('', t('imagekit.transform.original', 'Original')));
    for (const tr of Array.isArray(cfg?.recommendedNamedTransformations) ? cfg.recommendedNamedTransformations : []) {
      const id = cleanStr(tr?.id);
      if (!id) continue;
      transformSel.append(mkOpt(id, cleanStr(tr?.label) || id));
    }
    transformSel.addEventListener('change', () => {
      chosenTransform = cleanStr(transformSel.value);
      previewImg.src = addTr(
        addNamedTr(cleanStr(selected?.url), chosenTransform),
        'w-1200,h-800,c-at_max,f-auto,q-80'
      );
      urlOut.value = addNamedTr(cleanStr(selected?.url), chosenTransform);
    });

    const previewImg = h('img', {
      class: 'imagekit-detail-preview',
      src: addTr(cleanStr(selected?.thumbnailUrl || selected?.url), 'w-1200,h-800,c-at_max,f-auto,q-80'),
      alt: '',
      loading: 'lazy',
    });

    const urlOut = h('input', {
      class: 'form-input',
      readonly: true,
      value: cleanStr(selected?.url),
    });

    const altTa = h('textarea', {
      class: 'form-input',
      rows: 3,
      value: existingAltSeed,
      placeholder: t('imagekit.alt.placeholder', 'ALT seed (English, recommended)'),
      disabled: !altKey,
    });

    const tagsIn = h('input', {
      class: 'form-input',
      value: uniq(selected?.tags).join(', '),
      placeholder: t('imagekit.tags.placeholder', 'tags (comma-separated)'),
    });

    const btnGenerateAlt = h('button', {
      class: 'btn btn-secondary',
      type: 'button',
      text: t('imagekit.alt.generate', 'Generate ALT (AI)'),
      onclick: async () => {
        try {
          setBusy(true);
          statusLine.textContent = t('imagekit.alt.generating', 'Generating…');
          const resp = await api('/api/image-library/generate-alts', {
            method: 'POST',
            body: JSON.stringify({
              url: cleanStr(selected?.url),
              description: cleanStr(selected?.name),
              tags: uniq(selected?.tags),
              photographer: '',
              context: context || null,
            }),
          });
          const a = resp?.alts && typeof resp.alts === 'object' ? resp.alts : {};
          // For this project we treat ImageKit metadata as a single “seed” (English-first).
          altTa.value = cleanStr(a?.['en-GB']) || cleanStr(a?.nl) || '';
          statusLine.textContent = t('imagekit.alt.generated', 'Generated.');
        } catch (e) {
          statusLine.textContent = String(e?.message || e);
        } finally {
          setBusy(false);
        }
      },
    });

    const bestEffortTag = () => {
      const tagPrefix = cleanStr(cfg?.tagPrefix);
      const id = cleanStr(docId);
      if (!tagPrefix || !id) return '';
      return `${tagPrefix}${id}`;
    };

    const btnSaveMeta = h('button', {
      class: 'btn btn-secondary',
      type: 'button',
      text: t('common.save', 'Save'),
      onclick: async () => {
        try {
          setBusy(true);
          statusLine.textContent = t('common.save', 'Save') + '…';
          const fileId = cleanStr(selected?.fileId);
          if (!fileId) throw new Error('Missing fileId');

          const nextTags = uniq(
            (cleanStr(tagsIn.value) ? tagsIn.value.split(',') : []).map((s) => cleanStr(s).toLowerCase())
          );
          const tag = bestEffortTag();
          if (tag && !nextTags.includes(tag)) nextTags.push(tag);

          const nextCustomMetadata = altKey
            ? {
                ...(cm || {}),
                [altKey]: cleanStr(altTa.value),
              }
            : null;

          const patch = {};
          if (nextTags.length) patch.tags = nextTags;
          if (nextCustomMetadata) patch.customMetadata = nextCustomMetadata;
          if (!Object.keys(patch).length) {
            statusLine.textContent = t('imagekit.nothingToSave', 'Nothing to save.');
            return;
          }
          const updated = await api(`/api/media/imagekit/files/${encodeURIComponent(fileId)}/details`, {
            method: 'PATCH',
            body: JSON.stringify(patch),
          });
          // Keep local state aligned with server response.
          selected = { ...selected, ...updated };
          items = items.map((x) => (x?.fileId === fileId ? selected : x));
          statusLine.textContent = t('imagekit.saved', 'Saved.');
          renderGrid();
          renderDetail();
        } catch (e) {
          statusLine.textContent = String(e?.message || e);
        } finally {
          setBusy(false);
        }
      },
    });

    const btnUse = h('button', {
      class: 'btn btn-primary',
      type: 'button',
      text: t('imagekit.use', 'Use this image'),
      onclick: async () => {
        const seed = cleanStr(altTa.value);
        if (!seed) {
          // eslint-disable-next-line no-alert
          const ok = confirm(
            t(
              'imagekit.alt.missingConfirm',
              'ALT seed is empty. Use this image anyway?'
            )
          );
          if (!ok) return;
        }

        // Best-effort: tag the asset (and persist alt seed if configured) so it stays discoverable.
        // This should never block “Use”.
        try {
          const fileId = cleanStr(selected?.fileId);
          const tag = bestEffortTag();
          if (fileId && (tag || (altKey && seed))) {
            const nextTags = uniq(selected?.tags);
            if (tag && !nextTags.includes(tag)) nextTags.push(tag);
            const patch = {};
            if (nextTags.length) patch.tags = nextTags;
            if (altKey && seed) patch.customMetadata = { ...(cm || {}), [altKey]: seed };
            api(`/api/media/imagekit/files/${encodeURIComponent(fileId)}/details`, {
              method: 'PATCH',
              body: JSON.stringify(patch),
            }).catch(() => {});
          }
        } catch {
          // ignore
        }

        onPick?.({
          url: cleanStr(urlOut.value) || cleanStr(selected?.url),
          fileId: cleanStr(selected?.fileId),
          altSeed: seed,
          tags: uniq(selected?.tags),
        });
        close();
      },
    });

    detail.append(
      previewImg,
      h('div', { class: 'stack is-field' }, [
        h('div', { class: 'field-label', text: t('imagekit.url', 'URL') }),
        urlOut,
      ]),
      h('div', { class: 'stack is-field' }, [
        h('div', { class: 'field-label', text: t('imagekit.transform', 'Transform') }),
        transformSel,
        h('div', {
          class: 'help',
          text: t('imagekit.transform.help', 'Optional: adds ?tr=n-<name> to the URL.'),
        }),
      ]),
      h('div', { class: 'stack is-field' }, [
        h('div', { class: 'field-label', text: t('imagekit.tags', 'Tags') }),
        tagsIn,
        h('div', {
          class: 'help',
          text: bestEffortTag()
            ? t(
                'imagekit.tags.autoTag',
                'On save, we will also tag this as: {tag}',
                { tag: bestEffortTag() }
              )
            : t('imagekit.tags.autoTagOff', 'Optional: keep assets discoverable with tags.'),
        }),
      ]),
      h('div', { class: 'stack is-field' }, [
        h('div', { class: 'field-label', text: t('imagekit.alt', 'ALT seed (English)') }),
        altTa,
        !altKey
          ? h('div', {
              class: 'help',
              text: t(
                'imagekit.alt.disabled',
                'ALT seed is disabled (set IMAGEKIT_METADATA_FIELD_ALT_SEED on the server).'
              ),
            })
          : null,
      ]),
      h('div', { class: 'imagekit-detail-actions' }, [btnGenerateAlt, btnSaveMeta, btnUse])
    );
  };

  const reload = async () => {
    try {
      setBusy(true);
      statusLine.textContent = t('common.loading', 'Loading…');
      const resp = await api('/api/media/imagekit/files', {
        method: 'GET',
      });
      items = Array.isArray(resp) ? resp : Array.isArray(resp?.files) ? resp.files : resp;
      // Some ImageKit responses return an array directly; keep it flexible.
      if (!Array.isArray(items)) items = Array.isArray(resp?.items) ? resp.items : [];
      statusLine.textContent = '';
    } catch (e) {
      statusLine.textContent = String(e?.message || e);
      items = [];
    } finally {
      setBusy(false);
      renderGrid();
      renderDetail();
    }
  };

  const reloadWithQuery = async () => {
    try {
      setBusy(true);
      statusLine.textContent = t('common.loading', 'Loading…');
      const q = cleanStr(qInput.value);
      const searchQuery = cleanStr(advInput.value);
      const qs = new URLSearchParams();
      if (q) qs.set('q', q);
      if (searchQuery) qs.set('searchQuery', searchQuery);
      qs.set('limit', '60');
      const resp = await api(`/api/media/imagekit/files?${qs.toString()}`, { method: 'GET' });
      items = Array.isArray(resp) ? resp : Array.isArray(resp?.files) ? resp.files : resp;
      if (!Array.isArray(items)) items = [];
      statusLine.textContent = '';
    } catch (e) {
      statusLine.textContent = String(e?.message || e);
      items = [];
    } finally {
      setBusy(false);
      renderGrid();
      renderDetail();
    }
  };

  // Use reloadWithQuery for the Search button; keep an initial “latest” load without filters.
  btnSearch.onclick = reloadWithQuery;

  const uploadFile = async (file) => {
    try {
      setBusy(true);
      statusLine.textContent = t('imagekit.uploading', 'Uploading…');
      const auth = await api('/api/media/imagekit/upload-auth', { method: 'GET' });
      const form = new FormData();
      form.append('file', file);
      form.append('fileName', file.name || 'image');
      if (cleanStr(auth?.publicKey)) form.append('publicKey', cleanStr(auth.publicKey));
      if (cleanStr(auth?.token)) form.append('token', cleanStr(auth.token));
      if (auth?.expire != null) form.append('expire', String(auth.expire));
      if (cleanStr(auth?.signature)) form.append('signature', cleanStr(auth.signature));
      const folder = cleanStr(auth?.uploadFolder || cfg?.uploadFolder);
      if (folder) form.append('folder', folder);

      const tagPrefix = cleanStr(cfg?.tagPrefix);
      const id = cleanStr(docId);
      const tag = tagPrefix && id ? `${tagPrefix}${id}` : '';
      if (tag) form.append('tags', tag);

      const r = await fetch('https://upload.imagekit.io/api/v1/files/upload', {
        method: 'POST',
        body: form,
      });
      const out = await r.json().catch(() => null);
      if (!r.ok) throw new Error(out?.message || out?.error?.message || 'Upload failed');

      // The upload response is also a file-ish object (contains fileId/url/thumbnailUrl).
      const uploaded = out || null;
      if (uploaded) {
        items = [uploaded, ...items];
        selected = uploaded;
        renderGrid();
        renderDetail();
      }
      statusLine.textContent = t('imagekit.uploaded', 'Uploaded.');
      uploadInput.value = '';
    } catch (e) {
      statusLine.textContent = String(e?.message || e);
    } finally {
      setBusy(false);
    }
  };

  const layout = h('div', { class: 'imagekit-layout' }, [
    h('div', { class: 'imagekit-grid-pane' }, [h('div', { class: 'stack' }, [grid])]),
    h('div', { class: 'imagekit-detail-pane' }, [detail]),
  ]);

  modal.append(header, topControls, layout);
  backdrop.append(modal);

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });

  root.append(backdrop);

  // Initial boot
  (async () => {
    try {
      setBusy(true);
      statusLine.textContent = t('common.loading', 'Loading…');
      cfg = await api('/api/media/imagekit/status', { method: 'GET' });
      if (!cfg?.configured) {
        const issues = Array.isArray(cfg?.issues) ? cfg.issues : [];
        statusLine.textContent = issues.length
          ? `ImageKit not configured: ${issues.join('; ')}`
          : t('imagekit.notConfigured', 'ImageKit is not configured.');
        // Disable actions; this dialog is informational until configured.
        qInput.disabled = true;
        advInput.disabled = true;
        uploadInput.disabled = true;
        btnSearch.disabled = true;
        btnUpload.disabled = true;
        items = [];
        renderGrid();
        renderDetail();
        return;
      }
      await reload();
    } catch (e) {
      statusLine.textContent = String(e?.message || e);
      items = [];
      renderGrid();
      renderDetail();
    } finally {
      setBusy(false);
    }
  })();
}


