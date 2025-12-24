import { parseMarkdownTable } from '../../../../../shared/markdown.js';
import { t } from '../../../../lib/ui-i18n.js';

const MAX_COLS = 10;
const MAX_ROWS = 40;

function clampInt(n, min, max) {
  const x = Number(n);
  if (Number.isNaN(x)) return min;
  return Math.max(min, Math.min(max, Math.floor(x)));
}

function ensureTableContent(slide) {
  if (!slide.content || typeof slide.content !== 'object') slide.content = {};
  if (!Array.isArray(slide.content.rows)) slide.content.rows = [];
  const c = clampInt(slide.content.colCount || 4, 1, MAX_COLS);
  slide.content.colCount = String(c);
  if (slide.content.headerRow !== 'off') slide.content.headerRow = 'on';
}

function normalizeRows(slide, colCount) {
  const rows = Array.isArray(slide.content?.rows) ? slide.content.rows : [];
  const out = rows
    .filter((r) => r && typeof r === 'object')
    .slice(0, MAX_ROWS)
    .map((r) => {
      const row = {};
      for (let c = 1; c <= colCount; c += 1) {
        const k = `c${c}`;
        row[k] = typeof r?.[k] === 'string' ? r[k] : '';
      }
      return row;
    });
  slide.content.rows = out;
  return out;
}

function emptyRow(colCount) {
  const row = {};
  for (let c = 1; c <= colCount; c += 1) row[`c${c}`] = '';
  return row;
}

function colLabel(i) {
  // 1 -> A, 2 -> B, ... 26 -> Z, 27 -> AA (not needed with MAX_COLS=10, but cheap).
  let n = Math.max(1, Number(i) || 1);
  let s = '';
  while (n > 0) {
    n -= 1;
    s = String.fromCharCode(65 + (n % 26)) + s;
    n = Math.floor(n / 26);
  }
  return s;
}

function tableToMarkdown({ header, rows, colCount }) {
  const cols = Math.max(1, Math.min(MAX_COLS, Number(colCount) || 1));
  const h = Array.from({ length: cols }, (_v, idx) => header?.[idx] || '');
  const sep = Array.from({ length: cols }, () => '---');
  const body = (rows || []).map((r) =>
    Array.from({ length: cols }, (_v, idx) => r?.[idx] || '')
  );
  const line = (cells) => `| ${cells.map((c) => String(c || '').trim()).join(' | ')} |`;
  return [line(h), line(sep), ...body.map(line)].join('\n');
}

export function renderTableSlideForm({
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
  ensureTableContent(slide);

  add('title');
  add('caption');

  // Compact controls row: header + background (and keep the schema fields "used")
  const headerField = fieldByKey.get('headerRow');
  const bgField = fieldByKey.get('background');
  if (headerField || bgField) {
    used.add('headerRow');
    used.add('background');
    const hEl = headerField ? renderField(headerField) : null;
    const bgEl = bgField ? renderField(bgField) : null;
    const row = fieldGrid([hEl, bgEl], 2);
    if (row) form.append(row);
  }

  // Custom table editor UI (rows + cols).
  used.add('rows');
  used.add('colCount');

  const colCount = clampInt(slide.content.colCount || 4, 1, MAX_COLS);
  slide.content.colCount = String(colCount);
  const rows = normalizeRows(slide, colCount);
  if (rows.length === 0) rows.push(emptyRow(colCount));

  const wrap = h('div', { class: 'stack table-editor' });
  wrap.append(
    h('div', { class: 'field-label', text: t('editor.table.title', 'Table') })
  );

  const actions = h('div', { class: 'row is-wrap table-editor-actions' });
  const btnAddRow = h('button', {
    class: 'btn btn-secondary',
    text: t('editor.table.addRow', '+ Row'),
    disabled: rows.length >= MAX_ROWS,
    onclick: () => {
      slide.content.rows.push(emptyRow(colCount));
      markDirty?.();
      rerenderEditor?.();
      scheduleUiRefresh?.();
    },
  });
  const btnAddCol = h('button', {
    class: 'btn btn-secondary',
    text: t('editor.table.addCol', '+ Column'),
    disabled: colCount >= MAX_COLS,
    onclick: () => {
      const next = Math.min(MAX_COLS, colCount + 1);
      slide.content.colCount = String(next);
      for (const r of slide.content.rows || []) {
        if (!r || typeof r !== 'object') continue;
        const k = `c${next}`;
        if (typeof r[k] !== 'string') r[k] = '';
      }
      markDirty?.();
      rerenderEditor?.();
      scheduleUiRefresh?.();
    },
  });
  const btnRemoveRow = h('button', {
    class: 'btn btn-secondary',
    text: t('editor.table.removeRow', '− Row'),
    disabled: rows.length <= 1,
    onclick: () => {
      if ((slide.content.rows || []).length <= 1) return;
      slide.content.rows.pop();
      markDirty?.();
      rerenderEditor?.();
      scheduleUiRefresh?.();
    },
  });
  const btnRemoveCol = h('button', {
    class: 'btn btn-secondary',
    text: t('editor.table.removeCol', '− Column'),
    disabled: colCount <= 1,
    onclick: () => {
      const next = Math.max(1, colCount - 1);
      slide.content.colCount = String(next);
      for (const r of slide.content.rows || []) {
        if (!r || typeof r !== 'object') continue;
        for (let c = next + 1; c <= MAX_COLS; c += 1) delete r[`c${c}`];
      }
      markDirty?.();
      rerenderEditor?.();
      scheduleUiRefresh?.();
    },
  });

  actions.append(
    btnAddRow,
    btnRemoveRow,
    btnAddCol,
    btnRemoveCol,
    h('div', {
      class: 'pill',
      text: t('editor.table.count', '{rows} rows · {cols} columns', {
        rows: rows.length,
        cols: colCount,
      }),
    })
  );
  wrap.append(actions);

  const table = h('table', { class: 'table-editor-grid', role: 'grid' });

  const thead = h('thead');
  const hr = h('tr');
  hr.append(h('th', { class: 'table-editor-corner', text: '' }));
  for (let c = 1; c <= colCount; c += 1) {
    hr.append(
      h('th', {
        class: 'table-editor-colhead',
        text: colLabel(c),
        title: t('editor.table.colTitle', 'Column {col}', { col: colLabel(c) }),
      })
    );
  }
  hr.append(h('th', { class: 'table-editor-corner', text: '' }));
  thead.append(hr);
  table.append(thead);

  const tbody = h('tbody');
  const headerEnabled = String(slide.content.headerRow || 'on') !== 'off';

  for (let rIdx = 0; rIdx < rows.length; rIdx += 1) {
    const tr = h('tr', {
      class:
        headerEnabled && rIdx === 0 ? 'is-header-row' : '',
    });
    tr.append(
      h('th', {
        class: 'table-editor-rowhead',
        text:
          headerEnabled && rIdx === 0
            ? t('editor.table.headerRow', 'Header')
            : String(rIdx + 1),
        title:
          headerEnabled && rIdx === 0
            ? t(
                'editor.table.headerRowHelp',
                'Header row (rendered as <th>)'
              )
            : t('editor.table.rowTitle', 'Row {n}', { n: rIdx + 1 }),
      })
    );

    for (let c = 1; c <= colCount; c += 1) {
      const k = `c${c}`;
      const input = h('input', {
        class: 'form-input table-editor-cell',
        type: 'text',
        value: rows[rIdx]?.[k] || '',
        placeholder:
          headerEnabled && rIdx === 0
            ? t('editor.table.headerCell', 'Header {col}', { col: colLabel(c) })
            : '',
        oninput: (e) => {
          const v = e?.target?.value ?? '';
          slide.content.rows[rIdx][k] = String(v);
          markDirty?.();
          scheduleUiRefresh?.();
        },
      });
      tr.append(h('td', { class: 'table-editor-td' }, [input]));
    }

    tr.append(
      h('td', { class: 'table-editor-actions-td' }, [
        h('button', {
          class: 'btn btn-danger is-compact-sm',
          text: '×',
          title: t('editor.table.deleteRow', 'Delete row {n}', { n: rIdx + 1 }),
          disabled: rows.length <= 1,
          onclick: () => {
            if ((slide.content.rows || []).length <= 1) return;
            slide.content.rows.splice(rIdx, 1);
            markDirty?.();
            rerenderEditor?.();
            scheduleUiRefresh?.();
          },
        }),
      ])
    );

    tbody.append(tr);
  }
  table.append(tbody);
  wrap.append(table);

  // Import from markdown
  const importWrap = h('details', { class: 'table-editor-import' });
  importWrap.append(
    h('summary', { text: t('editor.table.importTitle', 'Import from Markdown table') })
  );
  const ta = h('textarea', { class: 'form-input form-textarea-md' });
  ta.placeholder =
    '| Col A | Col B |\n| --- | --- |\n| Val 1 | Val 2 |';

  const importActions = h('div', { class: 'row is-wrap' });
  importActions.append(
    h('button', {
      class: 'btn btn-secondary',
      text: t('editor.table.import', 'Import'),
      onclick: async () => {
        const parsed = parseMarkdownTable(ta.value || '');
        if (!parsed) {
          alert(t('editor.table.importNotFound', 'No Markdown table found.'));
          return;
        }
        const cols = clampInt(parsed.colCount, 1, MAX_COLS);
        slide.content.colCount = String(cols);
        slide.content.headerRow = 'on';

        const newRows = [];
        const header = Array.from({ length: cols }, (_v, idx) =>
          parsed.header?.[idx] == null ? '' : String(parsed.header[idx])
        );
        newRows.push(
          Object.fromEntries(
            header.map((v, idx) => [`c${idx + 1}`, v])
          )
        );
        for (const r of parsed.rows || []) {
          const cells = Array.from({ length: cols }, (_v, idx) =>
            r?.[idx] == null ? '' : String(r[idx])
          );
          newRows.push(
            Object.fromEntries(
              cells.map((v, idx) => [`c${idx + 1}`, v])
            )
          );
        }
        slide.content.rows = newRows.slice(0, MAX_ROWS);
        markDirty?.();
        rerenderEditor?.();
        scheduleUiRefresh?.();
      },
    }),
    h('button', {
      class: 'btn btn-secondary',
      text: t('editor.table.copyMarkdown', 'Copy as Markdown'),
      onclick: async () => {
        const cols = clampInt(slide.content.colCount || 1, 1, MAX_COLS);
        const headerOn = String(slide.content.headerRow || 'on') !== 'off';
        const rs = normalizeRows(slide, cols);
        const header = headerOn && rs.length ? rs[0] : emptyRow(cols);
        const body = headerOn ? rs.slice(1) : rs;
        const md = tableToMarkdown({
          header: Array.from({ length: cols }, (_v, idx) => header[`c${idx + 1}`] || ''),
          rows: body.map((row) =>
            Array.from({ length: cols }, (_v, idx) => row[`c${idx + 1}`] || '')
          ),
          colCount: cols,
        });
        try {
          await navigator.clipboard.writeText(md);
          alert(t('editor.table.copied', 'Markdown table copied to clipboard.'));
        } catch {
          alert(md);
        }
      },
    })
  );
  importWrap.append(
    ta,
    importActions,
    h('div', {
      class: 'help',
      text:
        t(
          'editor.table.tip',
          'Tip: paste directly from Sheets/Excel as a Markdown pipe-table, or use a table from a content slide.'
        ),
    })
  );
  wrap.append(importWrap);

  form.append(wrap);
}


