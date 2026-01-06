/**
 * AI Slide Type Catalog
 *
 * This file contains detailed descriptions of each slide type for AI decision-making.
 * Edit these descriptions to improve AI slide type selection.
 *
 * Key principles:
 * - A specialized slide type is ALWAYS better than content-slide when it fits
 * - Variety matters: avoid repetitive slide types in sequence
 * - Each slide type has specific strengths and anti-patterns
 */

export const SLIDE_TYPE_CATALOG = {
  // ═══════════════════════════════════════════════════════════════════════════
  // STRUCTURAL SLIDES (typically resolved in Phase 1)
  // ═══════════════════════════════════════════════════════════════════════════

  'title-slide': {
    category: 'structural',
    resolveInPhase1: true,
    description: `
      The opening slide of a presentation. Always the first slide.
      Contains the presentation title and subtitle (usually speaker name or date).
    `,
    bestFor: ['Opening/first slide of any deck'],
    notFor: ['Anything other than the deck opening'],
    schema: {
      title: { type: 'string', required: true, maxLength: 120 },
      subtitle: { type: 'string', required: false, maxLength: 200 },
      background: { type: 'enum', options: ['lime', 'transparent'] },
    },
  },

  'chapter-title-slide': {
    category: 'structural',
    resolveInPhase1: true,
    description: `
      A section divider that announces a new topic/chapter.
      Use to break up the presentation into logical sections.
      Should be followed by 1-4 content slides that elaborate on that chapter.
    `,
    bestFor: [
      'Introducing a new major section or topic',
      'Creating visual breaks between different parts of the presentation',
      'Helping audience understand the structure',
    ],
    notFor: [
      'Content that needs explanation (use content slides after this)',
      'Minor sub-topics within a section',
    ],
    schema: {
      title: { type: 'string', required: true, maxLength: 120 },
      subtitle: { type: 'string', required: false, maxLength: 200 },
    },
  },

  'quote-slide': {
    category: 'structural',
    resolveInPhase1: true, // Quotes are identifiable early and should not repeat
    description: `
      A visually prominent slide for a single powerful quote.
      Great for interviews, testimonials, and memorable statements.
      Keep quotes short (1-3 sentences, max ~260 characters).
    `,
    bestFor: [
      'Direct quotes from interviews',
      'Memorable one-liners or punchy statements',
      'Testimonials or endorsements',
      'Key takeaways phrased as quotes',
    ],
    notFor: [
      'Long passages (summarize or use content-slide)',
      'Multiple quotes (use one quote-slide per quote, spaced apart)',
      'Back-to-back placement (space them out in the deck)',
    ],
    varietyRule: 'Never place two quote-slides adjacent to each other',
    schema: {
      quote: { type: 'string', required: true, maxLength: 280 },
      authorName: { type: 'string', required: true, maxLength: 80 },
      authorTitle: { type: 'string', required: true, maxLength: 120 },
    },
  },

  'payoff-slide': {
    category: 'structural',
    resolveInPhase1: true,
    description: `
      A clean closing/brand payoff slide. Usually the last slide.
      Contains minimal content - just a closing message or brand tagline.
    `,
    bestFor: ['Final slide of a presentation', 'Brand reinforcement'],
    notFor: ['Content that needs explanation', 'Anything mid-deck'],
    schema: {
      tagline: { type: 'string', required: false, maxLength: 120 },
    },
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // CONTENT SLIDES (resolved in Phase 2)
  // ═══════════════════════════════════════════════════════════════════════════

  'content-slide': {
    category: 'content',
    resolveInPhase1: false,
    description: `
      The default "text" slide for paragraphs and bullet lists.
      USE THIS AS A LAST RESORT - prefer specialized slide types when they fit.

      Good for: general explanatory text, mixed content that doesn't fit other types.
      Layout: default is one-column. Only use two-column for dense content.
    `,
    bestFor: [
      'General explanatory text that does not fit other slide types',
      'Mixed content (some bullets + some paragraphs)',
      'Content that is truly freeform',
    ],
    notFor: [
      'Lists with title+description pairs (use lijstje-slide)',
      'Parallel items/categories (use icon-card-grid or card-stack)',
      'Timelines or sequences (use agenda-timeline-slide)',
      'Tables (use table-slide or chart-slide)',
      'Flowcharts or multi-row structures (use text-blocks-slide)',
    ],
    schema: {
      title: { type: 'string', required: true, maxLength: 120 },
      body: { type: 'markdown', required: false, maxLength: 2000 },
      layout: { type: 'enum', options: ['one-column', 'two-column'] },
      background: { type: 'enum', options: ['lime', 'mist'] },
    },
  },

  'lijstje-slide': {
    category: 'content',
    resolveInPhase1: false,
    description: `
      A "fancy list" slide with structured items. Each item has a title and short explanation.
      Visually cleaner than content-slide bullets. 2-8 items.

      LAYOUT RULES:
      - layout:"one-column" - Use for 2-4 items (default, items stack vertically)
      - layout:"two-column" - Use for 5-8 items (items split into two columns to fit)

      IMPORTANT: When you have 5 or more items, ALWAYS use layout:"two-column"!

      Use variant:"numbers" when order matters (steps, ranked items).
      Use variant:"bullets" when order doesn't matter (tips, points).
    `,
    bestFor: [
      'Tips, recommendations, or best practices',
      'Meeting agendas (not roadmaps - those are timeline)',
      'Steps with short explanations',
      'Do/don\'t lists',
      'Key takeaways or highlights',
      'Any list where items have both a title AND a brief explanation',
    ],
    notFor: [
      'NUMERIC HIGHLIGHTS like "220 trajectories" or "10,000 professionals" (use kpi-metrics-slide!)',
      'Output targets or deliverables with specific numbers (use kpi-metrics-slide)',
      'Parallel categories that should be compared side-by-side (use card slides)',
      'Timeline/roadmap with phases over time (use agenda-timeline-slide)',
      'Simple bullets without title+text structure (use content-slide)',
    ],
    schema: {
      title: { type: 'string', required: true, maxLength: 120 },
      subtitle: { type: 'string', required: false, maxLength: 160 },
      variant: { type: 'enum', options: ['bullets', 'numbers'] },
      layout: { type: 'enum', options: ['one-column', 'two-column'] },
      items: {
        type: 'array',
        minItems: 2,
        maxItems: 8,
        itemSchema: {
          title: { type: 'string', required: true, maxLength: 80 },
          text: { type: 'string', required: true, maxLength: 120 },
        },
      },
      background: { type: 'enum', options: ['lime', 'mist'] },
    },
  },

  'agenda-timeline-slide': {
    category: 'content',
    resolveInPhase1: false,
    description: `
      A horizontal timeline/roadmap showing phases over time.
      Visual display with cards above and below a timeline track.
      3-10 items with time labels, titles, and optional descriptions.

      IMPORTANT: This is for TIME-BASED sequences, not meeting agendas.
      For meeting agendas, use lijstje-slide instead.
    `,
    bestFor: [
      'Roadmaps with phases (Q1/Q2/Q3, Year 1/2/3, Phase 1/2/3)',
      'Historical timelines (past events leading to now)',
      'Future development plans',
      'Project milestones',
      'Evolution/progression over time',
    ],
    notFor: [
      'Meeting agendas (use lijstje-slide)',
      'Non-sequential items (use card slides or lijstje)',
      'More than 10 items (split into multiple slides)',
    ],
    schema: {
      title: { type: 'string', required: true, maxLength: 120 },
      subtitle: { type: 'string', required: false, maxLength: 200 },
      items: {
        type: 'array',
        minItems: 3,
        maxItems: 10,
        itemSchema: {
          time: { type: 'string', required: false, maxLength: 60 },
          title: { type: 'string', required: true, maxLength: 80 },
          text: { type: 'string', required: false, maxLength: 160 },
        },
      },
      background: { type: 'enum', options: ['lime', 'mist'] },
    },
  },

  'icon-card-grid-slide': {
    category: 'content',
    resolveInPhase1: false,
    description: `
      A VISUALLY STRIKING grid of 1-6 cards, each with an icon, title, and body text.
      This is one of the BEST slide types for presenting parallel concepts visually!

      STRUCTURE:
      - cardCount: How many cards (1-6). Usually 4-6 for best visual balance.
      - Each card has: card{N}Icon, card{N}Title, card{N}Body (N = 1 to cardCount)

      ICONS: Choose from this list - pick icons that represent the concept:
        People: user, users, users-three, handshake
        Progress: arrow-right, arrow-up, trend-up, chart-line-up, rocket-launch
        Documents: file-text, clipboard-text
        Concepts: lightbulb (ideas), target (goals), gear (settings), globe (global)
        Status: shield-check (security), check-circle (done), warning-circle (alert)
        Other: calendar, heart, star, link

      LAYOUT TIP: 4 cards = 2x2 grid, 5-6 cards = 2x3 grid. Very clean and professional.

      PREFER THIS over content-slide bullets when you have 4-6 distinct categories!
    `,
    bestFor: [
      '4-6 parallel categories or pillars',
      'Focus areas or strategic priorities',
      'Company values or principles',
      'Product features or capabilities',
      'Workstreams, departments, or teams',
      'Service offerings',
      'Benefits or advantages',
      'Any set of 4-6 things that can each have a meaningful icon',
    ],
    notFor: [
      'Time-based sequences (use agenda-timeline-slide)',
      'Items that need very long descriptions or bullets (use card-stack-slide)',
      'Cause-effect relationships (use text-blocks-slide)',
      'Simple lists without icons (use lijstje-slide)',
    ],
    allowedIcons: [
      'user', 'users', 'users-three', 'handshake', 'link',
      'arrow-right', 'arrow-up', 'trend-up', 'chart-line-up',
      'file-text', 'clipboard-text', 'lightbulb', 'target',
      'rocket-launch', 'gear', 'shield-check', 'check-circle',
      'warning-circle', 'calendar', 'globe', 'heart', 'star',
    ],
    schema: {
      title: { type: 'string', required: true, maxLength: 120 },
      subtitle: { type: 'string', required: false, maxLength: 200 },
      cardCount: { type: 'enum', options: ['1', '2', '3', '4', '5', '6'], required: true },
      // For each card N (1 to cardCount):
      // card{N}Icon: one of allowedIcons
      // card{N}Title: string, max 80 chars - the heading
      // card{N}Body: string, max 200 chars - short description
    },
  },

  'card-stack-slide': {
    category: 'content',
    resolveInPhase1: false,
    description: `
      Vertical stack of 1-4 horizontal "cards", each with a colored label and rich body content.
      Perfect when each item needs MORE TEXT than icon-card-grid allows!

      STRUCTURE:
      - cardCount: How many cards (1-4)
      - Each card has:
        - card{N}Label: Short label text (max 40 chars!) - appears as a colored tag
        - card{N}Body: Rich text with bullet points (can use markdown: "- item\\n- item")

      KEY DIFFERENCE FROM ICON-CARD-GRID:
      - card-stack: Each item can have 3-6 bullet points of content
      - icon-card-grid: Each item has just a short description (1-2 sentences)

      VISUAL: Cards are stacked vertically with colored labels on the left side.
      Great for comparing options or showing categories with detailed sub-points.

      LABEL MAX LENGTH: 40 characters! Keep labels SHORT (e.g., "Phase 1", "Option A", "Discovery")
    `,
    bestFor: [
      '2-4 INDEPENDENT categories that each need detailed bullet lists',
      'Comparing options with multiple criteria each (no causal relationship)',
      'Feature comparisons with multiple attributes',
      'Pros/cons with multiple points per side',
    ],
    notFor: [
      'Items A, B, C that PRODUCE outputs/results (use text-blocks-slide with arrow!)',
      'Programme activities leading to outcomes (use text-blocks-slide)',
      'Any content where one group CAUSES or LEADS TO another (use text-blocks-slide)',
      '4-6 brief items without bullets (use icon-card-grid)',
      'Time-based sequences with dates (use agenda-timeline-slide)',
      'More than 4 categories (split into multiple slides)',
      'Items that need just a title and short description (use lijstje-slide)',
    ],
    schema: {
      title: { type: 'string', required: true, maxLength: 120 },
      subtitle: { type: 'string', required: false, maxLength: 200 },
      cardCount: { type: 'enum', options: ['1', '2', '3', '4'], required: true },
      // For each card N (1 to cardCount):
      // card{N}Label: string, MAX 40 chars - the colored label/tag
      // card{N}Body: string, max 800 chars - markdown content with bullets
    },
  },

  'text-blocks-slide': {
    category: 'content',
    resolveInPhase1: false,
    description: `
      A HIGHLY VERSATILE slide with 1-3 ROWS of colored blocks.
      This is one of the MOST POWERFUL slide types for structured content!

      KEY CONCEPT: Each row is a group of related items. Rows can be connected
      by arrows (↓ or ↑) to show cause-effect, input-output, or before-after relationships.

      ═══ WHEN TO USE THIS FOR CAUSALITY/PROCESS FLOWS ═══
      CRITICAL: If content has items (A, B, C or similar) that PRODUCE or LEAD TO
      specific outputs/results, use text-blocks-slide with an arrow between rows!

      Example pattern - "Programme activities → outputs":
      - Row 1: Activity A, Activity B, Activity C (the things being done)
      - Arrow: down (shows causality)
      - Row 2: The outputs/results these activities produce

      This is BETTER than card-stack-slide when there's a causal relationship,
      because the arrow visually shows that row 1 LEADS TO row 2.

      STRUCTURE:
      - Row 1: Always present. 1-6 blocks with title and optional body text.
      - Arrow 1: Optional. Points down or up to show flow between Row 1 and Row 2.
      - Row 2: Optional. Enable with row2Enabled: "yes". Also has 1-6 blocks.
      - Arrow 2: Optional. Points down or up between Row 2 and Row 3.
      - Row 3: Optional. Enable with row3Enabled: "yes". Also has 1-6 blocks.

      COMMON PATTERNS:
      1. TWO-ROW CAUSE-EFFECT: Row 1 (activities/inputs) → Arrow down → Row 2 (outputs/results)
      2. THREE-ROW FUNNEL: Inputs → Processing → Outputs
      3. ACTIVITIES → OUTCOMES: Row 1 (A, B, C programmes) → Arrow → Row 2 (what they produce)
      4. SINGLE-ROW GRID: Just Row 1 with 3-6 blocks (no arrows, simpler than icon-card-grid)
      5. COMPARISON: Row 1 vs Row 2 (no arrow, just contrast)

      COLORS:
      - yellow: Bright, attention-grabbing, good for activities/inputs/processes
      - black: Professional, good for outputs/results/outcomes
      - Alternate colors between rows for visual contrast!
    `,
    bestFor: [
      'CAUSALITY: Activities/programmes (A, B, C) that produce specific outputs',
      'PROCESS FLOWS: Inputs → Processing → Outputs',
      'Programme instruments/components leading to measurable outcomes',
      'Action lines or workstreams that lead to deliverables',
      'Challenges → Solutions structures',
      'Any content with 2-3 logical "layers" that RELATE to each other',
      'Before → After transformations',
      'Strategy → Tactics → Results structures',
      'Problems → Actions → Outcomes',
    ],
    notFor: [
      'Single items without grouping (use content-slide)',
      'Sequential timelines with dates (use agenda-timeline-slide)',
      'Items that each need an icon (use icon-card-grid-slide)',
      'Content that needs long descriptions per item (use card-stack-slide)',
    ],
    schema: {
      title: { type: 'string', required: true, maxLength: 120 },
      subtitle: { type: 'string', required: false, maxLength: 200 },
      row1Count: { type: 'enum', options: ['1', '2', '3', '4', '5', '6'], required: true },
      row1Color: { type: 'enum', options: ['yellow', 'black'], default: 'yellow' },
      // row1Block1Title, row1Block1Body, row1Block2Title, row1Block2Body, etc.
      arrow1: { type: 'enum', options: ['none', 'down', 'up'], default: 'none' },
      row2Enabled: { type: 'enum', options: ['yes', 'no'], default: 'no' },
      row2Title: { type: 'string', required: false, maxLength: 120 },
      row2Count: { type: 'enum', options: ['1', '2', '3', '4', '5', '6'] },
      row2Color: { type: 'enum', options: ['yellow', 'black'], default: 'black' },
      // row2Block1Title, row2Block1Body, etc.
      arrow2: { type: 'enum', options: ['none', 'down', 'up'], default: 'none' },
      row3Enabled: { type: 'enum', options: ['yes', 'no'], default: 'no' },
      row3Title: { type: 'string', required: false, maxLength: 120 },
      row3Count: { type: 'enum', options: ['1', '2', '3', '4', '5', '6'] },
      row3Color: { type: 'enum', options: ['yellow', 'black'] },
      // row3Block1Title, row3Block1Body, etc.
    },
  },

  'kpi-metrics-slide': {
    category: 'content',
    resolveInPhase1: false,
    description: `
      Display 1-4 key metrics/KPIs PROMINENTLY with large, eye-catching numbers.
      This slide type makes numbers the HERO of the slide!

      ═══ WHEN TO USE THIS INSTEAD OF LIJSTJE-SLIDE ═══
      PREFER kpi-metrics-slide when content has:
      - Specific numeric targets or goals (e.g., "220 research trajectories")
      - Output metrics with numbers (e.g., "12 communities", "30 modules", "10,000 professionals")
      - Financial figures or budgets
      - Statistics that should STAND OUT visually

      DO NOT use lijstje-slide for numeric highlights - the numbers will look small and buried!

      Each metric has:
      - value: The number itself (displayed LARGE)
      - unit: Optional suffix (%, M, K, etc.)
      - label: What the number represents
      - delta: Optional change indicator (+12%, -5K)
      - note: Optional context
    `,
    bestFor: [
      'NUMERIC OUTPUT TARGETS: "220 research trajectories", "10,000 professionals"',
      'Programme deliverables with specific numbers',
      'Key performance indicators and goals',
      'Budget figures or funding amounts',
      'Statistics and metrics that should STAND OUT',
      'Before/after comparisons with deltas',
      'Any 1-4 numbers that are the KEY POINT of the slide',
    ],
    notFor: [
      'More than 4 metrics (split into multiple slides or use table/chart)',
      'Qualitative descriptions without clear numeric values',
      'Lists of activities or processes (use lijstje-slide or text-blocks-slide)',
    ],
    schema: {
      title: { type: 'string', required: false, maxLength: 120 },
      background: { type: 'enum', options: ['lime', 'mist'] },
      metrics: {
        type: 'array',
        minItems: 1,
        maxItems: 4,
        itemSchema: {
          value: { type: 'string', required: true, maxLength: 30 },
          unit: { type: 'string', required: false, maxLength: 12 },
          label: { type: 'string', required: true, maxLength: 60 },
          delta: { type: 'string', required: false, maxLength: 24 },
          note: { type: 'string', required: false, maxLength: 80 },
        },
      },
    },
  },

  'image-text-slide': {
    category: 'content',
    resolveInPhase1: false,
    description: `
      Split layout with an image on one side and text (bullets) on the other.
      Great for visual breaks and when there's a relevant image.
      Keep body concise (3-6 bullets).
    `,
    bestFor: [
      'Content where a photo/image adds value',
      'Product or feature showcases',
      'Person introductions with photo',
      'Location or event context',
    ],
    notFor: [
      'Content without a meaningful image to pair',
      'Heavy text content (use content-slide or split into multiple)',
    ],
    schema: {
      title: { type: 'string', required: true, maxLength: 120 },
      body: { type: 'markdown', required: false, maxLength: 800 },
      image: { type: 'string', required: false },
      imageSide: { type: 'enum', options: ['left', 'right'] },
      background: { type: 'enum', options: ['lime', 'mist'] },
    },
  },

  'image-slide': {
    category: 'content',
    resolveInPhase1: false,
    description: `
      A single strong visual (full-slide image) with optional caption.
      Use for impactful standalone images.
    `,
    bestFor: [
      'Powerful standalone visuals',
      'Full-bleed photos or screenshots',
      'Visual breaks in the presentation',
    ],
    notFor: ['Content that needs text explanation (use image-text-slide)'],
    schema: {
      title: { type: 'string', required: false, maxLength: 120 },
      image: { type: 'string', required: false },
      caption: { type: 'string', required: false, maxLength: 200 },
    },
  },

  'table-slide': {
    category: 'content',
    resolveInPhase1: false,
    description: `
      Display tabular data with rows and columns.

      CRITICAL STRUCTURE - use this EXACT format:
      - colCount: String number "2" to "10" indicating number of columns
      - headerRow: "on" (first row is header) or "off" (no header)
      - rows: Array of objects, each with keys c1, c2, c3... for each column

      EXAMPLE: For a 4-column table with header:
      colCount: "4"
      headerRow: "on"
      rows: [
        { c1: "Header 1", c2: "Header 2", c3: "Header 3", c4: "Header 4" },
        { c1: "Row 1 data", c2: "...", c3: "...", c4: "..." },
        { c1: "Row 2 data", c2: "...", c3: "...", c4: "..." }
      ]

      The first row becomes the header if headerRow is "on".
    `,
    bestFor: [
      'Comparison tables',
      'Feature matrices',
      'Schedules or structured data',
      'Country/region benchmarks',
      'Side-by-side metrics',
    ],
    notFor: [
      'Numeric data that would visualize better (use chart-slide)',
      'Large datasets (summarize or link externally)',
      'More than 10 columns (simplify or split)',
    ],
    schema: {
      title: { type: 'string', required: true, maxLength: 120 },
      caption: { type: 'string', required: false, maxLength: 240 },
      headerRow: { type: 'enum', options: ['on', 'off'], default: 'on' },
      colCount: { type: 'enum', options: ['2', '3', '4', '5', '6', '7', '8', '9', '10'], required: true },
      rows: { type: 'array', required: true, description: 'Array of {c1, c2, c3...} objects' },
      background: { type: 'enum', options: ['lime', 'mist'] },
    },
  },

  'chart-slide': {
    category: 'content',
    resolveInPhase1: false,
    description: `
      Visualize numeric data as bar, line, or pie chart.

      STRUCTURE:
      - chartType: "bar", "line", or "pie"
      - data: Tab-separated values (TSV) string with header row

      DATA FORMAT (TSV - tabs between columns, newlines between rows):
      "Label\\tValue1\\tValue2\\nItem A\\t100\\t150\\nItem B\\t200\\t180"

      For pie charts, use just two columns (label + value).
      For bar/line charts, can have multiple data series.
    `,
    bestFor: [
      'Trends over time (line chart)',
      'Category comparisons (bar chart)',
      'Parts of a whole (pie chart)',
      'Any numeric data that benefits from visualization',
    ],
    notFor: [
      'Non-numeric comparisons (use table-slide)',
      'Complex multi-dimensional data',
      'Data that needs exact values shown (use table-slide)',
    ],
    schema: {
      title: { type: 'string', required: true, maxLength: 120 },
      subtitle: { type: 'string', required: false, maxLength: 200 },
      chartType: { type: 'enum', options: ['bar', 'line', 'pie'], required: true },
      data: { type: 'string', required: true, description: 'TSV format: header\\nrow1\\nrow2' },
      xLabel: { type: 'string', required: false, maxLength: 60 },
      yLabel: { type: 'string', required: false, maxLength: 60 },
    },
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // PEOPLE & ORGANIZATION SLIDES
  // ═══════════════════════════════════════════════════════════════════════════

  'team-cards-slide': {
    category: 'content',
    resolveInPhase1: false,
    description: `
      Display team members, speakers, or a panel.
      Each person has name, byline (role), and optional image.
      1-6 people.
    `,
    bestFor: [
      'Team introductions',
      'Speaker panels',
      'Key contacts or stakeholders',
    ],
    notFor: ['Large teams (summarize or use multiple slides)'],
    schema: {
      title: { type: 'string', required: true, maxLength: 120 },
      subtitle: { type: 'string', required: false, maxLength: 200 },
      cardCount: { type: 'enum', options: ['1', '2', '3', '4', '5', '6'] },
      // card1Image, card1Name, card1Byline ... card6
    },
  },

  'logo-wall-slide': {
    category: 'content',
    resolveInPhase1: false,
    description: `
      Display partner/sponsor/supporter logos in a grid.
      Each logo has name and optional image. 1-12 logos.
    `,
    bestFor: [
      'Partner organizations',
      'Sponsors',
      'Client logos',
      'Supporter acknowledgments',
    ],
    notFor: ['Detailed partner descriptions (use content or cards)'],
    schema: {
      title: { type: 'string', required: true, maxLength: 120 },
      subtitle: { type: 'string', required: false, maxLength: 200 },
      logoCount: { type: 'enum', options: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'] },
      // logo1Image, logo1Name ... logo12
    },
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // INTERACTIVE SLIDES
  // ═══════════════════════════════════════════════════════════════════════════

  'poll-slide': {
    category: 'interactive',
    resolveInPhase1: false,
    description: `
      Multiple-choice audience poll with 2-4 options.
      Live voting functionality.
    `,
    bestFor: [
      'Audience questions with discrete options',
      '"Which do you prefer?" style questions',
      'Quick pulse checks',
    ],
    notFor: ['Open-ended questions (use feedback-slide)', 'Scale ratings (use likert slides)'],
    schema: {
      question: { type: 'string', required: true, maxLength: 200 },
      option1: { type: 'string', required: true, maxLength: 100 },
      option2: { type: 'string', required: true, maxLength: 100 },
      option3: { type: 'string', required: false, maxLength: 100 },
      option4: { type: 'string', required: false, maxLength: 100 },
    },
  },

  'likert-slide': {
    category: 'interactive',
    resolveInPhase1: false,
    description: `
      Survey-style question with labeled scale points (typically 5).
      "Strongly disagree" to "Strongly agree" style.
    `,
    bestFor: [
      'Agreement/disagreement questions',
      'Satisfaction ratings',
      'Any question with a labeled scale',
    ],
    notFor: ['Multiple choice (use poll-slide)', 'Numeric 1-10 rating (use likert-slider-slide)'],
    schema: {
      question: { type: 'string', required: true, maxLength: 200 },
      option1: { type: 'string', required: true, maxLength: 60 },
      option2: { type: 'string', required: true, maxLength: 60 },
      // ... up to option10
    },
  },

  'likert-slider-slide': {
    category: 'interactive',
    resolveInPhase1: false,
    description: `
      Numeric slider question (1-10 scale).
      Has min and max labels at the ends.
    `,
    bestFor: [
      '"Rate from 1 to 10" questions',
      '"How likely are you to..." questions',
      'Confidence or intensity ratings',
    ],
    notFor: ['Labeled categories (use likert-slide)', 'Multiple choice (use poll-slide)'],
    schema: {
      question: { type: 'string', required: true, maxLength: 200 },
      minLabel: { type: 'string', required: true, maxLength: 60 },
      maxLabel: { type: 'string', required: true, maxLength: 60 },
    },
  },

  'feedback-slide': {
    category: 'interactive',
    resolveInPhase1: false,
    description: `
      Open-ended text feedback collection.
      Audience types free-form responses.
    `,
    bestFor: [
      'Open feedback prompts',
      '"What should we improve?" questions',
      'Collecting ideas or suggestions',
    ],
    notFor: ['Structured questions (use poll or likert slides)'],
    schema: {
      question: { type: 'string', required: true, maxLength: 200 },
      placeholder: { type: 'string', required: false, maxLength: 100 },
    },
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // MEDIA SLIDES
  // ═══════════════════════════════════════════════════════════════════════════

  'video-slide': {
    category: 'media',
    resolveInPhase1: false,
    description: `
      Embed a video (YouTube, Vimeo, or direct URL).
      Use when video content is explicitly provided or requested.
    `,
    bestFor: ['Embedded video content'],
    notFor: ['Content without a video URL'],
    schema: {
      title: { type: 'string', required: false, maxLength: 120 },
      videoUrl: { type: 'string', required: true },
    },
  },
};

/**
 * Get slide types that should be fully resolved in Phase 1 (outline phase)
 */
export function getPhase1SlideTypes() {
  return Object.entries(SLIDE_TYPE_CATALOG)
    .filter(([, def]) => def.resolveInPhase1)
    .map(([type]) => type);
}

/**
 * Get slide types for Phase 2 (content refinement phase)
 */
export function getPhase2SlideTypes() {
  return Object.entries(SLIDE_TYPE_CATALOG)
    .filter(([, def]) => !def.resolveInPhase1)
    .map(([type]) => type);
}

/**
 * Get example content JSON for a slide type
 * Returns multiple variations for complex types
 */
function getSlideTypeExamples(type) {
  const examples = {
    'content-slide': [{
      title: 'Key Findings',
      body: '- First important point with details\\n- Second point explaining the context\\n- Third point with specific examples\\n- Fourth point summarizing implications',
      layout: 'one-column',
      background: 'lime',
    }],
    // LIJSTJE-SLIDE: Two variations showing layout choice based on item count
    'lijstje-slide': [
      {
        _variation: 'one-column layout (2-4 items)',
        title: 'Four Key Principles',
        subtitle: 'Guiding our approach',
        variant: 'bullets',
        layout: 'one-column',
        items: [
          { title: 'Transparency', text: 'Open communication at all levels' },
          { title: 'Collaboration', text: 'Working together across teams' },
          { title: 'Innovation', text: 'Embracing new ideas and methods' },
          { title: 'Accountability', text: 'Taking ownership of outcomes' },
        ],
        background: 'lime',
      },
      {
        _variation: 'two-column layout (5-8 items) - USE THIS FOR 5+ ITEMS',
        title: 'Project Success Factors',
        subtitle: 'What we need to get right',
        variant: 'bullets',
        layout: 'two-column',
        items: [
          { title: 'Clear Goals', text: 'Well-defined objectives and KPIs' },
          { title: 'Team Alignment', text: 'Everyone understands their role' },
          { title: 'Resources', text: 'Adequate budget and tools' },
          { title: 'Timeline', text: 'Realistic deadlines with buffers' },
          { title: 'Communication', text: 'Regular updates and check-ins' },
          { title: 'Risk Management', text: 'Identifying issues early' },
        ],
        background: 'lime',
      },
      {
        _variation: 'numbered list (for ordered steps)',
        title: 'Implementation Steps',
        subtitle: 'Follow in order',
        variant: 'numbers',
        layout: 'one-column',
        items: [
          { title: 'Assessment', text: 'Evaluate current state' },
          { title: 'Planning', text: 'Define the roadmap' },
          { title: 'Execution', text: 'Implement changes' },
          { title: 'Review', text: 'Measure and adjust' },
        ],
        background: 'lime',
      },
    ],
    'agenda-timeline-slide': [{
      title: 'Project Roadmap',
      subtitle: '2024-2025 Development Phases',
      items: [
        { time: 'Q1 2024', title: 'Foundation', text: 'Research and planning phase' },
        { time: 'Q2 2024', title: 'Development', text: 'Building core features' },
        { time: 'Q3 2024', title: 'Testing', text: 'Quality assurance and refinement' },
        { time: 'Q4 2024', title: 'Launch', text: 'Public release and marketing' },
      ],
      background: 'mist',
    }],

    // ICON-CARD-GRID: Multiple variations showing different cardCounts
    'icon-card-grid-slide': [
      {
        _variation: '4 cards (2x2 grid)',
        title: 'Our Strategic Pillars',
        subtitle: 'Building for the future',
        cardCount: '4',
        card1Icon: 'lightbulb',
        card1Title: 'Innovation',
        card1Body: 'Driving creative solutions through research',
        card2Icon: 'users',
        card2Title: 'Collaboration',
        card2Body: 'Working together across all teams',
        card3Icon: 'target',
        card3Title: 'Focus',
        card3Body: 'Prioritizing what truly matters',
        card4Icon: 'rocket-launch',
        card4Title: 'Growth',
        card4Body: 'Scaling our impact continuously',
      },
      {
        _variation: '6 cards (2x3 grid)',
        title: 'Service Offerings',
        subtitle: 'What we provide',
        cardCount: '6',
        card1Icon: 'gear',
        card1Title: 'Consulting',
        card1Body: 'Strategic advice and planning',
        card2Icon: 'file-text',
        card2Title: 'Research',
        card2Body: 'In-depth market analysis',
        card3Icon: 'chart-line-up',
        card3Title: 'Analytics',
        card3Body: 'Data-driven insights',
        card4Icon: 'users-three',
        card4Title: 'Training',
        card4Body: 'Team capability building',
        card5Icon: 'shield-check',
        card5Title: 'Compliance',
        card5Body: 'Regulatory guidance',
        card6Icon: 'globe',
        card6Title: 'Global Support',
        card6Body: '24/7 worldwide assistance',
      },
    ],

    // CARD-STACK: Multiple variations showing different cardCounts and content styles
    'card-stack-slide': [
      {
        _variation: '3 cards with bullet lists',
        title: 'Implementation Phases',
        subtitle: 'Detailed breakdown',
        cardCount: '3',
        card1Label: 'Phase 1: Discovery',
        card1Body: '- Stakeholder interviews\\n- Requirements gathering\\n- Technical assessment',
        card2Label: 'Phase 2: Design',
        card2Body: '- Architecture planning\\n- Prototype development\\n- User testing',
        card3Label: 'Phase 3: Delivery',
        card3Body: '- Implementation\\n- Training and rollout\\n- Support setup',
      },
      {
        _variation: '2 cards for comparison (pros/cons style)',
        title: 'Option Comparison',
        subtitle: 'Weighing our choices',
        cardCount: '2',
        card1Label: 'Option A: Build',
        card1Body: '- Full customization\\n- Higher initial cost\\n- Long-term ownership\\n- Complete control',
        card2Label: 'Option B: Buy',
        card2Body: '- Faster deployment\\n- Lower upfront cost\\n- Vendor dependency\\n- Standard features',
      },
      {
        _variation: '4 cards for detailed breakdown',
        title: 'Quarterly Objectives',
        subtitle: 'What we aim to achieve',
        cardCount: '4',
        card1Label: 'Q1: Foundation',
        card1Body: '- Team hiring\\n- Infrastructure setup\\n- Initial planning',
        card2Label: 'Q2: Development',
        card2Body: '- Core features\\n- Testing framework\\n- Documentation',
        card3Label: 'Q3: Launch',
        card3Body: '- Beta release\\n- User feedback\\n- Iteration',
        card4Label: 'Q4: Scale',
        card4Body: '- Full release\\n- Marketing push\\n- Growth metrics',
      },
    ],

    // TEXT-BLOCKS: MULTIPLE VARIATIONS showing different row configurations
    'text-blocks-slide': [
      {
        _variation: 'Programme activities A, B, C → Outputs (IDEAL FOR CAUSALITY)',
        title: 'Human Capital Development',
        subtitle: 'How our instruments produce results',
        row1Title: 'Instruments',
        row1Count: '3',
        row1Color: 'yellow',
        row1Block1Title: 'A) Learning Communities',
        row1Block1Body: 'For students, researchers and practitioners',
        row1Block2Title: 'B) Education Modules',
        row1Block2Body: 'Lifelong learning and upskilling',
        row1Block3Title: 'C) Training Vouchers',
        row1Block3Body: 'Professional skills development',
        arrow1: 'down',
        row2Enabled: 'yes',
        row2Title: 'Outputs',
        row2Count: '3',
        row2Color: 'black',
        row2Block1Title: '12 Communities',
        row2Block1Body: 'Active learning networks',
        row2Block2Title: '30 Modules',
        row2Block2Body: 'Training programmes',
        row2Block3Title: '10,000 Professionals',
        row2Block3Body: 'Educated and upskilled',
      },
      {
        _variation: 'Two rows with arrow (cause → effect)',
        title: 'Challenges and Solutions',
        subtitle: 'How we address key issues',
        row1Count: '3',
        row1Color: 'yellow',
        row1Block1Title: 'Challenge A',
        row1Block1Body: 'Market uncertainty',
        row1Block2Title: 'Challenge B',
        row1Block2Body: 'Resource constraints',
        row1Block3Title: 'Challenge C',
        row1Block3Body: 'Technical complexity',
        arrow1: 'down',
        row2Enabled: 'yes',
        row2Count: '3',
        row2Color: 'black',
        row2Block1Title: 'Solution A',
        row2Block1Body: 'Agile approach',
        row2Block2Title: 'Solution B',
        row2Block2Body: 'Partnerships',
        row2Block3Title: 'Solution C',
        row2Block3Body: 'Modular design',
      },
      {
        _variation: 'Three rows (input → process → output)',
        title: 'Value Creation Process',
        subtitle: 'From inputs to outcomes',
        row1Title: 'Inputs',
        row1Count: '4',
        row1Color: 'yellow',
        row1Block1Title: 'Data',
        row1Block1Body: 'Raw information',
        row1Block2Title: 'Resources',
        row1Block2Body: 'Team and tools',
        row1Block3Title: 'Insights',
        row1Block3Body: 'Market research',
        row1Block4Title: 'Feedback',
        row1Block4Body: 'User input',
        arrow1: 'down',
        row2Enabled: 'yes',
        row2Title: 'Processing',
        row2Count: '2',
        row2Color: 'black',
        row2Block1Title: 'Analysis',
        row2Block1Body: 'Deep dive into patterns',
        row2Block2Title: 'Synthesis',
        row2Block2Body: 'Combining insights',
        arrow2: 'down',
        row3Enabled: 'yes',
        row3Title: 'Outputs',
        row3Count: '3',
        row3Color: 'yellow',
        row3Block1Title: 'Strategy',
        row3Block1Body: 'Clear direction',
        row3Block2Title: 'Actions',
        row3Block2Body: 'Concrete steps',
        row3Block3Title: 'Results',
        row3Block3Body: 'Measurable impact',
      },
      {
        _variation: 'Single row grid (simpler than icon-card-grid)',
        title: 'Key Focus Areas',
        subtitle: 'Our priorities this quarter',
        row1Count: '4',
        row1Color: 'black',
        row1Block1Title: 'Growth',
        row1Block1Body: 'Expand market share',
        row1Block2Title: 'Quality',
        row1Block2Body: 'Improve standards',
        row1Block3Title: 'Efficiency',
        row1Block3Body: 'Optimize processes',
        row1Block4Title: 'Culture',
        row1Block4Body: 'Strengthen team',
        arrow1: 'none',
        row2Enabled: 'no',
      },
      {
        _variation: 'Two rows comparison (no arrow - contrast)',
        title: 'Before vs After',
        subtitle: 'The transformation',
        row1Title: 'Before',
        row1Count: '3',
        row1Color: 'yellow',
        row1Block1Title: 'Manual',
        row1Block1Body: 'Time-consuming',
        row1Block2Title: 'Siloed',
        row1Block2Body: 'Poor collaboration',
        row1Block3Title: 'Reactive',
        row1Block3Body: 'Waiting for issues',
        arrow1: 'none',
        row2Enabled: 'yes',
        row2Title: 'After',
        row2Count: '3',
        row2Color: 'black',
        row2Block1Title: 'Automated',
        row2Block1Body: 'Efficient workflows',
        row2Block2Title: 'Connected',
        row2Block2Body: 'Seamless sharing',
        row2Block3Title: 'Proactive',
        row2Block3Body: 'Preventing problems',
      },
    ],

    'kpi-metrics-slide': [{
      title: 'Key Results',
      background: 'lime',
      metrics: [
        { value: '85', unit: '%', label: 'Customer Satisfaction', delta: '+12%' },
        { value: '2.5', unit: 'M', label: 'Users Reached', delta: '+500K' },
        { value: '40', unit: '%', label: 'Cost Reduction' },
      ],
    }],
    'quote-slide': [{
      quote: 'Innovation distinguishes between a leader and a follower.',
      authorName: 'Steve Jobs',
      authorTitle: 'Co-founder, Apple Inc.',
    }],
    'image-text-slide': [{
      title: 'Our Approach',
      body: '- User-centered design process\\n- Iterative development cycles\\n- Continuous feedback integration',
      image: '',
      imageSide: 'right',
      background: 'lime',
    }],
    'team-cards-slide': [{
      title: 'Leadership Team',
      subtitle: 'Meet our experts',
      cardCount: '3',
      card1Name: 'Jane Smith',
      card1Byline: 'CEO',
      card2Name: 'John Doe',
      card2Byline: 'CTO',
      card3Name: 'Alice Johnson',
      card3Byline: 'COO',
    }],

    // TABLE-SLIDE: Critical - uses rows array with c1, c2, c3... keys, NOT TSV string!
    'table-slide': [
      {
        _variation: '4-column comparison table with header',
        title: 'Regional Performance Comparison',
        caption: 'Q4 2024 results across regions',
        colCount: '4',
        headerRow: 'on',
        rows: [
          { c1: 'Region', c2: 'Revenue', c3: 'Growth', c4: 'Status' },
          { c1: 'North', c2: '€2.4M', c3: '+15%', c4: 'On target' },
          { c1: 'South', c2: '€1.8M', c3: '+8%', c4: 'Growing' },
          { c1: 'East', c2: '€1.2M', c3: '+22%', c4: 'Exceeding' },
          { c1: 'West', c2: '€2.1M', c3: '+11%', c4: 'On target' },
        ],
        background: 'lime',
      },
      {
        _variation: '3-column feature matrix',
        title: 'Feature Comparison',
        caption: 'What each plan includes',
        colCount: '3',
        headerRow: 'on',
        rows: [
          { c1: 'Feature', c2: 'Basic', c3: 'Pro' },
          { c1: 'Users', c2: '5', c3: 'Unlimited' },
          { c1: 'Storage', c2: '10 GB', c3: '100 GB' },
          { c1: 'Support', c2: 'Email', c3: '24/7 Priority' },
          { c1: 'Analytics', c2: 'Basic', c3: 'Advanced' },
        ],
        background: 'lime',
      },
      {
        _variation: '5-column benchmark table',
        title: 'International Benchmark',
        caption: 'Comparing key metrics across countries',
        colCount: '5',
        headerRow: 'on',
        rows: [
          { c1: 'Country', c2: 'Companies', c3: 'Employees', c4: 'Revenue (B)', c5: 'Growth' },
          { c1: 'Germany', c2: '~600', c3: '12,000', c4: '€4.2', c5: '+8%' },
          { c1: 'Netherlands', c2: '~280', c3: '5,500', c4: '€1.8', c5: '+12%' },
          { c1: 'Belgium', c2: '~150', c3: '3,200', c4: '€0.9', c5: '+6%' },
        ],
        background: 'lime',
      },
    ],

    // CHART-SLIDE: Uses TSV format for data (tabs between columns, newlines between rows)
    'chart-slide': [
      {
        _variation: 'Bar chart with categories',
        title: 'Revenue by Product Line',
        subtitle: 'FY 2024 breakdown',
        chartType: 'bar',
        data: 'Product\tRevenue\nElectronics\t450000\nSoftware\t380000\nServices\t290000\nAccessories\t180000',
        xLabel: 'Product Line',
        yLabel: 'Revenue (€)',
      },
      {
        _variation: 'Line chart showing trend over time',
        title: 'Monthly Active Users',
        subtitle: 'Growth trajectory 2024',
        chartType: 'line',
        data: 'Month\tUsers (K)\nJan\t120\nFeb\t135\nMar\t148\nApr\t162\nMay\t185\nJun\t210',
        xLabel: 'Month',
        yLabel: 'Users (thousands)',
      },
      {
        _variation: 'Pie chart for distribution',
        title: 'Market Share Distribution',
        subtitle: 'Current competitive landscape',
        chartType: 'pie',
        data: 'Segment\tShare\nOur Company\t35\nCompetitor A\t28\nCompetitor B\t22\nOthers\t15',
      },
      {
        _variation: 'Multi-series bar chart',
        title: 'Quarterly Comparison',
        subtitle: 'Year-over-year performance',
        chartType: 'bar',
        data: 'Quarter\t2023\t2024\nQ1\t1200\t1450\nQ2\t1350\t1620\nQ3\t1480\t1890\nQ4\t1550\t2100',
        xLabel: 'Quarter',
        yLabel: 'Revenue (K)',
      },
    ],
  };
  return examples[type] || null;
}

/**
 * Get example content JSON for a slide type (backward compatibility)
 */
function getSlideTypeExample(type) {
  const examples = getSlideTypeExamples(type);
  if (!examples) return null;
  // Return first example for backward compatibility
  return examples[0];
}

/**
 * Build a prompt section describing a specific slide type
 */
export function buildSlideTypeDescription(type) {
  const def = SLIDE_TYPE_CATALOG[type];
  if (!def) return '';

  const lines = [];
  lines.push(`═══ ${type} ═══`);
  lines.push(def.description.trim());
  lines.push('');

  if (def.bestFor?.length) {
    lines.push('BEST FOR:');
    def.bestFor.forEach((item) => lines.push(`  • ${item}`));
    lines.push('');
  }

  // Add explicit JSON examples - show ALL variations for complex types
  const examples = getSlideTypeExamples(type);
  if (examples && examples.length > 0) {
    if (examples.length === 1) {
      lines.push('EXACT CONTENT SCHEMA:');
      lines.push('```json');
      lines.push(JSON.stringify(examples[0], null, 2));
      lines.push('```');
    } else {
      lines.push(`CONTENT SCHEMA VARIATIONS (${examples.length} patterns):`);
      examples.forEach((ex, idx) => {
        const variationName = ex._variation || `Variation ${idx + 1}`;
        // Remove the _variation field from the actual example
        const cleanExample = { ...ex };
        delete cleanExample._variation;
        lines.push('');
        lines.push(`--- ${variationName} ---`);
        lines.push('```json');
        lines.push(JSON.stringify(cleanExample, null, 2));
        lines.push('```');
      });
    }
    lines.push('');
  }

  return lines.join('\n');
}

/**
 * Build the full catalog prompt for Phase 2 slide refinement
 */
export function buildPhase2CatalogPrompt() {
  const phase2Types = getPhase2SlideTypes();
  const sections = phase2Types.map((type) => buildSlideTypeDescription(type));

  return `SLIDE TYPE CATALOG
==================

CRITICAL: Use the EXACT content schema shown for each slide type.
Do NOT mix schemas between types (e.g., quote-slide has NO image field).

═══════════════════════════════════════════════════════════════════════════════
STRUCTURAL SLIDES (for opening/chapter/quote/closing intents)
═══════════════════════════════════════════════════════════════════════════════

═══ title-slide ═══
For intent:"opening" ONLY. The first slide of the deck.
EXACT CONTENT SCHEMA:
\`\`\`json
{
  "title": "Presentation Title",
  "subtitle": "Speaker Name or Date",
  "background": "lime"
}
\`\`\`

═══ chapter-title-slide ═══
For intent:"chapter" ONLY. Section dividers.
EXACT CONTENT SCHEMA:
\`\`\`json
{
  "title": "Chapter Title",
  "subtitle": "Optional subtitle"
}
\`\`\`

═══ quote-slide ═══
For intent:"quote" ONLY. A single powerful quote.
EXACT CONTENT SCHEMA (NO image field, NO bullets):
\`\`\`json
{
  "quote": "The actual quote text, 1-3 sentences max.",
  "authorName": "Person Name",
  "authorTitle": "Their Role or Title"
}
\`\`\`

═══ payoff-slide ═══
For intent:"closing" ONLY. Final slide.
EXACT CONTENT SCHEMA:
\`\`\`json
{
  "tagline": "Optional closing message"
}
\`\`\`

═══════════════════════════════════════════════════════════════════════════════
CONTENT SLIDES (for intent:"content")
═══════════════════════════════════════════════════════════════════════════════

IMPORTANT: A specialized slide type is ALWAYS better than content-slide.
Choose the type that best fits the content structure.

${sections.join('\n')}`;
}
