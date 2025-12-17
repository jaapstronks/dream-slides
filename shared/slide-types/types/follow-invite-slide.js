import { esc } from '../helpers.js';

const COPY = {
  nl: {
    title: 'Volg mee op je telefoon',
    body: 'Scan een QR-code om live mee te kijken. Je kunt in de pagina ook wisselen van taal en vragen insturen.',
  },
  'en-GB': {
    title: 'Follow along on your phone',
    body: 'Scan a QR code to follow along live. You can also switch language and submit questions on the page.',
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

    const relMain = presId
      ? `/follow/${encodeURIComponent(presId)}?lang=${encodeURIComponent(
          sourceLang
        )}`
      : '';
    const relOther = presId
      ? `/follow/${encodeURIComponent(presId)}?lang=${encodeURIComponent(
          targetLang
        )}`
      : '';

    const labelMain =
      sourceLang === 'nl' ? 'Nederlands (main)' : 'English (main)';
    const labelOther = targetLang === 'nl' ? 'Nederlands' : 'English';

    return `
      <div class="slide slide-bg-lime">
        <div class="slide-inner" style="gap: 18px;">
          <div class="slide-content" style="width: 100%;">
            <div style="display:flex; gap:22px; align-items:center;">
              <div style="flex: 0 0 auto;">
                <div style="display:grid; grid-template-columns: 1fr 1fr; gap: 18px; align-items:start;">
                  <div style="background:#fff; padding: 14px; border-radius: 16px; border: 1px solid rgba(0,0,0,0.12); width: 320px;">
                    <div style="font-size: 28px; font-weight: 900; margin-bottom: 12px; letter-spacing: -0.01em;">${esc(
                      labelMain
                    )}</div>
                    <canvas data-follow-qr="1" data-follow-url="${esc(
                      relMain
                    )}" role="img" aria-label="QR code"></canvas>
                    <div style="margin-top: 12px; display:flex; gap:10px; align-items:center;">
                      <a data-follow-url-link="1" href="${esc(
                        relMain
                      )}" target="_blank" rel="noopener" style="font-size: 14px; color: rgba(0,0,0,0.75); text-decoration: underline; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; display:block; flex: 1 1 auto;"></a>
                      <button data-follow-copy-btn="1" type="button" style="font-size: 14px; font-weight: 800; border-radius: 999px; padding: 8px 12px; border: 1px solid rgba(0,0,0,0.16); background: rgba(0,0,0,0.06); cursor: pointer;">Copy</button>
                    </div>
                  </div>
                  <div style="background:#fff; padding: 14px; border-radius: 16px; border: 1px solid rgba(0,0,0,0.12); width: 320px;">
                    <div style="font-size: 28px; font-weight: 900; margin-bottom: 12px; letter-spacing: -0.01em;">${esc(
                      labelOther
                    )}</div>
                    <canvas data-follow-qr="1" data-follow-url="${esc(
                      relOther
                    )}" role="img" aria-label="QR code"></canvas>
                    <div style="margin-top: 12px; display:flex; gap:10px; align-items:center;">
                      <a data-follow-url-link="1" href="${esc(
                        relOther
                      )}" target="_blank" rel="noopener" style="font-size: 14px; color: rgba(0,0,0,0.75); text-decoration: underline; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; display:block; flex: 1 1 auto;"></a>
                      <button data-follow-copy-btn="1" type="button" style="font-size: 14px; font-weight: 800; border-radius: 999px; padding: 8px 12px; border: 1px solid rgba(0,0,0,0.16); background: rgba(0,0,0,0.06); cursor: pointer;">Copy</button>
                    </div>
                  </div>
                </div>
              </div>
              <div style="min-width: 260px; max-width: 70ch; flex: 1 1 320px;">
                <div style="font-family: var(--font-heading); font-weight: 400; letter-spacing: -0.02em; font-size: 60px; line-height: 1.05; margin: 0;">
                  ${esc(copy.title)}
                </div>
                <div style="margin-top: 14px; max-width: 62ch; opacity: 0.92; line-height: 1.35; font-size: 30px;">
                  ${esc(copy.body)}
                </div>
                <div style="margin-top: 16px; font-size: 18px; opacity: 0.9; line-height: 1.35;">
                  <span style="font-weight: 800;">Tip:</span> open op mobiel, zoom in/out, en stel vragen via Q&amp;A.
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `.trim();
  },
};


