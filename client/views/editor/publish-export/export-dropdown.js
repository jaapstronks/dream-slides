export function createExportDropdown({
  h,
  pres,
  id,
  buildExportUrl,
  normalizeLang,
  otherLang,
  hasLangVersion,
} = {}) {
  const exportDetails = h('details', { class: 'dropdown' });
  const exportSummary = h(
    'summary',
    {
      class: 'btn btn-secondary dropdown-trigger',
      title: 'Exporteren',
    },
    [
      h('span', { text: 'Exporteren' }),
      h('span', {
        class: 'dropdown-caret',
        text: '▾',
        'aria-hidden': 'true',
      }),
    ]
  );

  const menu = h('div', { class: 'dropdown-menu' }, [
    h('div', {
      class: 'help',
      style: 'padding: 8px 10px; opacity: 0.8;',
      text: (() => {
        const lang = normalizeLang(pres?.i18n?.active) || 'nl';
        return `Export (${lang === 'nl' ? 'NL' : 'EN'})`;
      })(),
    }),
    h('button', {
      class: 'dropdown-item',
      type: 'button',
      text: 'Tekst printen',
      onclick: () => {
        exportDetails.open = false;
        const lang = normalizeLang(pres?.i18n?.active) || 'nl';
        window.open(
          buildExportUrl(`/api/presentations/${id}/export/pdf`, lang),
          '_blank',
          'noopener,noreferrer'
        );
      },
    }),
    h('button', {
      class: 'dropdown-item',
      type: 'button',
      text: 'PDF',
      onclick: () => {
        exportDetails.open = false;
        const lang = normalizeLang(pres?.i18n?.active) || 'nl';
        window.open(
          buildExportUrl(`/api/presentations/${id}/export/pdf-slides`, lang),
          '_blank',
          'noopener,noreferrer'
        );
      },
    }),
    h('button', {
      class: 'dropdown-item',
      type: 'button',
      text: 'PNG',
      onclick: () => {
        exportDetails.open = false;
        const lang = normalizeLang(pres?.i18n?.active) || 'nl';
        window.open(
          buildExportUrl(`/api/presentations/${id}/export/png`, lang),
          '_blank',
          'noopener,noreferrer'
        );
      },
    }),
    h('button', {
      class: 'dropdown-item',
      type: 'button',
      text: 'HTML',
      onclick: () => {
        exportDetails.open = false;
        const lang = normalizeLang(pres?.i18n?.active) || 'nl';
        location.href = buildExportUrl(`/api/presentations/${id}/export/html`, lang);
      },
    }),
    h('button', {
      class: 'dropdown-item',
      type: 'button',
      text: 'JSON',
      onclick: () => {
        exportDetails.open = false;
        const lang = normalizeLang(pres?.i18n?.active) || 'nl';
        location.href = buildExportUrl(`/api/presentations/${id}/export/json`, lang);
      },
    }),
    (() => {
      const lang = normalizeLang(pres?.i18n?.active) || 'nl';
      const other = otherLang(lang);
      const hasOther = hasLangVersion(pres, other);
      if (!hasOther) return h('div', { style: 'display:none' });
      return h('div', {}, [
        h('div', { class: 'dropdown-sep' }),
        h('div', {
          class: 'help',
          style: 'padding: 8px 10px; opacity: 0.8;',
          text: `Export (${other === 'nl' ? 'NL' : 'EN'})`,
        }),
        h('button', {
          class: 'dropdown-item',
          type: 'button',
          text: 'Tekst printen',
          onclick: () => {
            exportDetails.open = false;
            window.open(
              buildExportUrl(`/api/presentations/${id}/export/pdf`, other),
              '_blank',
              'noopener,noreferrer'
            );
          },
        }),
        h('button', {
          class: 'dropdown-item',
          type: 'button',
          text: 'PDF',
          onclick: () => {
            exportDetails.open = false;
            window.open(
              buildExportUrl(`/api/presentations/${id}/export/pdf-slides`, other),
              '_blank',
              'noopener,noreferrer'
            );
          },
        }),
        h('button', {
          class: 'dropdown-item',
          type: 'button',
          text: 'PNG',
          onclick: () => {
            exportDetails.open = false;
            window.open(
              buildExportUrl(`/api/presentations/${id}/export/png`, other),
              '_blank',
              'noopener,noreferrer'
            );
          },
        }),
        h('button', {
          class: 'dropdown-item',
          type: 'button',
          text: 'HTML',
          onclick: () => {
            exportDetails.open = false;
            location.href = buildExportUrl(`/api/presentations/${id}/export/html`, other);
          },
        }),
        h('button', {
          class: 'dropdown-item',
          type: 'button',
          text: 'JSON',
          onclick: () => {
            exportDetails.open = false;
            location.href = buildExportUrl(`/api/presentations/${id}/export/json`, other);
          },
        }),
      ]);
    })(),
  ]);

  exportDetails.append(exportSummary, menu);

  const onDocClick = (e) => {
    if (!exportDetails.open) return;
    if (exportDetails.contains(e.target)) return;
    exportDetails.open = false;
  };
  const onDocKey = (e) => {
    if (e.key === 'Escape' && exportDetails.open) exportDetails.open = false;
  };
  document.addEventListener('click', onDocClick);
  document.addEventListener('keydown', onDocKey);

  const detach = () => {
    document.removeEventListener('click', onDocClick);
    document.removeEventListener('keydown', onDocKey);
  };

  return { exportEl: exportDetails, detach };
}


