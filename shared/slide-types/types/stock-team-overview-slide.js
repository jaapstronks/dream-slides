import { esc } from '../helpers.js';

export default {
  label: 'Team overview',
  fields: [
    {
      key: 'lang',
      label: 'Language',
      type: 'enum',
      required: false,
      options: [
        { value: 'nl', label: 'NL' },
        { value: 'en', label: 'EN' },
      ],
    },
  ],
  defaults: { lang: 'nl' },
  renderHtml: (content) => {
    const lang = content?.lang === 'en' ? 'en' : 'nl';

    const t =
      lang === 'en'
        ? {
            title: 'Team overview',
            program: 'Program team',
            liaisons: 'Liaisons',
          }
        : {
            title: 'Teamoverzicht',
            program: 'Programmateam',
            liaisons: 'Liaisons',
          };

    const programTeam = [
      {
        name: 'Heleen Rouw',
        role: lang === 'en' ? 'Program director' : 'Programmadirecteur',
        img: '/assets/images/team/Heleen-Rouw-voorzitter-3.avif',
      },
      {
        name: 'Christel van Grinsven',
        role: lang === 'en' ? 'Program secretary' : 'Programmasecretaris',
        img: '/assets/images/team/foto-Christel.jpeg',
      },
      {
        name: 'Dominique van Ratingen',
        role:
          lang === 'en'
            ? 'Project lead Innovation & Scaling'
            : 'Projectleider Innovatie & Opschaling',
        img: '/assets/images/team/foto-Dominique.jpeg',
      },
      {
        name: 'Ferry Hogeboom',
        role:
          lang === 'en'
            ? 'Project lead Community & Events'
            : 'Projectleider Community & Events',
        img: '/assets/images/team/foto-Ferry.jpeg',
      },
      {
        name: 'Jaap Stronks',
        role:
          lang === 'en'
            ? 'Project lead Marketing & Communication'
            : 'Projectleider Marketing & Communicatie',
        img: '/assets/images/team/foto-Jaap.jpeg',
      },
      {
        name: 'Annemaryn Koedood',
        role:
          lang === 'en'
            ? 'Communication & content specialist'
            : 'Communicatie- en contentspecialist',
        img: '/assets/images/team/annemaryn-koedood.jpeg',
      },
    ];

    const liaisons = [
      {
        name: 'Joram Nauta',
        role: 'TNO',
        img: '/assets/images/team/joram_nauta_edv0269_500x500_copy_2-2.avif',
      },
      {
        name: 'Carmen Biemond-Wijermans',
        role: 'RVO',
        img: '/assets/images/team/Carmen-Biemond-Wijermans.avif',
      },
      {
        name: 'Tim Terpstra',
        role: 'Stimuleringsfonds',
        img: '/assets/images/team/Tim-Terpstra-2.avif',
      },
      {
        name: 'Isjah Koppejan',
        role:
          lang === 'en'
            ? 'Dutch Research Council for Applied Sciences (Regieorgaan SIA)'
            : 'Nationaal Regieorgaan Praktijkgericht Onderzoek SIA',
        img: '/assets/images/team/isjah-koppejan.avif',
      },
    ];

    const personCard = (p) => `
        <div class="stock-team-person" role="group" aria-label="${esc(p.name)}">
          <div class="stock-team-photo">
            <img src="${esc(p.img)}" alt="${esc(p.name)}" />
          </div>
          <div class="stock-team-name">${esc(p.name)}</div>
          <div class="stock-team-role">${esc(p.role)}</div>
        </div>
      `;

    return `
        <div class="slide slide-stock-team slide-bg-mist">
          <div class="slide-inner">
            <div class="stock-team-header">
              <h2 class="stock-team-title">${esc(t.title)}</h2>
            </div>

            <div class="stock-team-grid">
              <section class="stock-team-section">
                <h3 class="stock-team-section-title">${esc(t.program)}</h3>
                <div class="stock-team-people stock-team-people-3">
                  ${programTeam.map(personCard).join('')}
                </div>
              </section>

              <section class="stock-team-section">
                <h3 class="stock-team-section-title">${esc(t.liaisons)}</h3>
                <div class="stock-team-people stock-team-people-2">
                  ${liaisons.map(personCard).join('')}
                </div>
              </section>
            </div>
          </div>
        </div>
      `;
  },
};












