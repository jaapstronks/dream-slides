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

  const isActive = () => !!capabilities?.interaction;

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

    if (!interaction || interaction.type !== 'poll') {
      mountEl.append(h('div', { class: 'help', text: loading }));
      return;
    }
    const question = String(interaction?.question || '').trim();
    const options = Array.isArray(interaction?.options) ? interaction.options : [];
    const myVote =
      st && st.myVote != null ? clamp0(st.myVote) : null;
    const open =
      st ? !!st.open : true;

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
          options.map((opt, i) =>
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
                  if (resp?.interactionState)
                    model = {
                      ...(model || {}),
                      interactionState: resp.interactionState,
                    };
                } catch (e) {
                  debugLog('[follow][interactions] vote failed', e);
                } finally {
                  busy = false;
                  render();
                }
              },
            })
          )
        ),
        myVote != null
          ? h('div', { class: 'help follow-interaction-thanks', text: thanks })
          : null,
      ])
    );
  };

  const refreshCurrent = async () => {
    if (!isActive()) return false;
    if (!currentSlideId || currentSlideType !== 'poll-slide') return false;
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
        interactionState: resp?.interactionState || null,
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
    // Important: SSE broadcasts aggregate-only interaction state (no per-device info).
    // Preserve local per-device state (myVote) to avoid UI flipping after voting.
    const prev = safeObj(model?.interactionState);
    const next = safeObj(data);
    const merged =
      prev && prev.myVote != null && next
        ? { ...next, myVote: prev.myVote }
        : next;
    model = { ...(model || {}), interactionState: merged };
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


