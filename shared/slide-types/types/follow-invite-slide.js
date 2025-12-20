import { esc } from '../helpers.js';

const COPY = {
  nl: {
    title: 'Volg mee op je telefoon',
    body: 'Scan de QR-code om mee te kijken. Wissel van taal en stel vragen via Q&A.',
    methodScan: 'Scan',
    methodType: 'Of ga naar',
    codeLabel: 'Code',
  },
  'en-GB': {
    title: 'Follow along on your phone',
    body: 'Scan the QR code to follow along. Switch language and submit questions via Q&A.',
    methodScan: 'Scan',
    methodType: 'Or go to',
    codeLabel: 'Code',
  },
};

function normalizeLang(v) {
  return v === 'nl' || v === 'en-GB' ? v : null;
}

export default {
  label: 'Follow-along invite',
  // Intentionally no editable fields:
  // - This slide is managed automatically by the server (kept right after title-slide)
  // - Our translation feature only translates fields declared as string/markdown in the slide schema;
  //   leaving `fields` empty ensures it won't "flip" the invite language.
  fields: [],
  defaults: {
    presentationId: '',
    sourceLang: 'nl',
  },
  // Signature must be (content, slide, ctx) – see `shared/slide-types/presentation.js`.
  renderHtml: (content, slide, ctx = {}) => {
    const presId = String(
      content?.presentationId || ''
    ).trim();
    const sourceLang =
      normalizeLang(content?.sourceLang) || 'nl';
    const base = COPY[sourceLang] || COPY.nl;
    const customTitle =
      typeof content?.customTitle === 'string'
        ? content.customTitle.trim()
        : '';
    const customBody =
      typeof content?.customBody === 'string'
        ? content.customBody.trim()
        : '';
    const copy = {
      title: customTitle || base.title,
      body: customBody || base.body,
    };

    const relFollow = presId
      ? `/follow/${encodeURIComponent(
          presId
        )}?lang=${encodeURIComponent(sourceLang)}`
      : '';

    // Get follow codes from context (when available during presentations)
    const followCodes = ctx?.followCodes || {};
    const code =
      sourceLang === 'nl' ? followCodes.nl : followCodes.en;

    const goHref = '/go';

    return `
      <div class="slide slide-bg-lime slide-follow-invite">
        <div class="slide-inner">
          <div class="sfi">
            <div class="sfi-header">
              <div class="sfi-title">${esc(
                copy.title
              )}</div>
              <div class="sfi-body">${esc(copy.body)}</div>
            </div>

            <div class="sfi-methods" role="group" aria-label="Follow along methods">
              <div class="sfi-card sfi-card-qr">
                <div class="sfi-card-kicker">${esc(
                  base.methodScan
                )}</div>
                <div class="sfi-qr-wrap">
                  <canvas class="sfi-qr" data-follow-qr="1" data-follow-url="${esc(
                    relFollow
                  )}" role="img" aria-label="QR code"></canvas>
                </div>
              </div>

              <div class="sfi-card sfi-card-code">
                <div class="sfi-card-kicker">${esc(
                  base.methodType
                )}</div>
                <div class="sfi-go" data-follow-go-url="1">${esc(
                  goHref
                )}</div>
                <div class="sfi-code-row">
                  <div class="sfi-row-label">${esc(
                    base.codeLabel
                  )}</div>
                  <div class="sfi-code" aria-label="Access code">${esc(
                    code || '----'
                  )}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `.trim();
  },
};
