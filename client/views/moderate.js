import { api } from '../lib/api.js';
import { h } from '../lib/dom.js';

export async function renderModerate(root, presentationId, { user } = {}) {
  const pid = String(presentationId || '').trim();
  if (!pid) throw new Error('Missing presentationId');
  if (!user?.isAdmin) throw new Error('Moderator access requires admin login');

  const shell = h('div', { class: 'app-shell' });
  const panel = h('div', { class: 'panel', style: 'max-width:820px; margin: 40px auto;' });
  shell.append(panel);
  root.append(shell);

  const title = h('h2', { text: 'Q&A moderator' });
  const help = h('div', {
    class: 'help',
    text: 'Verwijder vragen die zijn beantwoord of ongepast zijn. De lijst is live en gesorteerd op upvotes.',
  });
  const status = h('div', { class: 'help', text: '' });
  const list = h('div', { class: 'stack', style: 'gap:10px; margin-top: 14px;' });

  panel.append(title, help, status, list);

  let questions = [];
  let es = null;

  const render = () => {
    list.innerHTML = '';
    const q = Array.isArray(questions) ? questions : [];
    status.textContent = q.length ? `${q.length} vragen` : 'Geen vragen.';
    for (const item of q) {
      const qid = String(item?.id || '').trim();
      const text = String(item?.text || '').trim();
      const upvotes = Math.max(0, Number(item?.upvotes || 0) || 0);
      const authorName = String(item?.authorName || '').trim();
      const isPromoted = String(item?.status || '') === 'promoted';
      const row = h('div', {
        style:
          'padding:10px 12px; border-radius:12px; border:1px solid rgba(255,255,255,0.12); background: rgba(0,0,0,0.18);',
      });
      const top = h('div', { class: 'row spread', style: 'gap:10px; align-items:flex-start;' });
      const body = h('div', { style: 'line-height:1.35; white-space:pre-wrap;', text });
      const actions = h('div', { class: 'row', style: 'gap:10px; align-items:center;' });
      const votes = h('div', {
        class: 'help',
        text: authorName ? `▲ ${upvotes} · ${authorName}` : `▲ ${upvotes}`,
      });
      const removeBtn = h('button', {
        class: 'btn btn-secondary',
        text: 'Remove',
        onclick: async () => {
          if (!qid) return;
          removeBtn.disabled = true;
          try {
            await api(
              `/api/moderate/${encodeURIComponent(pid)}/questions/${encodeURIComponent(
                qid
              )}/remove`,
              { method: 'POST', body: JSON.stringify({}) }
            );
          } catch (e) {
            removeBtn.disabled = false;
            throw e;
          }
        },
      });
      actions.append(votes);
      if (isPromoted) {
        actions.append(
          h('div', {
            class: 'help',
            style:
              'padding:6px 10px; border-radius:999px; background: rgba(219,255,0,0.16); border: 1px solid rgba(219,255,0,0.28);',
            text: 'Added to deck',
          })
        );
      } else {
        actions.append(removeBtn);
      }
      top.append(body, actions);
      row.append(top);
      list.append(row);
    }
  };

  const refresh = async () => {
    const resp = await api(`/api/follow/${encodeURIComponent(pid)}/questions`);
    if (resp?.status !== 'live') {
      questions = [];
      status.textContent = 'Geen live sessie.';
      render();
      return;
    }
    questions = Array.isArray(resp?.questions) ? resp.questions : [];
    render();
  };

  await refresh();

  const connect = () => {
    if (es) return;
    es = new EventSource(`/api/follow/${encodeURIComponent(pid)}/questions/events`);
    es.addEventListener('questions', (ev) => {
      try {
        const data = JSON.parse(ev.data || '{}');
        questions = Array.isArray(data?.questions) ? data.questions : [];
        render();
      } catch {
        // ignore
      }
    });
    es.addEventListener('status', (ev) => {
      try {
        const data = JSON.parse(ev.data || '{}');
        if (data?.status !== 'live') {
          questions = [];
          render();
        }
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
  };

  connect();

  return () => {
    if (es) {
      try {
        es.close();
      } catch {}
      es = null;
    }
  };
}


