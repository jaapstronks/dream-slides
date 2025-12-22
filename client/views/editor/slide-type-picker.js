export function createSlideTypePicker({
  h,
  SLIDE_TYPES,
  theme,
  insertSlide,
} = {}) {
  const renderAddGroup = (mount, title, defs, { onPick } = {}) => {
    if (!defs.length) return;
    const group = h('div', { class: 'ps-type-group' });
    group.append(h('h3', { class: 'ps-type-group-title', text: title }));
    const grid = h('div', { class: 'ps-type-grid' });
    for (const q of defs) {
      if (!SLIDE_TYPES?.[q.type]) continue;
      grid.append(
        h(
          'button',
          {
            class: 'ps-type-card',
            type: 'button',
            onclick: () => {
              onPick?.(q.type);
            },
            title: SLIDE_TYPES[q.type]?.label || q.type,
          },
          [
            h('span', {
              class: 'ps-type-icon',
              text: q.icon,
            }),
            h('span', {
              class: 'ps-type-label',
              text: q.label,
            }),
          ]
        )
      );
    }
    group.append(grid);
    mount.append(group);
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
    { type: 'likert-slider-slide', icon: '⎯', label: 'Slider 1–10' },
    { type: 'feedback-slide', icon: '✎', label: 'Feedback' },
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
    const typesWrap = h('div', { class: 'ps-slide-types' });
    mount.append(typesWrap);

    renderAddGroup(typesWrap, 'Kern', coreDefs, { onPick });
    renderAddGroup(
      typesWrap,
      'Media',
      mediaDefs.filter((d) => SLIDE_TYPES?.[d.type]),
      { onPick }
    );
    renderAddGroup(
      typesWrap,
      'Interactie',
      interactionDefs.filter((d) => SLIDE_TYPES?.[d.type]),
      { onPick }
    );

    const used = new Set([
      ...coreDefs.map((d) => d.type),
      ...mediaDefs.map((d) => d.type),
      ...interactionDefs.map((d) => d.type),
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
      { type: 'team-cards-slide', icon: '👥', label: 'Team cards' },
      { type: 'logo-wall-slide', icon: '▦', label: 'Logo wall' },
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
    renderAddGroup(typesWrap, 'Overig', otherDefs, { onPick });
  };

  return { renderSlideTypePicker };
}


