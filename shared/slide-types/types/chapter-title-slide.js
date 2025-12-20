import {
  esc,
  gradientVarsForSlide,
  styleAttrFromVars,
} from '../helpers.js';

export default {
  label: 'Sectietitel',
  fields: [
    {
      key: 'title',
      label: 'Titel',
      type: 'string',
      required: true,
      maxLength: 140,
    },
  ],
  defaultsByLang: {
    nl: { title: 'Sectietitel' },
    'en-GB': { title: 'Chapter title' },
  },
  // Back-compat fallback
  defaults: { title: 'Sectietitel' },
  renderHtml: (content, slide) => {
    const vars = gradientVarsForSlide(slide?.id, 'chapter');
    return `
        <div class="slide slide-chapter-title"${styleAttrFromVars(vars)}>
          <div class="slide-inner">
            <h1 class="title">${esc(content?.title)}</h1>
          </div>
        </div>
      `;
  },
};








