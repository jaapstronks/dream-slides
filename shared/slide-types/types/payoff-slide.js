import { esc } from '../helpers.js';

export default {
  label: 'Payoff',
  fields: [],
  defaults: {},
  renderHtml: () => {
    const logo = '/assets/images/partnerlogos/ciiic_combilogo_rgb_zwartwit.png';
    return `
        <div class="slide slide-payoff slide-bg-lime">
          <div class="slide-inner">
            <img class="payoff-logo" src="${esc(logo)}" alt="CIIIC" />
          </div>
        </div>
      `;
  },
};





