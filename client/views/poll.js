import { api } from '../lib/api.js';
import { h } from '../lib/dom.js';
import {
  getOrCreateVoterId,
  hasAnswered,
  setAnswered,
} from '../lib/poll.js';

function normalizePollDef(def) {
  return {
    pollId: String(def?.pollId || '').trim(),
    question: String(def?.question || '').trim(),
    options: Array.isArray(def?.options) ? def.options.map((s) => String(s || '').trim()).filter(Boolean) : [],
  };
}

export async function renderPoll(root, pollId) {
  const id = String(pollId || '').trim();
  const shell = h('div', { class: 'join-shell poll-shell' });
  const panel = h('div', { class: 'panel join-panel poll-panel' });
  shell.append(panel);
  root.append(shell);

  const def = normalizePollDef(await api(`/api/polls/${encodeURIComponent(id)}`));
  if (!def.pollId) throw new Error('Poll not found');

  const title = h('h2', { text: def.question || 'Poll' });
  const help = h('div', {
    class: 'help',
    text: 'Je kunt maar één keer stemmen vanaf dit apparaat.',
  });

  const status = h('div', { class: 'help', text: '' });

  const btnWrap = h('div', { class: 'stack', style: 'gap:10px; margin-top:12px;' });
  const buttons = def.options.map((opt, idx) =>
    h('button', {
      class: 'btn btn-secondary poll-answer-btn',
      text: opt,
      onclick: async () => {
        for (const b of buttons) b.disabled = true;
        status.textContent = 'Stem wordt verstuurd…';
        try {
          const voterId = getOrCreateVoterId();
          await api(`/api/polls/${encodeURIComponent(def.pollId)}/answer`, {
            method: 'POST',
            body: JSON.stringify({ voterId, optionIndex: idx }),
          });
          setAnswered(def.pollId, idx);
          status.textContent = 'Bedankt! Je stem is geregistreerd.';
        } catch (e) {
          const msg = String(e?.message || e);
          // If already voted, server returns 409 with JSON.
          try {
            const parsed = JSON.parse(msg);
            if (parsed?.error === 'already_voted') {
              status.textContent = 'Je hebt al gestemd.';
              return;
            }
          } catch {}
          status.textContent = 'Stem versturen mislukt. Probeer opnieuw.';
          for (const b of buttons) b.disabled = false;
        }
      },
    })
  );
  for (const b of buttons) btnWrap.append(b);
  panel.append(title, help, btnWrap, status);

  const setAnsweredUi = (answered) => {
    for (const b of buttons) b.disabled = !!answered;
    if (answered) status.textContent = 'Je hebt al gestemd.';
  };

  // Initial state
  setAnsweredUi(hasAnswered(def.pollId));
  return () => {};
}


