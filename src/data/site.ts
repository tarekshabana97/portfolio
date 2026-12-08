// All landing-page copy lives here. Source: Figma "Product Designer Portfolio",
// frame 278:7400 (desktop) and 287:8229 (phone). Edit copy here, not in components.

export const site = {
  name: 'Tarek Shabana',
  title: 'Tarek Shabana · Product designer',
  description:
    'Tarek Shabana is a product designer. Case studies on checkout, spending insights and AI talent matching.',
  email: 'tarekshabana97@gmail.com',
  linkedin: 'https://www.linkedin.com/in/tarek-shabana-6244b923b/',
  nav: [
    { label: 'Work', href: '/#work' },
    { label: 'Side projects', href: '/#side-projects' },
    { label: 'Contact', href: '/#contact' },
  ],
  footer: '© 2026 Tarek Shabana',
};

export const hero = {
  greeting: "Hi, I'm Tarek",
  // Each line is a list of segments; `accent` segments are set in green.
  // Figma 545:11250 (copy rewrite, 2026-11-19): three lines on desktop, as
  // Figma breaks them; on a phone the lines wrap on their own
  title: [[{ text: 'I design clear,' }], [{ text: 'well-tested products' }], [{ text: 'people use every day.' }]],
  layerName: 'hero/title',
  comment:
    'I enjoy figuring out why something feels confusing, trying different ideas, and seeing whether they make it easier to use.',
  stampYear: '2026',
};

export type Status = { label: string; filled: boolean };

export type CaseStudy = {
  slug: 'checkout' | 'insights' | 'lyrise';
  frameLabel: string;
  status: Status;
  eyebrow: string;
  title: [string, string];
  summary: string;
  /** the headline number, drawn as a note pinned to the cover (Figma 461:7606 desktop, 479:8147 phone).
   *  Only LyRise shows one (Tarek, 2026-11-15). */
  note?: { kicker: string; value: string; text: string };
};

// The order of the covers on the landing page, of "Next case study" at the
// foot of each case page (the next one here, the last back to the first) and
// of the stacked cards. Insights first (Tarek, 2026-11-18).
export const caseStudies: CaseStudy[] = [
  {
    slug: 'insights',
    frameLabel: 'Spending insights',
    status: { label: 'Handed off', filled: false },
    eyebrow: 'Flash · Insights',
    title: ['Making spending', 'easier to understand.'],
    summary:
      "I redesigned Flash's Insights screen to help people understand their spending and keep track of their expenses.",
  },
  {
    slug: 'checkout',
    frameLabel: 'Checkout',
    status: { label: 'Shipped', filled: true },
    eyebrow: 'Flash · Checkout',
    title: ['Making room for', 'more ways to pay.'],
    summary:
      'Flash was adding new payment methods, so the checkout screens had to be redesigned to fit them. I compared two designs in 126 unmoderated usability tests.',
  },
  {
    slug: 'lyrise',
    frameLabel: 'LyRise',
    status: { label: 'Limited beta', filled: false },
    eyebrow: 'LyRise · AI Talent Matcher',
    title: ['From chat replies', 'to confident choices.'],
    summary:
      'I replaced text-only recommendations with talent profiles. In a limited beta, time to a match was 54% lower than with the chat-only MVP.',
    note: { kicker: 'Limited beta', value: '54%', text: 'faster to a match' },
  },
];

export const cta = 'Read the case study';

export const panelCopy = {
  checkout: {
    label: '2 checkout designs · 126 usability tests',
    // the animated cover (CheckoutPanel.astro, scene mode): what was wrong with
    // the old checkout left of the phone, then the change right of it. On a
    // phone both sit over the device, the problem first and the change under it.
    // The list caption's last word stretches ("long" gains an o pair with each
    // new method), so it ends the caption: nothing after it moves.
    scene: {
      summaryProblem: ['Four rows', 'of detail', 'up front'],
      summaryChange: ['Details', 'fold away'],
      list: ['The list got', 'long'],
      row: ['Now it is', 'one row'],
      sheet: ['All methods', 'in one sheet'],
      before: 'The checkout before the redesign',
      replay: 'Replay',
    },
    // the compare's labels, as the Insights cover's (InsightsPanel.astro)
    compare: {
      before: 'Before',
      beforeCaption: 'Previous checkout screen',
      after: 'After',
      afterCaption: 'Redesigned checkout screen',
    },
  },
  insights: {
    before: 'Before',
    beforeCaption: 'Previous Insights screen',
    after: 'After',
    afterCaption: 'Redesigned Insights screen',
    hint: 'Drag to compare',
    cursor: 'you',
    // the animated cover (insights-scene.ts): a problem with the previous
    // screen left of the phone, its change right of it; one line each on a phone
    scene: {
      // the screen title (Tarek, 2026-11-19: a screen title, not a name)
      nameProblem: ['From', 'Insights'],
      nameChange: ['To', 'Expenses'],
      // a change with no problem before it (Tarek: "we introduced rebranding gradient")
      gradChange: ['The', 'rebrand', 'brought in', 'a gradient'],
      listProblem: ['Expenses', 'hid behind', 'a link'],
      listChange: ['Now they sit', 'in the', 'expenses page'],
      // Tarek, 2026-11-19: "no longer fits" (was "hid the list")
      barProblem: ['The white bar', 'no longer fits'],
      barChange: ['Clear glass,', 'Flash lime'],
      replay: 'Replay',
    },
  },
  lyrise: { comment: 'Profiles put candidate experience and skills in one place.' },
};

// Shown on a case-study hero once its cover has opened: the product's own typeface
// and colours, in the same Figma-style pieces as the landing hero. Source: hero
// panels 303:9315 and 343:11098 (desktop), 307:9910 and 348:11251 (phone).
// `font` must have an entry in type-specimens.ts. Swatches are sampled from the screens.
export type HeroKit = {
  font: string;
  swatches: string[];
  people?: {
    label: string;
    /** label at phone width */
    short: string;
    caption: string;
    list: { name: string; initial?: string; color?: 'purple' | 'blue'; photo?: boolean }[];
  };
};

export const kitLabels = { type: 'Typography', colors: 'Colors' };

export const heroKits: Partial<Record<CaseStudy['slug'], HeroKit>> = {
  checkout: {
    font: 'Raleway',
    swatches: ['#f5f5f5', '#2c2c84', '#cbf15e', '#11111a'],
  },
  lyrise: {
    font: 'Geist',
    swatches: ['#2b59f0', '#0e9a7b', '#f1f3f6', '#0d1424'],
  },
  insights: {
    font: 'Raleway',
    swatches: ['#151533', '#2c2c84', '#c8d1ff', '#cbf15e'],
    people: {
      label: 'User interviews',
      short: 'Interviews',
      caption: 'Nadia, Tariq and I ran the interviews',
      list: [
        { name: 'Nadia Safwat', initial: 'N', color: 'purple' },
        { name: 'Tariq Ragab', initial: 'T', color: 'blue' },
        { name: 'Tarek Shabana', photo: true },
      ],
    },
  },
};

export const sideProjects = {
  cinversum: {
    frameLabel: 'Cinversum · personal project',
    eyebrow: 'Personal project · Mobile app',
    name: 'Cinversum',
    summary: 'A movie app with recommendations based on your mood.',
    status: { label: 'Coming soon', filled: false },
    moods: ['cozy', 'slow burn', 'tense'],
  },
  telther: {
    frameLabel: 'Telther · personal project',
    eyebrow: 'Personal project · Web app',
    name: 'Telther',
    summary: 'An AI caller that confirms prescriptions by phone.',
    status: { label: 'Coming soon', filled: false },
    link: { label: 'View the landing page here', href: 'https://www.telther.com' },
    callStart: 42, // seconds shown on the call chip
    confirmed: 'Prescription confirmed',
  },
};

// The tools line of the CV (without FigJam, which lives inside Figma) plus Miro,
// Maze, Claude Code and Codex from the career profile. `icon` is a file in
// src/assets/tools. The strip starts with the first item in the middle of the row.
export const tools = {
  label: 'Tools I work with',
  items: [
    { name: 'Figma', icon: 'figma' },
    { name: 'Miro', icon: 'miro' },
    { name: 'Framer', icon: 'framer' },
    { name: 'InVision', icon: 'invision' },
    { name: 'After Effects', icon: 'after-effects' },
    { name: 'Illustrator', icon: 'illustrator' },
    { name: 'Photoshop', icon: 'photoshop' },
    { name: 'Premiere', icon: 'premiere' },
    { name: 'LottieFiles', icon: 'lottiefiles' },
    { name: 'Maze', icon: 'maze' },
    { name: 'Amplitude', icon: 'amplitude' },
    { name: 'Mixpanel', icon: 'mixpanel' },
    { name: 'Hotjar', icon: 'hotjar' },
    { name: 'Heap', icon: 'heap' },
    { name: 'Mouseflow', icon: 'mouseflow' },
    { name: 'Google Analytics', icon: 'google-analytics' },
    { name: 'Metabase', icon: 'metabase' },
    { name: 'Claude Code', icon: 'claude-code' },
    { name: 'Codex', icon: 'codex' },
  ],
};

export const contact = {
  frameLabel: 'Contact',
  title: 'Get in touch',
  comment: 'Have a role or project in mind? Send me an email.',
  button: 'Email me',
  linkedinLabel: 'LinkedIn',
};
