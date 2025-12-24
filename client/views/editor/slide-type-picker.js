import { t } from '../../lib/ui-i18n.js';

export function createSlideTypePicker({
  h,
  SLIDE_TYPES,
  theme,
  insertSlide,
} = {}) {
  // NOTE: UI translations use app locale (not slide language mode).
  // Keep fallbacks in English.
  const tr = t;

  const renderAddGroup = (mount, title, defs, { onPick } = {}) => {
    if (!defs.length) return;
    const group = h('div', { class: 'ps-type-group' });
    group.append(h('h3', { class: 'ps-type-group-title', text: title }));
    const grid = h('div', { class: 'ps-type-grid' });
    for (const q of defs) {
      if (!SLIDE_TYPES?.[q.type]) continue;
      const def = SLIDE_TYPES[q.type];
      const label = tr(
        def?.labelKey || `slideType.${q.type}.label`,
        def?.label || q.type
      );
      grid.append(
        h(
          'button',
          {
            class: 'ps-type-card',
            type: 'button',
            onclick: () => {
              onPick?.(q.type);
            },
            title: label,
          },
          [
            h('span', {
              class: 'ps-type-icon',
              text: q.icon,
            }),
            h('span', {
              class: 'ps-type-label',
              text: label,
            }),
          ]
        )
      );
    }
    group.append(grid);
    mount.append(group);
  };

  const coreDefs = [
    { type: 'title-slide', icon: 'T' },
    { type: 'chapter-title-slide', icon: '§' },
    { type: 'content-slide', icon: '≡' },
    { type: 'quote-slide', icon: '❝' },
    // Not mentioned explicitly, but still a common "core" slide.
    { type: 'lijstje-slide', icon: '•' },
  ];

  const mediaDefs = [
    { type: 'image-text-slide', icon: '▥' },
    { type: 'image-slide', icon: '▣' },
    { type: 'video-slide', icon: '▶' },
    { type: 'split-partner-title-slide', icon: '⎘' },
  ];

  const interactionDefs = [
    { type: 'poll-slide', icon: '✓' },
    { type: 'likert-slide', icon: '≋' },
    { type: 'likert-slider-slide', icon: '⎯' },
    { type: 'feedback-slide', icon: '✎' },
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

    renderAddGroup(
      typesWrap,
      tr('editor.slideTypeGroup.core', 'Core'),
      coreDefs,
      { onPick }
    );
    renderAddGroup(
      typesWrap,
      tr('editor.slideTypeGroup.media', 'Media'),
      mediaDefs.filter((d) => SLIDE_TYPES?.[d.type]),
      { onPick }
    );
    renderAddGroup(
      typesWrap,
      tr('editor.slideTypeGroup.interaction', 'Interaction'),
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
      .sort((a, b) => {
        const aDef = SLIDE_TYPES[a];
        const bDef = SLIDE_TYPES[b];
        const aLabel = tr(
          aDef?.labelKey || `slideType.${a}.label`,
          aDef?.label || a
        );
        const bLabel = tr(
          bDef?.labelKey || `slideType.${b}.label`,
          bDef?.label || b
        );
        return String(aLabel).localeCompare(String(bLabel));
      });

    const pinnedTopDefs = [
      { type: 'card-stack-slide', icon: '▤' },
      { type: 'icon-card-grid-slide', icon: '☷' },
      { type: 'team-cards-slide', icon: '👥' },
      { type: 'logo-wall-slide', icon: '▦' },
    ].filter((d) => SLIDE_TYPES[d.type]);

    const pinnedTailDefs = [
      { type: 'payoff-slide', icon: '●' },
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
    renderAddGroup(
      typesWrap,
      tr('editor.slideTypeGroup.other', 'Other'),
      otherDefs,
      { onPick }
    );
  };

  return { renderSlideTypePicker };
}


