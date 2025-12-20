export function createNotesQaController({
  api,
  h,
  qaWrap,
  qaBody,
  getPresentationId,
  getPresenterSlideIndex,
  getUiLang,
  user,
  flashHint,
} = {}) {
  let qaEs = null;
  let questions = [];
  const expanded = new Set();
  let qaEnabled = true;

  const renderQuestions = () => {
    qaBody.innerHTML = '';
    const uiLang = getUiLang?.() || 'nl';
    const q = Array.isArray(questions) ? questions : [];
    if (!q.length) {
      qaBody.append(h('div', { class: 'help', text: 'Geen vragen (nog).' }));
      return;
    }
    for (const item of q) {
      const qid = String(item?.id || '').trim();
      const originalText = String(item?.original?.text || item?.text || '').trim();
      const isPromoted = String(item?.status || '') === 'promoted';

      // Questions are not auto-translated (for now). Always show original text.
      const displayText = originalText;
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
        style: 'gap:10px; align-items:center; min-width:0; flex: 1 1 auto;',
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
          text: isExpanded
            ? uiLang === 'nl'
              ? 'Inklappen'
              : 'Collapse'
            : uiLang === 'nl'
            ? 'Uitklappen'
            : 'Expand',
          onclick: () => {
            if (!qid) return;
            if (expanded.has(qid)) expanded.delete(qid);
            else expanded.add(qid);
            renderQuestions();
          },
        });
        footer.append(expandBtn);
      }

      if (user?.isAdmin) {
        const presId = getPresentationId?.() || '';
        const afterSlideIndex = Number(getPresenterSlideIndex?.() ?? 0) || 0;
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
                    presId
                  )}/questions/${encodeURIComponent(qid)}/promote`,
                  {
                    method: 'POST',
                    body: JSON.stringify({
                      position: 'next',
                      afterSlideIndex,
                    }),
                  }
                );
                flashHint?.(uiLang === 'nl' ? 'Toegevoegd aan deck.' : 'Added to deck.');
                refresh().catch(() => {});
              } catch {
                addNextBtn.disabled = false;
                flashHint?.(uiLang === 'nl' ? 'Toevoegen mislukt.' : 'Failed to add.');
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
                    presId
                  )}/questions/${encodeURIComponent(qid)}/promote`,
                  {
                    method: 'POST',
                    body: JSON.stringify({ position: 'end' }),
                  }
                );
                flashHint?.(uiLang === 'nl' ? 'Toegevoegd aan deck.' : 'Added to deck.');
                refresh().catch(() => {});
              } catch {
                addEndBtn.disabled = false;
                flashHint?.(uiLang === 'nl' ? 'Toevoegen mislukt.' : 'Failed to add.');
              }
            },
          });
          actions.append(addNextBtn, addEndBtn);
        }
      }

      if (user?.isAdmin) {
        const presId = getPresentationId?.() || '';
        const removeBtn = h('button', {
          class: 'btn btn-secondary',
          text: 'Remove',
          onclick: async () => {
            if (!qid) return;
            removeBtn.disabled = true;
            try {
              await api(
                `/api/moderate/${encodeURIComponent(
                  presId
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

  const refresh = async () => {
    try {
      const presId = getPresentationId?.() || '';
      const resp = await api(`/api/follow/${encodeURIComponent(presId)}/questions`);
      qaEnabled = resp?.capabilities ? !!resp.capabilities.canUseQa : true;
      qaWrap.style.display = qaEnabled ? '' : 'none';
      questions =
        qaEnabled && resp?.status === 'live' && Array.isArray(resp?.questions)
          ? resp.questions
          : [];
      renderQuestions();
    } catch {
      qaEnabled = true;
      qaWrap.style.display = '';
      questions = [];
      renderQuestions();
    }
  };

  const connect = () => {
    if (qaEs) return;
    if (!qaEnabled) return;
    const presId = getPresentationId?.() || '';
    qaEs = new EventSource(
      `/api/follow/${encodeURIComponent(presId)}/questions/events`
    );
    qaEs.addEventListener('questions', (ev) => {
      try {
        const data = JSON.parse(ev.data || '{}');
        if (data?.capabilities) {
          qaEnabled = !!data.capabilities.canUseQa;
          qaWrap.style.display = qaEnabled ? '' : 'none';
          if (!qaEnabled) {
            questions = [];
            renderQuestions();
            try {
              qaEs?.close?.();
            } catch {}
            qaEs = null;
            return;
          }
        }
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

  const destroy = () => {
    if (qaEs) {
      try {
        qaEs.close();
      } catch {}
      qaEs = null;
    }
  };

  return { refresh, connect, destroy };
}


