import { bgClass, esc } from '../helpers.js';

function nonEmpty(s) {
  const t = String(s || '').trim();
  return t ? t : '';
}

export default {
  label: 'Likert slider (1–10)',
  fields: [
    {
      key: 'question',
      label: 'Stelling / Statement',
      type: 'string',
      required: true,
      maxLength: 200,
    },
    {
      key: 'minLabel',
      label: 'Label links (1)',
      type: 'string',
      required: false,
      maxLength: 120,
    },
    {
      key: 'maxLabel',
      label: 'Label rechts (10)',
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
    question: 'De inhoud van deze bijeenkomst was relevant voor mij.',
    minLabel: 'Helemaal mee oneens',
    maxLabel: 'Helemaal mee eens',
    background: 'lime',
  },
  renderHtml: (content) => {
    const bg = bgClass(content?.background);
    const resultsTitle = 'Live resultaten';
    const n = 10;
    const denom = 9;

    const minLabel = nonEmpty(content?.minLabel);
    const maxLabel = nonEmpty(content?.maxLabel);

    const axisHtml = Array.from({ length: n }, (_t, i) =>
      `<div class="likert-axis-tick" aria-hidden="true" style="--i:${i};">${i + 1}</div>`
    ).join('');

    return `
      <div class="slide slide-likert slide-likert-slider ${bg}" data-interaction="likert" data-likert="1" style="--likert-axis-count:${n};--likert-axis-denom:${denom};">
        <div class="slide-inner">
          <h2 class="heading">${esc(content?.question)}</h2>
          <div class="poll-layout likert-layout">
            <div class="poll-left">
              <div class="likert-slider-scale" aria-label="Schaal van 1 tot 10">
                <div class="likert-slider-labels">
                  <div class="likert-slider-label">
                    <span class="likert-slider-num" aria-hidden="true">1</span>
                    <span class="likert-slider-text">${esc(minLabel || '')}</span>
                  </div>
                  <div class="likert-slider-label is-right">
                    <span class="likert-slider-num" aria-hidden="true">10</span>
                    <span class="likert-slider-text">${esc(maxLabel || '')}</span>
                  </div>
                </div>
                <div class="help likert-slider-help" style="margin-top:12px;">Stem via de slider (1–10) op je telefoon.</div>
              </div>
            </div>
            <div class="poll-right">
              <div class="poll-results poll-results-main likert-results" aria-label="Resultaten">
                <div class="poll-results-title">${esc(resultsTitle)}</div>
                <div class="likert-hill" data-likert-hill="1"></div>
                <div class="likert-axis" data-likert-axis="1">${axisHtml}</div>
                <div class="poll-total" data-poll-total="1"></div>
                <div class="help" data-poll-status="1" style="margin-top:8px;"></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  },
};


