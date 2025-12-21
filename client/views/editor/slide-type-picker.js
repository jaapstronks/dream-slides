export function createSlideTypePicker({
  h,
  SLIDE_TYPES,
  theme,
  insertSlide,
  openAiAppendWizard,
} = {}) {
  const iconStyleForType = (type) => {
    if (String(type || '').startsWith('stock-'))
      return 'background: rgba(212, 230, 0, 0.18); border-color: rgba(212, 230, 0, 0.28); color: rgba(255, 255, 255, 0.92);';
    if (type === 'chapter-title-slide')
      return 'background: rgba(56, 92, 92, 0.22); border-color: rgba(56, 92, 92, 0.3); color: rgba(255, 255, 255, 0.92);';
    if (type === 'card-stack-slide')
      return 'background: rgba(142, 168, 162, 0.18); border-color: rgba(142, 168, 162, 0.26); color: rgba(255, 255, 255, 0.92);';
    if (type === 'image-slide' || type === 'image-text-slide')
      return 'background: rgba(120, 160, 255, 0.16); border-color: rgba(120, 160, 255, 0.24); color: rgba(255, 255, 255, 0.92);';
    if (type === 'split-partner-title-slide')
      return 'background: rgba(255, 255, 255, 0.12); border-color: rgba(255, 255, 255, 0.18); color: rgba(255, 255, 255, 0.92);';
    return 'background: rgba(255, 255, 255, 0.1); border-color: rgba(255, 255, 255, 0.16); color: rgba(255, 255, 255, 0.92);';
  };

  const renderAddGroup = (mount, title, defs, { onPick } = {}) => {
    if (!defs.length) return;
    mount.append(
      h('div', {
        class: 'help slide-add-group-title',
        text: title,
      })
    );
    const grid = h('div', { class: 'slide-add-grid' });
    for (const q of defs) {
      if (!SLIDE_TYPES?.[q.type]) continue;
      grid.append(
        h(
          'button',
          {
            class: 'btn slide-add-btn',
            onclick: () => {
              onPick?.(q.type);
            },
            title: SLIDE_TYPES[q.type]?.label || q.type,
          },
          [
            h('span', {
              class:
                'slide-add-icon' +
                (q.type === 'title-slide' ? ' is-title' : ''),
              text: q.icon,
              style: iconStyleForType(q.type),
            }),
            h('span', {
              class: 'slide-add-label',
              text: q.label,
            }),
          ]
        )
      );
    }
    mount.append(grid);
  };

  const coreDefs = [
    { type: 'title-slide', icon: 'T', label: 'Titel' },
    { type: 'chapter-title-slide', icon: '§', label: 'Sectie' },
    { type: 'content-slide', icon: '≡', label: 'Inhoud' },
    { type: 'quote-slide', icon: '❝', label: 'Citaat' },
    // Not mentioned explicitly, but still a common "core" slide.
    { type: 'lijstje-slide', icon: '•', label: 'Lijstje' },
  ];

  const mediaDefs = [
    { type: 'image-text-slide', icon: '▥', label: 'Img + tekst' },
    { type: 'image-slide', icon: '▣', label: 'Afbeelding' },
    { type: 'video-slide', icon: '▶', label: 'Videodia' },
    { type: 'split-partner-title-slide', icon: '⎘', label: 'Partner split' },
  ];

  const interactionDefs = [
    { type: 'poll-slide', icon: '✓', label: 'Poll' },
    { type: 'likert-slide', icon: '≋', label: 'Likert' },
  ];

  const renderSlideTypePicker = (mount, { afterSlideId, onPicked } = {}) => {
    mount.innerHTML = '';

    const onPick = (type) => {
      insertSlide?.(type, { afterSlideId });
      onPicked?.();
    };

    const hiddenTypes = new Set(
      Array.isArray(theme?.hiddenSlideTypes) ? theme.hiddenSlideTypes : []
    );
    const nonInsertableTypes = new Set(['follow-invite-slide']);

    if (typeof openAiAppendWizard === 'function') {
      mount.append(
        h(
          'button',
          {
            class: 'btn btn-primary',
            style:
              'width:100%; justify-content:center; padding:12px 14px; border-radius:14px; margin-bottom: 12px;',
            onclick: () => {
              // Close the picker first (modal/drawer), then open the AI flow.
              onPicked?.();
              setTimeout(() => {
                try {
                  openAiAppendWizard();
                } catch {
                  // ignore
                }
              }, 0);
            },
          },
          ['✨ AI toevoegen…']
        )
      );
    }

    renderAddGroup(mount, 'Kern', coreDefs, { onPick });
    renderAddGroup(
      mount,
      'Media',
      mediaDefs.filter((d) => SLIDE_TYPES?.[d.type]),
      { onPick }
    );
    renderAddGroup(
      mount,
      'Interactie',
      interactionDefs.filter((d) => SLIDE_TYPES?.[d.type]),
      { onPick }
    );

    const stockTypes = Object.keys(SLIDE_TYPES || {})
      .filter((t) => !hiddenTypes.has(t))
      .filter((t) => !nonInsertableTypes.has(t))
      .filter((t) => String(t).startsWith('stock-'))
      .sort((a, b) =>
        String(SLIDE_TYPES[a]?.label || a).localeCompare(
          String(SLIDE_TYPES[b]?.label || b)
        )
      );
    const stockDefs = stockTypes.map((t) => ({
      type: t,
      icon: '★',
      label: SLIDE_TYPES[t]?.label || t,
    }));
    renderAddGroup(mount, 'Thema-specifiek', stockDefs, { onPick });

    const used = new Set([
      ...coreDefs.map((d) => d.type),
      ...mediaDefs.map((d) => d.type),
      ...interactionDefs.map((d) => d.type),
      ...stockTypes,
    ]);
    const otherTypes = Object.keys(SLIDE_TYPES || {})
      .filter((t) => !hiddenTypes.has(t))
      .filter((t) => !nonInsertableTypes.has(t))
      .filter((t) => !used.has(t))
      .sort((a, b) =>
        String(SLIDE_TYPES[a]?.label || a).localeCompare(
          String(SLIDE_TYPES[b]?.label || b)
        )
      );

    const pinnedTopDefs = [
      { type: 'card-stack-slide', icon: '▤', label: '4 kaarten' },
      { type: 'icon-card-grid-slide', icon: '☷', label: 'Iconen kaarten' },
    ].filter((d) => SLIDE_TYPES[d.type]);

    const pinnedTailDefs = [
      { type: 'payoff-slide', icon: '●', label: 'Payoff' },
    ].filter((d) => SLIDE_TYPES[d.type]);
    const pinnedSet = new Set(
      [...pinnedTopDefs, ...pinnedTailDefs].map((d) => d.type)
    );
    const otherDefs = [
      ...otherTypes
        .filter((t) => !pinnedSet.has(t))
        .map((t) => ({
          type: t,
          icon: '+',
          label: SLIDE_TYPES[t]?.label || t,
        })),
      ...pinnedTopDefs,
      ...pinnedTailDefs,
    ];
    renderAddGroup(mount, 'Overig', otherDefs, { onPick });
  };

  return { renderSlideTypePicker };
}


