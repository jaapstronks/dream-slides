import { bgClass, esc } from '../helpers.js';

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

function hexToRgb(hex) {
  const s = String(hex || '').trim();
  const m = s.match(/^#?([0-9a-f]{6})$/i);
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function relLuminance({ r, g, b }) {
  const toLin = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const R = toLin(r);
  const G = toLin(g);
  const B = toLin(b);
  return 0.2126 * R + 0.7152 * G + 0.0722 * B;
}

function shouldUseLightText(bg) {
  const rgb = hexToRgb(bg);
  if (!rgb) return true; // safe default: white is readable on most saturated colors
  const lum = relLuminance(rgb);
  return lum < 0.5;
}

function themeChartPalette(theme) {
  const vars =
    theme?.cssVars && typeof theme.cssVars === 'object'
      ? theme.cssVars
      : {};
  const out = [];
  for (let i = 0; i < 8; i += 1) {
    const raw = vars[`--t-chart-${i}`];
    const v = String(raw || '').trim();
    if (v) out.push(v);
  }
  // Fallback to the historical palette (also matches CIIIC defaults).
  if (out.length) return out;
  return [
    '#375c5d',
    '#5d989a',
    '#848f52',
    '#aebd63',
    '#a2afa7',
    '#e0e6e2',
    '#2c4a4b',
    '#cfd887',
  ];
}

function niceStep(raw) {
  const x = Math.abs(Number(raw) || 0);
  if (!x || !Number.isFinite(x)) return 1;
  const pow10 = 10 ** Math.floor(Math.log10(x));
  const f = x / pow10;
  let nf = 1;
  if (f <= 1) nf = 1;
  else if (f <= 2) nf = 2;
  else if (f <= 5) nf = 5;
  else nf = 10;
  return nf * pow10;
}

function makeTicks({
  min,
  max,
  desired = 6,
  forceMinZero = false,
} = {}) {
  let mn = Number(min);
  let mx = Number(max);
  if (!Number.isFinite(mn)) mn = 0;
  if (!Number.isFinite(mx)) mx = 1;
  if (forceMinZero) mn = 0;
  if (mx === mn) mx = mn + 1;

  const step = niceStep(
    (mx - mn) / Math.max(2, desired - 1)
  );
  const start = forceMinZero
    ? 0
    : Math.floor(mn / step) * step;
  const end = Math.ceil(mx / step) * step;
  const ticks = [];
  for (let v = start; v <= end + step * 0.5; v += step)
    ticks.push(v);
  return ticks;
}

function formatTick(v) {
  // Keep it readable: integers if close, else 1 decimal.
  const n = Number(v);
  if (!Number.isFinite(n)) return '';
  const rounded = Math.round(n);
  if (Math.abs(n - rounded) < 1e-6) return String(rounded);
  return String(Math.round(n * 10) / 10);
}

function truncateLabel(s, max = 16) {
  const t = String(s || '').trim();
  if (t.length <= max) return t;
  return `${t.slice(0, Math.max(0, max - 1))}…`;
}

function normalizeNumber(raw) {
  let s = String(raw ?? '').trim();
  if (!s) return null;
  s = s.replace(/\u00a0/g, ' '); // nbsp
  s = s.replace(/\s+/g, ''); // remove spaces (incl. thousands separators)

  // 1.234,56 -> 1234.56
  if (/^-?\d{1,3}(\.\d{3})+,\d+$/.test(s)) {
    s = s.replace(/\./g, '').replace(',', '.');
  }
  // 1,234.56 -> 1234.56
  else if (/^-?\d{1,3}(,\d{3})+\.\d+$/.test(s)) {
    s = s.replace(/,/g, '');
  }
  // 12,5 -> 12.5 (decimal comma)
  else if (/^-?\d+,\d+$/.test(s) && !s.includes('.')) {
    s = s.replace(',', '.');
  }

  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function detectDelimiter(text) {
  const t = String(text || '');
  if (t.includes('\t')) return '\t';
  const commas = (t.match(/,/g) || []).length;
  const semis = (t.match(/;/g) || []).length;
  if (semis > commas) return ';';
  return ',';
}

function parseDelimited(text, delimiter) {
  // Basic RFC4180-ish parser (handles quotes and escaped quotes).
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;
  const s = String(text || '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');

  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (inQuotes) {
      if (ch === '"') {
        const next = s[i + 1];
        if (next === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
      continue;
    }
    if (ch === delimiter) {
      row.push(cell);
      cell = '';
      continue;
    }
    if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      continue;
    }
    cell += ch;
  }
  row.push(cell);
  rows.push(row);

  // Trim and drop empty rows
  const cleaned = rows
    .map((r) =>
      Array.isArray(r)
        ? r.map((c) => String(c ?? '').trim())
        : []
    )
    .filter((r) =>
      r.some((c) => String(c || '').trim().length > 0)
    );
  return cleaned;
}

function isHeaderRowForBarOrPie(rows) {
  if (rows.length < 2) return false;
  const r0 = rows[0] || [];
  const maybe = normalizeNumber(r0[1]);
  return maybe == null; // if 2nd column isn't numeric, assume header
}

function isHeaderRowForLine(rows) {
  if (rows.length < 2) return false;
  const r0 = rows[0] || [];
  const n1 = normalizeNumber(r0[1]);
  const n2 = normalizeNumber(r0[2]);
  return n1 == null && n2 == null;
}

function parseChartData({ chartType, data }) {
  const raw = String(data || '').trim();
  if (!raw)
    return {
      ok: false,
      errors: ['Data is leeg. Plak CSV/TSV data.'],
    };

  const delimiter = detectDelimiter(raw);
  const rows = parseDelimited(raw, delimiter);
  if (rows.length < 2) {
    return {
      ok: false,
      errors: [
        'Niet genoeg rijen. Voeg minstens 2 datarijen toe.',
      ],
    };
  }

  if (chartType === 'bar' || chartType === 'pie') {
    const hasHeader = isHeaderRowForBarOrPie(rows);
    const body = hasHeader ? rows.slice(1) : rows;
    const labels = [];
    const values = [];
    for (const r of body) {
      const label = String(r?.[0] ?? '').trim();
      const val = normalizeNumber(r?.[1]);
      if (!label && val == null) continue;
      labels.push(label || '');
      values.push(val);
    }

    const numeric = values.filter(
      (v) => typeof v === 'number'
    );
    if (labels.length < 2) {
      return {
        ok: false,
        errors: [
          'Niet genoeg datarijen. Voeg minstens 2 datapunten toe.',
        ],
      };
    }
    if (!numeric.length) {
      return {
        ok: false,
        errors: ['Geen numerieke waarden gevonden.'],
      };
    }
    if (chartType === 'pie' && numeric.some((v) => v < 0)) {
      return {
        ok: false,
        errors: [
          'Pie chart: negatieve waarden zijn niet toegestaan.',
        ],
      };
    }
    return {
      ok: true,
      kind: chartType,
      dataset: { labels, values },
    };
  }

  // line (1–2 series)
  const hasHeader = isHeaderRowForLine(rows);
  const header = hasHeader ? rows[0] : null;
  const body = hasHeader ? rows.slice(1) : rows;

  const x = [];
  const y1 = [];
  const y2 = [];
  let anyY2 = false;

  for (const r of body) {
    const xLabel = String(r?.[0] ?? '').trim();
    const v1 = normalizeNumber(r?.[1]);
    const v2 = normalizeNumber(r?.[2]);
    if (!xLabel && v1 == null && v2 == null) continue;
    x.push(xLabel || '');
    y1.push(v1);
    y2.push(v2);
    if (v2 != null) anyY2 = true;
  }

  if (x.length < 2) {
    return {
      ok: false,
      errors: [
        'Niet genoeg datapunten. Voeg minstens 2 punten toe.',
      ],
    };
  }
  const y1Count = y1.filter((v) => v != null).length;
  const y2Count = y2.filter((v) => v != null).length;
  if (y1Count < 2 && y2Count < 2) {
    return {
      ok: false,
      errors: [
        'Line chart vereist minstens 2 numerieke punten.',
      ],
    };
  }

  const series1Label = header?.[1]
    ? String(header[1]).trim()
    : '';
  const series2Label = header?.[2]
    ? String(header[2]).trim()
    : '';

  const dataset = anyY2
    ? { x, y1, y2, series1Label, series2Label }
    : { x, y1, series1Label };
  return { ok: true, kind: 'line', dataset };
}

function chartErrorHtml(errors) {
  const items = (errors || [])
    .map((e) => `<li>${esc(e)}</li>`)
    .join('');
  return `
    <div class="chart-error" role="note" aria-label="Chart errors">
      <div class="chart-error-title">Kan chart niet renderen</div>
      <ul class="chart-error-list">${items}</ul>
    </div>
  `;
}

function svgText(
  x,
  y,
  text,
  {
    anchor = 'start',
    cls = '',
    size = 22,
    opacity,
    transform,
  } = {}
) {
  const op =
    opacity != null ? ` opacity="${esc(opacity)}"` : '';
  const tr = transform
    ? ` transform="${esc(transform)}"`
    : '';
  return `<text x="${x}" y="${y}" text-anchor="${esc(
    anchor
  )}" class="${esc(
    cls
  )}" font-size="${size}"${op}${tr}>${esc(text)}</text>`;
}

function renderBarSvg(
  { labels, values },
  {
    showValues = false,
    xAxisLabel = '',
    yAxisLabel = '',
  } = {}
) {
  const W = 1600;
  const H = 620;
  const xLab = String(xAxisLabel || '').trim();
  const yLab = String(yAxisLabel || '').trim();
  const margin = {
    l: yLab ? 132 : 96,
    r: 40,
    t: 40,
    // Move chart slightly down on the slide: lower the bottom margin (baseline).
    b: xLab ? 100 : 76,
  };
  const pw = W - margin.l - margin.r;
  const ph = H - margin.t - margin.b;
  const baseY = margin.t + ph;

  const nums = values.map((v) => (v == null ? 0 : v));
  const maxV = Math.max(
    1,
    ...nums.filter((n) => Number.isFinite(n))
  );
  const ticks = makeTicks({
    min: 0,
    max: maxV,
    desired: 6,
    forceMinZero: true,
  });

  const n = labels.length || 1;
  // Prevent small bar charts (2–4) from stretching too wide: cap plot width and center it.
  const capPlotW = n <= 4 ? Math.min(pw, n * 260) : pw;
  const plotX = margin.l + (pw - capPlotW) / 2;
  const plotW = capPlotW;

  const step = plotW / n;
  const barW = step * 0.7;
  const x0 = plotX + (step - barW) / 2;

  let bars = '';
  for (let i = 0; i < n; i += 1) {
    const v = values[i];
    const val = v == null ? 0 : v;
    const h = (val / maxV) * ph;
    const x = x0 + i * step;
    const y = baseY - h;
    const xLabel = svgText(
      x + barW / 2,
      baseY + 40,
      truncateLabel(labels[i], 14),
      {
        anchor: 'middle',
        cls: 'chart-axis-label',
        size: 22,
        opacity: 0.85,
      }
    );
    const vLabel = showValues
      ? svgText(
          x + barW / 2,
          y - 10,
          v == null ? '' : String(v),
          {
            anchor: 'middle',
            cls: 'chart-value',
            size: 20,
            opacity: 0.9,
          }
        )
      : '';
    bars += `
      <g class="chart-frag">
        <rect class="chart-bar chart-slice-${
          i % 8
        }" x="${x}" y="${y}" width="${barW}" height="${h}"></rect>
        ${xLabel}
        ${vLabel}
      </g>
    `;
  }

  // Y ticks + faint gridlines
  let yTicks = '';
  for (const tv of ticks) {
    const y =
      baseY -
      (tv / (ticks[ticks.length - 1] || maxV || 1)) * ph;
    yTicks += `
      <line x1="${plotX}" y1="${y}" x2="${
      plotX + plotW
    }" y2="${y}" class="chart-grid"></line>
      ${svgText(plotX - 12, y + 7, formatTick(tv), {
        anchor: 'end',
        cls: 'chart-axis-label',
        size: 22,
        opacity: 0.78,
      })}
    `;
  }

  const axes = `
    ${yTicks}
    <line x1="${plotX}" y1="${baseY}" x2="${
    plotX + plotW
  }" y2="${baseY}" class="chart-axis"></line>
    <line x1="${plotX}" y1="${
    margin.t
  }" x2="${plotX}" y2="${baseY}" class="chart-axis"></line>
  `;

  const yTitleX = plotX - 78;
  const axisTitles = `
    ${
      xLab
        ? svgText(W / 2, H - 26, xLab, {
            anchor: 'middle',
            cls: 'chart-axis-title',
            size: 24,
            opacity: 0.85,
          })
        : ''
    }
    ${
      yLab
        ? svgText(yTitleX, margin.t + ph / 2, yLab, {
            anchor: 'middle',
            cls: 'chart-axis-title',
            size: 24,
            opacity: 0.85,
            transform: `rotate(-90 ${yTitleX} ${
              margin.t + ph / 2
            })`,
          })
        : ''
    }
  `;

  return `
    <svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Bar chart">
      ${axes}
      ${bars}
      ${axisTitles}
    </svg>
  `;
}

function prevValidIndex(arr, fromIdx) {
  const a = Array.isArray(arr) ? arr : [];
  for (let j = Number(fromIdx) - 1; j >= 0; j -= 1) {
    const v = a[j];
    if (v != null && Number.isFinite(v)) return j;
  }
  return -1;
}

function renderLineSvg(
  { x, y1, y2, series1Label, series2Label },
  {
    showValues = false,
    showLegend = false,
    xAxisLabel = '',
    yAxisLabel = '',
  } = {}
) {
  const W = 1600;
  const H = 620;
  const xLab = String(xAxisLabel || '').trim();
  const yLab = String(yAxisLabel || '').trim();
  const margin = {
    l: yLab ? 140 : 110,
    r: 48,
    t: 46,
    // Move chart slightly down on the slide: lower the bottom margin (baseline).
    b: xLab ? 100 : 76,
  };
  const pw = W - margin.l - margin.r;
  const ph = H - margin.t - margin.b;
  const baseY = margin.t + ph;

  const all = [];
  for (const v of y1 || []) if (v != null) all.push(v);
  for (const v of y2 || []) if (v != null) all.push(v);
  const minV = all.length ? Math.min(...all) : 0;
  const maxV = all.length ? Math.max(...all) : 1;
  // IMPORTANT: include 0 in the visible range so the x-axis baseline is at 0,
  // not at the minimum observed value (prevents "floating baseline" bugs).
  let yMin = Math.min(0, minV);
  let yMax = Math.max(0, maxV);
  if (yMax === yMin) {
    yMin -= 0.5;
    yMax += 0.5;
  }
  const range = yMax - yMin || 1;
  const yTicks = makeTicks({
    min: yMin,
    max: yMax,
    desired: 6,
    forceMinZero: yMin >= 0,
  });

  const n = Math.max(2, (x || []).length);
  const step = pw / (n - 1);
  const toX = (i) => margin.l + i * step;
  const toY = (v) =>
    margin.t + ((yMax - v) / (yMax - yMin || range)) * ph;
  const axisY = toY(0);

  // Step-by-step friendly: render per-point fragments (segments + markers + tick label).
  const stride = (x || []).length > 10 ? 2 : 1;
  const valueStride = (x || []).length > 12 ? 2 : 1;
  let frags = '';
  for (let i = 0; i < (x || []).length; i += 1) {
    let frag = '';

    const v1 = y1?.[i];
    const v2 = y2?.[i];
    const has1 = v1 != null && Number.isFinite(v1);
    const has2 = v2 != null && Number.isFinite(v2);
    if (!has1 && !has2) continue;

    // X tick label appears with the point(s).
    if (i % stride === 0 || i === (x || []).length - 1) {
      frag += svgText(
        toX(i),
        axisY + 44,
        truncateLabel(x[i], 10),
        {
          anchor: 'middle',
          cls: 'chart-axis-label',
          size: 22,
          opacity: 0.85,
        }
      );
    }

    if (has1) {
      const p = prevValidIndex(y1, i);
      if (p >= 0) {
        frag += `<path class="chart-line chart-line-1" d="M ${toX(
          p
        )} ${toY(y1[p])} L ${toX(i)} ${toY(
          v1
        )}" fill="none"></path>`;
      }
      frag += `<circle class="chart-point chart-point-1" cx="${toX(
        i
      )}" cy="${toY(v1)}" r="6"></circle>`;
      if (
        showValues &&
        (i % valueStride === 0 ||
          i === (x || []).length - 1)
      ) {
        frag += svgText(toX(i), toY(v1) - 14, String(v1), {
          anchor: 'middle',
          cls: 'chart-value',
          size: 20,
          opacity: 0.9,
        });
      }
    }
    if (has2) {
      const p = prevValidIndex(y2, i);
      if (p >= 0) {
        frag += `<path class="chart-line chart-line-2" d="M ${toX(
          p
        )} ${toY(y2[p])} L ${toX(i)} ${toY(
          v2
        )}" fill="none"></path>`;
      }
      frag += `<circle class="chart-point chart-point-2" cx="${toX(
        i
      )}" cy="${toY(v2)}" r="6"></circle>`;
      if (
        showValues &&
        (i % valueStride === 0 ||
          i === (x || []).length - 1)
      ) {
        frag += svgText(toX(i), toY(v2) + 26, String(v2), {
          anchor: 'middle',
          cls: 'chart-value',
          size: 20,
          opacity: 0.9,
        });
      }
    }

    frags += `<g class="chart-frag">${frag}</g>`;
  }

  const axes = `
    ${yTicks
      .map((tv) => {
        const y = toY(tv);
        return `
          <line x1="${margin.l}" y1="${y}" x2="${
          W - margin.r
        }" y2="${y}" class="chart-grid"></line>
          ${svgText(margin.l - 14, y + 7, formatTick(tv), {
            anchor: 'end',
            cls: 'chart-axis-label',
            size: 22,
            opacity: 0.78,
          })}
        `;
      })
      .join('')}
    <line x1="${margin.l}" y1="${axisY}" x2="${
    W - margin.r
  }" y2="${axisY}" class="chart-axis"></line>
    <line x1="${margin.l}" y1="${margin.t}" x2="${
    margin.l
  }" y2="${baseY}" class="chart-axis"></line>
  `;

  const axisTitles = `
    ${
      xLab
        ? svgText(W / 2, H - 26, xLab, {
            anchor: 'middle',
            cls: 'chart-axis-title',
            size: 24,
            opacity: 0.85,
          })
        : ''
    }
    ${
      yLab
        ? svgText(margin.l - 92, margin.t + ph / 2, yLab, {
            anchor: 'middle',
            cls: 'chart-axis-title',
            size: 24,
            opacity: 0.85,
            transform: `rotate(-90 ${margin.l - 92} ${
              margin.t + ph / 2
            })`,
          })
        : ''
    }
  `;

  return `
    <svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Line chart">
      ${axes}
      ${frags}
      ${axisTitles}
    </svg>
  `;
}

function polarToCartesian(cx, cy, r, angle) {
  const a = (angle - 90) * (Math.PI / 180);
  return {
    x: cx + r * Math.cos(a),
    y: cy + r * Math.sin(a),
  };
}

function describeArc(cx, cy, r, startAngle, endAngle) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArcFlag =
    endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArcFlag} 0 ${end.x} ${end.y} Z`;
}

function pieEntriesFromDataset({ labels, values }) {
  const nums = (values || []).map((v) =>
    v == null ? 0 : Math.max(0, v)
  );
  const total = nums.reduce((a, b) => a + b, 0) || 1;
  return (labels || [])
    .map((label, i) => ({
      label: String(label || '').trim(),
      v: nums[i] || 0,
      frac: (nums[i] || 0) / total,
    }))
    .filter((e) => e.v > 0);
}

function pieLabelInvertClass(i, palette) {
  const pal = Array.isArray(palette) ? palette : [];
  const c = pal.length ? pal[i % pal.length] : null;
  return shouldUseLightText(c) ? ' is-invert' : '';
}

function renderPieSvg(
  { labels, values },
  {
    showLegend = true,
    pieLabelMode = 'percent',
    palette = null,
  } = {}
) {
  const W = 1600;
  const H = 620;
  // Center the pie; legend is rendered in HTML above the chart (not inside SVG).
  const cx = 800;
  // Keep geometry safely inside the viewBox so it never clips at the bottom.
  const cy = 310;
  const r = 280;

  const entries = pieEntriesFromDataset({ labels, values });
  const total =
    entries.reduce((a, b) => a + (b?.v || 0), 0) || 1;

  let angle = 0;
  let frags = '';
  for (let i = 0; i < entries.length; i += 1) {
    const e = entries[i];
    const frac = e.v / total;
    const next = angle + frac * 360;
    const d = describeArc(cx, cy, r, angle, next);

    let frag = `<path class="chart-slice chart-slice-${
      i % 8
    }" d="${esc(d)}"></path>`;
    if (pieLabelMode !== 'none') {
      const mid = angle + (next - angle) / 2;
      const p = polarToCartesian(cx, cy, r * 0.7, mid);
      const pct = Math.round(frac * 100);
      const label =
        pieLabelMode === 'value'
          ? String(e.v)
          : pieLabelMode === 'both'
          ? `${e.v} (${pct}%)`
          : `${pct}%`;
      frag += svgText(p.x, p.y, label, {
        anchor: 'middle',
        cls: `chart-pie-label${pieLabelInvertClass(i, palette)}`,
        size: 22,
        opacity: 0.92,
      });
    }

    frags += `<g class="chart-frag">${frag}</g>`;
    angle = next;
  }

  return `
    <svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Pie chart">
      ${frags}
    </svg>
  `;
}

function chartSummary(parsed) {
  if (!parsed?.ok) return '';
  if (parsed.kind === 'bar' || parsed.kind === 'pie') {
    const { labels, values } = parsed.dataset;
    const pairs = labels
      .map((l, i) => ({
        l: String(l || '').trim(),
        v: values[i],
      }))
      .filter((p) => typeof p.v === 'number');
    pairs.sort((a, b) => b.v - a.v);
    const top = pairs[0];
    if (!top) return '';
    return `${parsed.kind} chart met ${pairs.length} punten. Hoogste: ${top.l} (${top.v}).`;
  }
  if (parsed.kind === 'line') {
    const all = [];
    for (const v of parsed.dataset.y1 || [])
      if (v != null) all.push(v);
    for (const v of parsed.dataset.y2 || [])
      if (v != null) all.push(v);
    if (!all.length) return '';
    const min = Math.min(...all);
    const max = Math.max(...all);
    return `Line chart met ${parsed.dataset.x.length} punten. Min: ${min}. Max: ${max}.`;
  }
  return '';
}

export default {
  label: 'Chart',
  fields: [
    {
      key: 'title',
      label: 'Titel',
      type: 'string',
      required: true,
      maxLength: 120,
    },
    {
      key: 'subtitle',
      label: 'Subtitel',
      type: 'string',
      required: false,
      maxLength: 220,
    },
    {
      key: 'chartType',
      label: 'Chart type',
      type: 'enum',
      required: true,
      options: ['bar', 'line', 'pie'],
    },
    {
      key: 'data',
      label: 'Data (CSV/TSV)',
      type: 'markdown', // rendered as textarea in editor; validation treats as string
      required: true,
      maxLength: 20000,
    },
    {
      key: 'xLabel',
      label: 'X label',
      type: 'string',
      required: false,
      maxLength: 80,
    },
    {
      key: 'yLabel',
      label: 'Y label',
      type: 'string',
      required: false,
      maxLength: 80,
    },
    {
      key: 'series1Label',
      label: 'Serie 1 naam (legend)',
      type: 'string',
      required: false,
      maxLength: 80,
    },
    {
      key: 'series2Label',
      label: 'Serie 2 naam (legend)',
      type: 'string',
      required: false,
      maxLength: 80,
    },
    {
      key: 'showLegend',
      label: 'Legenda',
      type: 'enum',
      required: false,
      options: ['yes', 'no'],
    },
    {
      key: 'showValues',
      label: 'Waarden tonen',
      type: 'enum',
      required: false,
      options: ['yes', 'no'],
    },
    {
      key: 'pieLabelMode',
      label: 'Pie labels',
      type: 'enum',
      required: false,
      options: ['none', 'value', '%', 'both'],
    },
    {
      key: 'background',
      label: 'Achtergrond',
      type: 'enum',
      required: false,
      options: ['lime', 'mist'],
    },
  ],
  defaults: {
    title: 'Nieuwe chart',
    subtitle: '',
    chartType: 'bar',
    data: 'Label,Value\nA,10\nB,25\nC,15',
    xLabel: '',
    yLabel: '',
    series1Label: '',
    series2Label: '',
    showLegend: 'yes',
    showValues: 'no',
    pieLabelMode: '%',
    background: 'lime',
  },
  renderHtml: (content, slide, ctx) => {
    const bg = bgClass(content?.background);
    const chartType = String(content?.chartType || 'bar');
    const parsed = parseChartData({
      chartType,
      data: content?.data || '',
    });
    const theme =
      ctx?.theme && typeof ctx.theme === 'object'
        ? ctx.theme
        : null;
    const palette = themeChartPalette(theme);

    const title = esc(content?.title);
    const subtitle = String(content?.subtitle || '').trim();

    const showValues =
      String(content?.showValues || 'no') === 'yes';
    const showLegendRaw = String(
      content?.showLegend || ''
    ).trim();
    const xAxisLabel = String(content?.xLabel || '').trim();
    const yAxisLabel = String(content?.yLabel || '').trim();

    const showLegend =
      showLegendRaw === 'yes'
        ? true
        : showLegendRaw === 'no'
        ? false
        : chartType === 'line'
        ? !!parsed?.dataset?.y2
        : chartType === 'pie';

    let svg = '';
    let legendHtml = '';
    if (!parsed.ok) {
      svg = chartErrorHtml(parsed.errors);
    } else if (parsed.kind === 'bar') {
      svg = renderBarSvg(parsed.dataset, {
        showValues,
        xAxisLabel,
        yAxisLabel,
      });
    } else if (parsed.kind === 'line') {
      const ds = parsed.dataset || {};
      // Override series labels if user provided explicit labels.
      const s1 = String(content?.series1Label || '').trim();
      const s2 = String(content?.series2Label || '').trim();
      const series1Name =
        s1 || ds.series1Label || 'Serie 1';
      const series2Name =
        s2 || ds.series2Label || 'Serie 2';
      const hasY2 =
        Array.isArray(ds?.y2) &&
        ds.y2.some((v) => v != null);
      if (showLegend) {
        legendHtml = `
          <div class="chart-legend-block" aria-label="Legenda">
            <div class="chart-legend-item">
              <span class="chart-legend-swatch chart-swatch-1" aria-hidden="true"></span>
              <span class="chart-legend-name">${esc(
                series1Name
              )}</span>
            </div>
            ${
              hasY2
                ? `
              <div class="chart-legend-item">
                <span class="chart-legend-swatch chart-swatch-2" aria-hidden="true"></span>
                <span class="chart-legend-name">${esc(
                  series2Name
                )}</span>
              </div>
            `
                : ''
            }
          </div>
        `;
      }
      svg = renderLineSvg(
        {
          ...ds,
          series1Label: series1Name,
          series2Label: series2Name,
        },
        { showLegend, showValues, xAxisLabel, yAxisLabel }
      );
    } else if (parsed.kind === 'pie') {
      const pieLabelModeRaw = String(
        content?.pieLabelMode || ''
      ).trim();
      // Back-compat: older slides may store "percent"
      const pieLabelModeNormalized =
        pieLabelModeRaw === 'percent'
          ? '%'
          : pieLabelModeRaw;
      // Make "Waarden tonen" apply to pie:
      // - if off: hide labels regardless of pieLabelMode
      // - if on: show labels using pieLabelMode (default: %)
      const pieLabelMode = !showValues
        ? 'none'
        : pieLabelModeNormalized === 'none' ||
          pieLabelModeNormalized === 'value' ||
          pieLabelModeNormalized === '%' ||
          pieLabelModeNormalized === 'both'
        ? pieLabelModeNormalized
        : '%';
      svg = renderPieSvg(parsed.dataset, {
        showLegend,
        pieLabelMode,
        palette,
      });
      if (showLegend) {
        const entries = pieEntriesFromDataset(
          parsed.dataset
        );
        const items = entries
          .map(
            (e, i) => `
              <div class="chart-legend-item">
                <span class="chart-legend-swatch chart-slice-${
                  i % 8
                }" aria-hidden="true"></span>
                <span class="chart-legend-name">${esc(
                  truncateLabel(e.label, 40)
                )}</span>
              </div>
            `
          )
          .join('');
        legendHtml = `
          <div class="chart-legend-block" aria-label="Legenda">
            ${items}
          </div>
        `;
      }
    } else {
      svg = chartErrorHtml(['Onbekend chart type.']);
    }

    const desc = chartSummary(parsed) || '';
    const a11yTitle = title || 'Chart';

    // Note: we keep SVG inline for export safety.
    return `
      <div class="slide slide-chart ${bg}" data-chart-type="${esc(
        chartType
      )}">
        <div class="slide-inner">
          <div class="chart-header">
            <div class="chart-title-row">
              <h2 class="chart-title">${title}</h2>
            </div>
            ${
              subtitle
                ? `<div class="chart-subtitle">${esc(
                    subtitle
                  )}</div>`
                : ''
            }
          </div>
          ${legendHtml}
          <div class="chart-area" role="group" aria-label="${esc(
            a11yTitle
          )}">
            <div class="sr-only">
              <div>${esc(a11yTitle)}</div>
              ${desc ? `<div>${esc(desc)}</div>` : ''}
            </div>
            ${svg}
          </div>
        </div>
      </div>
    `;
  },
};
