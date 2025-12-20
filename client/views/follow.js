import { api } from '../lib/api.js';
import { h } from '../lib/dom.js';
import { attachThumbScale } from '../lib/thumb-scale.js';
import {
  activateVideoEmbeds,
  cleanupSlideRuntimes,
  mountSlideInto,
} from '../lib/slide-render.js';
import { normalizeLang } from '../lib/i18n.js';
import {
  addMyQuestionId,
  getMyQuestionIds,
  getOrCreateQaUserId,
  getQaName,
  hasUpvoted,
  markUpvoted,
  removeMyQuestionId,
  setQaName,
} from '../lib/questions.js';
import {
  applyCardsVisibility,
  applyChartVisibility,
  applyFragmentsVisibility,
  getStepMode,
} from './presenter/step.js';
import { loadThemeById } from '../lib/theme.js';

const COPY = {
  nl: {
    title: 'Live meekijken',
    notStarted: 'De presentatie is nog niet gestart.',
    ended: 'De presentatie is niet actief (meer).',
    translating:
      'Bezig met vertalen… (dit scherm ververst automatisch)',
    connecting: 'Verbinden…',
    qaTitle: 'Q&A',
    qaName: 'Je naam (optioneel)',
    qaNameUnset: 'Naam instellen',
    qaNameSet: 'Naam:',
    qaPlaceholder: 'Stel je vraag…',
    qaAsk: 'Vraag',
    qaEmpty: 'Nog geen vragen. Stel de eerste vraag!',
    qaPromoted:
      'Wordt behandeld (toegevoegd aan de presentatie)',
    qaTranslatedFromEn: 'vertaald uit Engels',
    qaTranslatedFromNl: 'vertaald uit Nederlands',
    qaViewOriginal: 'Toon origineel',
    qaViewTranslation: 'Toon vertaling',
  },
  'en-GB': {
    title: 'Live follow-along',
    notStarted: 'The presentation hasn’t started yet.',
    ended: 'The presentation is not active (anymore).',
    translating: 'Translating… (this page will auto-refresh)',
    connecting: 'Connecting…',
    qaTitle: 'Q&A',
    qaName: 'Your name (optional)',
    qaNameUnset: 'Set name',
    qaNameSet: 'Name:',
    qaPlaceholder: 'Ask a question…',
    qaAsk: 'Ask',
    qaEmpty: 'No questions yet. Ask the first one!',
    qaPromoted: 'Will be addressed (added to the deck)',
    qaTranslatedFromEn: 'translated from English',
    qaTranslatedFromNl: 'translated from Dutch',
    qaViewOriginal: 'View original',
    qaViewTranslation: 'View translation',
  },
};

function slideByIdOrIndex(
  pres,
  { slideId, slideIndex } = {}
) {
  const slides = Array.isArray(pres?.slides)
    ? pres.slides
    : [];
  const sid = String(slideId || '').trim();
  if (sid) {
    const idx = slides.findIndex((s) => s?.id === sid);
    if (idx >= 0) return { slide: slides[idx], idx };
  }
  const i = Math.max(
    0,
    Math.min(
      slides.length - 1,
      Number(slideIndex || 0) || 0
    )
  );
  return { slide: slides[i] || null, idx: i };
}

export async function renderFollow(root, presentationId) {
  const startUrl = new URL(location.href);
  let lang =
    normalizeLang(startUrl.searchParams.get('lang')) ||
    'nl';
  let meta = { dominantLang: null, availableLangs: [] };
  let copy = COPY[lang] || COPY.nl;

  document.documentElement.classList.add('is-follow');

  const shell = h('div', { class: 'follow-shell' });
  const topbar = h('div', { class: 'follow-topbar' });
  const title = h('div', {
    class: 'follow-title',
    text: copy.title,
  });
  const langWrap = h('div', { class: 'follow-lang' });
  const status = h('div', {
    class: 'follow-status',
    text: copy.connecting,
  });
  topbar.append(title, langWrap, status);

  const stageWrap = h('div', {
    class: 'follow-stage thumb',
  });

  const qaWrap = h('div', { class: 'follow-qa' });
  const qaHeader = h('div', {
    class: 'row spread',
    style: 'gap:10px; align-items:center;',
  });
  const qaTitle = h('div', {
    class: 'follow-qa-title',
    text: copy.qaTitle,
  });
  const qaActionsTop = h('div', {
    class: 'row',
    style: 'gap:10px; align-items:center;',
  });
  const qaHint = h('div', { class: 'help', text: '' });
  const qaNameBtn = h('button', {
    class: 'btn btn-secondary',
    text: '',
    style:
      'padding:6px 10px; border-radius:999px; font-size:13px; max-width: 44vw; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;',
  });
  const syncQaNameBtn = () => {
    const n = getQaName();
    qaNameBtn.textContent = n
      ? `${copy.qaNameSet} ${n}`
      : copy.qaNameUnset;
  };
  qaNameBtn.onclick = () => {
    const current = getQaName();
    const next = prompt(copy.qaName, current);
    if (next == null) return;
    setQaName(next);
    syncQaNameBtn();
    renderQuestions();
  };
  syncQaNameBtn();
  qaActionsTop.append(qaNameBtn, qaHint);
  qaHeader.append(qaTitle, qaActionsTop);

  const qaInput = h('textarea', {
    class: 'form-input follow-qa-input',
    placeholder: copy.qaPlaceholder,
  });
  qaInput.addEventListener('keydown', (ev) => {
    // Submit on Enter (mobile-friendly). Keep Shift+Enter as a newline escape hatch.
    if (ev.key !== 'Enter') return;
    if (ev.shiftKey) return;
    // Avoid interfering with IME composition.
    if (ev.isComposing) return;
    ev.preventDefault();
    try {
      qaAskBtn.click();
    } catch {
      // ignore
    }
  });
  const qaAskBtn = h('button', {
    class: 'btn btn-primary',
    text: copy.qaAsk,
  });
  const qaForm = h('div', { class: 'follow-qa-form' }, [
    qaInput,
    qaAskBtn,
  ]);
  const qaList = h('div', { class: 'follow-qa-list' });
  // Put questions ABOVE the input (so your own question shows above the box after posting).
  qaWrap.append(qaHeader, qaList, qaForm);

  shell.append(topbar, stageWrap, qaWrap);
  root.append(shell);

  let detachThumb = () => {};
  detachThumb = attachThumbScale(stageWrap, {
    virtualWidth: 1600,
  });

  let pres = null;
  let theme = null;
  let es = null;
  let lastSlideId = '';
  let lastSlideIndex = 0;
  let capabilities = null;
  let lastStepIdx = 0;
  let lastStepParagraphs = false;
  let qaEs = null;
  let questions = [];
  let qaBusy = false;
  let qaRefreshTid = null;
  let stateRefreshTid = null;
  let translatingPollTid = null;
  let translatingPollBusy = false;

  const stopTranslatingPoll = () => {
    if (!translatingPollTid) return;
    try {
      clearInterval(translatingPollTid);
    } catch {}
    translatingPollTid = null;
    translatingPollBusy = false;
  };
  const ensureTranslatingPoll = () => {
    if (translatingPollTid) return;
    translatingPollTid = setInterval(async () => {
      if (translatingPollBusy) return;
      translatingPollBusy = true;
      try {
        const ok = await refreshPresentationIfLive();
        if (ok) renderSlide();
      } catch {
        // ignore
      } finally {
        translatingPollBusy = false;
      }
    }, 1500);
    translatingPollTid.unref?.();
  };

  const renderLangButtons = () => {
    langWrap.innerHTML = '';
    const avail = Array.isArray(meta?.availableLangs)
      ? meta.availableLangs
      : [];
    const langsToShow =
      avail.length >= 2 ? avail : ['nl', 'en-GB'];
    const makeBtn = (code, label) =>
      h('button', {
        class: `btn btn-secondary ${
          code === lang ? 'is-active' : ''
        }`,
        text: label,
        onclick: async () => {
          if (code === lang) return;
          lang = code;
          copy = COPY[lang] || COPY.nl;
          title.textContent = copy.title;
          qaTitle.textContent = copy.qaTitle;
          qaAskBtn.textContent = copy.qaAsk;
          qaInput.placeholder = copy.qaPlaceholder;
          syncQaNameBtn();
          try {
            const u = new URL(location.href);
            u.searchParams.set('lang', lang);
            history.replaceState(null, '', u.toString());
          } catch {
            // ignore
          }
          pres = null;
          try {
            const ok = await refreshPresentationIfLive();
            if (ok) renderSlide();
          } catch {
            // ignore
          }
          renderLangButtons();
        },
      });

    langWrap.append(
      makeBtn('nl', 'NL'),
      makeBtn('en-GB', 'EN')
    );
  };

  const renderSlide = () => {
    if (!pres) return;
    const { slide, idx } = slideByIdOrIndex(pres, {
      slideId: lastSlideId,
      slideIndex: lastSlideIndex,
    });
    if (slide) {
      const el = mountSlideInto(stageWrap, slide, { theme });

      // Apply presenter step state (if enabled) so follow-along matches "Tekst stap voor stap".
      try {
        if (!lastStepParagraphs) {
          applyFragmentsVisibility(
            el,
            Number.POSITIVE_INFINITY
          );
          applyCardsVisibility(
            el,
            Number.POSITIVE_INFINITY
          );
          applyChartVisibility(
            el,
            Number.POSITIVE_INFINITY
          );
        } else {
          const mode = getStepMode(el);
          if (!mode) {
            applyFragmentsVisibility(
              el,
              Number.POSITIVE_INFINITY
            );
            applyCardsVisibility(
              el,
              Number.POSITIVE_INFINITY
            );
            applyChartVisibility(
              el,
              Number.POSITIVE_INFINITY
            );
          } else if (mode === 'body') {
            applyCardsVisibility(
              el,
              Number.POSITIVE_INFINITY
            );
            applyChartVisibility(
              el,
              Number.POSITIVE_INFINITY
            );
            applyFragmentsVisibility(
              el,
              Math.max(0, Number(lastStepIdx || 0) || 0)
            );
          } else if (mode === 'cards') {
            applyFragmentsVisibility(
              el,
              Number.POSITIVE_INFINITY
            );
            applyChartVisibility(
              el,
              Number.POSITIVE_INFINITY
            );
            applyCardsVisibility(
              el,
              Math.max(0, Number(lastStepIdx || 0) || 0)
            );
          } else if (mode === 'chart') {
            applyFragmentsVisibility(
              el,
              Number.POSITIVE_INFINITY
            );
            applyCardsVisibility(
              el,
              Number.POSITIVE_INFINITY
            );
            applyChartVisibility(
              el,
              Math.max(0, Number(lastStepIdx || 0) || 0)
            );
          }
        }
      } catch {
        // ignore
      }
      // The follow-along view renders only the current slide, so it's safe to
      // enable autoplay when the slide becomes visible.
      activateVideoEmbeds(stageWrap);
    }
    status.textContent = `${idx + 1} / ${
      (pres.slides || []).length
    }`;
  };

  const applyCapabilities = (next) => {
    capabilities = next && typeof next === 'object' ? next : null;
    const canUseQa = capabilities ? !!capabilities.canUseQa : true;

    // Hide Q&A completely when a dominant interaction is active.
    qaWrap.style.display = canUseQa ? '' : 'none';

    // When disabled, stop background activity (SSE + polling) to avoid wasted connections.
    if (!canUseQa) {
      if (qaEs) {
        try {
          qaEs.close();
        } catch {}
        qaEs = null;
      }
      if (qaRefreshTid) {
        try {
          clearInterval(qaRefreshTid);
        } catch {}
        qaRefreshTid = null;
      }
      questions = [];
      renderQuestions();
      return;
    }

    // Enabled: ensure SSE + polling are running.
    if (!qaEs) connectQa();
    if (!qaRefreshTid) {
      qaRefreshTid = setInterval(() => {
        refreshQuestionsIfLive().catch(() => {});
      }, 8000);
      qaRefreshTid.unref?.();
    }
  };

  const showMessage = (msg) => {
    cleanupSlideRuntimes(stageWrap);
    stageWrap.innerHTML = '';
    // Render a "muted slide" placeholder so the follow stage keeps the familiar 16:9 look.
    stageWrap.append(
      h('div', { class: 'slide follow-message-slide' }, [
        h('div', { class: 'slide-inner' }, [
          h('div', { class: 'follow-message-box', text: msg }),
        ]),
      ])
    );
  };

  const renderQuestions = () => {
    qaList.innerHTML = '';
    const q = Array.isArray(questions)
      ? [...questions]
      : [];
    // Ensure ranked order client-side too (in case of optimistic inserts).
    q.sort((a, b) => {
      const ap = String(a?.status || '') === 'promoted';
      const bp = String(b?.status || '') === 'promoted';
      if (ap !== bp) return ap ? -1 : 1;
      const au = Math.max(0, Number(a?.upvotes || 0) || 0);
      const bu = Math.max(0, Number(b?.upvotes || 0) || 0);
      if (bu !== au) return bu - au;
      const at = Number(a?.createdAt || 0) || 0;
      const bt = Number(b?.createdAt || 0) || 0;
      return at - bt;
    });
    qaHint.textContent = q.length ? `${q.length}` : '';
    if (!q.length) {
      qaList.append(
        h('div', { class: 'help', text: copy.qaEmpty })
      );
      return;
    }
    const myIds = new Set(getMyQuestionIds(presentationId));
    for (const item of q) {
      const qid = String(item?.id || '');
      const originalText = String(
        item?.original?.text || item?.text || ''
      ).trim();
      // Questions are not auto-translated (for now). Always show original text.
      const displayText = originalText;
      const authorName = String(
        item?.authorName || ''
      ).trim();
      const isPromoted =
        String(item?.status || '') === 'promoted';
      const upvotes = Math.max(
        0,
        Number(item?.upvotes || 0) || 0
      );
      const actions = h('div', {
        class: 'follow-qa-actions',
      });
      const votes = h('div', {
        class: 'follow-qa-votes',
        text: String(upvotes),
      });
      const upvoteBtn = h('button', {
        class: 'btn btn-secondary',
        text: '▲',
        title: 'Upvote',
        style: 'padding:6px 10px; border-radius:999px;',
        onclick: async () => {
          if (!qid || qaBusy) return;
          if (isPromoted) return;
          if (hasUpvoted(presentationId, qid)) return;
          qaBusy = true;
          try {
            await api(
              `/api/follow/${encodeURIComponent(
                presentationId
              )}/questions/${encodeURIComponent(
                qid
              )}/upvote`,
              {
                method: 'POST',
                body: JSON.stringify({}),
              }
            );
            markUpvoted(presentationId, qid);
            renderQuestions();
          } catch {
            // ignore
          } finally {
            qaBusy = false;
          }
        },
      });
      if (isPromoted || hasUpvoted(presentationId, qid))
        upvoteBtn.disabled = true;

      actions.append(votes, upvoteBtn);

      if (myIds.has(qid)) {
        const cancelBtn = h('button', {
          class: 'btn btn-secondary',
          text: '✕',
          title: 'Cancel my question',
          style: 'padding:6px 10px; border-radius:999px;',
          onclick: async () => {
            if (!qid || qaBusy) return;
            if (isPromoted) return;
            qaBusy = true;
            try {
              await api(
                `/api/follow/${encodeURIComponent(
                  presentationId
                )}/questions/${encodeURIComponent(
                  qid
                )}/cancel`,
                {
                  method: 'POST',
                  body: JSON.stringify({}),
                }
              );
              removeMyQuestionId(presentationId, qid);
            } catch {
              // ignore
            } finally {
              qaBusy = false;
            }
          },
        });
        if (isPromoted) cancelBtn.disabled = true;
        actions.append(cancelBtn);
      }

      qaList.append(
        h('div', { class: 'follow-qa-item' }, [
          h('div', { class: 'follow-qa-item-top' }, [
            h('div', {
              class: 'follow-qa-text',
              text: displayText,
            }),
            actions,
          ]),
          isPromoted
            ? h('div', {
                class: 'help',
                style:
                  'margin-top:8px; padding:6px 10px; border-radius:999px; display:inline-block; background: rgba(219,255,0,0.16); border: 1px solid rgba(219,255,0,0.28);',
                text: copy.qaPromoted,
              })
            : null,
          authorName
            ? h('div', {
                class: 'help',
                style: 'margin-top:8px; opacity:0.85;',
                text: `— ${authorName}`,
              })
            : null,
        ])
      );
    }
  };

  const refreshPresentationIfLive = async () => {
    const base = `/api/follow/${encodeURIComponent(
      presentationId
    )}/presentation`;
    const resp = await api(
      `${base}?lang=${encodeURIComponent(lang)}`
    );
    if (resp?.status !== 'live') {
      pres = null;
      if (resp?.status === 'not_started') {
        stopTranslatingPoll();
        status.textContent = '';
        showMessage(copy.notStarted);
      } else if (resp?.status === 'translating') {
        status.textContent = '';
        showMessage(copy.translating);
        ensureTranslatingPoll();
      } else {
        stopTranslatingPoll();
        status.textContent = '';
        showMessage(copy.ended);
      }
      return false;
    }
    pres = resp.presentation;
    theme = await loadThemeById(pres?.theme);
    meta = resp?.meta || meta;
    applyCapabilities(resp?.capabilities || null);
    stopTranslatingPoll();
    // Also sync current slide/step state (helps initial render before SSE connects).
    lastSlideId = String(
      resp?.slideId || lastSlideId || ''
    );
    lastSlideIndex =
      Number(resp?.slideIndex ?? lastSlideIndex) || 0;
    lastStepIdx = Math.max(
      0,
      Number(resp?.stepIdx || 0) || 0
    );
    lastStepParagraphs = !!resp?.stepParagraphs;
    renderLangButtons();
    return true;
  };

  const refreshStateIfLive = async () => {
    try {
      const resp = await api(
        `/api/follow/${encodeURIComponent(
          presentationId
        )}/state`
      );
      if (resp?.status !== 'live') {
        pres = null;
        applyCapabilities(resp?.capabilities || null);
        status.textContent = '';
        if (resp?.status === 'not_started') {
          stopTranslatingPoll();
          showMessage(copy.notStarted);
        } else if (resp?.status === 'translating') {
          showMessage(copy.translating);
          ensureTranslatingPoll();
        } else {
          stopTranslatingPoll();
          showMessage(copy.ended);
        }
        return false;
      }
      applyCapabilities(resp?.capabilities || null);
      lastSlideId = String(resp?.slideId || '');
      lastSlideIndex =
        Number(resp?.slideIndex ?? lastSlideIndex) || 0;
      lastStepIdx = Math.max(
        0,
        Number(resp?.stepIdx || 0) || 0
      );
      lastStepParagraphs = !!resp?.stepParagraphs;
      if (!pres) {
        const ok = await refreshPresentationIfLive();
        if (!ok) return false;
      }
      renderSlide();
      return true;
    } catch {
      return false;
    }
  };

  const refreshQuestionsIfLive = async () => {
    try {
      const resp = await api(
        `/api/follow/${encodeURIComponent(
          presentationId
        )}/questions`
      );
      if (resp?.status !== 'live') {
        applyCapabilities(resp?.capabilities || null);
        questions = [];
        renderQuestions();
        return false;
      }
      applyCapabilities(resp?.capabilities || null);
      questions = Array.isArray(resp?.questions)
        ? resp.questions
        : [];
      renderQuestions();
      return true;
    } catch {
      questions = [];
      renderQuestions();
      return false;
    }
  };

  // Initial load
  try {
    const ok = await refreshPresentationIfLive();
    if (ok) renderSlide();
  } catch {
    status.textContent = '';
    showMessage(copy.ended);
  }

  // Initial questions
  // (Only meaningful when Q&A is enabled for the current slide/capabilities.)
  refreshQuestionsIfLive().catch(() => {});

  const connect = () => {
    if (es) return;
    es = new EventSource(
      `/api/follow/${encodeURIComponent(
        presentationId
      )}/events`
    );
    es.addEventListener('status', (ev) => {
      try {
        const data = JSON.parse(ev.data || '{}');
        if (data?.capabilities) applyCapabilities(data.capabilities);
        if (data?.status !== 'live') {
          pres = null;
          status.textContent = '';
          showMessage(
            data?.status === 'not_started'
              ? copy.notStarted
              : copy.ended
          );
        }
      } catch {
        // ignore
      }
    });
    es.addEventListener('state', async (ev) => {
      try {
        const data = JSON.parse(ev.data || '{}');
        lastSlideId = String(data?.slideId || '');
        lastSlideIndex = Number(data?.slideIndex || 0) || 0;
        lastStepIdx = Math.max(
          0,
          Number(data?.stepIdx || 0) || 0
        );
        lastStepParagraphs = !!data?.stepParagraphs;
        if (!pres) {
          const ok = await refreshPresentationIfLive();
          if (!ok) return;
        }
        renderSlide();
      } catch {
        // ignore
      }
    });
    es.addEventListener('close', () => {
      try {
        es?.close?.();
      } catch {}
      es = null;
    });
    es.addEventListener('error', () => {
      // Browser auto-reconnects; keep a friendly status.
      status.textContent = copy.connecting;
      // Some browsers/mobile contexts can silently wedge EventSource.
      // Close + retry so slide updates keep flowing.
      try {
        es?.close?.();
      } catch {}
      es = null;
      setTimeout(() => {
        if (!es) connect();
      }, 1200);
    });
  };

  connect();

  const connectQa = () => {
    if (qaEs) return;
    // If Q&A is currently disabled, don't connect (applyCapabilities will reconnect when enabled).
    if (capabilities && capabilities.canUseQa === false) return;
    qaEs = new EventSource(
      `/api/follow/${encodeURIComponent(
        presentationId
      )}/questions/events`
    );
    qaEs.addEventListener('questions', (ev) => {
      try {
        const data = JSON.parse(ev.data || '{}');
        questions = Array.isArray(data?.questions)
          ? data.questions
          : [];
        renderQuestions();
      } catch {
        // ignore
      }
    });
    qaEs.addEventListener('status', (ev) => {
      try {
        const data = JSON.parse(ev.data || '{}');
        if (data?.capabilities) applyCapabilities(data.capabilities);
        if (data?.status !== 'live') {
          questions = [];
          renderQuestions();
        }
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
    qaEs.addEventListener('error', () => {
      // Some browsers/mobile contexts can silently drop SSE when backgrounded.
      // Close + retry to ensure we eventually reflect removals/promotions.
      try {
        qaEs?.close?.();
      } catch {}
      qaEs = null;
      setTimeout(() => {
        if (!qaEs) connectQa();
      }, 1200);
    });
  };

  // Start/stop Q&A subsystem based on capabilities.
  // (This also creates the polling safety-net only when Q&A is visible.)
  applyCapabilities(capabilities);

  // Safety net: periodically refresh presenter state so slide updates still work
  // even if SSE is blocked/wedged on some devices/browsers.
  stateRefreshTid = setInterval(() => {
    refreshStateIfLive().catch(() => {});
  }, 2500);
  stateRefreshTid.unref?.();

  qaAskBtn.onclick = async () => {
    if (qaBusy) return;
    if (capabilities && capabilities.canUseQa === false) return;
    const text = String(qaInput.value || '').trim();
    if (!text) return;
    qaBusy = true;
    qaAskBtn.disabled = true;
    try {
      const authorName = getQaName();
      const resp = await api(
        `/api/follow/${encodeURIComponent(
          presentationId
        )}/questions`,
        {
          method: 'POST',
          body: JSON.stringify({
            authorName,
            lang,
            text,
          }),
        }
      );
      const qid = String(resp?.question?.id || '').trim();
      if (qid) addMyQuestionId(presentationId, qid);
      // Optimistic insert so it appears immediately above the input.
      const created =
        resp?.question && typeof resp.question === 'object'
          ? resp.question
          : null;
      if (created && String(created.id || '').trim()) {
        const exists = (
          Array.isArray(questions) ? questions : []
        ).some(
          (x) =>
            String(x?.id || '') === String(created.id || '')
        );
        if (!exists) {
          questions = Array.isArray(questions)
            ? questions
            : [];
          questions.push(created);
          renderQuestions();
          try {
            qaList.scrollTop = 0;
          } catch {}
        }
      }
      qaInput.value = '';
      try {
        qaInput.focus();
      } catch {}
      refreshQuestionsIfLive().catch(() => {});
    } catch {
      // ignore
    } finally {
      qaAskBtn.disabled = false;
      qaBusy = false;
    }
  };

  return () => {
    document.documentElement.classList.remove('is-follow');
    cleanupSlideRuntimes(stageWrap);
    try {
      detachThumb();
    } catch {}
    detachThumb = () => {};
    if (es) {
      try {
        es.close();
      } catch {}
      es = null;
    }
    if (qaEs) {
      try {
        qaEs.close();
      } catch {}
      qaEs = null;
    }
    if (qaRefreshTid) {
      try {
        clearInterval(qaRefreshTid);
      } catch {}
      qaRefreshTid = null;
    }
    if (stateRefreshTid) {
      try {
        clearInterval(stateRefreshTid);
      } catch {}
      stateRefreshTid = null;
    }
    stopTranslatingPoll();
  };
}
