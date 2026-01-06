import { t } from '../../../lib/ui-i18n.js';
import { readFileAsDataUrl, getAllTags, installTagsAutocomplete, createFieldWrap } from './utils.js';

/**
 * Creates the image library upload component
 * @param {Object} options - Component options
 * @returns {Object} Upload component API
 */
export function createImageLibraryUpload({
  h,
  api,
  user,
  items,
  canAiAlt,
  context,
  uploadsDisabled,
  onPick,
  onClose,
  onItemCreated,
  onShowDetail,
  allowCaptionCredit,
  creditCb,
  setStatus,
  setBusy,
} = {}) {
  const addWrap = h('div', { class: 'stack image-lib-admin-add' });

  if (!user) {
    return { element: addWrap };
  }

  if (uploadsDisabled) {
    addWrap.append(
      h('div', { class: 'field-label', text: t('imageLibrary.addNew', 'Add new') }),
      h('div', {
        class: 'help',
        text: t('imageLibrary.readOnly', 'Uploads are disabled. The library is read-only.'),
      })
    );
    return { element: addWrap };
  }

  addWrap.append(
    h('div', { class: 'field-label', text: t('imageLibrary.addNew', 'Add new') }),
    h('div', {
      class: 'help',
      text: t(
        'imageLibrary.addNewHelp',
        'Upload a photo, add a description/tags/alt text. It will then appear in the library for everyone.'
      ),
    })
  );

  let newUrl = '';
  const preview = h('div', { class: 'help' });
  const inputUrl = h('input', {
    class: 'form-input',
    placeholder: t('imageLibrary.urlPlaceholder', 'Or paste an existing URL (e.g. /uploads/...)'),
  });
  const inputFile = h('input', {
    type: 'file',
    class: 'form-input',
    accept: 'image/*,.svg',
  });
  const inDescription = h('input', {
    class: 'form-input',
    placeholder: t('imageLibrary.description', 'Description (internal, optional)'),
  });
  const inTags = h('input', {
    class: 'form-input',
    placeholder: t('imageLibrary.tags', 'Tags (comma-separated, optional)'),
  });

  const tagsDatalistId = `image-lib-tags-${Math.random().toString(16).slice(2)}`;
  inTags.setAttribute('list', tagsDatalistId);
  const tagsDatalist = h('datalist', { id: tagsDatalistId });
  installTagsAutocomplete(inTags, tagsDatalist, () => getAllTags(items()));

  const inPhotographer = h('input', {
    class: 'form-input',
    placeholder: t('imageLibrary.photographerField', 'Photographer (optional)'),
  });
  const inAltNl = h('input', {
    class: 'form-input',
    placeholder: t('imageLibrary.altNl', 'Alt text (NL)'),
  });
  const inAltEn = h('input', {
    class: 'form-input',
    placeholder: t('imageLibrary.altEn', 'Alt text (EN)'),
  });

  const getTagsArray = () =>
    String(inTags.value || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

  const btnGenerateAlt = canAiAlt
    ? h('button', {
        class: 'btn btn-secondary',
        type: 'button',
        text: t('imageLibrary.alt.generate', 'Generate alt text (AI)'),
        onclick: async () => {
          if (!newUrl) {
            setStatus(t('imageLibrary.uploadFirst', 'Upload an image first.'));
            return;
          }
          try {
            setBusy(true);
            setStatus(t('imageLibrary.alt.generating', 'Generating alt text…'));
            const resp = await api('/api/image-library/generate-alts', {
              method: 'POST',
              body: JSON.stringify({
                url: newUrl,
                description: inDescription.value || '',
                tags: getTagsArray(),
                photographer: inPhotographer.value || '',
                context: context || null,
              }),
            });
            const a = resp?.alts && typeof resp.alts === 'object' ? resp.alts : {};
            inAltNl.value = String(a?.nl || '');
            inAltEn.value = String(a?.['en-GB'] || '');
            setStatus(t('imageLibrary.alt.generated', 'Generated.'));
          } catch (e) {
            setStatus(String(e?.message || e));
          } finally {
            setBusy(false);
          }
        },
      })
    : null;

  const btnCreate = h('button', {
    class: 'btn btn-primary',
    text: t('imageLibrary.addButton', 'Save to library'),
    onclick: async () => {
      if (!newUrl) {
        setStatus(t('imageLibrary.uploadFirst', 'Upload an image first.'));
        return;
      }
      setBusy(true);
      setStatus(t('common.save', 'Save') + '…');
      try {
        const created = await api('/api/image-library', {
          method: 'POST',
          body: JSON.stringify({
            url: newUrl,
            description: inDescription.value || '',
            tags: getTagsArray(),
            photographer: inPhotographer.value || '',
            alts: { nl: inAltNl.value || '', 'en-GB': inAltEn.value || '' },
          }),
        });
        onItemCreated(created);
        setStatus(t('imageLibrary.added', 'Added.'));
        onShowDetail(created);
      } catch (e) {
        setStatus(String(e?.message || e));
      } finally {
        setBusy(false);
      }
    },
  });

  const btnUseOnly = h('button', {
    class: 'btn btn-secondary',
    text: t('imageLibrary.useWithoutSaving', 'Use without saving'),
    onclick: async () => {
      if (!newUrl) {
        setStatus(t('imageLibrary.uploadFirst', 'Upload an image first.'));
        return;
      }
      const altNl = String(inAltNl.value || '').trim();
      const altEn = String(inAltEn.value || '').trim();

      if (!altNl && !altEn) {
        if (canAiAlt) {
          const genOk = confirm(
            t('imageLibrary.alt.missingSuggestGenerate', 'Alt text is empty. Generate it with AI now? (Recommended)')
          );
          if (genOk) {
            try {
              setBusy(true);
              setStatus(t('imageLibrary.alt.generating', 'Generating alt text…'));
              const resp = await api('/api/image-library/generate-alts', {
                method: 'POST',
                body: JSON.stringify({
                  url: newUrl,
                  description: inDescription.value || '',
                  tags: getTagsArray(),
                  photographer: inPhotographer.value || '',
                  context: context || null,
                }),
              });
              const a = resp?.alts && typeof resp.alts === 'object' ? resp.alts : {};
              inAltNl.value = String(a?.nl || '');
              inAltEn.value = String(a?.['en-GB'] || '');
              setStatus(t('imageLibrary.alt.generated', 'Generated.'));
            } catch (e) {
              setStatus(String(e?.message || e));
              return;
            } finally {
              setBusy(false);
            }
          } else {
            const ok = confirm(
              t('imageLibrary.alt.missingConfirmUse', 'Alt text is still empty. Use this image anyway?')
            );
            if (!ok) return;
          }
        } else {
          const ok = confirm(
            t('imageLibrary.alt.missingConfirmUse', 'Alt text is still empty. Use this image anyway?')
          );
          if (!ok) return;
        }
      }

      onPick?.(
        {
          url: newUrl,
          description: inDescription.value || '',
          tags: getTagsArray(),
          photographer: inPhotographer.value || '',
          alts: { nl: inAltNl.value || '', 'en-GB': inAltEn.value || '' },
        },
        { applyCaptionCredit: allowCaptionCredit && creditCb?.checked }
      );
      onClose();
    },
  });

  inputFile.addEventListener('change', async () => {
    const file = inputFile.files?.[0];
    if (!file) return;
    setBusy(true);
    setStatus(t('imageLibrary.uploading', 'Uploading…'));
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const saved = await api('/api/uploads', {
        method: 'POST',
        body: JSON.stringify({ dataUrl, originalName: file.name }),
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
      setStatus(t('imageLibrary.uploaded', 'Uploaded.'));
    } catch (e) {
      setStatus(String(e?.message || e));
    } finally {
      setBusy(false);
    }
  });

  inputUrl.addEventListener('input', () => {
    newUrl = String(inputUrl.value || '').trim();
  });

  addWrap.append(
    preview,
    h('div', { class: 'help', text: t('imageLibrary.uploadOrPaste', 'Upload a file or paste a URL:') }),
    h('div', { class: 'image-lib-admin-grid' }, [
      createFieldWrap(h, t('imageLibrary.upload.file.label', 'Upload file'), inputFile),
      createFieldWrap(h, t('imageLibrary.upload.url.label', 'Image URL'), inputUrl),
      createFieldWrap(h, t('imageLibrary.description.label', 'Description (internal)'), inDescription),
      createFieldWrap(h, t('imageLibrary.tags.label', 'Tags'), inTags),
      createFieldWrap(h, t('imageLibrary.photographer.label', 'Photographer'), inPhotographer),
      createFieldWrap(h, t('imageLibrary.altNl.label', 'Alt text (NL)'), inAltNl),
      createFieldWrap(h, t('imageLibrary.altEn.label', 'Alt text (EN)'), inAltEn),
    ]),
    tagsDatalist,
    h('div', { class: 'row is-wrap' }, [btnGenerateAlt, btnCreate, btnUseOnly])
  );

  return { element: addWrap };
}
