import {
  curlyQuote,
  esc,
  gradientVarsForSlide,
  styleAttrFromVars,
} from '../helpers.js';

export default {
  label: 'Citaatdia',
  fields: [
    {
      key: 'quote',
      label: 'Citaat',
      type: 'string',
      required: true,
      maxLength: 400,
    },
    {
      key: 'authorName',
      label: 'Naam',
      type: 'string',
      required: true,
      maxLength: 80,
    },
    {
      key: 'authorTitle',
      label: 'Functie / titel',
      type: 'string',
      required: true,
      maxLength: 120,
    },
  ],
  // Defaults are language-aware (editor chooses based on current language mode).
  defaultsByLang: {
    nl: {
      quote: 'Een sterke quote komt hier.',
      authorName: 'Voornaam Achternaam',
      authorTitle: 'Functie / titel',
    },
    'en-GB': {
      quote: 'A strong quote goes here.',
      authorName: 'Name Surname',
      authorTitle: 'Function / title',
    },
  },
  // Back-compat fallback (used when language is unknown).
  defaults: {
    quote: 'Een sterke quote komt hier.',
    authorName: 'Voornaam Achternaam',
    authorTitle: 'Functie / titel',
  },
  renderHtml: (content, slide) => {
    const vars = gradientVarsForSlide(slide?.id, 'quote');
    return `
        <div class="slide slide-quote"${styleAttrFromVars(
          vars
        )}>
          <div class="slide-inner">
            <blockquote class="quote-text">
              <p>${esc(curlyQuote(content?.quote))}</p>
            </blockquote>
            <footer class="quote-author">
              <div class="name">${esc(
                content?.authorName
              )}</div>
              <div class="role">${esc(
                content?.authorTitle
              )}</div>
            </footer>
          </div>
        </div>
      `;
  },
};
