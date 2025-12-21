import { debugLog } from '../../lib/debug.js';

function safeObj(v) {
  return v && typeof v === 'object' ? v : null;
}

function clamp0(n) {
  return Math.max(0, Number(n || 0) || 0);
}

export function createFollowInteractionController({
  h,
  api,
  presentationId,
  mountEl,
  getLang,
  getCopy,
  onCapabilities,
} = {}) {
  const VOTE_STORAGE_PREFIX = 'ps.follow.vote.v1';

  let capabilities = null;
  let currentSlideId = '';
  let currentSlideType = '';
  let model = null; // { interaction, interactionState }
  let busy = false;
  // Likert slider UX: SSE updates can arrive while the user is dragging the range input.
  // Re-rendering during a drag will recreate the <input> and make the thumb feel "stuck".
  // We temporarily suppress renders while dragging, then flush once released.
  let sliderDragActive = false;
  let pendingRenderAfterDrag = false;
  // Local per-device vote cache.
  // Reason: some refresh/SSE payloads are aggregate-only and may omit per-device fields like `myVote`.
  // If we fully trust those payloads, the UI can "flip" between voted/unvoted.
  const myVoteBySlideId = new Map(); // slideId -> optionIndex

  const voteStorageKey = (slideId) => {
    const pid = String(presentationId || '').trim();
    const sid = String(slideId || '').trim();
    if (!pid || !sid) return '';
    return `${VOTE_STORAGE_PREFIX}.${pid}.${sid}`;
  };

  const readStoredVote = (slideId) => {
    const key = voteStorageKey(slideId);
    if (!key) return null;
    try {
      const raw = localStorage.getItem(key);
      if (raw == null) return null;
      const n = Number(raw);
      if (!Number.isFinite(n)) return null;
      return clamp0(n);
    } catch {
      return null;
    }
  };

  const writeStoredVote = (slideId, v) => {
    const key = voteStorageKey(slideId);
    if (!key) return;
    try {
      if (v == null) localStorage.removeItem(key);
      else localStorage.setItem(key, String(clamp0(v)));
    } catch {
      // ignore storage failures (private mode / quota / disabled)
    }
  };

  const isActive = () => !!capabilities?.interaction;

  const getLocalVote = (slideId) => {
    const sid = String(slideId || '').trim();
    if (!sid) return null;
    const v = myVoteBySlideId.get(sid);
    if (v != null) return clamp0(v);
    const stored = readStoredVote(sid);
    if (stored != null) myVoteBySlideId.set(sid, stored);
    return stored != null ? clamp0(stored) : null;
  };
  const setLocalVote = (slideId, v) => {
    const sid = String(slideId || '').trim();
    if (!sid) return;
    if (v == null) {
      myVoteBySlideId.delete(sid);
      writeStoredVote(sid, null);
      return;
    }
    const vv = clamp0(v);
    myVoteBySlideId.set(sid, vv);
    writeStoredVote(sid, vv);
  };

  const applyLocalVoteToState = (slideId, st) => {
    const sid = String(slideId || '').trim();
    if (!sid) return st;
    const local = getLocalVote(sid);
    if (local == null) return st;
    const base = safeObj(st) || {};
    return { ...base, myVote: local };
  };

  const render = () => {
    if (!mountEl) return;
    if (sliderDragActive && currentSlideType === 'likert-slider-slide') {
      pendingRenderAfterDrag = true;
      return;
    }
    mountEl.innerHTML = '';
    if (!isActive()) {
      mountEl.style.display = 'none';
      return;
    }
    mountEl.style.display = '';

    const copy = getCopy?.() || {};
    const title = copy?.interactionTitle || 'Meedoen';
    const loading = copy?.interactionLoading || 'Laden…';
    const closedText = copy?.interactionClosed || 'Stemmen is gesloten.';
    const openText = copy?.interactionOpen || 'Stem nu.';
    const thanks = copy?.interactionThanks || 'Dank! Je stem is opgeslagen.';

    const interaction = safeObj(model?.interaction);
    const st = safeObj(model?.interactionState);

    if (!interaction || (interaction.type !== 'poll' && interaction.type !== 'likert')) {
      mountEl.append(h('div', { class: 'help', text: loading }));
      return;
    }
    const question = String(interaction?.question || '').trim();
    const options = Array.isArray(interaction?.options) ? interaction.options : [];
    // Prefer local cached vote to avoid flip-flopping on aggregate-only refresh/SSE payloads.
    const localVote = getLocalVote(currentSlideId);
    const myVote =
      localVote != null
        ? localVote
        : st && st.myVote != null
          ? clamp0(st.myVote)
          : null;
    const open =
      st ? !!st.open : true;

    const type = String(interaction.type || '');
    const isSliderLikert =
      type === 'likert' && currentSlideType === 'likert-slider-slide';

    const vote = async (idx) => {
      if (busy || !open) return;
      busy = true;
      try {
        const resp = await api(
          `/api/follow/${encodeURIComponent(
            presentationId
          )}/interactions/${encodeURIComponent(
            currentSlideId
          )}/vote`,
          {
            method: 'POST',
            body: JSON.stringify({ optionIndex: idx }),
          }
        );
        if (resp?.capabilities && onCapabilities)
          onCapabilities(resp.capabilities);
        if (resp?.interactionState) {
          // Cache locally to keep UI stable even if later refreshes omit `myVote`.
          setLocalVote(currentSlideId, idx);
          model = {
            ...(model || {}),
            interactionState: applyLocalVoteToState(
              currentSlideId,
              resp.interactionState
            ),
          };
        }
      } catch (e) {
        debugLog('[follow][interactions] vote failed', e);
      } finally {
        busy = false;
        render();
      }
    };

    const sliderUi = isSliderLikert
      ? (() => {
          const min = 1;
          const max = 10;
          const currentVal = myVote != null ? clamp0(myVote) + 1 : 5;
          const minLabel = String(interaction?.minLabel || '').trim();
          const maxLabel = String(interaction?.maxLabel || '').trim();

          const valueText = h('div', {
            class: 'follow-interaction-slider-value',
            text:
              myVote != null
                ? `Jouw score: ${currentVal}`
                : `Kies een score: ${currentVal}`,
          });

          const input = h('input', {
            class: 'follow-interaction-slider',
            type: 'range',
            min: String(min),
            max: String(max),
            step: '1',
            value: String(currentVal),
            disabled: !open || busy,
          });

          let pointerUsed = false;
          const submitCurrent = () => {
            const v = Number(input.value ?? NaN);
            if (!Number.isFinite(v)) return;
            vote(clamp0(v - 1));
          };

          input.addEventListener('input', () => {
            const v = Number(input.value ?? NaN);
            const shown = Number.isFinite(v) ? v : currentVal;
            valueText.textContent =
              myVote != null
                ? `Jouw score: ${shown}`
                : `Kies een score: ${shown}`;
          });
          // Mobile quirk: some browsers fire `change` while dragging, which would trigger a re-render
          // and "drop" the thumb. So we submit on pointer/touch release instead.
          input.addEventListener('pointerdown', () => {
            pointerUsed = true;
            sliderDragActive = true;
          });
          input.addEventListener('pointerup', () => {
            if (!open || busy) return;
            sliderDragActive = false;
            submitCurrent();
            if (pendingRenderAfterDrag) {
              pendingRenderAfterDrag = false;
              render();
            }
          });
          input.addEventListener('pointercancel', () => {
            pointerUsed = false;
            sliderDragActive = false;
            if (pendingRenderAfterDrag) {
              pendingRenderAfterDrag = false;
              render();
            }
          });
          input.addEventListener('touchstart', () => {
            sliderDragActive = true;
          });
          input.addEventListener('touchend', () => {
            if (!open || busy) return;
            pointerUsed = true;
            sliderDragActive = false;
            submitCurrent();
            if (pendingRenderAfterDrag) {
              pendingRenderAfterDrag = false;
              render();
            }
          });
          // Keyboard / non-pointer fallback.
          input.addEventListener('change', () => {
            if (pointerUsed) {
              // Pointer/touch already handled submission on release.
              pointerUsed = false;
              return;
            }
            if (!open || busy) return;
            submitCurrent();
          });

          const labels = h('div', { class: 'follow-interaction-slider-labels' }, [
            h('div', { class: 'follow-interaction-slider-label' }, [
              h('span', { class: 'follow-interaction-slider-num', text: '1' }),
              minLabel
                ? h('span', { class: 'follow-interaction-slider-text', text: minLabel })
                : null,
            ]),
            h('div', { class: 'follow-interaction-slider-label is-right' }, [
              h('span', { class: 'follow-interaction-slider-num', text: '10' }),
              maxLabel
                ? h('span', { class: 'follow-interaction-slider-text', text: maxLabel })
                : null,
            ]),
          ]);

          return h('div', { class: 'follow-interaction-slider-wrap' }, [
            valueText,
            input,
            labels,
          ]);
        })()
      : null;

    const optionButtons = isSliderLikert
      ? []
      : type === 'likert'
        ? options.map((opt, i) =>
            h(
              'button',
              {
                class: `btn btn-secondary follow-interaction-option follow-interaction-option-likert ${
                  myVote === i ? 'is-active' : ''
                }`,
                disabled: !open || busy,
                onclick: () => vote(i),
              },
              [
                h('span', { class: 'follow-interaction-likert-num', text: String(i + 1) }),
                h('span', { class: 'follow-interaction-likert-text', text: String(opt || '') }),
              ]
            )
          )
        : options.map((opt, i) =>
            h('button', {
              class: `btn btn-secondary follow-interaction-option ${
                myVote === i ? 'is-active' : ''
              }`,
              text: String(opt || ''),
              disabled: !open || busy,
              onclick: () => vote(i),
            })
          );

    mountEl.append(
      h('div', { class: 'follow-interaction-card' }, [
        h('div', { class: 'follow-interaction-title', text: title }),
        question
          ? h('div', { class: 'follow-interaction-question', text: question })
          : null,
        h('div', { class: 'follow-interaction-status help', text: open ? openText : closedText }),
        sliderUi ||
          h(
            'div',
            { class: 'follow-interaction-options' },
            optionButtons
          ),
        myVote != null
          ? h('div', { class: 'help follow-interaction-thanks', text: thanks })
          : null,
      ])
    );
  };

  const refreshCurrent = async () => {
    if (!isActive()) return false;
    if (
      !currentSlideId ||
      (currentSlideType !== 'poll-slide' &&
        currentSlideType !== 'likert-slide' &&
        currentSlideType !== 'likert-slider-slide')
    )
      return false;
    try {
      const lang = String(getLang?.() || '').trim();
      const base = `/api/follow/${encodeURIComponent(
        presentationId
      )}/interactions/current`;
      const url = lang ? `${base}?lang=${encodeURIComponent(lang)}` : base;
      const resp = await api(url);
      if (resp?.capabilities && onCapabilities)
        onCapabilities(resp.capabilities);
      if (resp?.status !== 'live') {
        model = null;
        render();
        return false;
      }
      model = {
        interaction: resp?.interaction || null,
        interactionState: applyLocalVoteToState(
          currentSlideId,
          resp?.interactionState || null
        ),
      };
      render();
      return true;
    } catch (e) {
      debugLog('[follow][interactions] refresh failed', e);
      model = null;
      render();
      return false;
    }
  };

  const setCapabilities = (next) => {
    capabilities = safeObj(next) || null;
    if (!isActive()) {
      model = null;
      render();
      return;
    }
    // When an interaction becomes active, refresh its definition/state.
    refreshCurrent().catch(() => {});
  };

  const setSlideContext = ({ slideId, slideType } = {}) => {
    const sid = String(slideId || '').trim();
    const st = String(slideType || '').trim();
    const changed = sid !== currentSlideId || st !== currentSlideType;
    currentSlideId = sid;
    currentSlideType = st;
    if (changed && isActive()) refreshCurrent().catch(() => {});
  };

  const onInteractionStateEvent = (data) => {
    const slideId = String(data?.slideId || '').trim();
    if (!slideId || slideId !== currentSlideId) return;
    // SSE broadcasts aggregate-only interaction state (may omit per-device `myVote`).
    // Always apply the local vote cache to keep UI stable.
    const next = applyLocalVoteToState(slideId, safeObj(data));
    model = { ...(model || {}), interactionState: next };
    if (sliderDragActive && currentSlideType === 'likert-slider-slide') {
      pendingRenderAfterDrag = true;
      return;
    }
    render();
  };

  return {
    setCapabilities,
    setSlideContext,
    onInteractionStateEvent,
    refreshCurrent,
    destroy: () => {
      if (mountEl) mountEl.innerHTML = '';
    },
  };
}


