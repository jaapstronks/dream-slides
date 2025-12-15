import { bgClass, esc } from '../helpers.js';

function nonEmpty(s) {
  const t = String(s || '').trim();
  return t ? t : '';
}

function optionsFromContent(content) {
  const o1 = nonEmpty(content?.option1);
  const o2 = nonEmpty(content?.option2);
  const o3 = nonEmpty(content?.option3);
  const o4 = nonEmpty(content?.option4);
  return [o1, o2, o3, o4].filter(Boolean);
}

function letterForIdx(i) {
  return ['A', 'B', 'C', 'D'][i] || '?';
}

export default {
  label: 'Poll',
  fields: [
    {
      key: 'question',
      label: 'Vraag',
      type: 'string',
      required: true,
      maxLength: 200,
    },
    {
      key: 'option1',
      label: 'Antwoord A',
      type: 'string',
      required: true,
      maxLength: 120,
    },
    {
      key: 'option2',
      label: 'Antwoord B',
      type: 'string',
      required: true,
      maxLength: 120,
    },
    {
      key: 'option3',
      label: 'Antwoord C',
      type: 'string',
      required: false,
      maxLength: 120,
    },
    {
      key: 'option4',
      label: 'Antwoord D',
      type: 'string',
      required: false,
      maxLength: 120,
    },
    {
      key: 'background',
      label: 'Achtergrond',
      type: 'enum',
      required: false,
      options: ['lime', 'mist'],
    },
  ],
  defaults: {
    // pollId is injected at slide creation time (client + shared newSlide)
    pollId: '',
    question: 'Wat vind jij?',
    option1: 'Optie A',
    option2: 'Optie B',
    option3: '',
    option4: '',
    background: 'lime',
  },
  renderHtml: (content) => {
    const bg = bgClass(content?.background);
    const pollId = nonEmpty(content?.pollId);
    const pollPath = pollId ? `/poll/${encodeURIComponent(pollId)}` : '';
    const options = optionsFromContent(content);
    const optsHtml = options
      .map(
        (t, i) => `
          <li class="poll-option" data-poll-option="${i}">
            <div class="poll-option-inner">
              <span class="poll-letter" aria-hidden="true">${letterForIdx(i)}</span>
              <span class="poll-text">${esc(t)}</span>
            </div>
          </li>
        `
      )
      .join('');

    return `
      <div class="slide slide-poll ${bg}" data-poll-id="${esc(pollId)}">
        <div class="slide-inner">
          <h2 class="heading">${esc(content?.question)}</h2>
          <div class="poll-layout">
            <div class="poll-left">
              <ol class="poll-options poll-options-grid" aria-label="Antwoordopties">
                ${optsHtml}
              </ol>
              <div class="poll-results poll-results-main" aria-label="Resultaten">
                <div class="poll-results-title">Live resultaten</div>
                <div class="poll-bars" data-poll-bars="1"></div>
                <div class="poll-total" data-poll-total="1"></div>
              </div>
            </div>
            <div class="poll-right">
              <div class="poll-scan">
                <div class="poll-scan-title">Scan & stem</div>
                <canvas class="poll-qr" data-poll-qr="1" role="img" aria-label="QR code"></canvas>
                <a class="sr-only" data-poll-url="1" href="${esc(pollPath)}">${esc(pollPath)}</a>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  },
};


