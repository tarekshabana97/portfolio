// Copy and data for the Insights case study. Source: Figma "Product Designer
// Portfolio", section "Case study · Insights · 2026-11-10" (desktop 343:10836,
// phone 348:10899). Facts come from the "Flash Case Studies V1" deck.
// Flash's own analytics stay qualitative here: no production numbers.
// `screen` values are file keys: src/assets/screens/insights-<key>.png

export const insights = {
  eyebrow: 'Flash · Insights · 2026',
  summary:
    "Flash's expense tracking was barely used. Most of the people I interviewed did not know it existed, and the few who had opened it found a chart instead of their expenses. I redesigned the screen so the expenses come first.",
  details: [
    ['Role', 'Product designer. I ran one interview segment, then owned the UI and UX through to the final screens'],
    ['Company', 'Flash, consumer fintech'],
    ['Year', '2026'],
    ['Tools', 'Figma'],
  ],
  stats: [
    { value: '10', label: 'interviews I ran with heavy Flash users who had never opened Insights' },
    { value: '3', label: 'directions taken from wireframe to UI before choosing one' },
    { value: 'Handed off', label: 'designed and handed to engineering, waiting on release' },
  ],
  rail: [
    { id: 'overview', label: 'Overview' },
    { id: 'start', label: 'The starting point' },
    { id: 'research', label: 'Research' },
    { id: 'problem', label: 'The problem' },
    { id: 'wireframes', label: 'Wireframes' },
    { id: 'directions', label: 'Directions' },
    { id: 'final', label: 'The final screen' },
    { id: 'flow', label: 'Across the flow' },
    { id: 'status', label: 'Where it stands' },
  ],

  start: {
    label: 'The starting point',
    title: 'A feature that few people used',
    body: [
      'Flash already tracked expenses on a screen called Insights. Anything paid through Flash was added automatically, and people could add other expenses by hand. The feature was barely getting used, so the team ran research to find out why.',
    ],
    beforeLabel: 'Before · the live Insights screen',
    beforeAlt: 'The live Insights screen before the redesign: a monthly total, a chart and the top categories',
    // stickers sit beside the phone, never on the screen; `short` is the phone-width wording
    stickers: [
      { text: 'Expenses hide here', short: 'Expenses here' },
      { text: 'Chart and categories', short: 'Chart first' },
    ],
    cards: [
      {
        eyebrow: 'My role',
        title: 'One segment, then the design',
        body: 'Nadia, the product design lead, wrote the research plan. She, Tariq and I ran the interviews. I ran one segment, then took the project from the problem it surfaced to the final screens.',
      },
      {
        eyebrow: 'The live screen',
        title: 'A chart and top categories',
        body: 'The expenses themselves were one tap away, behind a small transactions link under the total.',
      },
    ],
  },

  research: {
    label: 'Research',
    title: 'What the research found',
    body: [
      'Nadia planned four behavioural segments. I took the fourth: heavy Flash users who had never opened Insights once. The team also reviewed how people moved through the screen.',
    ],
    findings: [
      { value: 'Most', label: 'visitors left straight back to Home within seconds of arriving' },
      { value: 'Almost none', label: 'of the people who visited ever added an expense' },
      { value: 'Every one', label: 'of the heavy users I interviewed had never heard of the feature' },
    ],
    note: 'Research plan: Nadia Safwat, product design lead. Interviews: Nadia Safwat, Tariq Ragab and me, covering three of the four planned segments.',
  },

  problem: {
    label: 'The problem',
    title: 'Invisible on two levels',
    body: [
      'The research turned one question into two problems, so the design had two jobs: make the feature discoverable from the home screen, and fix the information hierarchy inside so expenses stop hiding behind a link.',
    ],
    cards: [
      {
        eyebrow: 'Level 1 · The home screen',
        title: 'People did not know it existed',
        body: 'Most of the people I interviewed did not know Flash had expense tracking at all. The home screen entry was called Insights, which does not say that it tracks expenses.',
      },
      {
        eyebrow: 'Level 2 · Inside the screen',
        title: 'Expenses hid behind a link',
        body: 'The few who had opened it found a chart and their top categories. Their expenses were one tap away, behind a transactions link under the total that nobody noticed.',
      },
    ],
  },

  wireframes: {
    label: 'Wireframes',
    title: 'Structure first, in grey boxes',
    body: [
      'I started with information architecture, before any colour: where the expenses sit, whether categories share the screen, and what the entry point to a full list should be. I wireframed three structures.',
    ],
    structure: {
      label: 'Wireframes · where the expenses sit',
      // three pairs, each with one caption under it
      pairs: [
        {
          caption: 'Categories in a collapsing card',
          screens: [
            { screen: 'wire-1', alt: 'Wireframe: a spending chart with the categories in a card below' },
            { screen: 'wire-2', alt: 'Wireframe: the categories card expanded, with the expenses inside each category' },
          ],
        },
        {
          caption: 'Categories and expenses as tabs',
          screens: [
            { screen: 'wire-3', alt: 'Wireframe: a spending chart with Categories and Expenses tabs below' },
            { screen: 'wire-4', alt: 'Wireframe: the Expenses tab open, showing a list of expenses' },
          ],
        },
        {
          caption: 'List first',
          screens: [
            { screen: 'wire-5', alt: 'Wireframe: a light chart with the expense list right under it' },
            { screen: 'wire-6', alt: 'Wireframe: categories as bars with the expense list right under them' },
          ],
        },
      ],
    },
    entry: {
      title: 'The way in from the home screen',
      body: 'The other half of the problem was reaching someone on the home screen who does not know expense tracking exists. I tried a Track tab, a spending card in the feed, and a place in the bottom navigation.',
      label: 'Wireframes · entry points on the home screen',
      caption: 'Entry points tried on the home screen, before the screen itself was settled.',
      screens: [
        { screen: 'entry-1', alt: 'Home screen wireframe with Discover, Pay, Track and Insights tabs' },
        { screen: 'entry-2', alt: 'Home screen wireframe with the Track tab open and an Add expense ring' },
        { screen: 'entry-3', alt: 'Home screen wireframe with the Pay tab open' },
        { screen: 'entry-4', alt: 'Home screen wireframe with a spending card in the feed and Insights in the bottom navigation' },
        { screen: 'entry-5', alt: 'Home screen in colour with Insights in the bottom navigation' },
      ],
    },
  },

  directions: {
    label: 'Directions',
    title: 'The directions weighed',
    body: [
      'Three directions went from wireframe to UI: separate tabs, expenses rising over the insights, and everything on one screen.',
    ],
    tabs: {
      title: 'Separate tabs',
      status: { label: 'Not chosen', filled: false },
      comment: 'Clearer, but the hierarchy fights itself. Filters sit above the tabs they control, and the tab name repeats the home entry.',
      screens: [
        { screen: 'tabs-1', alt: 'Separate tabs, variant one: chart on top, Categories tab open' },
        { screen: 'tabs-2', alt: 'Separate tabs, variant one: Expenses tab open with search and filters' },
        { screen: 'tabs-3', alt: 'Separate tabs, variant two: Insights tab open with the chart' },
        { screen: 'tabs-4', alt: 'Separate tabs, variant two: Expenses tab open with the list' },
      ],
    },
    over: {
      title: 'Expenses over insights',
      status: { label: 'Not chosen', filled: false },
      comment: 'Too dynamic. Expenses rising over the insights complicated the interaction, with no clear benefit in return.',
      screens: [
        { screen: 'over-1', alt: 'Expenses over insights: the expense list collapsed at the bottom of the chart' },
        { screen: 'over-2', alt: 'Expenses over insights: the expense list pulled up over the chart' },
      ],
    },
    one: {
      title: 'All in one screen',
      status: { label: 'Chosen', filled: true },
      stickers: ['Everything in one scroll', 'One set of filters'],
      screen: 'one',
      alt: 'All in one screen: total, chart and the expense list on a single screen',
    },
  },

  final: {
    label: 'The final screen',
    title: 'The final screen',
    body: [
      'Expenses now sit on the screen people land on, under the total and the trend. The same structure carries into each category.',
    ],
    status: { label: 'Handed off', filled: false },
    screens: [
      {
        screen: 'final-expenses',
        sticker: 'In the expenses page',
        short: 'In the page',
        alt: 'Final Your expenses screen: total, trend line and the list of expenses',
      },
      {
        screen: 'final-category',
        sticker: 'Same layout per category',
        short: 'Per category',
        alt: 'Final category screen for Food and Dining, with the same layout',
      },
    ],
    cards: [
      {
        title: 'Now they sit in the expenses page',
        body: 'Spending, the list of expenses and the categories all read without a tap, which is what people asked for in their own words.',
      },
      {
        title: 'Flash payments were already there',
        body: 'Anything paid through Flash was always added automatically. The screen now shows those expenses, so it is full even for people who never log by hand.',
      },
      {
        title: 'From Insights to Expenses',
        body: 'The home screen entry and the screen title now both say Expenses, so people who never knew this existed can tell what it is before tapping.',
      },
    ],
  },

  flow: {
    label: 'Across the flow',
    title: 'Across the whole flow',
    body: [
      'Making expenses the point meant building the rest around them: a full list you can search, filters by category and by source, and a clear label for what Flash added and what you added yourself.',
    ],
    list: {
      label: 'All expenses · search and filters',
      screens: [
        { screen: 'flow-list', label: 'All expenses', alt: 'The full list of expenses with search' },
        { screen: 'flow-filters', label: 'Filters', alt: 'The filter sheet: filter by source and by category', short: true },
        { screen: 'flow-filtered', label: 'Filtered list', alt: 'The list with filters applied as chips' },
        { screen: 'flow-swipe', label: 'Swipe to exclude', alt: 'An expense row swiped to show the Exclude action' },
      ],
    },
    quick: {
      title: 'Managing an expense, and learning how',
      body: 'Swipe to exclude an expense from your totals, or to delete it. A swipe is invisible until someone shows you, so a short sheet teaches the gestures the first time you arrive.',
      label: 'Quick actions · and the sheet that teaches them',
      screens: [
        { screen: 'quick-1', label: 'Expense list', alt: 'The expense list on the Your expenses screen' },
        { screen: 'quick-2', label: 'Delete, with a confirmation', alt: 'An expense swiped left, with a sheet that confirms the delete' },
        { screen: 'quick-3', label: 'Swipe right to exclude', alt: 'An expense swiped right to show the Exclude action' },
        { screen: 'coach-2', label: 'First-use sheet · delete', alt: 'First-use sheet: swipe left to delete an expense', short: true },
        { screen: 'coach-3', label: 'First-use sheet · exclude', alt: 'First-use sheet: swipe right to exclude an expense', short: true },
      ],
    },
    // shown on the pill of a side-scrolling strip at phone width
    swipe: 'Swipe for more',
  },

  status: {
    label: 'Where it stands',
    title: 'Where it stands',
    body: [
      'Designed, handed off and waiting on release, so there are no adoption numbers to claim yet. The research left a baseline, and three questions for the launch data to answer.',
    ],
    cards: [
      {
        title: 'Does the new title get people in?',
        body: 'Insights is now Expenses on the home screen. The first thing to watch is whether more people open it at all.',
      },
      {
        title: 'Do they reach their expenses?',
        body: 'The list used to hide behind a link nobody noticed. Now it sits in the expenses page, so visits should end on expenses instead of going back to Home.',
      },
      {
        title: 'Do the quick actions get used?',
        body: 'The swipe actions have no visible handle by design, and a first-use sheet teaches them once. Watch whether people swipe, or keep opening the row to edit instead.',
      },
    ],
  },

  next: { frameLabel: 'Next case study' },
};
