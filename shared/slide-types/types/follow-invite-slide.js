import { esc } from '../helpers.js';

const COPY = {
  nl: {
    title: 'Volg mee op je telefoon',
    body: 'Scan de QR-code om de andere taalversie live mee te kijken.',
  },
  'en-GB': {
    title: 'Follow along on your phone',
    body: 'Scan the QR code to view the other language version live.',
  },
};

function otherLang(lang) {
  return lang === 'en-GB' ? 'nl' : 'en-GB';
}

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
  renderHtml: (content) => {
    const presId = String(content?.presentationId || '').trim();
    const sourceLang = normalizeLang(content?.sourceLang) || 'nl';
    const targetLang = otherLang(sourceLang);
    const base = COPY[targetLang] || COPY.nl;
    const customTitle =
      typeof content?.customTitle === 'string' ? content.customTitle.trim() : '';
    const customBody =
      typeof content?.customBody === 'string' ? content.customBody.trim() : '';
    const copy = {
      title: customTitle || base.title,
      body: customBody || base.body,
    };

    const relPath = presId
      ? `/follow/${encodeURIComponent(presId)}?lang=${encodeURIComponent(
          targetLang
        )}`
      : '';

    return `
      <div class="slide slide-bg-lime">
        <div class="slide-inner" style="gap: 18px;">
          <div class="slide-content" style="width: 100%;">
            <div style="display:flex; gap:18px; align-items:center; flex-wrap:wrap;">
              <div style="background:#fff; padding: 14px; border-radius: 16px; border: 1px solid rgba(0,0,0,0.12); flex: 0 0 auto;">
                <canvas data-follow-qr="1" data-follow-url="${esc(
                  relPath
                )}" role="img" aria-label="QR code"></canvas>
              </div>
              <div style="min-width: 260px; max-width: 70ch; flex: 1 1 320px;">
                <div style="font-family: var(--font-heading); font-weight: 400; letter-spacing: -0.02em; font-size: 60px; line-height: 1.05; margin: 0;">
                  ${esc(copy.title)}
                </div>
                <div style="margin-top: 14px; max-width: 62ch; opacity: 0.92; line-height: 1.35; font-size: 30px;">
                  ${esc(copy.body)}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `.trim();
  },
};


