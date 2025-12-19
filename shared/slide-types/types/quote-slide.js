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
  defaults: {
    quote: 'A strong quote goes here.',
    authorName: 'Name Surname',
    authorTitle: 'Function / title',
  },
  renderHtml: (content, slide) => {
    const vars = gradientVarsForSlide(slide?.id, 'quote');
    return `
        <div class="slide slide-quote"${styleAttrFromVars(vars)}>
          <div class="slide-inner">
            <blockquote class="quote-text">
              <p>${esc(curlyQuote(content?.quote))}</p>
            </blockquote>
            <footer class="quote-author">
              <div class="name">${esc(content?.authorName)}</div>
              <div class="role">${esc(content?.authorTitle)}</div>
            </footer>
          </div>
        </div>
      `;
  },
};








