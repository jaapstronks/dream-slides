export function renderChartSlideForm({
  h,
  form,
  slide,
  add,
  used,
  fieldByKey,
  renderField,
  fieldGrid,
  markDirty,
  rerenderEditor,
  scheduleUiRefresh,
} = {}) {
  add('title');
  add('subtitle');
  add('chartType');

  // Custom data editor: textarea + import button + chart-type specific help.
  used.add('data');
  const dataWrap = h('div', { class: 'stack' });
  dataWrap.append(h('div', { class: 'field-label', text: 'Data (CSV/TSV)' }));

  const btnRow = h('div', {
    class: 'row',
    style: 'gap:10px; flex-wrap:wrap; align-items:center',
  });
  const fileInput = h('input', {
    type: 'file',
    accept: '.csv,text/csv',
    style: 'display:none',
  });
  const btnImport = h('button', {
    class: 'btn btn-secondary',
    text: 'Importeer CSV',
    onclick: () => fileInput.click(),
  });
  const btnExample = h('button', {
    class: 'btn btn-secondary',
    text: 'Voorbeeld',
    onclick: () => {
      const ct = String(slide.content?.chartType || 'bar');
      slide.content.data =
        ct === 'line'
          ? 'X,Serie 1,Serie 2\nJan,12,8\nFeb,18,11\nMar,15,9'
          : ct === 'pie'
          ? 'Label,Value\nA,10\nB,25\nC,15'
          : 'Label,Value\nA,10\nB,25\nC,15';
      markDirty?.();
      rerenderEditor?.();
      scheduleUiRefresh?.();
    },
  });
  btnRow.append(btnImport, btnExample, fileInput);
  dataWrap.append(btnRow);

  const ta = h('textarea', {
    class: 'form-input',
    style: 'min-height:220px; resize:vertical',
  });
  ta.value = slide.content?.data || '';
  ta.addEventListener('input', () => {
    slide.content.data = ta.value;
    markDirty?.();
    scheduleUiRefresh?.();
  });

  fileInput.addEventListener('change', async () => {
    const f = fileInput.files?.[0];
    if (!f) return;
    try {
      const text = await f.text();
      slide.content.data = text;
      markDirty?.();
      rerenderEditor?.();
      scheduleUiRefresh?.();
    } catch {
      // ignore
    } finally {
      // allow re-selecting same file
      fileInput.value = '';
    }
  });

  const ct = String(slide.content?.chartType || 'bar');
  const help =
    ct === 'line'
      ? 'Plak TSV (uit Sheets/Excel) of CSV.\nLine formaat: X, Serie 1, optioneel Serie 2.\nGebruik de header (eerste rij) om serie-namen te zetten, of vul “Serie 1 naam (legend)” / “Serie 2 naam (legend)” in.\nVoorbeeld:\nX,Revenue,Cost\nJan,12,8\nFeb,18,11'
      : 'Plak TSV (uit Sheets/Excel) of CSV.\nBar/Pie formaat: Label, Value.\nVoorbeeld:\nLabel,Value\nA,10\nB,25\nC,15';
  dataWrap.append(ta, h('div', { class: 'help', text: help }));
  form.append(dataWrap);

  const bgField = fieldByKey.get('background');
  const showValuesField = fieldByKey.get('showValues');
  const showLegendField = fieldByKey.get('showLegend');
  const pieLabelModeField = fieldByKey.get('pieLabelMode');
  if (bgField || showValuesField || showLegendField) {
    used.add('background');
    used.add('showValues');
    used.add('showLegend');
    used.add('pieLabelMode');
    const bgEl = bgField ? renderField(bgField) : null;
    const svEl =
      showValuesField && ct === 'bar' ? renderField(showValuesField) : null;
    const slEl = showLegendField ? renderField(showLegendField) : null;
    const plEl =
      pieLabelModeField && ct === 'pie' ? renderField(pieLabelModeField) : null;
    const row = fieldGrid(
      [bgEl, ct === 'pie' ? plEl : svEl, ct === 'line' || ct === 'pie' ? slEl : null].filter(
        Boolean
      ),
      3
    );
    if (row) form.append(row);
  }

  // Only show line-specific fields when needed.
  if (ct === 'line') {
    add('xLabel');
    add('yLabel');
    add('series1Label');
    add('series2Label');
  } else if (ct === 'bar') {
    add('xLabel');
    add('yLabel');
  }
}


