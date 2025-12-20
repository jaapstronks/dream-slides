import { bgClass, esc } from '../helpers.js';

function nonEmpty(s) {
  const t = String(s || '').trim();
  return t ? t : '';
}

function optionsFromContent(content) {
  const c = content && typeof content === 'object' ? content : {};
  const out = [];
  for (let i = 1; i <= 10; i += 1) {
    const key = `option${i}`;
    const v = nonEmpty(c?.[key]);
    if (v) out.push(v);
  }
  return out;
}

export default {
  label: 'Likert (agree/disagree)',
  fields: [
    {
      key: 'question',
      label: 'Vraag / Question',
      type: 'string',
      required: true,
      maxLength: 200,
    },
    {
      key: 'option1',
      label: 'Label 1',
      type: 'string',
      required: true,
      maxLength: 120,
    },
    {
      key: 'option2',
      label: 'Label 2',
      type: 'string',
      required: true,
      maxLength: 120,
    },
    {
      key: 'option3',
      label: 'Label 3',
      type: 'string',
      required: false,
      maxLength: 120,
    },
    {
      key: 'option4',
      label: 'Label 4',
      type: 'string',
      required: false,
      maxLength: 120,
    },
    {
      key: 'option5',
      label: 'Label 5',
      type: 'string',
      required: false,
      maxLength: 120,
    },
    {
      key: 'option6',
      label: 'Label 6',
      type: 'string',
      required: false,
      maxLength: 120,
    },
    {
      key: 'option7',
      label: 'Label 7',
      type: 'string',
      required: false,
      maxLength: 120,
    },
    {
      key: 'option8',
      label: 'Label 8',
      type: 'string',
      required: false,
      maxLength: 120,
    },
    {
      key: 'option9',
      label: 'Label 9',
      type: 'string',
      required: false,
      maxLength: 120,
    },
    {
      key: 'option10',
      label: 'Label 10',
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
    question: 'In hoeverre ben je het hiermee eens?',
    option1: 'Helemaal mee oneens',
    option2: 'Mee oneens',
    option3: 'Neutraal',
    option4: 'Mee eens',
    option5: 'Helemaal mee eens',
    option6: '',
    option7: '',
    option8: '',
    option9: '',
    option10: '',
    background: 'lime',
  },
  renderHtml: (content) => {
    const bg = bgClass(content?.background);
    const pollId = nonEmpty(content?.pollId);
    const pollPath = pollId ? `/poll/${encodeURIComponent(pollId)}` : '';
    const options = optionsFromContent(content);
    const resultsTitle = 'Live resultaten';
    const scanTitle = 'Scan & stem';

    const optsHtml = options
      .map(
        (t, i) => `
          <li class="likert-option">
            <div class="likert-option-inner">
              <span class="likert-num" aria-hidden="true">${i + 1}</span>
              <span class="likert-text">${esc(t)}</span>
            </div>
          </li>
        `
      )
      .join('');

    const axisHtml = options
      .map(
        (_t, i) =>
          `<div class="likert-axis-tick" aria-hidden="true">${i + 1}</div>`
      )
      .join('');

    return `
      <div class="slide slide-likert ${bg}" data-poll-id="${esc(pollId)}" data-likert="1">
        <div class="slide-inner">
          <h2 class="heading">${esc(content?.question)}</h2>
          <div class="poll-layout likert-layout">
            <div class="poll-left">
              <ol class="likert-options" aria-label="Schaal">
                ${optsHtml}
              </ol>
              <div class="poll-results poll-results-main likert-results" aria-label="Resultaten">
                <div class="poll-results-title">${esc(resultsTitle)}</div>
                <div class="likert-hill" data-likert-hill="1"></div>
                <div class="likert-axis" data-likert-axis="1">${axisHtml}</div>
                <div class="poll-total" data-poll-total="1"></div>
              </div>
            </div>
            <div class="poll-right">
              <div class="poll-scan">
                <div class="poll-scan-title">${esc(scanTitle)}</div>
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


