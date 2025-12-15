import { SLIDE_TYPES as LOCAL_SLIDE_TYPES } from '../../shared/slide-schemas.js';
import {
  PHOSPHOR_ICON_NAMES,
  phosphorIconUrl,
} from '../../shared/phosphor-icons.js';
import { api } from '../lib/api.js';
import { logout } from '../lib/auth.js';
import { $, $$, h } from '../lib/dom.js';
import { attachThumbScale } from '../lib/thumb-scale.js';
import { renderSlideElement } from '../lib/slide-render.js';

// Scroll locking for overlay modals (ref-counted; safe for nested modals).
let sbScrollLockCount = 0;
let sbPrevHtmlOverflow = '';
let sbPrevBodyOverflow = '';
function lockDocumentScroll() {
  if (sbScrollLockCount === 0) {
    sbPrevHtmlOverflow =
      document.documentElement.style.overflow;
    sbPrevBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
  }
  sbScrollLockCount += 1;
  let unlocked = false;
  return () => {
    if (unlocked) return;
    unlocked = true;
    sbScrollLockCount = Math.max(0, sbScrollLockCount - 1);
    if (sbScrollLockCount === 0) {
      document.documentElement.style.overflow =
        sbPrevHtmlOverflow;
      document.body.style.overflow = sbPrevBodyOverflow;
    }
  };
}

const TITLE_BG_PRESETS = [
  '/assets/images/backgrounds/backgroundpic-1.jpg',
  '/assets/images/backgrounds/backgroundpic-2.jpeg',
  '/assets/images/backgrounds/backgroundpic-3.jpeg',
  '/assets/images/backgrounds/backgroundpic-4.jpeg',
  '/assets/images/backgrounds/backgroundpic-5.jpeg',
  '/assets/images/backgrounds/backgroundpic-6.jpeg',
];

function slideLabel(slide, slideTypes) {
  const def = slideTypes?.[slide.type];
  if (slide.type === 'title-slide')
    return (
      slide.content.title || def?.label || 'Titel slide'
    );
  if (slide.type === 'chapter-title-slide')
    return (
      slide.content.title || def?.label || 'Sectie-titel'
    );
  if (slide.type === 'content-slide')
    return (
      slide.content.title || def?.label || 'Content slide'
    );
  if (slide.type === 'image-text-slide')
    return (
      slide.content.title ||
      def?.label ||
      'Image + text (split)'
    );
  if (slide.type === 'quote-slide')
    return (
      slide.content.quote || def?.label || 'Quote slide'
    );
  if (slide.type === 'image-slide')
    return (
      slide.content.caption ||
      def?.label ||
      'Afbeelding slide'
    );
  return def?.label || slide.type;
}

function oneLine(s) {
  return String(s || '')
    .replace(/\s+/g, ' ')
    .trim();
}

function truncate(s, max = 64) {
  const t = oneLine(s);
  if (t.length <= max) return t;
  return `${t.slice(0, Math.max(0, max - 1))}…`;
}

function slidePrimaryLabel(slide, slideTypes) {
  const def = slideTypes?.[slide.type];
  if (slide?.type === 'quote-slide')
    return truncate(
      slide?.content?.quote || def?.label || 'Quote',
      52
    );
  if (slide?.type === 'image-slide') {
    const caption = String(
      slide?.content?.caption || ''
    ).trim();
    if (caption) return truncate(caption, 52);
    const title = String(
      slide?.content?.title || ''
    ).trim();
    if (title) return truncate(title, 52);
    return def?.label || 'Afbeelding slide';
  }
  if (slide?.type === 'title-slide')
    return truncate(
      slide?.content?.title || def?.label || 'Ttiel',
      52
    );
  if (slide?.type === 'chapter-title-slide')
    return truncate(
      slide?.content?.title || def?.label || 'Sectie',
      52
    );
  if (slide?.type === 'content-slide')
    return truncate(
      slide?.content?.title || def?.label || 'Content',
      52
    );
  if (slide?.type === 'image-text-slide')
    return truncate(
      slide?.content?.title || def?.label || 'Img + tekst',
      52
    );
  return truncate(slideLabel(slide, slideTypes), 52);
}

function deepClone(v) {
  return typeof structuredClone === 'function'
    ? structuredClone(v)
    : JSON.parse(JSON.stringify(v));
}

function makeNewSlide(type, slideTypes) {
  const def = slideTypes?.[type];
  if (!def) throw new Error(`Unknown slide type: ${type}`);
  const id = globalThis.crypto?.randomUUID
    ? globalThis.crypto.randomUUID()
    : String(Math.random()).slice(2);
  return {
    id,
    type,
    content: deepClone(def.defaults || {}),
    notes: '',
  };
}

export async function renderEditor(
  root,
  id,
  { nav, user } = {}
) {
  const pres = await api(`/api/presentations/${id}`);
  // Back-compat: notes are optional; normalize to empty string
  for (const s of pres?.slides || []) {
    if (!s || typeof s !== 'object') continue;
    if (typeof s.notes !== 'string') s.notes = '';
  }
  // Load slide type meta from server so the editor UI can't get out of sync with validation.
  let SLIDE_TYPES = null;
  try {
    SLIDE_TYPES = await api('/api/slide-types');
  } catch {
    // Back-compat fallback (older server).
    SLIDE_TYPES = Object.fromEntries(
      Object.entries(LOCAL_SLIDE_TYPES).map(([k, v]) => [
        k,
        {
          label: v.label,
          fields: v.fields,
          defaults: v.defaults,
        },
      ])
    );
  }
  let PARTNER_LOGOS = [];
  try {
    const resp = await api('/api/assets/partnerlogos');
    PARTNER_LOGOS = Array.isArray(resp?.logos)
      ? resp.logos
      : [];
  } catch {
    PARTNER_LOGOS = [];
  }
  let BACKGROUNDS = [];
  try {
    const resp = await api('/api/assets/backgrounds');
    BACKGROUNDS = Array.isArray(resp?.backgrounds)
      ? resp.backgrounds
      : [];
  } catch {
    BACKGROUNDS = [];
  }
  let selectedSlideId = pres.slides?.[0]?.id || null;
  let dirty = false;
  let saving = false;
  let lastError = '';
  let autosaveTimer = null;
  let uiRaf = null;
  let detachThumbScale = () => {};
  let detachTopbarDropdown = () => {};
  let keyHandler = null;
  const openOverlayClosers = new Set();
  let editVersion = 0;
  let savedVersion = 0;
  let saveInFlight = null;
  let saveQueued = false;

  const shell = h('div', { class: 'app-shell' });
  const titleInput = h('input', {
    class: 'form-input title-input',
    value: pres.title,
  });

  const statusPill = h('div', {
    class: 'pill',
    text: 'Opgeslagen',
  });
  const errorPill = h('div', {
    class: 'pill',
    style: 'display:none',
  });
  const updatePills = () => {
    statusPill.textContent = saving
      ? 'Opslaan…'
      : dirty
      ? 'Niet-opgeslagen wijzigingen'
      : 'Opgeslagen';
    if (lastError) {
      errorPill.style.display = '';
      errorPill.textContent = lastError;
      errorPill.classList.add('danger');
    } else {
      errorPill.style.display = 'none';
      errorPill.textContent = '';
      errorPill.classList.remove('danger');
    }
  };

  const scheduleAutosave = () => {
    if (autosaveTimer) clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(() => {
      if (dirty) requestSave();
    }, 1100);
  };

  const scheduleUiRefresh = () => {
    if (uiRaf) return;
    uiRaf = requestAnimationFrame(() => {
      uiRaf = null;
      rerenderPreview();
    });
  };

  const markDirty = () => {
    editVersion += 1;
    dirty = true;
    updatePills();
    scheduleAutosave();
  };

  titleInput.addEventListener('input', () => {
    pres.title = titleInput.value;
    markDirty();
  });

  const applyServerMeta = (updated) => {
    // Only apply server-enforced metadata; never overwrite local edits with a stale response.
    if (!updated || typeof updated !== 'object') return;
    if (typeof updated.modified === 'string')
      pres.modified = updated.modified;
    if (typeof updated.created === 'string')
      pres.created = updated.created;
    if (typeof updated.id === 'string')
      pres.id = updated.id;
    if (typeof updated.theme === 'string')
      pres.theme = updated.theme;
  };

  const requestSave = async () => {
    if (!dirty) return;
    if (saveInFlight) {
      saveQueued = true;
      return;
    }

    const savingVersion = editVersion;
    saving = true;
    lastError = '';
    updatePills();

    saveInFlight = (async () => {
      const payload = JSON.stringify(pres);
      const updated = await api(
        `/api/presentations/${id}`,
        { method: 'PUT', body: payload }
      );
      applyServerMeta(updated);
      return updated;
    })();

    try {
      await saveInFlight;
      savedVersion = Math.max(savedVersion, savingVersion);
    } catch (e) {
      lastError = String(e.message || e);
    } finally {
      saveInFlight = null;
      saving = false;

      dirty = editVersion > savedVersion;
      updatePills();

      if (saveQueued || dirty) {
        saveQueued = false;
        // If edits happened during the save, immediately persist the latest state.
        // If the user is still typing, the debouncer will keep collapsing saves.
        requestSave();
      }
    }
  };

  const doPublish = async () => {
    // Make sure the latest edits are persisted before publishing.
    await requestSave();

    const first = pres?.slides?.[0];
    if (!first)
      throw new Error('Geen slides om te publiceren');

    // Hint about missing alt text on image-based slides (non-blocking, but recommended).
    // This avoids silent accessibility regressions and helps editors fix content proactively.
    const slides = Array.isArray(pres?.slides)
      ? pres.slides
      : [];
    const missingAlt = [];
    for (let i = 0; i < slides.length; i += 1) {
      const s = slides[i];
      if (!s || typeof s !== 'object') continue;
      if (
        s.type !== 'image-slide' &&
        s.type !== 'image-text-slide'
      )
        continue;
      const c =
        s.content && typeof s.content === 'object'
          ? s.content
          : {};
      const img =
        typeof c.image === 'string' ? c.image.trim() : '';
      if (!img) continue;
      const altNl =
        typeof c.altNl === 'string' ? c.altNl.trim() : '';
      const altEn =
        typeof c.altEn === 'string' ? c.altEn.trim() : '';
      if (!altNl && !altEn) {
        missingAlt.push(i + 1); // 1-based slide number
      }
    }
    if (missingAlt.length) {
      const msg = `Let op: deze slides hebben een afbeelding zonder alt-tekst (NL/EN): ${missingAlt.join(
        ', '
      )}\n\nWil je toch publiceren?`;
      // eslint-disable-next-line no-alert
      const ok = confirm(msg);
      if (!ok) return;
    }

    const pub = await api(
      `/api/presentations/${id}/publish`,
      {
        method: 'POST',
        body: JSON.stringify({}),
      }
    );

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

    // Simple UX: show the URL in a prompt for quick copy/share.
    // eslint-disable-next-line no-alert
    prompt('Publieke link (gedeeld op het open web):', url);
    // eslint-disable-next-line no-alert
    prompt('Embed URL:', embedUrl);
    // eslint-disable-next-line no-alert
    prompt('Embed code (iframe):', iframeSnippet);
    // eslint-disable-next-line no-alert
    prompt('Embed code (SDK):', sdkSnippet);
  };

  const makeTopbarDropdown = () => {
    const details = h('details', {
      class: 'dropdown',
    });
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
            lastError = String(e?.message || e);
            updatePills();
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
          window.open(
            `/api/presentations/${id}/export/pdf`,
            '_blank',
            'noopener,noreferrer'
          );
        },
      }),
      h('button', {
        class: 'dropdown-item',
        type: 'button',
        text: 'PDF exporteren (slides, A4 liggend)',
        onclick: () => {
          details.open = false;
          window.open(
            `/api/presentations/${id}/export/pdf-slides`,
            '_blank',
            'noopener,noreferrer'
          );
        },
      }),
      h('button', {
        class: 'dropdown-item',
        type: 'button',
        text: 'PNG exporteren (slides)',
        onclick: () => {
          details.open = false;
          window.open(
            `/api/presentations/${id}/export/png`,
            '_blank',
            'noopener,noreferrer'
          );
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

    // Close when clicking outside
    const onDocClick = (e) => {
      if (!details.open) return;
      if (details.contains(e.target)) return;
      details.open = false;
    };
    // Close on Escape
    const onDocKey = (e) => {
      if (e.key === 'Escape' && details.open) {
        details.open = false;
      }
    };
    document.addEventListener('click', onDocClick);
    document.addEventListener('keydown', onDocKey);
    detachTopbarDropdown = () => {
      document.removeEventListener('click', onDocClick);
      document.removeEventListener('keydown', onDocKey);
    };

    return details;
  };

  const topbar = h('div', { class: 'topbar' }, [
    h('button', {
      class: 'btn btn-secondary',
      text: '← Terug',
      onclick: () => nav?.('/app'),
    }),
    titleInput,
    statusPill,
    errorPill,
    h('div', {
      class: 'pill',
      text: user?.email
        ? `Ingelogd: ${user.email}`
        : 'Ingelogd',
    }),
    h('button', {
      class: 'btn btn-secondary',
      text: 'Uitloggen',
      onclick: async () => {
        await logout();
        nav?.('/login');
      },
    }),
    h('button', {
      class: 'btn btn-secondary',
      text: 'Opslaan',
      onclick: () => requestSave(),
    }),
    h('button', {
      class: 'btn btn-primary',
      text: 'Presenteren',
      onclick: () => {
        const idx = (pres.slides || []).findIndex(
          (s) => s.id === selectedSlideId
        );
        const slideId =
          idx >= 0 ? pres.slides[idx].id : null;
        const qs = slideId
          ? `?slideId=${encodeURIComponent(slideId)}`
          : '';
        window.open(
          `/present/${id}${qs}`,
          '_blank',
          'noopener,noreferrer'
        );
      },
    }),
    h('button', {
      class: 'btn btn-secondary',
      text: 'Notes (QR)',
      title:
        'Maak/hergebruik een notes-sessie en toon de QR-code (vooraf, zonder te presenteren)',
      onclick: async () => {
        try {
          const created = await api(
            '/api/present-sessions',
            {
              method: 'POST',
              body: JSON.stringify({ presentationId: id }),
            }
          );
          const sessionId = created?.sessionId;
          if (!sessionId) throw new Error('No sessionId');
          window.open(
            `/notes-join/${sessionId}`,
            '_blank',
            'noopener,noreferrer'
          );
        } catch (e) {
          // eslint-disable-next-line no-alert
          alert(String(e?.message || e));
        }
      },
    }),
    makeTopbarDropdown(),
  ]);
  shell.append(topbar);

  const left = h('div', { class: 'panel' });
  left.append(h('h2', { text: 'Slides' }));
  left.append(
    h('div', { class: 'slide-list-hint' }, [
      h('div', {
        class: 'drag-handle',
        'aria-hidden': 'true',
      }),
      h('div', {
        text: 'Sleep om te herschikken · Gebruik ↑/↓ om te selecteren',
      }),
    ])
  );
  const slideList = h('div', { class: 'list' });
  left.append(slideList);

  const maybeAssignRandomBg = (slide) => {
    // Back-compat: if title slides support bgImage, pick a random stock background.
    if (slide?.type !== 'title-slide') return;
    if (
      !slide?.content ||
      typeof slide.content !== 'object'
    )
      return;
    if (!('bgImage' in slide.content)) return;
    const current = String(
      slide.content?.bgImage || ''
    ).trim();
    if (current) return;
    const pool = TITLE_BG_PRESETS;
    slide.content.bgImage =
      pool[Math.floor(Math.random() * pool.length)];
  };

  const addSlide = (type) => {
    const s = makeNewSlide(type, SLIDE_TYPES);
    maybeAssignRandomBg(s);
    pres.slides.push(s);
    selectedSlideId = s.id;
    markDirty();
    rerenderSlideList();
    rerenderEditor();
    rerenderPreview();
  };

  const openAiAppendWizard = () => {
    const backdrop = h('div', { class: 'modal-backdrop' });
    const modal = h('div', { class: 'modal' });
    const title = h('h2', { text: 'AI: slides toevoegen' });
    const help = h('div', {
      class: 'help',
      text: 'Beschrijf wat je wilt toevoegen. Je mag één of meerdere slides in één keer vragen. De AI ziet ook de bestaande presentatie en probeert logisch aan te sluiten. Als je om een foto/afbeelding vraagt, wordt een bestaande achtergrondafbeelding gebruikt als placeholder (die je daarna kunt vervangen).',
    });
    const ta = h('textarea', {
      class: 'form-input',
      style: 'min-height:220px; resize:vertical',
      placeholder:
        'Bijv.\n- Voeg 2 slides toe over de aanpak en planning\n- Voeg een slide toe met een foto (placeholder) en 4 bullets met de kernpunten\n',
    });
    const status = h('div', {
      class: 'help',
      style: 'min-height:18px',
    });
    const actions = h('div', {
      class: 'row',
      style: 'justify-content:flex-end; margin-top:10px',
    });

    let busy = false;
    const close = () => backdrop.remove();
    const setBusy = (v) => {
      busy = v;
      btnAdd.disabled = busy;
      btnCancel.disabled = busy;
      ta.disabled = busy;
    };

    const btnCancel = h('button', {
      class: 'btn btn-secondary',
      text: 'Annuleren',
      onclick: close,
    });
    const btnAdd = h('button', {
      class: 'btn btn-primary',
      text: 'Genereren & toevoegen',
      onclick: async () => {
        const raw = ta.value || '';
        if (!raw.trim()) {
          status.textContent =
            'Beschrijf eerst wat je wilt toevoegen.';
          return;
        }

        status.textContent = 'Bezig met genereren…';
        setBusy(true);
        try {
          const deck = {
            title: pres.title,
            theme: pres.theme,
            slides: (pres.slides || []).map((s) => ({
              type: s?.type,
              content: s?.content || {},
            })),
          };
          const resp = await api('/api/ai/append-slides', {
            method: 'POST',
            body: JSON.stringify({ raw, deck }),
          });
          const newSlides = Array.isArray(resp?.slides)
            ? resp.slides
            : [];
          if (!newSlides.length) {
            status.textContent =
              'Geen slides ontvangen (probeer het opnieuw).';
            return;
          }

          // Insert directly after the selected slide (or append at end).
          const idx = (pres.slides || []).findIndex(
            (s) => s.id === selectedSlideId
          );
          const insertAt =
            idx >= 0 ? idx + 1 : pres.slides.length;
          pres.slides.splice(insertAt, 0, ...newSlides);

          selectedSlideId =
            newSlides[0]?.id || selectedSlideId;
          markDirty();
          rerenderSlideList();
          rerenderEditor();
          rerenderPreview();
          close();
        } catch (e) {
          status.textContent = String(e.message || e);
        } finally {
          setBusy(false);
        }
      },
    });

    actions.append(btnCancel, btnAdd);
    modal.append(title, help, ta, status, actions);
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
    ta.focus();
  };

  const iconStyleForType = (type) => {
    // Subtle, consistent color-coding per slide type family.
    if (String(type || '').startsWith('stock-'))
      return 'background: rgba(212, 230, 0, 0.18); border-color: rgba(212, 230, 0, 0.28); color: rgba(255, 255, 255, 0.92);';
    if (type === 'quote-slide')
      return 'background: rgba(171, 196, 75, 0.18); border-color: rgba(171, 196, 75, 0.28); color: rgba(255, 255, 255, 0.92);';
    if (type === 'chapter-title-slide')
      return 'background: rgba(56, 92, 92, 0.22); border-color: rgba(56, 92, 92, 0.3); color: rgba(255, 255, 255, 0.92);';
    if (type === 'card-stack-slide')
      return 'background: rgba(142, 168, 162, 0.18); border-color: rgba(142, 168, 162, 0.26); color: rgba(255, 255, 255, 0.92);';
    if (type === 'icon-card-grid-slide')
      return 'background: rgba(219, 255, 0, 0.16); border-color: rgba(219, 255, 0, 0.24); color: rgba(255, 255, 255, 0.92);';
    if (type === 'payoff-slide')
      return 'background: rgba(219, 255, 0, 0.22); border-color: rgba(219, 255, 0, 0.3); color: rgba(255, 255, 255, 0.92);';
    if (
      type === 'image-slide' ||
      type === 'image-text-slide'
    )
      return 'background: rgba(120, 160, 255, 0.16); border-color: rgba(120, 160, 255, 0.24); color: rgba(255, 255, 255, 0.92);';
    if (type === 'split-partner-title-slide')
      return 'background: rgba(255, 255, 255, 0.12); border-color: rgba(255, 255, 255, 0.18); color: rgba(255, 255, 255, 0.92);';
    return 'background: rgba(255, 255, 255, 0.1); border-color: rgba(255, 255, 255, 0.16); color: rgba(255, 255, 255, 0.92);';
  };

  const addPanel = h('div', { class: 'slide-add' });
  addPanel.append(
    h(
      'div',
      {
        class: 'row',
        style:
          'justify-content:space-between; align-items:center; gap:10px;',
      },
      [
        h('div', {
          class: 'slide-add-title',
          text: 'Slide toevoegen',
        }),
        h('button', {
          class: 'btn btn-secondary',
          text: 'AI toevoegen…',
          onclick: () => openAiAppendWizard(),
        }),
      ]
    )
  );

  const renderAddGroup = (title, defs) => {
    if (!defs.length) return;
    addPanel.append(
      h('div', {
        class: 'help slide-add-group-title',
        text: title,
      })
    );
    const grid = h('div', { class: 'slide-add-grid' });
    for (const q of defs) {
      if (!SLIDE_TYPES[q.type]) continue;
      grid.append(
        h(
          'button',
          {
            class: 'btn slide-add-btn',
            onclick: () => addSlide(q.type),
            title: SLIDE_TYPES[q.type]?.label || q.type,
          },
          [
            h('span', {
              class:
                'slide-add-icon' +
                (q.type === 'title-slide'
                  ? ' is-title'
                  : ''),
              text: q.icon,
              style: iconStyleForType(q.type),
            }),
            h('span', {
              class: 'slide-add-label',
              text: q.label,
            }),
          ]
        )
      );
    }
    addPanel.append(grid);
  };

  const coreDefs = [
    { type: 'content-slide', icon: '≡', label: 'Inhoud' },
    {
      type: 'chapter-title-slide',
      icon: '§',
      label: 'Sectie',
    },
    { type: 'quote-slide', icon: '❝', label: 'Citaat' },
    {
      type: 'image-text-slide',
      icon: '▥',
      label: 'Img + tekst',
    },
    { type: 'image-slide', icon: '▣', label: 'Afbeelding' },
    { type: 'title-slide', icon: 'T', label: 'Titel' },
  ];
  renderAddGroup('Kern', coreDefs);

  const stockTypes = Object.keys(SLIDE_TYPES)
    .filter((t) => String(t).startsWith('stock-'))
    .sort((a, b) =>
      String(SLIDE_TYPES[a]?.label || a).localeCompare(
        String(SLIDE_TYPES[b]?.label || b)
      )
    );
  const stockDefs = stockTypes.map((t) => ({
    type: t,
    icon: '★',
    label: SLIDE_TYPES[t]?.label || t,
  }));
  renderAddGroup('Standaard', stockDefs);

  // Anything not in core or stock becomes "Other" (still visible; no dropdown hunting).
  const used = new Set([
    ...coreDefs.map((d) => d.type),
    ...stockTypes,
  ]);
  const otherTypes = Object.keys(SLIDE_TYPES)
    .filter((t) => !used.has(t))
    .sort((a, b) =>
      String(SLIDE_TYPES[a]?.label || a).localeCompare(
        String(SLIDE_TYPES[b]?.label || b)
      )
    );

  // Keep some “less common but important” types visible in Other with nice icons/labels.
  const pinnedOtherDefs = [
    {
      type: 'card-stack-slide',
      icon: '▤',
      label: '4 kaarten',
    },
    {
      type: 'icon-card-grid-slide',
      icon: '☷',
      label: 'Iconen kaarten',
    },
    {
      type: 'payoff-slide',
      icon: '●',
      label: 'Payoff',
    },
    {
      type: 'split-partner-title-slide',
      icon: '⎘',
      label: 'Partner split',
    },
  ].filter((d) => SLIDE_TYPES[d.type]);

  const pinnedSet = new Set(
    pinnedOtherDefs.map((d) => d.type)
  );
  const otherDefs = [
    ...pinnedOtherDefs,
    ...otherTypes
      .filter((t) => !pinnedSet.has(t))
      .map((t) => ({
        type: t,
        icon: '+',
        label: SLIDE_TYPES[t]?.label || t,
      })),
  ];
  renderAddGroup('Overig', otherDefs);

  left.append(addPanel);

  const middle = h('div', { class: 'panel' });
  middle.append(h('h2', { text: 'Bewerken' }));
  const editorMount = h('div');
  middle.append(editorMount);

  const preview = h('div', {
    class: 'panel preview-panel',
  });
  preview.append(h('h2', { text: 'Voorbeeld' }));
  const thumb = h('div', { class: 'thumb' });
  preview.append(
    thumb,
    h('div', {
      class: 'help',
      text: 'Het voorbeeld werkt live terwijl je typt.',
    })
  );
  detachThumbScale = attachThumbScale(thumb, {
    virtualWidth: 1600,
  });

  const layout = h('div', { class: 'layout' }, [
    left,
    middle,
    preview,
  ]);
  shell.append(layout);
  root.append(shell);

  let draggingSlideId = null;
  let dropTargetId = null;
  let dropTargetPos = null; // 'before' | 'after'

  const clearDropIndicators = () => {
    for (const el of slideList.querySelectorAll(
      '.list-item.is-drop-before, .list-item.is-drop-after'
    )) {
      el.classList.remove('is-drop-before');
      el.classList.remove('is-drop-after');
    }
    dropTargetId = null;
    dropTargetPos = null;
  };

  const setDropIndicator = (itemEl, pos) => {
    if (!itemEl) return;
    if (
      dropTargetId === itemEl.dataset.slideId &&
      dropTargetPos === pos
    )
      return;
    clearDropIndicators();
    dropTargetId = itemEl.dataset.slideId;
    dropTargetPos = pos;
    itemEl.classList.toggle(
      'is-drop-before',
      pos === 'before'
    );
    itemEl.classList.toggle(
      'is-drop-after',
      pos === 'after'
    );
  };

  const makeDragGhost = ({ num, title, typeLabel }) => {
    const ghost = document.createElement('div');
    ghost.className = 'drag-ghost';
    ghost.innerHTML = `
      <div class="row" style="align-items:center;">
        <div class="ghost-num">${String(num)}</div>
        <div class="ghost-title">${String(title)}</div>
      </div>
      <div class="ghost-type">${String(typeLabel)}</div>
    `;
    document.body.appendChild(ghost);
    return ghost;
  };

  const rerenderSlideList = () => {
    slideList.innerHTML = '';
    const slides = pres.slides || [];
    for (let idx = 0; idx < slides.length; idx += 1) {
      const s = slides[idx];
      const item = h('div', {
        class: 'list-item slide-item',
      });
      item.dataset.slideId = s.id;
      if (s.id === selectedSlideId)
        item.classList.add('is-active');

      const num = h('div', {
        class: 'slide-num',
        text: String(idx + 1),
      });

      const thumbMini = h('div', {
        class: 'thumb thumb-mini',
      });
      try {
        thumbMini.append(
          renderSlideElement(s, { mode: 'thumb' })
        );
      } catch {
        // ignore render errors in list
      }

      const fullTitle = slideLabel(s, SLIDE_TYPES);
      const primary = slidePrimaryLabel(s, SLIDE_TYPES);
      const meta = h('div', { class: 'slide-meta' }, [
        h('div', {
          class: 'slide-title-line',
          text: primary,
          title: oneLine(fullTitle),
        }),
        h('div', { class: 'slide-subline' }, [
          h('div', {
            class: 'slide-type-pill',
            text: SLIDE_TYPES[s.type]?.label || s.type,
          }),
          h('div', { class: 'slide-reorder-pill' }, [
            h('div', {
              class: 'drag-handle',
              'aria-hidden': 'true',
            }),
            h('div', { text: 'Sleep' }),
          ]),
        ]),
      ]);

      item.append(num, thumbMini, meta);
      item.addEventListener('click', () => {
        selectedSlideId = s.id;
        rerenderSlideList();
        rerenderEditor();
        rerenderPreview();
      });

      item.setAttribute('draggable', 'true');
      item.addEventListener('dragstart', (e) => {
        e.dataTransfer.setData('text/plain', s.id);
        e.dataTransfer.effectAllowed = 'move';
        draggingSlideId = s.id;
        clearDropIndicators();

        // Use a custom drag image so the browser doesn't snapshot our big scaled thumbnails.
        const ghost = makeDragGhost({
          num: idx + 1,
          title: slidePrimaryLabel(s, SLIDE_TYPES),
          typeLabel: SLIDE_TYPES[s.type]?.label || s.type,
        });
        try {
          e.dataTransfer.setDragImage(ghost, 18, 18);
        } catch {
          // ignore
        }
        // Remove ghost after drag has started.
        setTimeout(() => ghost.remove(), 0);
      });
      item.addEventListener('dragover', (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        if (!draggingSlideId) return;
        if (draggingSlideId === s.id) {
          clearDropIndicators();
          return;
        }
        const r = item.getBoundingClientRect();
        const mid = r.top + r.height / 2;
        const pos = e.clientY < mid ? 'before' : 'after';
        setDropIndicator(item, pos);
      });
      item.addEventListener('dragleave', (e) => {
        // Only clear if we truly left the item (not just moved over a child)
        if (e.currentTarget?.contains?.(e.relatedTarget))
          return;
        if (dropTargetId === item.dataset.slideId)
          clearDropIndicators();
      });
      item.addEventListener('drop', (e) => {
        e.preventDefault();
        const fromId =
          e.dataTransfer.getData('text/plain') ||
          draggingSlideId;
        const toId = s.id;
        const pos = dropTargetPos || 'before';
        clearDropIndicators();
        draggingSlideId = null;
        if (!fromId || fromId === toId) return;

        const fromIdx = pres.slides.findIndex(
          (x) => x.id === fromId
        );
        const toIdxRaw = pres.slides.findIndex(
          (x) => x.id === toId
        );
        if (fromIdx < 0 || toIdxRaw < 0) return;

        let insertIdx =
          pos === 'after' ? toIdxRaw + 1 : toIdxRaw;
        const [moved] = pres.slides.splice(fromIdx, 1);
        // Account for index shift after removal.
        if (fromIdx < insertIdx) insertIdx -= 1;
        pres.slides.splice(insertIdx, 0, moved);
        markDirty();
        rerenderSlideList();
      });
      item.addEventListener('dragend', () => {
        draggingSlideId = null;
        clearDropIndicators();
      });

      slideList.append(item);
    }
  };

  const updateSelectedSlideListItem = () => {
    const slide = pres.slides.find(
      (s) => s.id === selectedSlideId
    );
    if (!slide) return;
    const item = slideList.querySelector(
      `.list-item[data-slide-id="${selectedSlideId}"]`
    );
    if (!item) return;
    const titleEl = item.querySelector('.slide-title-line');
    if (titleEl) {
      const fullTitle = slideLabel(slide, SLIDE_TYPES);
      titleEl.textContent = slidePrimaryLabel(
        slide,
        SLIDE_TYPES
      );
      titleEl.title = oneLine(fullTitle);
    }
  };

  const selectSlideByIndex = (
    idx,
    { scroll = true } = {}
  ) => {
    const slides = pres.slides || [];
    if (!slides.length) return;
    const nextIdx = Math.max(
      0,
      Math.min(slides.length - 1, idx)
    );
    const next = slides[nextIdx];
    if (!next) return;
    selectedSlideId = next.id;
    rerenderSlideList();
    rerenderEditor();
    rerenderPreview();
    if (scroll) {
      const active = slideList.querySelector(
        '.list-item.is-active'
      );
      active?.scrollIntoView?.({ block: 'nearest' });
    }
  };

  const shouldIgnoreKeyEvent = (e) => {
    const el = e?.target;
    if (!el || typeof el !== 'object') return false;
    const tag = String(el.tagName || '').toUpperCase();
    if (
      tag === 'INPUT' ||
      tag === 'TEXTAREA' ||
      tag === 'SELECT' ||
      tag === 'BUTTON'
    )
      return true;
    if (el.isContentEditable) return true;
    return false;
  };

  keyHandler = (e) => {
    if (shouldIgnoreKeyEvent(e)) return;
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')
      return;
    e.preventDefault();
    const slides = pres.slides || [];
    const curIdx = slides.findIndex(
      (s) => s.id === selectedSlideId
    );
    if (curIdx < 0) return;
    if (e.key === 'ArrowUp') selectSlideByIndex(curIdx - 1);
    if (e.key === 'ArrowDown')
      selectSlideByIndex(curIdx + 1);
  };
  window.addEventListener('keydown', keyHandler);

  const fieldText = (label, value, onChange) => {
    const input = h('input', {
      class: 'form-input',
      value,
    });
    input.addEventListener('input', () =>
      onChange(input.value)
    );
    return h('div', { class: 'stack' }, [
      h('div', { class: 'field-label', text: label }),
      input,
    ]);
  };

  const fieldTextarea = (
    label,
    value,
    helpText,
    onChange
  ) => {
    const ta = h('textarea', {
      class: 'form-input',
      style: 'min-height:220px; resize:vertical',
    });
    ta.value = value;
    ta.addEventListener('input', () => onChange(ta.value));
    return h('div', { class: 'stack' }, [
      h('div', { class: 'field-label', text: label }),
      ta,
      h('div', { class: 'help', text: helpText }),
    ]);
  };

  const fieldSelect = (label, value, options, onChange) => {
    const sel = h('select', { class: 'form-input' });
    for (const o of options)
      sel.append(h('option', { value: o, text: o }));
    sel.value = value;
    sel.addEventListener('change', () =>
      onChange(sel.value)
    );
    return h('div', { class: 'stack' }, [
      h('div', { class: 'field-label', text: label }),
      sel,
    ]);
  };

  const ensureIconDatalist = (() => {
    let el = null;
    return () => {
      // Keep exactly one datalist in the document.
      if (el && document.body.contains(el)) return el;
      el = h('datalist', { id: 'phosphor-icon-options' });
      for (const name of PHOSPHOR_ICON_NAMES || []) {
        el.append(h('option', { value: name }));
      }
      document.body.append(el);
      return el;
    };
  })();

  const fieldIconPicker = (
    label,
    value,
    onChange,
    {
      helpText = 'Typ om te zoeken (bijv. “lightbulb”)',
    } = {}
  ) => {
    ensureIconDatalist();
    const v = String(value || '').trim();

    const previewImg = h('img', {
      alt: '',
      style:
        'width:42px; height:42px; display:block; border-radius:10px; background: rgba(219,255,0,0.9); padding:8px; box-sizing:border-box;',
    });
    const previewFallback = h('div', {
      style:
        'width:42px; height:42px; border-radius:10px; background: rgba(255,255,255,0.08); border: 1px dashed rgba(255,255,255,0.18);',
    });

    const setPreview = (name) => {
      const url = phosphorIconUrl(
        String(name || '').trim()
      );
      if (url) {
        previewImg.src = url;
        previewImg.style.display = 'block';
        previewFallback.style.display = 'none';
      } else {
        previewImg.removeAttribute('src');
        previewImg.style.display = 'none';
        previewFallback.style.display = 'block';
      }
    };
    setPreview(v);

    const input = h('input', {
      class: 'form-input',
      value: v,
      placeholder: 'Zoek pictogram…',
      list: 'phosphor-icon-options',
    });
    input.addEventListener('input', () => {
      const next = String(input.value || '');
      setPreview(next);
      onChange(next);
    });

    return h('div', { class: 'stack' }, [
      h('div', { class: 'field-label', text: label }),
      h(
        'div',
        {
          class: 'row',
          style: 'gap:10px; align-items:center',
        },
        [previewImg, previewFallback, input]
      ),
      h('div', { class: 'help', text: helpText }),
    ]);
  };

  const iconEl = (cls) =>
    h('span', {
      class: `sb-icon ${cls}`,
      'aria-hidden': 'true',
    });

  const swatchEl = (cssVar) =>
    h('span', {
      class: 'sb-swatch',
      style: `--sb-swatch:${cssVar}`,
      'aria-hidden': 'true',
    });

  const swatchTransparentEl = () =>
    h('span', {
      class: 'sb-swatch sb-swatch-transparent',
      'aria-hidden': 'true',
    });

  const enumButtonContent = (field, option) => {
    const key = String(field?.key || '');
    if (key === 'background') {
      if (option === 'lime')
        return swatchEl('var(--slide-bg-lime)');
      if (option === 'mist')
        return swatchEl('var(--slide-bg-mist)');
      if (option === 'transparent')
        return swatchTransparentEl();
      // fallback: short text pill
      return h('span', { text: option });
    }
    if (key === 'imageSide') {
      if (option === 'left')
        return iconEl('sb-icon-side-left');
      if (option === 'right')
        return iconEl('sb-icon-side-right');
      return h('span', { text: option });
    }
    if (key === 'imageFit') {
      if (option === 'cover')
        return iconEl('sb-icon-fit-cover');
      if (option === 'contain')
        return iconEl('sb-icon-fit-contain');
      return h('span', { text: option });
    }
    if (key === 'layout') {
      if (option === 'two-column')
        return iconEl('sb-icon-cols-2');
      if (option === 'one-column')
        return iconEl('sb-icon-cols-1');
      return h('span', { text: option });
    }
    if (key === 'autoplay') {
      if (option === 'on')
        return iconEl('sb-icon-toggle-on');
      if (option === 'off')
        return iconEl('sb-icon-toggle-off');
      return h('span', { text: option });
    }
    if (key === 'lang') {
      // Small text chips are fine here.
      return h('span', {
        class: 'sb-chip-text',
        text: option.toUpperCase(),
      });
    }
    // Default: short words become chips, longer sets fall back to select.
    return h('span', { text: option });
  };

  const fieldSegmented = (
    field,
    value,
    options,
    onChange
  ) => {
    const group = h('div', {
      class: 'sb-segmented',
      role: 'radiogroup',
      'aria-label': field?.label || field?.key || 'Options',
    });

    const setActive = (opt) => {
      for (const child of group.children) {
        const is =
          child?.dataset?.value != null &&
          child.dataset.value === String(opt);
        child.classList.toggle('is-active', !!is);
        child.setAttribute(
          'aria-pressed',
          is ? 'true' : 'false'
        );
      }
    };

    for (const opt of options) {
      const btn = h('button', {
        type: 'button',
        class: 'sb-segmented-btn',
        title: String(opt),
        'aria-label': String(opt),
        'aria-pressed': value === opt ? 'true' : 'false',
        onclick: () => {
          setActive(opt);
          onChange(opt);
        },
      });
      btn.dataset.value = String(opt);
      if (value === opt) btn.classList.add('is-active');
      btn.append(enumButtonContent(field, opt));
      group.append(btn);
    }
    return h('div', { class: 'stack' }, [
      h('div', {
        class: 'field-label',
        text: field?.label || '',
      }),
      group,
    ]);
  };

  const fieldEnum = (field, value, onChange) => {
    const options = Array.isArray(field?.options)
      ? field.options
      : [];
    const v = value ?? '';
    // If it's a short option set, render as segmented controls.
    // Otherwise, keep the select (still useful for longer lists).
    if (options.length > 0 && options.length <= 6) {
      return fieldSegmented(field, v, options, onChange);
    }
    return fieldSelect(
      field?.label || '',
      v,
      options,
      onChange
    );
  };

  const fieldGrid = (children, cols) => {
    const nodes = (
      Array.isArray(children) ? children : []
    ).filter(Boolean);
    if (!nodes.length) return null;
    const c = Number(cols || nodes.length) || nodes.length;
    return h(
      'div',
      { class: `field-grid cols-${c}` },
      nodes
    );
  };

  const readFileAsDataUrl = (file) =>
    new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = () => reject(r.error);
      r.readAsDataURL(file);
    });

  const openImageLibraryPicker = ({
    title = 'Beeldbank',
    allowCaptionCredit = false,
    onPick,
  } = {}) => {
    const backdrop = h('div', { class: 'modal-backdrop' });
    const modal = h('div', {
      class: 'modal',
      style:
        'width: min(980px, 100%); max-height: calc(100vh - 32px); overflow:auto;',
    });

    const unlockScroll = lockDocumentScroll();
    let closed = false;

    const close = () => {
      if (closed) return;
      closed = true;
      unlockScroll();
      openOverlayClosers.delete(close);
      backdrop.remove();
    };
    openOverlayClosers.add(close);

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
      style:
        'flex-wrap:wrap; gap:12px; align-items:flex-start',
    });

    let items = [];
    let busy = false;

    const setBusy = (v) => {
      busy = v;
      qInput.disabled = busy;
    };

    const matches = (item, query) => {
      const q = String(query || '')
        .trim()
        .toLowerCase();
      if (!q) return true;
      const hay = [
        item?.title,
        item?.photographer,
        item?.altNl,
        item?.altEn,
        item?.url,
      ]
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
            text: q.trim()
              ? 'Geen resultaten.'
              : 'Nog geen items in de beeldbank.',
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
                applyCaptionCredit:
                  allowCaptionCredit && creditCb.checked,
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
              style:
                'font-weight:650; font-size:14px; line-height:1.2',
              text: it.title || '(Zonder titel)',
              title: it.title || '',
            }),
            h('div', {
              class: 'help',
              text: it.photographer
                ? `Fotograaf: ${it.photographer}`
                : 'Fotograaf: —',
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
        items = Array.isArray(resp?.items)
          ? resp.items
          : [];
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
        h('div', {
          class: 'field-label',
          text: 'Nieuw toevoegen',
        }),
        h('div', {
          class: 'help',
          text: 'Upload een foto en vul titel/alt/credit in. Daarna verschijnt hij in de beeldbank voor iedereen.',
        })
      );

      let newUrl = '';
      const preview = h('div', { class: 'help' });
      const inputUrl = h('input', {
        class: 'form-input',
        placeholder:
          'Of plak een bestaande URL (bijv. /uploads/...)',
      });
      const inputFile = h('input', {
        type: 'file',
        class: 'form-input',
        accept: 'image/*,.svg',
      });
      const inTitle = h('input', {
        class: 'form-input',
        placeholder: 'Titel (optioneel)',
      });
      const inPhotographer = h('input', {
        class: 'form-input',
        placeholder: 'Fotograaf (optioneel)',
      });
      const inAltNl = h('input', {
        class: 'form-input',
        placeholder: 'Alt-tekst (NL)',
      });
      const inAltEn = h('input', {
        class: 'form-input',
        placeholder: 'Alt-tekst (EN)',
      });
      const btnCreate = h('button', {
        class: 'btn btn-primary',
        text: 'Toevoegen aan beeldbank',
        onclick: async () => {
          if (!newUrl) {
            status.textContent =
              'Upload eerst een afbeelding.';
            return;
          }
          setBusy(true);
          status.textContent = 'Opslaan…';
          try {
            const created = await api(
              '/api/image-library',
              {
                method: 'POST',
                body: JSON.stringify({
                  url: newUrl,
                  title: inTitle.value || '',
                  photographer: inPhotographer.value || '',
                  altNl: inAltNl.value || '',
                  altEn: inAltEn.value || '',
                }),
              }
            );
            items = [created, ...items];
            status.textContent = 'Toegevoegd.';
            renderGrid();
            // Immediately pick it for the current slide.
            onPick?.(created, {
              applyCaptionCredit:
                allowCaptionCredit && creditCb.checked,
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
          newUrl = saved?.url || '';
          preview.innerHTML = '';
          if (newUrl) {
            preview.append(
              h('img', {
                src: newUrl,
                alt: '',
                style:
                  'display:block; max-width:100%; max-height:160px; width:auto; height:auto; object-fit:contain; border-radius:12px; border:1px solid rgba(255,255,255,0.12)',
              })
            );
          }
          status.textContent = 'Geüpload. Vul metadata in.';
        } catch (e) {
          status.textContent = String(e?.message || e);
        } finally {
          setBusy(false);
        }
      });

      addWrap.append(
        inputUrl,
        inputFile,
        preview,
        inTitle,
        inPhotographer,
        inAltNl,
        inAltEn,
        btnCreate
      );

      inputUrl.addEventListener('input', () => {
        newUrl = String(inputUrl.value || '').trim();
        preview.innerHTML = '';
        if (newUrl) {
          preview.append(
            h('img', {
              src: newUrl,
              alt: '',
              style:
                'display:block; max-width:100%; max-height:160px; width:auto; height:auto; object-fit:contain; border-radius:12px; border:1px solid rgba(255,255,255,0.12)',
            })
          );
        }
      });
    } else {
      addWrap.append(
        h('div', {
          class: 'help',
          text: 'Alleen admins kunnen nieuwe items aan de beeldbank toevoegen.',
        })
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
  };

  const fieldImage = (slide, field, onUploadedUrl) => {
    const wrap = h('div', { class: 'stack' });
    wrap.append(
      h('div', {
        class: 'field-label',
        text: field?.label || 'Afbeelding',
      })
    );
    const preview = h('div', { class: 'help' });
    const current = slide.content?.[field.key];
    const img = current
      ? h('img', {
          src: current,
          style:
            'max-width:100%; border-radius:10px; border:1px solid rgba(255,255,255,0.12)',
        })
      : null;
    if (img) preview.append(img);
    wrap.append(preview);

    const row = h('div', {
      class: 'row',
      style: 'flex-wrap:wrap',
    });
    if (current) {
      row.append(
        h('button', {
          class: 'btn btn-danger',
          text: 'Verwijderen',
          onclick: () => onUploadedUrl(''),
        })
      );
    }
    // Make "Image library" vs "Upload custom" explicit alternatives.
    const uploadInput = h('input', {
      type: 'file',
      accept: 'image/*,.svg',
      style: 'display:none',
    });
    uploadInput.addEventListener('change', async () => {
      const file = uploadInput.files?.[0];
      if (!file) return;
      const dataUrl = await readFileAsDataUrl(file);
      const saved = await api('/api/uploads', {
        method: 'POST',
        body: JSON.stringify({
          dataUrl,
          originalName: file.name,
        }),
      });
      uploadInput.value = '';
      onUploadedUrl(saved.url);
    });

    row.append(
      h('button', {
        class: 'btn btn-secondary',
        text: 'Kies uit beeldbank…',
        onclick: () => {
          openImageLibraryPicker({
            title: 'Beeldbank: kies een afbeelding',
            allowCaptionCredit:
              'caption' in (slide?.content || {}),
            onPick: (it, { applyCaptionCredit } = {}) => {
              onUploadedUrl(it?.url || '');

              // Store metadata on the slide (not editable per-slide, but persisted for a11y/crediting).
              if (
                slide?.content &&
                typeof slide.content === 'object'
              ) {
                slide.content.altNl = it?.altNl || '';
                slide.content.altEn = it?.altEn || '';
                slide.content.photographer =
                  it?.photographer || '';
                slide.content.imageTitle = it?.title || '';

                // Optional: auto-fill caption credit if the slide has a caption field.
                if (
                  applyCaptionCredit &&
                  typeof slide.content.caption ===
                    'string' &&
                  !slide.content.caption.trim() &&
                  typeof it?.photographer === 'string' &&
                  it.photographer.trim()
                ) {
                  slide.content.caption = `Foto: ${it.photographer.trim()}`;
                }
              }

              markDirty();
              rerenderEditor();
              scheduleUiRefresh();
            },
          });
        },
      }),
      h('button', {
        class: 'btn btn-secondary',
        text: 'Upload eigen afbeelding…',
        onclick: () => uploadInput.click(),
      }),
      uploadInput
    );
    wrap.append(row);

    const presetUrls =
      field?.presetSource === 'backgrounds'
        ? BACKGROUNDS
        : [];
    if (presetUrls.length) {
      const presetsWrap = h('div', { class: 'stack' });
      presetsWrap.append(
        h('div', {
          class: 'help',
          text: 'Vooraf ingestelde afbeeldingen',
        })
      );
      const grid = h('div', {
        class: 'row',
        style:
          'flex-wrap:wrap; align-items:flex-start; gap:10px',
      });
      for (const url of presetUrls) {
        grid.append(
          h(
            'button',
            {
              class: 'btn btn-secondary',
              style:
                'padding:0; border-radius:10px; overflow:hidden; width:140px; height:78px; border:1px solid rgba(255,255,255,0.16)',
              onclick: () => onUploadedUrl(url),
            },
            [
              h('img', {
                src: url,
                style:
                  'display:block; width:100%; height:100%; object-fit:cover;',
              }),
            ]
          )
        );
      }
      presetsWrap.append(grid);
      wrap.append(presetsWrap);
    }

    wrap.append(
      h('div', {
        class: 'help',
        text: 'Kies uit de beeldbank (aanbevolen) of upload een eigen afbeelding (custom).',
      })
    );
    wrap.append(
      h('div', {
        class: 'help',
        text: 'Afbeeldingen worden lokaal opgeslagen in /server/uploads en via URL gebruikt.',
      })
    );
    return wrap;
  };

  // Title slide wants a different order:
  // Background → choose image picker → preset images → large preview at bottom
  const fieldTitleBgImage = (
    slide,
    field,
    onUploadedUrl
  ) => {
    const wrap = h('div', { class: 'stack' });
    wrap.append(
      h('div', {
        class: 'field-label',
        text: field?.label || 'Background image',
      })
    );

    const current = slide.content?.[field.key];

    const controls = h('div', {
      class: 'row',
      style: 'flex-wrap:wrap; align-items:center',
    });
    if (current) {
      controls.append(
        h('button', {
          class: 'btn btn-danger',
          text: 'Verwijderen',
          onclick: () => onUploadedUrl(''),
        })
      );
    }
    const uploadInput = h('input', {
      type: 'file',
      accept: 'image/*,.svg',
      style: 'display:none',
    });
    uploadInput.addEventListener('change', async () => {
      const file = uploadInput.files?.[0];
      if (!file) return;
      const dataUrl = await readFileAsDataUrl(file);
      const saved = await api('/api/uploads', {
        method: 'POST',
        body: JSON.stringify({
          dataUrl,
          originalName: file.name,
        }),
      });
      uploadInput.value = '';
      onUploadedUrl(saved.url);
    });

    controls.append(
      h('button', {
        class: 'btn btn-secondary',
        text: 'Kies uit beeldbank…',
        onclick: () => {
          openImageLibraryPicker({
            title: 'Beeldbank: kies achtergrondafbeelding',
            allowCaptionCredit: false,
            onPick: (it) => onUploadedUrl(it?.url || ''),
          });
        },
      }),
      h('button', {
        class: 'btn btn-secondary',
        text: 'Upload eigen afbeelding…',
        onclick: () => uploadInput.click(),
      })
    );
    wrap.append(controls, uploadInput);
    wrap.append(
      h('div', {
        class: 'help',
        text: 'Kies een bestaande afbeelding uit de beeldbank, of upload een eigen afbeelding voor alleen deze slide.',
      })
    );

    // Preset images
    const presetUrls = TITLE_BG_PRESETS;
    if (presetUrls.length) {
      const presetsWrap = h('div', { class: 'stack' });
      presetsWrap.append(
        h('div', {
          class: 'field-label',
          text: 'Standaard achtergronden',
        })
      );
      const grid = h('div', {
        class: 'row',
        style:
          'flex-wrap:wrap; align-items:flex-start; gap:10px',
      });
      for (const url of presetUrls) {
        grid.append(
          h(
            'button',
            {
              class: 'btn btn-secondary',
              style:
                'padding:0; border-radius:10px; overflow:hidden; width:140px; height:78px; border:1px solid rgba(255,255,255,0.16)',
              onclick: () => onUploadedUrl(url),
            },
            [
              h('img', {
                src: url,
                style:
                  'display:block; width:100%; height:100%; object-fit:cover;',
              }),
            ]
          )
        );
      }
      presetsWrap.append(grid);
      wrap.append(presetsWrap);
    }

    // Large preview at bottom
    if (current) {
      const preview = h('div', { class: 'stack' });
      preview.append(
        h('div', {
          class: 'field-label',
          text: 'Voorbeeld',
        })
      );
      preview.append(
        h(
          'div',
          {
            style:
              'border-radius:12px; overflow:hidden; border:1px solid rgba(255,255,255,0.14); background: rgba(0,0,0,0.18); aspect-ratio: 16 / 9;',
          },
          [
            h('img', {
              src: current,
              style:
                'display:block; width:100%; height:100%; object-fit:cover;',
            }),
          ]
        )
      );
      wrap.append(preview);
    }

    return wrap;
  };

  const removeCardAtIndex = (slide, idx1) => {
    const clampCount = () =>
      Math.max(
        1,
        Math.min(
          4,
          Number(slide?.content?.cardCount || 4) || 4
        )
      );
    const count = clampCount();
    const idx = Math.max(
      1,
      Math.min(count, Number(idx1) || 1)
    );
    if (count <= 1) return false;

    // Shift cards up from idx..count-1
    for (let i = idx; i < count; i += 1) {
      const nextLabel =
        slide.content?.[`card${i + 1}Label`] || '';
      const nextBody =
        slide.content?.[`card${i + 1}Body`] || '';
      slide.content[`card${i}Label`] = nextLabel;
      slide.content[`card${i}Body`] = nextBody;
    }
    // Clear last
    slide.content[`card${count}Label`] = '';
    slide.content[`card${count}Body`] = '';
    slide.content.cardCount = String(count - 1);
    return true;
  };

  const removeIconGridCardAtIndex = (slide, idx1) => {
    const clampCount = () =>
      Math.max(
        1,
        Math.min(
          6,
          Number(slide?.content?.cardCount || 6) || 6
        )
      );
    const count = clampCount();
    const idx = Math.max(
      1,
      Math.min(count, Number(idx1) || 1)
    );
    if (count <= 1) return false;

    for (let i = idx; i < count; i += 1) {
      slide.content[`card${i}Icon`] =
        slide.content?.[`card${i + 1}Icon`] || '';
      slide.content[`card${i}Title`] =
        slide.content?.[`card${i + 1}Title`] || '';
      slide.content[`card${i}Body`] =
        slide.content?.[`card${i + 1}Body`] || '';
    }
    slide.content[`card${count}Icon`] = '';
    slide.content[`card${count}Title`] = '';
    slide.content[`card${count}Body`] = '';
    slide.content.cardCount = String(count - 1);
    return true;
  };

  const fieldImages = (
    slide,
    field,
    presetUrls,
    onChange
  ) => {
    const wrap = h('div', { class: 'stack' });
    wrap.append(
      h('div', {
        class: 'field-label',
        text: field?.label || 'Images',
      })
    );

    const maxItems = Number(field?.maxItems || 0) || null;
    const current = Array.isArray(
      slide.content?.[field.key]
    )
      ? slide.content[field.key]
      : [];
    const set = new Set(current);
    const presetSet = new Set(
      Array.isArray(presetUrls) ? presetUrls : []
    );

    // Preset checkboxes
    const presets = h('div', { class: 'stack' });
    presets.append(
      h('div', {
        class: 'help',
        text: "Vooraf ingestelde logo's (uit /assets/images/partnerlogos/)",
      })
    );
    if (!presetUrls?.length) {
      presets.append(
        h('div', {
          class: 'help',
          text: "Nog geen vooraf ingestelde logo's gevonden. Voeg bestanden toe aan /assets/images/partnerlogos en vernieuw.",
        })
      );
    } else {
      for (const url of presetUrls) {
        const row = h('label', {
          class: 'row',
          style: 'gap:10px; align-items:center',
        });
        const cb = h('input', { type: 'checkbox' });
        cb.checked = set.has(url);
        cb.addEventListener('change', () => {
          const next = new Set(
            Array.isArray(slide.content?.[field.key])
              ? slide.content[field.key]
              : []
          );
          if (cb.checked) next.add(url);
          else next.delete(url);
          let arr = Array.from(next);
          if (maxItems) arr = arr.slice(0, maxItems);
          onChange(arr);
        });
        const thumb = h('img', {
          src: url,
          style:
            'width:72px; height:40px; object-fit:contain; background:#fff; border-radius:8px; border:1px solid rgba(255,255,255,0.12)',
        });
        const name = url.split('/').pop() || url;
        row.append(
          cb,
          thumb,
          h('div', { class: 'help', text: name })
        );
        presets.append(row);
      }
    }
    wrap.append(presets);

    // Current selection preview + remove
    const selected = h('div', { class: 'stack' });
    selected.append(
      h('div', {
        class: 'help',
        text: "Geselecteerde logo's",
      })
    );
    if (!current.length) {
      selected.append(
        h('div', {
          class: 'help',
          text: 'Geen geselecteerd',
        })
      );
    } else {
      for (const url of current) {
        const isPreset = presetSet.has(url);
        const row = h('div', {
          class: 'row',
          style: 'gap:10px; align-items:center',
        });
        row.append(
          h('img', {
            src: url,
            style:
              'width:96px; height:54px; object-fit:contain; background:#fff; border-radius:10px; border:1px solid rgba(255,255,255,0.12)',
          }),
          h('div', { class: 'help', text: url })
        );
        if (isPreset) {
          row.append(
            h('div', {
              class: 'help',
              text: 'Vooraf ingesteld (vink hierboven uit om te verwijderen)',
            })
          );
        } else {
          row.append(
            h('button', {
              class: 'btn btn-danger',
              text: 'Verwijderen',
              onclick: () =>
                onChange(current.filter((u) => u !== url)),
            })
          );
        }
        selected.append(row);
      }
    }
    wrap.append(selected);

    // Upload custom logos
    const up = h('div', { class: 'stack' });
    up.append(
      h('div', {
        class: 'help',
        text: "Aangepaste logo's uploaden (worden toegevoegd aan de selectie)",
      })
    );
    const input = h('input', {
      type: 'file',
      class: 'form-input',
      accept: 'image/*,.svg',
      multiple: true,
    });
    input.addEventListener('change', async () => {
      const files = Array.from(input.files || []);
      if (!files.length) return;
      const next = Array.isArray(slide.content?.[field.key])
        ? slide.content[field.key].slice()
        : [];
      for (const file of files) {
        const dataUrl = await readFileAsDataUrl(file);
        const saved = await api('/api/uploads', {
          method: 'POST',
          body: JSON.stringify({
            dataUrl,
            originalName: file.name,
          }),
        });
        next.push(saved.url);
      }
      const deduped = Array.from(
        new Set(
          next.filter(
            (u) => typeof u === 'string' && u.trim()
          )
        )
      );
      onChange(
        maxItems ? deduped.slice(0, maxItems) : deduped
      );
      input.value = '';
    });
    up.append(input);
    if (maxItems)
      up.append(
        h('div', {
          class: 'help',
          text: `Max ${maxItems} logos.`,
        })
      );
    wrap.append(up);

    return wrap;
  };

  const rerenderEditor = () => {
    editorMount.innerHTML = '';
    const slide = pres.slides.find(
      (s) => s.id === selectedSlideId
    );
    if (!slide) return;

    const header = h('div', { class: 'row spread' });
    header.append(
      h('div', {
        class: 'pill',
        text: SLIDE_TYPES[slide.type]?.label || slide.type,
      }),
      h('div', { class: 'row' }, [
        h('button', {
          class: 'btn btn-secondary',
          text: 'Dupliceren',
          onclick: () => {
            const clone = structuredClone(slide);
            clone.id = globalThis.crypto?.randomUUID
              ? globalThis.crypto.randomUUID()
              : String(Math.random()).slice(2);
            pres.slides.splice(
              pres.slides.findIndex(
                (s) => s.id === slide.id
              ) + 1,
              0,
              clone
            );
            selectedSlideId = clone.id;
            markDirty();
            rerenderSlideList();
            rerenderEditor();
            rerenderPreview();
          },
        }),
        h('button', {
          class: 'btn btn-danger',
          text: 'Verwijderen',
          onclick: () => {
            if (!confirm('Deze slide verwijderen?')) return;
            pres.slides = pres.slides.filter(
              (s) => s.id !== slide.id
            );
            selectedSlideId = pres.slides?.[0]?.id || null;
            markDirty();
            rerenderSlideList();
            rerenderEditor();
            rerenderPreview();
          },
        }),
      ])
    );
    editorMount.append(header);

    const def = SLIDE_TYPES[slide.type];
    const form = h('div', {
      class: 'stack editor-form',
      style: 'margin-top:12px',
    });

    const affectsLabelFor = (field) =>
      (slide.type === 'title-slide' &&
        field.key === 'title') ||
      (slide.type === 'chapter-title-slide' &&
        field.key === 'title') ||
      (slide.type === 'content-slide' &&
        field.key === 'title') ||
      (slide.type === 'image-text-slide' &&
        field.key === 'title') ||
      (slide.type === 'quote-slide' &&
        field.key === 'quote') ||
      (slide.type === 'image-slide' &&
        (field.key === 'caption' || field.key === 'title'));

    const renderField = (field) => {
      if (!field) return null;
      if (field.type === 'string') {
        const affectsLabel = affectsLabelFor(field);
        return fieldText(
          field.label,
          slide.content[field.key] || '',
          (v) => {
            slide.content[field.key] = v;
            markDirty();
            if (affectsLabel) updateSelectedSlideListItem();
            scheduleUiRefresh();
          }
        );
      }
      if (field.type === 'markdown') {
        const isTable = false;
        return fieldTextarea(
          field.label,
          slide.content[field.key] || '',
          isTable
            ? 'Use a markdown pipe table: header row, separator row (---), then body rows. Example: | Col | Val |'
            : 'Supports paragraphs, lists, bold/italic, links, and markdown tables.',
          (v) => {
            slide.content[field.key] = v;
            markDirty();
            scheduleUiRefresh();
          }
        );
      }
      if (field.type === 'enum') {
        const val =
          slide.content[field.key] ??
          def.defaults[field.key];
        return fieldEnum(field, val, (v) => {
          slide.content[field.key] = v;
          markDirty();
          scheduleUiRefresh();
        });
      }
      if (field.type === 'image') {
        return fieldImage(slide, field, (url) => {
          slide.content[field.key] = url;
          markDirty();
          // The slide preview updates via scheduleUiRefresh(), but the image
          // picker itself needs a rerender to reflect the newly selected preset.
          rerenderEditor();
          scheduleUiRefresh();
        });
      }
      if (field.type === 'images') {
        return fieldImages(
          slide,
          field,
          field.presetSource === 'partnerlogos'
            ? PARTNER_LOGOS
            : [],
          (arr) => {
            slide.content[field.key] = arr;
            markDirty();
            scheduleUiRefresh();
          }
        );
      }
      return null;
    };

    const fieldByKey = new Map(
      (def.fields || []).map((f) => [f.key, f])
    );
    const used = new Set();
    const add = (key) => {
      if (used.has(key)) return;
      const node = renderField(fieldByKey.get(key));
      if (node) form.append(node);
      used.add(key);
    };
    const addGroup = (keys, cols) => {
      const nodes = [];
      for (const k of keys) {
        if (used.has(k)) continue;
        const node = renderField(fieldByKey.get(k));
        if (node) nodes.push(node);
        used.add(k);
      }
      const grid = fieldGrid(nodes, cols);
      if (grid) form.append(grid);
    };

    // UX-friendly ordering + side-by-side controls for common slide types.
    if (slide.type === 'image-text-slide') {
      add('image');
      addGroup(['imageSide', 'imageFit', 'background'], 3);
      add('title');
      add('body');
    } else if (slide.type === 'content-slide') {
      add('title');
      addGroup(['layout', 'background'], 2);
      add('body');
    } else if (slide.type === 'video-slide') {
      add('title');
      add('source');
      addGroup(['background', 'autoplay'], 2);
      add('bunnyLibraryId');
    } else if (slide.type === 'image-slide') {
      addGroup(['layout'], 2);
      add('title');
      add('subtitle');
      add('image');
      add('caption');
    } else if (slide.type === 'card-stack-slide') {
      add('title');
      add('subtitle');

      // Custom add/remove UX instead of a dropdown for card count
      used.add('cardCount');
      // Prevent the default schema renderer from showing "extra" card fields
      // (e.g. after removing a card).
      for (let i = 1; i <= 4; i += 1) {
        used.add(`card${i}Label`);
        used.add(`card${i}Body`);
      }
      const cardControls = h('div', { class: 'stack' });
      cardControls.append(
        h('div', { class: 'field-label', text: 'Kaarten' })
      );
      const controlsRow = h('div', {
        class: 'row',
        style: 'flex-wrap:wrap; align-items:center',
      });

      const count = Math.max(
        1,
        Math.min(
          4,
          Number(slide.content?.cardCount || 4) || 4
        )
      );

      const setCount = (n) => {
        const next = Math.max(
          1,
          Math.min(4, Number(n) || 1)
        );
        slide.content.cardCount = String(next);
        markDirty();
        rerenderEditor();
        scheduleUiRefresh();
      };
      const addCard = () => {
        if (count >= 4) return;
        setCount(count + 1);
      };

      controlsRow.append(
        h('button', {
          class: 'btn btn-secondary',
          text: '+ Kaart toevoegen',
          disabled: count >= 4,
          onclick: () => addCard(),
        }),
        h('div', { class: 'pill', text: `${count} / 4` })
      );
      cardControls.append(controlsRow);
      form.append(cardControls);

      for (let i = 1; i <= count; i += 1) {
        // Group each card's label + body
        const cardWrap = h('div', { class: 'stack' });
        const cardHeader = h('div', {
          class: 'row spread',
          style: 'align-items:center',
        });
        cardHeader.append(
          h('div', {
            class: 'field-label',
            text: `Card ${i}`,
          })
        );
        if (count > 1) {
          cardHeader.append(
            h('button', {
              class: 'btn btn-danger',
              text: 'Verwijderen',
              title: `Kaart ${i} verwijderen`,
              onclick: () => {
                const ok = removeCardAtIndex(slide, i);
                if (!ok) return;
                markDirty();
                rerenderEditor();
                scheduleUiRefresh();
              },
            })
          );
        }
        cardWrap.append(cardHeader);

        const labelKey = `card${i}Label`;
        const bodyKey = `card${i}Body`;

        const labelInput = fieldText(
          'Label',
          slide.content?.[labelKey] || '',
          (v) => {
            slide.content[labelKey] = v;
            markDirty();
            scheduleUiRefresh();
          }
        );

        // Smaller textarea than the main slide body editor
        const ta = h('textarea', {
          class: 'form-input',
          style: 'min-height:140px; resize:vertical',
        });
        ta.value = slide.content?.[bodyKey] || '';
        ta.addEventListener('input', () => {
          slide.content[bodyKey] = ta.value;
          markDirty();
          scheduleUiRefresh();
        });
        const bodyInput = h('div', { class: 'stack' }, [
          h('div', {
            class: 'field-label',
            text: 'Inhoud (Markdown)',
          }),
          ta,
        ]);

        cardWrap.append(
          fieldGrid([labelInput, bodyInput], 2)
        );
        form.append(cardWrap);

        used.add(labelKey);
        used.add(bodyKey);
      }
    } else if (slide.type === 'icon-card-grid-slide') {
      add('title');
      add('subtitle');

      used.add('cardCount');
      // Prevent the default schema renderer from showing "extra" card fields
      // (e.g. after removing a card).
      for (let i = 1; i <= 6; i += 1) {
        used.add(`card${i}Icon`);
        used.add(`card${i}Title`);
        used.add(`card${i}Body`);
      }
      const cardControls = h('div', { class: 'stack' });
      cardControls.append(
        h('div', { class: 'field-label', text: 'Kaarten' })
      );
      const controlsRow = h('div', {
        class: 'row',
        style: 'flex-wrap:wrap; align-items:center',
      });

      const count = Math.max(
        1,
        Math.min(
          6,
          Number(slide.content?.cardCount || 6) || 6
        )
      );

      const setCount = (n) => {
        const next = Math.max(
          1,
          Math.min(6, Number(n) || 1)
        );
        slide.content.cardCount = String(next);
        markDirty();
        rerenderEditor();
        scheduleUiRefresh();
      };
      const addCard = () => {
        if (count >= 6) return;
        setCount(count + 1);
      };

      controlsRow.append(
        h('button', {
          class: 'btn btn-secondary',
          text: '+ Kaart toevoegen',
          disabled: count >= 6,
          onclick: () => addCard(),
        }),
        h('div', { class: 'pill', text: `${count} / 6` })
      );
      cardControls.append(controlsRow);
      form.append(cardControls);

      for (let i = 1; i <= count; i += 1) {
        const cardWrap = h('div', { class: 'stack' });
        const cardHeader = h('div', {
          class: 'row spread',
          style: 'align-items:center',
        });
        cardHeader.append(
          h('div', {
            class: 'field-label',
            text: `Kaart ${i}`,
          })
        );
        if (count > 1) {
          cardHeader.append(
            h('button', {
              class: 'btn btn-danger',
              text: 'Verwijderen',
              title: `Kaart ${i} verwijderen`,
              onclick: () => {
                const ok = removeIconGridCardAtIndex(
                  slide,
                  i
                );
                if (!ok) return;
                markDirty();
                rerenderEditor();
                scheduleUiRefresh();
              },
            })
          );
        }
        cardWrap.append(cardHeader);

        const iconKey = `card${i}Icon`;
        const titleKey = `card${i}Title`;
        const bodyKey = `card${i}Body`;

        const iconInput = fieldIconPicker(
          'Pictogram',
          slide.content?.[iconKey] || '',
          (v) => {
            slide.content[iconKey] = v;
            markDirty();
            scheduleUiRefresh();
          },
          {
            helpText:
              'Zoek op naam (Engels), bijv. “lightbulb”, “gear”, “users”.',
          }
        );

        const titleInput = fieldText(
          'Titel',
          slide.content?.[titleKey] || '',
          (v) => {
            slide.content[titleKey] = v;
            markDirty();
            scheduleUiRefresh();
          }
        );

        const ta = h('textarea', {
          class: 'form-input',
          style: 'min-height:110px; resize:vertical',
        });
        ta.value = slide.content?.[bodyKey] || '';
        ta.addEventListener('input', () => {
          slide.content[bodyKey] = ta.value;
          markDirty();
          scheduleUiRefresh();
        });
        const bodyInput = h('div', { class: 'stack' }, [
          h('div', { class: 'field-label', text: 'Tekst' }),
          ta,
        ]);

        cardWrap.append(
          fieldGrid([iconInput, titleInput], 2)
        );
        cardWrap.append(bodyInput);
        form.append(cardWrap);

        used.add(iconKey);
        used.add(titleKey);
        used.add(bodyKey);
      }
    } else if (slide.type === 'title-slide') {
      add('title');
      add('subtitle');
      add('background');

      // Custom ordered UI for title background image.
      const bgField = fieldByKey.get('bgImage');
      if (bgField) {
        used.add('bgImage');
        form.append(
          fieldTitleBgImage(slide, bgField, (url) => {
            slide.content[bgField.key] = url;
            markDirty();
            // Needs rerender to move preview into place and refresh buttons.
            rerenderEditor();
            scheduleUiRefresh();
          })
        );
      }
    } else {
      // Default: preserve the schema order.
      for (const f of def.fields || []) add(f.key);
    }

    // Render any fields we didn't explicitly place.
    for (const f of def.fields || []) {
      if (!used.has(f.key)) add(f.key);
    }

    // Speaker notes (per-slide)
    const notesWrap = h('div', { class: 'stack' });
    notesWrap.append(
      h('div', {
        class: 'field-label',
        text: 'Presentator-notities',
      })
    );
    const notesTa = h('textarea', {
      class: 'form-input',
      style: 'min-height:180px; resize:vertical',
      placeholder:
        "Tekst die je hier schrijft wordt weergegeven op je mobiel. Klik op 'Notes (QR)' (en zorg dat popups niet geblokkeerd worden) om een link te krijgen voor je mobiel",
    });
    notesTa.value = slide.notes || '';
    notesTa.addEventListener('input', () => {
      slide.notes = notesTa.value;
      markDirty();
    });
    notesWrap.append(
      h('div', {
        class: 'help',
        text: 'Wordt opgeslagen per slide.',
      }),
      notesTa
    );
    form.append(notesWrap);

    editorMount.append(form);
  };

  const rerenderPreview = () => {
    const slide = pres.slides.find(
      (s) => s.id === selectedSlideId
    );
    thumb.innerHTML = '';
    if (!slide) return;
    thumb.append(renderSlideElement(slide));
  };

  rerenderSlideList();
  rerenderEditor();
  rerenderPreview();
  updatePills();

  // Autosave is idle-debounced (scheduled by markDirty()).
  window.addEventListener(
    'beforeunload',
    (e) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    },
    { once: true }
  );
  window.addEventListener(
    'popstate',
    () => {
      if (autosaveTimer) clearTimeout(autosaveTimer);
      detachThumbScale();
    },
    { once: true }
  );

  // Allow app router to unmount this view cleanly.
  return () => {
    try {
      // Ensure any open overlays release scroll lock.
      for (const close of Array.from(openOverlayClosers)) {
        try {
          close();
        } catch {
          // ignore
        }
      }
      openOverlayClosers.clear();
      if (autosaveTimer) clearTimeout(autosaveTimer);
      if (uiRaf) cancelAnimationFrame(uiRaf);
      detachThumbScale();
      detachTopbarDropdown();
      if (keyHandler)
        window.removeEventListener('keydown', keyHandler);
    } catch {
      // ignore
    }
  };
}
