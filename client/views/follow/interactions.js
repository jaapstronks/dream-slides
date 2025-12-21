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
  let capabilities = null;
  let currentSlideId = '';
  let currentSlideType = '';
  let model = null; // { interaction, interactionState }
  let busy = false;
  // Local per-device vote cache.
  // Reason: some refresh/SSE payloads are aggregate-only and may omit per-device fields like `myVote`.
  // If we fully trust those payloads, the UI can "flip" between voted/unvoted.
  const myVoteBySlideId = new Map(); // slideId -> optionIndex

  const isActive = () => !!capabilities?.interaction;

  const getLocalVote = (slideId) => {
    const sid = String(slideId || '').trim();
    if (!sid) return null;
    const v = myVoteBySlideId.get(sid);
    return v != null ? clamp0(v) : null;
  };
  const setLocalVote = (slideId, v) => {
    const sid = String(slideId || '').trim();
    if (!sid) return;
    if (v == null) {
      myVoteBySlideId.delete(sid);
      return;
    }
    myVoteBySlideId.set(sid, clamp0(v));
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
    const optionButtons =
      type === 'likert'
        ? options.map((opt, i) =>
            h(
              'button',
              {
                class: `btn btn-secondary follow-interaction-option follow-interaction-option-likert ${
                  myVote === i ? 'is-active' : ''
                }`,
                disabled: !open || busy,
                onclick: async () => {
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
                        body: JSON.stringify({ optionIndex: i }),
                      }
                    );
                    if (resp?.capabilities && onCapabilities)
                      onCapabilities(resp.capabilities);
                    if (resp?.interactionState) {
                      // Cache locally to keep UI stable even if later refreshes omit `myVote`.
                      setLocalVote(currentSlideId, i);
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
                },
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
              onclick: async () => {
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
                      body: JSON.stringify({ optionIndex: i }),
                    }
                  );
                  if (resp?.capabilities && onCapabilities)
                    onCapabilities(resp.capabilities);
                  if (resp?.interactionState) {
                    // Cache locally to keep UI stable even if later refreshes omit `myVote`.
                    setLocalVote(currentSlideId, i);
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
              },
            })
          );

    mountEl.append(
      h('div', { class: 'follow-interaction-card' }, [
        h('div', { class: 'follow-interaction-title', text: title }),
        question
          ? h('div', { class: 'follow-interaction-question', text: question })
          : null,
        h('div', { class: 'follow-interaction-status help', text: open ? openText : closedText }),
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
      (currentSlideType !== 'poll-slide' && currentSlideType !== 'likert-slide')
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


