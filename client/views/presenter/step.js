// Presenter step-through helpers (body paragraphs/lists or card grids).

const getBodyEl = (section) =>
  section?.querySelector?.(
    '.slide-content .body, .slide-image-text .copy .body'
  ) || null;

export const collectCardsForSlide = (section) => {
  if (!section?.querySelectorAll) return [];
  const stack = Array.from(
    section.querySelectorAll(
      '.slide-card-stack .card-stack-row'
    )
  );
  if (stack.length) return stack;
  const kpis = Array.from(
    section.querySelectorAll(
      '.slide-kpi-metrics .kpi-metric:not(.is-empty)'
    )
  );
  if (kpis.length) return kpis;
  const iconCards = Array.from(
    section.querySelectorAll(
      '.slide-icon-card-grid .icon-card:not(.is-empty)'
    )
  );
  if (iconCards.length) return iconCards;
  // Treat the “Lijstje” slide items as step-able cards so they use the same
  // presenter/follow stepping system as card-stack and icon-card slides.
  const lijstItems = Array.from(
    section.querySelectorAll('.slide-lijstje .lijst-item')
  );
  if (lijstItems.length) return lijstItems;
  const agendaItems = Array.from(
    section.querySelectorAll(
      '.slide-agenda-timeline .timeline-item'
    )
  );
  if (agendaItems.length) return agendaItems;
  return [];
};

export const applyCardsVisibility = (
  section,
  shownCount
) => {
  const cards = collectCardsForSlide(section);
  for (let i = 0; i < cards.length; i += 1) {
    cards[i].classList.toggle(
      'sb-step-hidden',
      i >= shownCount
    );
  }
};

export const collectChartFragmentsForSlide = (section) => {
  if (!section?.querySelectorAll) return [];
  return Array.from(
    section.querySelectorAll('.slide-chart .chart-frag')
  );
};

export const applyChartVisibility = (
  section,
  shownCount
) => {
  const frags = collectChartFragmentsForSlide(section);
  for (let i = 0; i < frags.length; i += 1) {
    frags[i].classList.toggle(
      'sb-step-hidden',
      i >= shownCount
    );
  }
};

export const getStepMode = (section) => {
  // Prefer card stepping for card-based slides; otherwise step the body.
  const cards = collectCardsForSlide(section);
  if (cards.length) return 'cards';
  const chartFrags = collectChartFragmentsForSlide(section);
  if (chartFrags.length) return 'chart';
  const body = getBodyEl(section);
  if (body) return 'body';
  return null;
};

export const collectFragmentsForSlide = (section) => {
  const body = getBodyEl(section);
  if (!body) return [];

  const lis = Array.from(body.querySelectorAll('li'));
  const ps = Array.from(body.querySelectorAll('p')).filter(
    (p) => !p.closest('li')
  );
  // Order fragments as they appear in the DOM (important for mixed content).
  const all = [...lis, ...ps].sort((a, b) => {
    if (a === b) return 0;
    const pos = a.compareDocumentPosition(b);
    if (pos & Node.DOCUMENT_POSITION_FOLLOWING) return -1;
    if (pos & Node.DOCUMENT_POSITION_PRECEDING) return 1;
    return 0;
  });
  return all.filter(
    (el) => (el.textContent || '').trim().length > 0
  );
};

export const applyFragmentsVisibility = (
  section,
  shownCount
) => {
  const body = getBodyEl(section);
  if (!body) return;
  const frags = collectFragmentsForSlide(section);

  for (let i = 0; i < frags.length; i++) {
    frags[i].style.display = i < shownCount ? '' : 'none';
  }

  // Avoid blank space from empty lists when all items are hidden.
  const lists = Array.from(body.querySelectorAll('ul, ol'));
  for (const list of lists) {
    const anyVisible = Array.from(
      list.querySelectorAll('li')
    ).some((li) => li.style.display !== 'none');
    list.style.display = anyVisible ? '' : 'none';
  }
};
