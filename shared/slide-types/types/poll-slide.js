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
      label: 'Question',
      type: 'string',
      required: true,
      maxLength: 200,
    },
    {
      key: 'option1',
      label: 'Answer A',
      type: 'string',
      required: true,
      maxLength: 120,
    },
    {
      key: 'option2',
      label: 'Answer B',
      type: 'string',
      required: true,
      maxLength: 120,
    },
    {
      key: 'option3',
      label: 'Answer C',
      type: 'string',
      required: false,
      maxLength: 120,
    },
    {
      key: 'option4',
      label: 'Answer D',
      type: 'string',
      required: false,
      maxLength: 120,
    },
    {
      key: 'background',
      label: 'Background',
      type: 'enum',
      required: false,
      options: ['lime', 'mist'],
    },
  ],
  defaultsByLang: {
    nl: {
      // pollId is injected at slide creation time (client + shared newSlide)
      pollId: '',
      question: 'Wat vind jij?',
      option1: 'Optie A',
      option2: 'Optie B',
      option3: '',
      option4: '',
      background: 'lime',
    },
    'en-GB': {
      // pollId is injected at slide creation time (client + shared newSlide)
      pollId: '',
      question: 'What do you think?',
      option1: 'Option A',
      option2: 'Option B',
      option3: '',
      option4: '',
      background: 'lime',
    },
  },
  // Back-compat fallback
  defaults: {
    // pollId is injected at slide creation time (client + shared newSlide)
    pollId: '',
    question: 'What do you think?',
    option1: 'Option A',
    option2: 'Option B',
    option3: '',
    option4: '',
    background: 'lime',
  },
  renderHtml: (content, _slide, ctx = {}) => {
    const bg = bgClass(content?.background);
    const options = optionsFromContent(content);
    const joinTitle = 'Meekijken + stemmen';
    const followCodes =
      ctx && typeof ctx === 'object' ? ctx.followCodes || null : null;
    const joinHelp = followCodes?.nl || followCodes?.en
      ? `Ga naar /go en vul de code in`
      : `Ga naar /follow/<presentationId>`;

    const optsHtml = options
      .map(
        (t, i) => `
          <li class="poll-option">
            <div class="poll-option-inner">
              <span class="poll-letter" aria-hidden="true">${letterForIdx(i)}</span>
              <span class="poll-text">${esc(t)}</span>
            </div>
          </li>
        `
      )
      .join('');

    const barsHtml = options
      .map(
        (t, i) => `
          <div class="poll-bar-row" data-poll-bar-row="${i}">
            <div class="poll-bar-name">${esc(letterForIdx(i))}</div>
            <div class="poll-bar-track" aria-hidden="true">
              <div class="poll-bar-fill" data-poll-bar-fill="${i}"></div>
            </div>
            <div class="poll-bar-count">
              <span class="poll-bar-count-num" data-poll-count="${i}">0</span>
              <span class="poll-bar-count-pct" data-poll-pct="${i}">0%</span>
            </div>
          </div>
        `
      )
      .join('');

    const codesHtml =
      followCodes?.nl || followCodes?.en
        ? `
          <div class="help" style="margin-top:10px;">
            <div><strong>NL</strong>: ${esc(followCodes?.nl || '')}</div>
            <div><strong>EN</strong>: ${esc(followCodes?.en || '')}</div>
          </div>
        `
        : '';

    return `
      <div class="slide slide-poll ${bg}" data-interaction="poll">
        <div class="slide-inner">
          <h2 class="heading">${esc(content?.question)}</h2>
          <div class="poll-layout">
            <div class="poll-left">
              <ol class="poll-options poll-options-grid" aria-label="Antwoordopties">
                ${optsHtml}
              </ol>
              <div class="poll-results poll-results-main" aria-label="Live resultaten">
                <div class="poll-results-title">Live resultaten</div>
                <div class="poll-bars" data-poll-bars="1">
                  ${barsHtml}
                </div>
                <div class="poll-total" data-poll-total="1">Totaal: 0</div>
                <div class="help" data-poll-status="1" style="margin-top:8px;"></div>
              </div>
            </div>
            <div class="poll-right">
              <div class="poll-scan">
                <div class="poll-scan-title">${esc(joinTitle)}</div>
                <div class="help" style="margin-top:10px;">${esc(joinHelp)}</div>
                ${codesHtml}
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  },
};


