import { bgClass, esc } from '../helpers.js';

function nonEmpty(s) {
  const t = String(s || '').trim();
  return t ? t : '';
}

export default {
  label: 'Feedback',
  fields: [
    {
      key: 'question',
      label: 'Question',
      type: 'string',
      required: true,
      maxLength: 200,
    },
    {
      key: 'placeholder',
      label: 'Placeholder (optional)',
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
      question: 'Wat wil je ons meegeven?',
      placeholder: 'Typ je feedback…',
      background: 'lime',
    },
    'en-GB': {
      question: 'Any feedback for us?',
      placeholder: 'Type your feedback…',
      background: 'lime',
    },
  },
  // Back-compat fallback
  defaults: {
    question: 'Any feedback for us?',
    placeholder: 'Type your feedback…',
    background: 'lime',
  },
  renderHtml: (content, _slide, ctx = {}) => {
    const bg = bgClass(content?.background);
    const followCodes = ctx && typeof ctx === 'object' ? ctx.followCodes || {} : {};
    const presId =
      ctx && typeof ctx === 'object' ? String(ctx.presentationId || '').trim() : '';
    const relFollowNl = presId
      ? `/follow/${encodeURIComponent(presId)}?lang=nl`
      : '';
    const relFollowEn = presId
      ? `/follow/${encodeURIComponent(presId)}?lang=en-GB`
      : '';

    const question = nonEmpty(content?.question);

    return `
      <div class="slide slide-feedback slide-follow-invite ${bg}" data-interaction="feedback">
        <div class="slide-inner">
          <div class="sfi">
            <div class="sfi-header">
              <div class="sfi-title">${esc(question)}</div>
              <div class="sfi-body">Geef je feedback via je telefoon.</div>
            </div>

            <div class="sfi-methods" role="group" aria-label="Feedback methodes">
              <div class="sfi-card sfi-card-qr">
                <div class="sfi-card-kicker">Scan</div>
                <div class="sfi-qr-wrap">
                  <canvas class="sfi-qr" data-follow-qr="1" data-follow-url="${esc(
                    relFollowNl || relFollowEn
                  )}" role="img" aria-label="QR code"></canvas>
                </div>
              </div>

              <div class="sfi-card sfi-card-code">
                <div class="sfi-card-kicker">Of ga naar</div>
                <div class="sfi-go" data-follow-go-url="1">/go</div>
                <div class="sfi-code-row">
                  <div class="sfi-row-label">NL</div>
                  <div class="sfi-code" aria-label="Access code NL">${esc(
                    followCodes?.nl || '----'
                  )}</div>
                </div>
                <div class="sfi-code-row">
                  <div class="sfi-row-label">EN</div>
                  <div class="sfi-code" aria-label="Access code EN">${esc(
                    followCodes?.en || '----'
                  )}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  },
};


