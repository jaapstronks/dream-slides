import { lockDocumentScroll } from './editor-utils.js';
import { t } from '../../lib/ui-i18n.js';

export const readFileAsDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });

export function openImageLibraryPicker({
  title = t('imageLibrary.title', 'Library'),
  allowCaptionCredit = false,
  onPick,
  user,
  api,
  h,
  root,
  openOverlayClosers,
  features,
  context = null,
} = {}) {
  const flags = features && typeof features === 'object' ? features : {};
  const uploadsDisabled = !!flags.disableUploads;
  const canAiAlt = !flags.disableAi && !!flags.aiAltText;
  const backdrop = h('div', { class: 'modal-backdrop' });
  const modal = h('div', {
    class: 'modal image-library-modal',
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
  });
  header.append(
    h('h2', { text: title }),
    h('button', {
      class: 'btn btn-secondary',
      text: t('common.close', 'Close'),
      onclick: () => close(),
    })
  );

  const status = h('div', {
    class: 'help ui-status-line',
  });

  const qInput = h('input', {
    class: 'form-input',
    placeholder: t(
      'imageLibrary.search.placeholder',
      'Search description, tags, photographer, alt text…'
    ),
  });
  const searchField = h('label', { class: 'stack is-field' }, [
    h('div', {
      class: 'field-label',
      text: t('imageLibrary.search.label', 'Search'),
    }),
    qInput,
  ]);

  const filtersRow = h('div', { class: 'image-lib-filters' });
  let activeTag = '';
  let activeDetailId = '';
  const usageById = new Map();
  const usageLoading = new Set();

  const creditRow = h('label', {
    class: 'row',
  });
  const creditCb = h('input', { type: 'checkbox' });
  creditCb.checked = true;
  creditRow.append(
    creditCb,
    h('div', {
      class: 'help',
      text: t(
        'imageLibrary.creditAutoFill',
        "Auto-fill caption with 'Photo: <photographer>' (only if caption is empty)"
      ),
    })
  );

  const grid = h('div', {
    class: 'row is-wrap is-start is-gap-lg image-library-grid',
  });

  let items = [];
  let busy = false;

  const setBusy = (v) => {
    busy = v;
    qInput.disabled = busy;
  };

  const getAllKnownTags = () => {
    const set = new Set();
    for (const it of items) {
      for (const tg of Array.isArray(it?.tags) ? it.tags : []) {
        const t0 = String(tg || '').trim();
        if (!t0) continue;
        set.add(t0);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  };

  const installTagsAutocomplete = (inputEl, datalistEl) => {
    if (!inputEl || !datalistEl) return () => {};
    let prevValue = String(inputEl.value || '');

    const applySelectionIfNeeded = () => {
      // If the user picks a tag from the datalist, browsers usually replace the entire
      // input value with the option value. We want to keep the prefix ("a, b, ")
      // and only replace the last segment.
      const curVal = String(inputEl.value || '');
      const all = getAllKnownTags();
      if (!all.includes(curVal)) return;
      const prev = String(prevValue || '');
      const idx = prev.lastIndexOf(',');
      if (idx < 0) return;
      const prefix = prev.slice(0, idx + 1) + ' ';
      inputEl.value = `${prefix}${curVal}`;
    };

    const update = () => {
      applySelectionIfNeeded();
      const raw = String(inputEl.value || '');
      const idx = raw.lastIndexOf(',');
      const cur = idx >= 0 ? raw.slice(idx + 1) : raw;
      const q = cur.trim().toLowerCase();

      const all = getAllKnownTags();
      const filtered = q
        ? all.filter((t0) => String(t0).toLowerCase().startsWith(q))
        : all;

      datalistEl.innerHTML = '';
      for (const tg of filtered.slice(0, 30)) {
        // Important: show ONLY the tag, not the full comma-separated value.
        datalistEl.append(h('option', { value: tg }));
      }

      prevValue = String(inputEl.value || '');
    };

    inputEl.addEventListener('input', update);
    update();
    return () => inputEl.removeEventListener('input', update);
  };

  const matches = (item, query) => {
    const q = String(query || '').trim().toLowerCase();
    const tags = Array.isArray(item?.tags) ? item.tags : [];
    const alts = item?.alts && typeof item.alts === 'object' ? item.alts : {};
    if (activeTag) {
      if (!tags.includes(activeTag)) return false;
    }
    if (!q) return true;
    const hay = [
      item?.description,
      item?.photographer,
      item?.url,
      ...tags,
      ...Object.values(alts || {}),
    ]
      .map((x) => String(x || '').toLowerCase())
      .join(' | ');
    return hay.includes(q);
  };

  const renderTagFilters = () => {
    filtersRow.innerHTML = '';
    const tags = new Set();
    for (const it of items) {
      for (const tag of Array.isArray(it?.tags) ? it.tags : []) {
        const t0 = String(tag || '').trim();
        if (!t0) continue;
        tags.add(t0);
      }
    }
    const allTags = Array.from(tags).sort((a, b) => a.localeCompare(b));

    const mkChip = (label, tagValue) => {
      const btn = h('button', {
        class: `btn btn-secondary is-compact-sm is-pill image-lib-tag-chip${
          activeTag === tagValue ? ' is-active' : ''
        }`,
        type: 'button',
        text: label,
        onclick: () => {
          activeTag = activeTag === tagValue ? '' : tagValue;
          renderTagFilters();
          renderGrid();
        },
      });
      return btn;
    };

    filtersRow.append(
      mkChip(t('imageLibrary.tags.all', 'All'), ''),
      ...allTags.map((tg) => mkChip(`#${tg}`, tg))
    );
  };

  const deleteFromLibrary = async (it) => {
    if (!user?.isAdmin) return;
    const id = String(it?.id || '').trim();
    if (!id) return;
    try {
      setBusy(true);
      status.textContent = t('imageLibrary.usage.loading', 'Checking usage…');
      const usageResp = await api(`/api/image-library/${id}/usage`);
      const usage = Array.isArray(usageResp?.usage) ? usageResp.usage : [];
      const usedBy = usage.length;
      const usedByPublished = usage.filter((u) => (u?.published || []).length > 0)
        .length;

      const lines = [];
      if (usedBy) {
        lines.push(
          t(
            'imageLibrary.delete.usedBy',
            'Used by {count} presentation(s).',
            { count: usedBy }
          )
        );
        if (usedByPublished) {
          lines.push(
            t(
              'imageLibrary.delete.usedByPublished',
              'Warning: {count} of those are published on the web.',
              { count: usedByPublished }
            )
          );
        }
        lines.push('');
        lines.push(
          t(
            'imageLibrary.delete.usedByList',
            'Used by (most recent first):'
          )
        );
        for (const u of usage.slice(0, 8)) {
          const title = String(u?.title || u?.id || '').trim() || '(Untitled)';
          const mod = u?.modified ? ` — ${u.modified}` : '';
          const pub = (u?.published || []).length ? ' — PUBLISHED' : '';
          lines.push(`- ${title}${mod}${pub}`);
        }
        if (usage.length > 8) lines.push('…');
        lines.push('');
      }

      lines.push(
        t(
          'imageLibrary.delete.confirm',
          'Delete this image from the library? This will NOT delete the uploaded file; existing slides using the URL will keep working.'
        )
      );
      const ok = confirm(lines.join('\n'));
      if (!ok) return;

      status.textContent = t('imageLibrary.delete.deleting', 'Deleting…');
      await api(`/api/image-library/${id}`, { method: 'DELETE' });
      items = items.filter((x) => x?.id !== id);
      status.textContent = t('imageLibrary.delete.deleted', 'Deleted.');
      renderTagFilters();
      renderGrid();
    } catch (e) {
      status.textContent = String(e?.message || e);
    } finally {
      setBusy(false);
    }
  };

  const listWrap = h('div', {});
  const detailWrap = h('div', { class: 'image-lib-detail', hidden: true });

  const showList = () => {
    activeDetailId = '';
    detailWrap.hidden = true;
    listWrap.hidden = false;
    status.textContent = '';
  };

  const showDetail = (it) => {
    const id = String(it?.id || '').trim();
    if (!id) return;
    activeDetailId = id;
    detailWrap.hidden = false;
    listWrap.hidden = true;
    renderDetail(it);

    // Lazy-load usage in the background to power “where used” UX.
    // (This can be expensive, so we only do it per detail view.)
    if (!usageById.has(id) && !usageLoading.has(id)) {
      usageLoading.add(id);
      api(`/api/image-library/${id}/usage`)
        .then((resp) => {
          usageById.set(id, resp);
        })
        .catch(() => {
          // ignore (usage remains unavailable)
        })
        .finally(() => {
          usageLoading.delete(id);
          if (activeDetailId === id) {
            const updatedIt = items.find((x) => x?.id === id) || it;
            renderDetail(updatedIt);
          }
        });
    }
  };

  const renderDetail = (it) => {
    detailWrap.innerHTML = '';
    const isEditable = !!user;

    const alts = it?.alts && typeof it.alts === 'object' ? it.alts : {};
    const tags = Array.isArray(it?.tags) ? it.tags : [];

    const headerRow = h('div', { class: 'image-lib-detail-top' }, [
      h('button', {
        class: 'btn btn-secondary',
        type: 'button',
        text: t('common.back', 'Back'),
        onclick: () => showList(),
      }),
      h('div', { class: 'help', text: String(it?.id || '') }),
    ]);

    const img = h('img', {
      class: 'image-lib-detail-preview',
      src: it?.url || '',
      alt: '',
      loading: 'lazy',
    });

    const fieldWrap = (label, control, opts = {}) => {
      const helpText = typeof opts?.helpText === 'string' ? opts.helpText : '';
      return h('label', { class: 'stack is-field' }, [
        h('div', { class: 'field-label', text: label }),
        control,
        helpText ? h('div', { class: 'help', text: helpText }) : null,
      ]);
    };

    const inUrl = h('input', {
      class: 'form-input',
      value: String(it?.url || ''),
      readonly: true,
    });
    const inDescription = h('input', {
      class: 'form-input',
      value: String(it?.description || ''),
      disabled: !isEditable,
    });
    const inTags = h('input', {
      class: 'form-input',
      value: tags.join(', '),
      disabled: !isEditable,
    });
    const tagsDatalistId = `image-lib-tags-detail-${Math.random().toString(16).slice(2)}`;
    inTags.setAttribute('list', tagsDatalistId);
    const tagsDatalist = h('datalist', { id: tagsDatalistId });
    installTagsAutocomplete(inTags, tagsDatalist);

    const inPhotographer = h('input', {
      class: 'form-input',
      value: String(it?.photographer || ''),
      disabled: !isEditable,
    });
    const inAltNl = h('input', {
      class: 'form-input',
      value: String(alts?.nl || ''),
      disabled: !isEditable,
    });
    const inAltEn = h('input', {
      class: 'form-input',
      value: String(alts?.['en-GB'] || ''),
      disabled: !isEditable,
    });

    const altsAreEmpty = () =>
      !String(inAltNl.value || '').trim() &&
      !String(inAltEn.value || '').trim();

    const ensureAltBeforeUse = async () => {
      if (!altsAreEmpty()) return true;

      if (canAiAlt) {
        // eslint-disable-next-line no-alert
        const genOk = confirm(
          t(
            'imageLibrary.alt.missingSuggestGenerate',
            'Alt text is empty. Generate it with AI now? (Recommended)'
          )
        );
        if (genOk) {
          try {
            setBusy(true);
            status.textContent = t(
              'imageLibrary.alt.generating',
              'Generating alt text…'
            );
            const resp = await api(`/api/image-library/${it.id}/generate-alts`, {
              method: 'POST',
              body: JSON.stringify({ context: context || null }),
            });
            const a =
              resp?.alts && typeof resp.alts === 'object' ? resp.alts : {};
            inAltNl.value = String(a?.nl || '');
            inAltEn.value = String(a?.['en-GB'] || '');

            // Persist immediately so the library stays clean.
            const updated = await api(`/api/image-library/${it.id}`, {
              method: 'PUT',
              body: JSON.stringify({
                alts: {
                  nl: String(inAltNl.value || ''),
                  'en-GB': String(inAltEn.value || ''),
                },
              }),
            });
            items = items.map((x) => (x?.id === updated?.id ? updated : x));
            status.textContent = t('imageLibrary.alt.generated', 'Generated.');
            renderTagFilters();
            // Keep detail view consistent with canonical server response.
            renderDetail(updated);
            return true;
          } catch (e) {
            status.textContent = String(e?.message || e);
            return false;
          } finally {
            setBusy(false);
          }
        }
      }

      // eslint-disable-next-line no-alert
      return confirm(
        t(
          'imageLibrary.alt.missingConfirmUse',
          'Alt text is still empty. Use this image anyway?'
        )
      );
    };

    const btnGenerateAlt = canAiAlt
      ? h('button', {
          class: 'btn btn-secondary',
          type: 'button',
          text: t('imageLibrary.alt.generate', 'Generate alt text (AI)'),
          onclick: async () => {
            try {
              const overwriteOk =
                (String(inAltNl.value || '').trim() ||
                  String(inAltEn.value || '').trim())
                  ? confirm(
                      t(
                        'imageLibrary.alt.overwriteConfirm',
                        'Overwrite existing alt text with AI-generated text?'
                      )
                    )
                  : true;
              if (!overwriteOk) return;
              setBusy(true);
              status.textContent = t(
                'imageLibrary.alt.generating',
                'Generating alt text…'
              );
              const resp = await api(
                `/api/image-library/${it.id}/generate-alts`,
                {
                  method: 'POST',
                  body: JSON.stringify({ context: context || null }),
                }
              );
              const a = resp?.alts && typeof resp.alts === 'object' ? resp.alts : {};
              inAltNl.value = String(a?.nl || '');
              inAltEn.value = String(a?.['en-GB'] || '');
              status.textContent = t('imageLibrary.alt.generated', 'Generated.');
            } catch (e) {
              status.textContent = String(e?.message || e);
            } finally {
              setBusy(false);
            }
          },
        })
      : null;

    const created = typeof it?.created === 'string' ? it.created : '';
    const modified = typeof it?.modified === 'string' ? it.modified : '';
    const dates = h('div', { class: 'help' }, [
      h('div', {
        text: t('imageLibrary.detail.created', 'Uploaded: {date}', {
          date: created || '—',
        }),
      }),
      h('div', {
        text: t('imageLibrary.detail.modified', 'Modified: {date}', {
          date: modified || '—',
        }),
      }),
    ]);

    const btnUse = onPick
      ? h('button', {
          class: 'btn btn-primary',
          type: 'button',
          text: t('imageLibrary.useThis', 'Use this image'),
          onclick: async () => {
            const ok = await ensureAltBeforeUse();
            if (!ok) return;
            onPick?.(it, {
              applyCaptionCredit: allowCaptionCredit && creditCb.checked,
            });
            close();
          },
        })
      : null;

    const btnSave = isEditable
      ? h('button', {
          class: 'btn btn-secondary',
          type: 'button',
          text: t('common.save', 'Save'),
          onclick: async () => {
            try {
              setBusy(true);
              status.textContent = t('common.save', 'Save') + '…';
              const tagsArr = String(inTags.value || '')
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean);
              const updated = await api(`/api/image-library/${it.id}`, {
                method: 'PUT',
                body: JSON.stringify({
                  description: inDescription.value || '',
                  tags: tagsArr,
                  photographer: inPhotographer.value || '',
                  alts: {
                    nl: inAltNl.value || '',
                    'en-GB': inAltEn.value || '',
                  },
                }),
              });
              items = items.map((x) => (x?.id === updated?.id ? updated : x));
              status.textContent = t('common.saved', 'Saved.');
              renderTagFilters();
              // Keep detail view in sync with canonical server response
              renderDetail(updated);
            } catch (e) {
              status.textContent = String(e?.message || e);
            } finally {
              setBusy(false);
            }
          },
        })
      : null;

    const canReplaceInPlace = String(it?.url || '').startsWith('/uploads/');
    const inputReplace = h('input', {
      type: 'file',
      accept: 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml',
      class: 'is-hidden',
    });
    const btnReplace = isEditable
      ? h('button', {
          class: 'btn btn-secondary',
          type: 'button',
          text: t('imageLibrary.replace', 'Replace file…'),
          disabled: !canReplaceInPlace,
          onclick: () => inputReplace.click(),
        })
      : null;
    inputReplace.addEventListener('change', async () => {
      const f = inputReplace.files?.[0];
      if (!f) return;
      try {
        setBusy(true);
        status.textContent = t(
          'imageLibrary.replace.replacing',
          'Replacing file…'
        );
        const dataUrl = await readFileAsDataUrl(f);
        const updated = await api(`/api/image-library/${it.id}/replace-upload`, {
          method: 'POST',
          body: JSON.stringify({ dataUrl }),
        });
        items = items.map((x) => (x?.id === updated?.id ? updated : x));
        status.textContent = t(
          'imageLibrary.replace.done',
          'Replaced. Existing slides keep working (URL unchanged).'
        );
        renderDetail(updated);
      } catch (e) {
        status.textContent = String(e?.error || e?.message || e);
      } finally {
        inputReplace.value = '';
        setBusy(false);
      }
    });

    const usageResp = usageById.get(String(it?.id || '').trim()) || null;
    const usageArr = Array.isArray(usageResp?.usage) ? usageResp.usage : [];
    const usedByCount = usageArr.length;
    const publishedCount = usageArr.filter((u) =>
      Array.isArray(u?.published) && u.published.length
    ).length;
    const usageBlock = h('div', { class: 'image-lib-usage' }, [
      h('div', {
        class: 'field-label',
        text: t('imageLibrary.usage.title', 'Where is this used?'),
      }),
      usageLoading.has(String(it?.id || '').trim())
        ? h('div', {
            class: 'help',
            text: t('imageLibrary.usage.loading', 'Checking usage…'),
          })
        : h('div', {
            class: 'help',
            text: usedByCount
              ? t(
                  'imageLibrary.usage.summary',
                  'Used by {count} presentation(s) ({published} published).',
                  { count: usedByCount, published: publishedCount }
                )
              : t('imageLibrary.usage.none', 'Not used by any presentations.'),
          }),
      usedByCount
        ? h(
            'div',
            { class: 'stack is-gap-sm' },
            usageArr.slice(0, 12).map((u) => {
              const title = String(u?.title || u?.id || '').trim() || '(Untitled)';
              const pub = Array.isArray(u?.published) ? u.published : [];
              const pubLinks = pub.slice(0, 2).map((p) => {
                const pid = String(p?.publishId || '').trim();
                if (!pid) return null;
                const slug = String(p?.slug || '').trim() || 'presentation';
                return h('a', {
                  class: 'btn btn-secondary is-compact-sm',
                  href: `/p/${pid}-${slug}`,
                  target: '_blank',
                  rel: 'noreferrer',
                  text: t('imageLibrary.usage.openPublic', 'Open public'),
                });
              }).filter(Boolean);
              return h('div', { class: 'row spread is-wrap is-gap-sm' }, [
                h('div', { class: 'stack' }, [
                  h('div', { text: title }),
                  h('div', { class: 'help', text: String(u?.modified || '') }),
                ]),
                h('div', { class: 'row is-wrap is-gap-sm' }, [
                  h('a', {
                    class: 'btn btn-secondary is-compact-sm',
                    href: `/app/${u.id}`,
                    target: '_blank',
                    rel: 'noreferrer',
                    text: t('imageLibrary.usage.openEditor', 'Open editor'),
                  }),
                  ...pubLinks,
                ]),
              ]);
            })
          )
        : null,
    ]);

    const btnDelete =
      user?.isAdmin && it?.id
        ? h('button', {
            class: 'btn btn-danger',
            type: 'button',
            text: t('common.delete', 'Delete'),
            onclick: async () => {
              await deleteFromLibrary(it);
              showList();
            },
          })
        : null;

    detailWrap.append(
      headerRow,
      img,
      dates,
      h('div', { class: 'image-lib-detail-meta' }, [
        h('div', { class: 'image-lib-detail-grid' }, [
          fieldWrap(t('imageLibrary.upload.url.label', 'Image URL'), inUrl, {
            helpText: t(
              'imageLibrary.detail.urlHelp',
              'Slides store the URL, so deleting from the library does not break existing slides.'
            ),
          }),
          fieldWrap(
            t('imageLibrary.description.label', 'Description (internal)'),
            inDescription
          ),
          fieldWrap(t('imageLibrary.tags.label', 'Tags'), inTags),
          fieldWrap(
            t('imageLibrary.photographer.label', 'Photographer'),
            inPhotographer
          ),
          fieldWrap(t('imageLibrary.altNl.label', 'Alt text (NL)'), inAltNl),
          fieldWrap(t('imageLibrary.altEn.label', 'Alt text (EN)'), inAltEn),
        ]),
        tagsDatalist,
        inputReplace,
        canReplaceInPlace
          ? null
          : h('div', {
              class: 'help',
              text: t(
                'imageLibrary.replace.notLocal',
                'Replace file is only available for images stored as local uploads (/uploads/…).'
              ),
            }),
        usageBlock,
        h('div', { class: 'image-lib-detail-actions' }, [
          h('div', {}, [btnUse]),
          h('div', { class: 'row is-wrap' }, [
            btnReplace,
            btnGenerateAlt,
            btnSave,
            btnDelete,
          ]),
        ]),
      ])
    );
  };

  const renderGrid = () => {
    grid.innerHTML = '';
    const q = qInput.value || '';
    const filtered = items.filter((it) => matches(it, q));
    if (!filtered.length) {
      grid.append(
        h('div', {
          class: 'help',
          text: q.trim()
            ? t('imageLibrary.noResults', 'No results.')
            : t('imageLibrary.empty', 'No items in the library yet.'),
        })
      );
      return;
    }
    for (const it of filtered) {
      const btn = h('button', {
        class: 'btn btn-secondary image-lib-item-btn',
        onclick: () => {
          showDetail(it);
        },
      });
      const tags = Array.isArray(it?.tags) ? it.tags : [];
      const tagsEl =
        tags.length > 0
          ? h(
              'div',
              { class: 'image-lib-tags' },
              tags.slice(0, 6).map((tg) =>
                h('span', { class: 'image-lib-tag', text: `#${tg}` })
              )
            )
          : null;

      btn.append(
        h('img', {
          src: it.url,
          alt: '',
          class: 'image-lib-thumb',
          loading: 'lazy',
        }),
        h('div', { class: 'image-lib-meta' }, [
          h('div', {
            class: 'image-lib-title',
            text:
              it.description ||
              t('imageLibrary.untitled', '(No description)'),
            title: it.description || '',
          }),
          h('div', {
            class: 'help',
            text: it.photographer
              ? t('imageLibrary.photographer', 'Photographer: {name}', {
                  name: it.photographer,
                })
              : t('imageLibrary.photographerEmpty', 'Photographer: —'),
          }),
          tagsEl,
        ])
      );
      grid.append(btn);
    }
  };

  const load = async () => {
    setBusy(true);
    status.textContent = t('imageLibrary.loading', 'Loading library…');
    try {
      const resp = await api('/api/image-library');
      items = Array.isArray(resp?.items) ? resp.items : [];
      status.textContent = t('imageLibrary.count', '{count} items', {
        count: items.length,
      });
      renderTagFilters();
      renderGrid();
      if (activeDetailId) {
        const cur = items.find((x) => x?.id === activeDetailId);
        if (cur) showDetail(cur);
        else showList();
      }
    } catch (e) {
      status.textContent = String(e?.message || e);
    } finally {
      setBusy(false);
    }
  };

  qInput.addEventListener('input', () => renderGrid());

  // Optional: add new image (admin only)
  const addWrap = h('div', {
    class: 'stack image-lib-admin-add',
  });
  if (user && !uploadsDisabled) {
    addWrap.append(
      h('div', {
        class: 'field-label',
        text: t('imageLibrary.addNew', 'Add new'),
      }),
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
      placeholder: t(
        'imageLibrary.urlPlaceholder',
        'Or paste an existing URL (e.g. /uploads/...)'
      ),
    });
    const inputFile = h('input', {
      type: 'file',
      class: 'form-input',
      accept: 'image/*,.svg',
    });
    const inDescription = h('input', {
      class: 'form-input',
      placeholder: t(
        'imageLibrary.description',
        'Description (internal, optional)'
      ),
    });
    const inTags = h('input', {
      class: 'form-input',
      placeholder: t(
        'imageLibrary.tags',
        'Tags (comma-separated, optional)'
      ),
    });

    // Tags autocomplete: suggest existing tags, and keep it comma-aware.
    const tagsDatalistId = `image-lib-tags-${Math.random().toString(16).slice(2)}`;
    inTags.setAttribute('list', tagsDatalistId);
    const tagsDatalist = h('datalist', { id: tagsDatalistId });
    installTagsAutocomplete(inTags, tagsDatalist);
    const inPhotographer = h('input', {
      class: 'form-input',
      placeholder: t(
        'imageLibrary.photographerField',
        'Photographer (optional)'
      ),
    });
    const inAltNl = h('input', {
      class: 'form-input',
      placeholder: t('imageLibrary.altNl', 'Alt text (NL)'),
    });
    const inAltEn = h('input', {
      class: 'form-input',
      placeholder: t('imageLibrary.altEn', 'Alt text (EN)'),
    });

    const btnGenerateAlt = canAiAlt
      ? h('button', {
          class: 'btn btn-secondary',
          type: 'button',
          text: t('imageLibrary.alt.generate', 'Generate alt text (AI)'),
          onclick: async () => {
            if (!newUrl) {
              status.textContent = t(
                'imageLibrary.uploadFirst',
                'Upload an image first.'
              );
              return;
            }
            try {
              setBusy(true);
              status.textContent = t(
                'imageLibrary.alt.generating',
                'Generating alt text…'
              );
              const tags = String(inTags.value || '')
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean);
              const resp = await api('/api/image-library/generate-alts', {
                method: 'POST',
                body: JSON.stringify({
                  url: newUrl,
                  description: inDescription.value || '',
                  tags,
                  photographer: inPhotographer.value || '',
                  context: context || null,
                }),
              });
              const a = resp?.alts && typeof resp.alts === 'object' ? resp.alts : {};
              inAltNl.value = String(a?.nl || '');
              inAltEn.value = String(a?.['en-GB'] || '');
              status.textContent = t('imageLibrary.alt.generated', 'Generated.');
            } catch (e) {
              status.textContent = String(e?.message || e);
            } finally {
              setBusy(false);
            }
          },
        })
      : null;

    const fieldWrap = (label, control) =>
      h('label', { class: 'stack is-field' }, [
        h('div', { class: 'field-label', text: label }),
        control,
      ]);
    const btnCreate = h('button', {
      class: 'btn btn-primary',
      text: t(
        'imageLibrary.addButton',
        'Save to library'
      ),
      onclick: async () => {
        if (!newUrl) {
          status.textContent = t(
            'imageLibrary.uploadFirst',
            'Upload an image first.'
          );
          return;
        }
        setBusy(true);
        status.textContent = t('common.save', 'Save') + '…';
        try {
          const tags = String(inTags.value || '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
          const created = await api('/api/image-library', {
            method: 'POST',
            body: JSON.stringify({
              url: newUrl,
              description: inDescription.value || '',
              tags,
              photographer: inPhotographer.value || '',
              alts: {
                nl: inAltNl.value || '',
                'en-GB': inAltEn.value || '',
              },
            }),
          });
          items = [created, ...items];
          status.textContent = t(
            'imageLibrary.added',
            'Added.'
          );
          renderGrid();
          // Immediately pick it for the current slide.
          showDetail(created);
        } catch (e) {
          status.textContent = String(e?.message || e);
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
          status.textContent = t(
            'imageLibrary.uploadFirst',
            'Upload an image first.'
          );
          return;
        }
        const altNl = String(inAltNl.value || '').trim();
        const altEn = String(inAltEn.value || '').trim();
        if (!altNl && !altEn) {
          if (canAiAlt) {
            // eslint-disable-next-line no-alert
            const genOk = confirm(
              t(
                'imageLibrary.alt.missingSuggestGenerate',
                'Alt text is empty. Generate it with AI now? (Recommended)'
              )
            );
            if (genOk) {
              try {
                setBusy(true);
                status.textContent = t(
                  'imageLibrary.alt.generating',
                  'Generating alt text…'
                );
                const tags = String(inTags.value || '')
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean);
                const resp = await api('/api/image-library/generate-alts', {
                  method: 'POST',
                  body: JSON.stringify({
                    url: newUrl,
                    description: inDescription.value || '',
                    tags,
                    photographer: inPhotographer.value || '',
                    context: context || null,
                  }),
                });
                const a =
                  resp?.alts && typeof resp.alts === 'object' ? resp.alts : {};
                inAltNl.value = String(a?.nl || '');
                inAltEn.value = String(a?.['en-GB'] || '');
                status.textContent = t(
                  'imageLibrary.alt.generated',
                  'Generated.'
                );
              } catch (e) {
                status.textContent = String(e?.message || e);
                return;
              } finally {
                setBusy(false);
              }
            } else {
              // eslint-disable-next-line no-alert
              const ok = confirm(
                t(
                  'imageLibrary.alt.missingConfirmUse',
                  'Alt text is still empty. Use this image anyway?'
                )
              );
              if (!ok) return;
            }
          } else {
            // eslint-disable-next-line no-alert
            const ok = confirm(
              t(
                'imageLibrary.alt.missingConfirmUse',
                'Alt text is still empty. Use this image anyway?'
              )
            );
            if (!ok) return;
          }
        }
        const tags = String(inTags.value || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        onPick?.(
          {
            // Minimal pick object (not persisted in the library)
            url: newUrl,
            description: inDescription.value || '',
            tags,
            photographer: inPhotographer.value || '',
            alts: {
              nl: inAltNl.value || '',
              'en-GB': inAltEn.value || '',
            },
          },
          {
            applyCaptionCredit: allowCaptionCredit && creditCb.checked,
          }
        );
        close();
      },
    });

    inputFile.addEventListener('change', async () => {
      const file = inputFile.files?.[0];
      if (!file) return;
      setBusy(true);
      status.textContent = t('imageLibrary.uploading', 'Uploading…');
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
        status.textContent = t(
          'imageLibrary.uploaded',
          'Uploaded.'
        );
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
      h('div', {
        class: 'help',
        text: t(
          'imageLibrary.uploadOrPaste',
          'Upload a file or paste a URL:'
        ),
      }),
      h(
        'div',
        { class: 'image-lib-admin-grid' },
        [
          fieldWrap(t('imageLibrary.upload.file.label', 'Upload file'), inputFile),
          fieldWrap(t('imageLibrary.upload.url.label', 'Image URL'), inputUrl),
          fieldWrap(t('imageLibrary.description.label', 'Description (internal)'), inDescription),
          fieldWrap(t('imageLibrary.tags.label', 'Tags'), inTags),
          fieldWrap(t('imageLibrary.photographer.label', 'Photographer'), inPhotographer),
          fieldWrap(t('imageLibrary.altNl.label', 'Alt text (NL)'), inAltNl),
          fieldWrap(t('imageLibrary.altEn.label', 'Alt text (EN)'), inAltEn),
        ]
      ),
      tagsDatalist,
      h('div', { class: 'row is-wrap' }, [btnGenerateAlt, btnCreate, btnUseOnly])
    );
  }
  if (user && uploadsDisabled) {
    addWrap.append(
      h('div', {
        class: 'field-label',
        text: t('imageLibrary.addNew', 'Add new'),
      }),
      h('div', {
        class: 'help',
        text: t(
          'imageLibrary.readOnly',
          'Uploads are disabled. The library is read-only.'
        ),
      })
    );
  }

  listWrap.append(searchField, filtersRow, grid, addWrap);
  modal.append(header, status, listWrap, detailWrap);
  if (allowCaptionCredit) modal.append(creditRow);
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


