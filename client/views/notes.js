import { api } from '../lib/api.js';
import { h } from '../lib/dom.js';
import { attachThumbScale } from '../lib/thumb-scale.js';
import { renderSlideElement } from '../lib/slide-render.js';
import { markdownToSafeHtml } from '../../shared/markdown.js';
import { normalizeLang } from '../lib/i18n.js';
import { loadThemeById } from '../lib/theme.js';

function clamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
}

function normalizeNotes(s) {
  if (s == null) return '';
  if (typeof s === 'string') return s;
  return String(s);
}

function normalizePresentation(pres) {
  const slides = Array.isArray(pres?.slides) ? pres.slides : [];
  for (const s of slides) {
    if (!s || typeof s !== 'object') continue;
    if (typeof s.notes !== 'string') s.notes = '';
  }
  return pres;
}

function withBackoff(connectFn, { onStatus } = {}) {
  let stopped = false;
  let attempt = 0;
  let currentCleanup = null;

  const stop = () => {
    stopped = true;
    attempt = 0;
    if (typeof currentCleanup === 'function') {
      try {
        currentCleanup();
      } catch {}
    }
    currentCleanup = null;
  };

  const start = () => {
    const run = () => {
      if (stopped) return;
      const delay = Math.min(
        30_000,
        600 * 2 ** attempt
      );
      if (attempt > 0)
        setTimeout(() => {
          if (!stopped) runNow();
        }, delay);
      else runNow();
    };
    const runNow = () => {
      if (stopped) return;
      attempt += 1;
      onStatus?.({ kind: 'connecting', attempt });
      try {
        currentCleanup = connectFn({
          onOpen: () => {
            attempt = 0;
            onStatus?.({ kind: 'open' });
          },
          onError: () => {
            onStatus?.({ kind: 'error' });
            if (typeof currentCleanup === 'function') {
              try {
                currentCleanup();
              } catch {}
            }
            currentCleanup = null;
            if (!stopped) run();
          },
        });
      } catch {
        onStatus?.({ kind: 'error' });
        if (!stopped) run();
      }
    };
    run();
  };

  return { start, stop };
}

export async function renderNotes(
  root,
  sessionId,
  { nav, user } = {}
) {
  // Lock page to avoid sideways scroll on mobile.
  document.documentElement.classList.add('is-notes');

  const shell = h('div', { class: 'notes-shell' });
  const topbar = h('div', { class: 'notes-topbar' });
  const title = h('div', {
    class: 'notes-title',
    text: 'Speaker notes',
  });
  const refollowBtn = h('button', {
    class: 'btn btn-secondary',
    text: 'Re-follow',
    style: 'display:none',
  });
  topbar.append(
    h('div', { class: 'row', style: 'gap:10px' }, [
      title,
    ]),
    h('div', { class: 'row', style: 'gap:10px' }, [
      refollowBtn,
    ])
  );

  const presenterHint = h('div', {
    class: 'notes-hint',
    style: 'display:none',
  });

  const previewControls = h('div', {
    class: 'notes-preview-controls',
  });
  const previewPrevBtn = h('button', {
    class: 'btn btn-secondary',
    text: '◀︎ Preview',
    title: 'Vorige slide (alleen lokaal)',
  });
  const previewNextBtn = h('button', {
    class: 'btn btn-secondary',
    text: 'Preview ▶︎',
    title: 'Volgende slide (alleen lokaal)',
  });
  const previewMeta = h('div', {
    class: 'help',
    style: 'min-width:0',
    text: '',
  });
  previewControls.append(
    previewPrevBtn,
    previewNextBtn,
    previewMeta
  );

  const previewWrap = h('div', {
    class: 'notes-preview thumb',
  });
  const notesWrap = h('div', { class: 'notes-panel' });
  const notesTitle = h('div', {
    class: 'notes-panel-title',
    text: 'Notes',
  });
  const notesBody = h('div', {
    class: 'notes-body',
  });
  notesWrap.append(notesTitle, notesBody);

  const qaWrap = h('div', { class: 'notes-panel', style: 'margin-top: 12px;' });
  const qaTitle = h('div', { class: 'notes-panel-title', text: 'Q&A' });
  const qaBody = h('div', { class: 'stack', style: 'gap:10px;' });
  qaWrap.append(qaTitle, qaBody);

  shell.append(
    topbar,
    presenterHint,
    previewControls,
    previewWrap,
    notesWrap,
    qaWrap
  );
  root.append(shell);

  let detachThumb = () => {};
  detachThumb = attachThumbScale(previewWrap, {
    virtualWidth: 1600,
  });

  const sess = await api(
    `/api/present-sessions/${sessionId}/state`
  );
  let pres = normalizePresentation(
    await api(`/api/presentations/${sess.presentationId}`)
  );
  let theme = await loadThemeById(pres?.theme);

  title.textContent = pres.title || 'Speaker notes';

  // --- Q&A (optional) ---
  let qaEs = null;
  let questions = [];
  const expanded = new Set();
  const showOriginal = new Set();

  const uiLang =
    normalizeLang(pres?.i18n?.active) ||
    normalizeLang(pres?.i18n?.dominant) ||
    'nl';

  const labelTranslatedFrom = (fromLang) => {
    if (!fromLang) return '';
    if (uiLang === 'nl') return fromLang === 'en-GB' ? 'vertaald uit Engels' : '';
    return fromLang === 'nl' ? 'translated from Dutch' : '';
  };

  const renderQuestions = () => {
    qaBody.innerHTML = '';
    const q = Array.isArray(questions) ? questions : [];
    if (!q.length) {
      qaBody.append(h('div', { class: 'help', text: 'Geen vragen (nog).' }));
      return;
    }
    for (const item of q) {
      const qid = String(item?.id || '').trim();
      const originalText = String(item?.original?.text || item?.text || '').trim();
      const originalLang =
        item?.original?.lang === 'nl' || item?.original?.lang === 'en-GB'
          ? item.original.lang
          : null;
      const texts = item?.texts && typeof item.texts === 'object' ? item.texts : {};
      const translatedText =
        typeof texts?.[uiLang] === 'string' && String(texts[uiLang]).trim()
          ? String(texts[uiLang]).trim()
          : originalText;
      const isTranslated =
        !!originalLang && originalLang !== uiLang && translatedText !== originalText;
      const isPromoted = String(item?.status || '') === 'promoted';

      const showOrig = qid && showOriginal.has(qid);
      const displayText = showOrig ? originalText : translatedText;
      const authorName = String(item?.authorName || '').trim();
      const upvotes = Math.max(0, Number(item?.upvotes || 0) || 0);
      const row = h('div', {
        style:
          'padding:10px 12px; border-radius:12px; border:1px solid rgba(255,255,255,0.12); background: rgba(0,0,0,0.18);',
      });
      const isLong = displayText.length > 140 || displayText.includes('\n');
      const isExpanded = qid && expanded.has(qid);
      const header = h('div', {
        class: 'row spread',
        style: 'gap:10px; align-items:center;',
      });
      const metaLeft = h('div', {
        class: 'row',
        style:
          'gap:10px; align-items:center; min-width:0; flex: 1 1 auto;',
      });
      const who = h('div', {
        class: 'help',
        style:
          'min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;',
        text: authorName ? authorName : uiLang === 'nl' ? 'Anoniem' : 'Anonymous',
      });
      const votes = h('div', {
        class: 'help',
        style: 'white-space:nowrap;',
        text: `▲ ${upvotes}`,
      });
      metaLeft.append(who, votes);
      const actions = h('div', {
        class: 'row',
        style:
          'gap:10px; align-items:center; flex: 0 0 auto; flex-wrap:wrap; justify-content:flex-end;',
      });

      const body = h('div', {
        style: isExpanded
          ? 'margin-top:8px; line-height:1.35; white-space:pre-wrap;'
          : 'margin-top:8px; line-height:1.35; white-space:pre-wrap; overflow:hidden; display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:2;',
        text: displayText,
      });
      const footer = h('div', {
        class: 'row',
        style: 'gap:10px; align-items:center; margin-top:10px; flex-wrap:wrap;',
      });

      if (qid && isLong) {
        const expandBtn = h('button', {
          class: 'btn btn-secondary',
          text: isExpanded ? (uiLang === 'nl' ? 'Inklappen' : 'Collapse') : uiLang === 'nl' ? 'Uitklappen' : 'Expand',
          onclick: () => {
            if (!qid) return;
            if (expanded.has(qid)) expanded.delete(qid);
            else expanded.add(qid);
            renderQuestions();
          },
        });
        footer.append(expandBtn);
      }

      if (qid && isTranslated) {
        const meta = h('div', {
          class: 'help',
          style: 'opacity:0.85;',
          text: showOrig ? (uiLang === 'nl' ? 'origineel' : 'original') : labelTranslatedFrom(originalLang),
        });
        const toggle = h('button', {
          class: 'btn btn-secondary',
          text: showOrig ? (uiLang === 'nl' ? 'Toon vertaling' : 'View translation') : (uiLang === 'nl' ? 'Toon origineel' : 'View original'),
          onclick: () => {
            if (!qid) return;
            if (showOriginal.has(qid)) showOriginal.delete(qid);
            else showOriginal.add(qid);
            renderQuestions();
          },
        });
        footer.append(meta, toggle);
      }

      if (user?.isAdmin) {
        if (isPromoted) {
          footer.append(
            h('div', {
              class: 'help',
              style:
                'padding:6px 10px; border-radius:999px; background: rgba(219,255,0,0.16); border: 1px solid rgba(219,255,0,0.28);',
              text: uiLang === 'nl' ? 'Toegevoegd aan deck' : 'Added to deck',
            })
          );
        } else {
          const addNextBtn = h('button', {
            class: 'btn btn-secondary',
            text: uiLang === 'nl' ? 'Zet als volgende slide' : 'Add next slide',
            onclick: async () => {
              if (!qid) return;
              addNextBtn.disabled = true;
              try {
                await api(
                  `/api/moderate/${encodeURIComponent(
                    pres.id
                  )}/questions/${encodeURIComponent(qid)}/promote`,
                  {
                    method: 'POST',
                    body: JSON.stringify({
                      position: 'next',
                      afterSlideIndex: presenterSlideIndex,
                    }),
                  }
                );
                flashHint(uiLang === 'nl' ? 'Toegevoegd aan deck.' : 'Added to deck.');
                refreshQuestions().catch(() => {});
              } catch {
                addNextBtn.disabled = false;
                flashHint(uiLang === 'nl' ? 'Toevoegen mislukt.' : 'Failed to add.');
              }
            },
          });
          const addEndBtn = h('button', {
            class: 'btn btn-secondary',
            text: uiLang === 'nl' ? 'Zet achteraan' : 'Add to end',
            onclick: async () => {
              if (!qid) return;
              addEndBtn.disabled = true;
              try {
                await api(
                  `/api/moderate/${encodeURIComponent(
                    pres.id
                  )}/questions/${encodeURIComponent(qid)}/promote`,
                  {
                    method: 'POST',
                    body: JSON.stringify({ position: 'end' }),
                  }
                );
                flashHint(uiLang === 'nl' ? 'Toegevoegd aan deck.' : 'Added to deck.');
                refreshQuestions().catch(() => {});
              } catch {
                addEndBtn.disabled = false;
                flashHint(uiLang === 'nl' ? 'Toevoegen mislukt.' : 'Failed to add.');
              }
            },
          });
          actions.append(addNextBtn, addEndBtn);
        }
      }

      if (user?.isAdmin) {
        const removeBtn = h('button', {
          class: 'btn btn-secondary',
          text: 'Remove',
          onclick: async () => {
            if (!qid) return;
            removeBtn.disabled = true;
            try {
              await api(
                `/api/moderate/${encodeURIComponent(
                  pres.id
                )}/questions/${encodeURIComponent(qid)}/remove`,
                { method: 'POST', body: JSON.stringify({}) }
              );
            } catch {
              removeBtn.disabled = false;
            }
          },
        });
        if (!isPromoted) actions.append(removeBtn);
      }

      header.append(metaLeft, actions);
      row.append(header, body, footer);
      qaBody.append(row);
    }
  };

  const refreshQuestions = async () => {
    try {
      const resp = await api(
        `/api/follow/${encodeURIComponent(pres.id)}/questions`
      );
      questions =
        resp?.status === 'live' && Array.isArray(resp?.questions)
          ? resp.questions
          : [];
      renderQuestions();
    } catch {
      questions = [];
      renderQuestions();
    }
  };

  refreshQuestions().catch(() => {});

  const connectQa = () => {
    if (qaEs) return;
    qaEs = new EventSource(
      `/api/follow/${encodeURIComponent(pres.id)}/questions/events`
    );
    qaEs.addEventListener('questions', (ev) => {
      try {
        const data = JSON.parse(ev.data || '{}');
        questions = Array.isArray(data?.questions) ? data.questions : [];
        renderQuestions();
      } catch {
        // ignore
      }
    });
    qaEs.addEventListener('close', () => {
      try {
        qaEs?.close?.();
      } catch {}
      qaEs = null;
    });
  };

  connectQa();

  const refreshPresentation = async () => {
    pres = normalizePresentation(
      await api(`/api/presentations/${sess.presentationId}`)
    );
    theme = await loadThemeById(pres?.theme);
    title.textContent = pres.title || 'Speaker notes';
    render();
  };

  let follow = true;
  let presenterSlideIndex =
    Number(sess.slideIndex || 0) || 0;
  let viewSlideIndex = presenterSlideIndex;
  let controlEnabled = !!sess.controlEnabled;

  const flashHint = (msg) => {
    if (!msg) return;
    presenterHint.textContent = String(msg);
    presenterHint.style.display = '';
    setTimeout(() => {
      if (!follow)
        presenterHint.textContent = `Presenter is op slide ${presenterSlideIndex + 1}.`;
      else presenterHint.style.display = 'none';
    }, 2400);
  };

  const setFollow = (v) => {
    follow = !!v;
    presenterHint.style.display = follow ? 'none' : '';
    refollowBtn.style.display = follow ? 'none' : '';
  };

  const render = () => {
    const slides = Array.isArray(pres?.slides) ? pres.slides : [];
    const idx = clamp(
      viewSlideIndex,
      0,
      Math.max(0, slides.length - 1)
    );
    viewSlideIndex = idx;
    const slide = slides[idx];

    previewWrap.innerHTML = '';
    if (slide) previewWrap.append(renderSlideElement(slide, { theme }));

    const notes = normalizeNotes(slide?.notes || '');
    const html = notes.trim()
      ? markdownToSafeHtml(notes)
      : '<p class="help">Geen notes voor deze slide.</p>';
    notesBody.innerHTML = html;

    notesTitle.textContent = `Notes · Slide ${idx + 1} / ${slides.length}`;
    previewMeta.textContent = `Slide ${idx + 1} / ${slides.length}`;

    if (!follow) {
      presenterHint.textContent = `Presenter is op slide ${presenterSlideIndex + 1}.`;
      presenterHint.style.display = '';
    }
  };

  const localGo = (nextIdx, { detach } = {}) => {
    if (detach) setFollow(false);
    viewSlideIndex = nextIdx;
    render();
  };

  previewPrevBtn.onclick = () =>
    localGo(viewSlideIndex - 1, { detach: true });
  previewNextBtn.onclick = () =>
    localGo(viewSlideIndex + 1, { detach: true });

  refollowBtn.onclick = () => {
    viewSlideIndex = presenterSlideIndex;
    setFollow(true);
    render();
  };

  const controls = h('div', {
    class: 'notes-controls',
    style: controlEnabled ? '' : 'display:none',
  });
  const prevBtn = h('button', {
    class: 'btn btn-secondary',
    text: 'Prev',
  });
  const nextBtn = h('button', {
    class: 'btn btn-secondary',
    text: 'Next',
  });
  const gotoInput = h('input', {
    class: 'form-input',
    style: 'width:110px',
    placeholder: 'Slide #',
    inputmode: 'numeric',
  });
  const gotoBtn = h('button', {
    class: 'btn btn-secondary',
    text: 'Go',
  });

  const sendControl = async (body) => {
    await api(`/api/present-sessions/${sessionId}/control`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  };

  prevBtn.onclick = async () => {
    try {
      await sendControl({ action: 'prev' });
    } catch (e) {
      flashHint(e?.message || e);
    }
  };
  nextBtn.onclick = async () => {
    try {
      await sendControl({ action: 'next' });
    } catch (e) {
      flashHint(e?.message || e);
    }
  };
  gotoBtn.onclick = async () => {
    const n = Number(String(gotoInput.value || '').trim());
    if (!Number.isFinite(n) || n < 1) return;
    try {
      await sendControl({ action: 'goto', slideIndex: n - 1 });
    } catch (e) {
      flashHint(e?.message || e);
    }
  };
  controls.append(
    h('div', { class: 'help', text: 'Afstandsbediening' }),
    h('div', { class: 'row', style: 'gap:10px' }, [
      prevBtn,
      nextBtn,
      gotoInput,
      gotoBtn,
    ])
  );
  notesWrap.prepend(controls);

  // Swipe navigation (local browse only; does not control desktop)
  let touchStartX = 0;
  let touchStartY = 0;
  const onTouchStart = (e) => {
    const t = e.touches?.[0];
    if (!t) return;
    touchStartX = t.clientX;
    touchStartY = t.clientY;
  };
  const onTouchEnd = (e) => {
    const t = e.changedTouches?.[0];
    if (!t) return;
    const dx = t.clientX - touchStartX;
    const dy = t.clientY - touchStartY;
    if (Math.abs(dx) < 60) return;
    if (Math.abs(dy) > 80) return;
    if (dx < 0) localGo(viewSlideIndex + 1, { detach: true });
    else localGo(viewSlideIndex - 1, { detach: true });
  };
  shell.addEventListener('touchstart', onTouchStart, {
    passive: true,
  });
  shell.addEventListener('touchend', onTouchEnd, {
    passive: true,
  });

  // SSE: follow presenter state + reflect controlEnabled
  let es = null;
  const connector = withBackoff(
    ({ onOpen, onError }) => {
      es = new EventSource(
        `/api/present-sessions/${sessionId}/events`
      );
      es.addEventListener('open', () => onOpen?.());
      es.addEventListener('error', () => onError?.());
      es.addEventListener('state', (ev) => {
        try {
          const data = JSON.parse(ev.data || '{}');
          presenterSlideIndex =
            Number(data?.slideIndex || 0) || 0;
          if (follow) {
            viewSlideIndex = presenterSlideIndex;
            render();
          } else {
            presenterHint.textContent = `Presenter is op slide ${presenterSlideIndex + 1}.`;
            presenterHint.style.display = '';
          }
        } catch {
          // ignore
        }
      });
      es.addEventListener('controlEnabled', (ev) => {
        try {
          const data = JSON.parse(ev.data || '{}');
          controlEnabled = !!data?.controlEnabled;
          controls.style.display = controlEnabled ? '' : 'none';
        } catch {
          // ignore
        }
      });
      es.addEventListener('deckUpdated', () => {
        refreshPresentation().catch(() => {});
      });
      es.addEventListener('close', () => onError?.());
      return () => {
        try {
          es?.close?.();
        } catch {}
        es = null;
      };
    },
    {
      onStatus: ({ kind }) => {
        if (kind === 'connecting') {
          // no-op (we'll show the presenter hint only when detached)
        }
        if (kind === 'open') {
          // no-op
        }
        if (kind === 'error') {
          if (!follow) {
            presenterHint.textContent =
              'Verbinding verbroken (herstellen…)';
            presenterHint.style.display = '';
          }
        }
      },
    }
  );
  connector.start();

  setFollow(true);
  render();

  return () => {
    connector.stop();
    try {
      detachThumb();
    } catch {}
    document.documentElement.classList.remove('is-notes');
    shell.removeEventListener('touchstart', onTouchStart);
    shell.removeEventListener('touchend', onTouchEnd);
    if (qaEs) {
      try {
        qaEs.close();
      } catch {}
      qaEs = null;
    }
  };
}


