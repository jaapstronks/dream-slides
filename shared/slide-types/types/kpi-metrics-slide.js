import { bgClass, esc } from '../helpers.js';

function clampInt(n, min, max, fallback) {
  const v = Number(n);
  if (Number.isFinite(v)) return Math.max(min, Math.min(max, Math.round(v)));
  return fallback;
}

function isNonEmpty(s) {
  return typeof s === 'string' && s.trim().length > 0;
}

function deltaTone(deltaRaw) {
  const d = String(deltaRaw || '').trim();
  if (!d) return '';
  const first = d[0];
  if (first === '-' || first === '−') return 'is-negative';
  if (first === '+') return 'is-positive';
  return '';
}

export default {
  label: 'KPI',
  fields: [
    {
      key: 'title',
      label: 'Title (optional)',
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
    {
      key: 'accent',
      label: 'Accent',
      type: 'enum',
      required: false,
      options: ['none', 'highlight-best', 'highlight-risk'],
    },
    {
      key: 'countUp',
      label: 'Count-up animation',
      type: 'enum',
      required: false,
      options: ['off', 'on'],
    },
    {
      key: 'metrics',
      label: 'Metrics',
      type: 'items',
      required: false,
      minItems: 1,
      maxItems: 4,
      itemDefaults: {
        value: '42',
        unit: '',
        label: 'New KPI',
        delta: '',
        note: '',
      },
      itemFields: [
        {
          key: 'value',
          label: 'Value',
          type: 'string',
          required: false,
          maxLength: 30,
        },
        {
          key: 'unit',
          label: 'Unit (optional)',
          type: 'string',
          required: false,
          maxLength: 12,
        },
        {
          key: 'label',
          label: 'Label',
          type: 'string',
          required: false,
          maxLength: 60,
        },
        {
          key: 'delta',
          label: 'Delta (optional)',
          type: 'string',
          required: false,
          maxLength: 24,
        },
        {
          key: 'note',
          label: 'Note (optional)',
          type: 'string',
          required: false,
          maxLength: 80,
        },
      ],
    },
  ],
  defaultsByLang: {
    nl: {
      title: 'Kerncijfers',
      background: 'mist',
      accent: 'none',
      countUp: 'off',
      metrics: [
        {
          value: '1.2',
          unit: 'M',
          label: 'Bereik',
          delta: '+12%',
          note: 't.o.v. vorig jaar',
        },
        {
          value: '35',
          unit: '%',
          label: 'Conversie',
          delta: '+3pp',
          note: '',
        },
        {
          value: '9.1',
          unit: '',
          label: 'NPS',
          delta: '+0.4',
          note: '',
        },
        {
          value: '420',
          unit: 'k€',
          label: 'Budget',
          delta: '-5%',
          note: 'forecast',
        },
      ],
    },
    'en-GB': {
      title: 'Key metrics',
      background: 'mist',
      accent: 'none',
      countUp: 'off',
      metrics: [
        {
          value: '1.2',
          unit: 'M',
          label: 'Reach',
          delta: '+12%',
          note: 'vs last year',
        },
        {
          value: '35',
          unit: '%',
          label: 'Conversion',
          delta: '+3pp',
          note: '',
        },
        {
          value: '9.1',
          unit: '',
          label: 'NPS',
          delta: '+0.4',
          note: '',
        },
        {
          value: '420',
          unit: 'k€',
          label: 'Budget',
          delta: '-5%',
          note: 'forecast',
        },
      ],
    },
  },
  // Back-compat fallback
  defaults: {
    title: 'Key metrics',
    background: 'mist',
    accent: 'none',
    countUp: 'off',
    metrics: [
      {
        value: '1.2',
        unit: 'M',
        label: 'Reach',
        delta: '+12%',
        note: 'vs last year',
      },
      {
        value: '35',
        unit: '%',
        label: 'Conversion',
        delta: '+3pp',
        note: '',
      },
      {
        value: '9.1',
        unit: '',
        label: 'NPS',
        delta: '+0.4',
        note: '',
      },
      {
        value: '420',
        unit: 'k€',
        label: 'Budget',
        delta: '-5%',
        note: 'forecast',
      },
    ],
  },
  renderHtml: (content, slide, ctx) => {
    const bg = bgClass(content?.background || 'mist');
    const title = isNonEmpty(content?.title)
      ? `<h2 class="heading">${esc(content.title.trim())}</h2>`
      : '';
    const accent = String(content?.accent || 'none');
    const accentClass =
      accent === 'highlight-best'
        ? 'is-accent-best'
        : accent === 'highlight-risk'
          ? 'is-accent-risk'
          : '';

    // Count-up should be a “presentation/public” effect, not an editor preview gimmick.
    const mode = String(ctx?.mode || '');
    const countUpOn =
      content?.countUp === 'on' && (mode === 'present' || mode === 'follow');

    let metrics = Array.isArray(content?.metrics) ? content.metrics : [];
    if (!Array.isArray(metrics)) metrics = [];
    metrics = metrics
      .filter((m) => m && typeof m === 'object')
      .slice(0, 4);
    const count = clampInt(metrics.length, 1, 4, 1);

    const cards = [];
    for (let i = 0; i < count; i += 1) {
      const m = metrics[i] || {};
      const value = String(m?.value || '').trim();
      const unit = String(m?.unit || '').trim();
      const label = String(m?.label || '').trim();
      const delta = String(m?.delta || '').trim();
      const note = String(m?.note || '').trim();

      const aria = esc(label || `Metric ${i}`);
      const meta =
        delta || note
          ? `
              <div class="kpi-meta">
                ${delta ? `<span class="kpi-delta ${deltaTone(delta)}">${esc(delta)}</span>` : ''}
                ${note ? `<span class="kpi-note">${esc(note)}</span>` : ''}
              </div>
            `
          : '';

      cards.push(`
          <div class="kpi-metric${i === 0 ? ' is-primary' : ''}" role="group" aria-label="${aria}">
            <div class="kpi-value">
              <span class="kpi-value-num" ${countUpOn ? 'data-kpi-countup="1"' : ''}>${esc(value || '0')}</span>${unit ? `<span class="kpi-unit">${esc(unit)}</span>` : ''}
            </div>
            <div class="kpi-label">${esc(label || 'Label')}</div>
            ${meta}
          </div>
        `);
    }

    return `
        <div class="slide slide-kpi-metrics ${bg} ${accentClass}" data-metric-count="${count}" data-count-up="${countUpOn ? '1' : '0'}">
          <div class="slide-inner">
            ${title}
            <div class="kpi-grid" data-metric-count="${count}">
              ${cards.join('')}
            </div>
          </div>
        </div>
      `;
  },
};


