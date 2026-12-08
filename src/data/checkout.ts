// Copy and data for the checkout case study. Source: Figma "Product Designer
// Portfolio", section "Case study · Checkout · 2026-11-10" (desktop 303:9053,
// phone 307:9558). Facts come from the "Flash Case Studies V1" deck.
// The numbers are usability-test results, not production analytics.

export const checkout = {
  eyebrow: 'Flash · Checkout · 2025',
  summary:
    'Flash was adding new payment methods, so the checkout screen had to be redesigned to fit them. I compared two designs in 126 unmoderated usability tests, and the parts they share went live.',
  details: [
    ['Role', "Product designer, from the PM's ticket to the analysis of the results"],
    ['Company', 'Flash, consumer fintech'],
    ['Year', '2025'],
    ['Tools', 'Figma, Maze'],
  ],
  stats: [
    { value: '126', label: 'unmoderated usability tests on two checkout designs' },
    { value: '90%+', label: 'task success on every task, in both designs' },
    { value: 'Held', label: 'checkout conversion in the quarter after launch' },
  ],
  rail: [
    { id: 'overview', label: 'Overview' },
    { id: 'try', label: 'Take the test' },
    { id: 'brief', label: 'The brief' },
    { id: 'flows', label: 'Users and flows' },
    { id: 'directions', label: 'Directions' },
    { id: 'designs', label: 'The two designs' },
    { id: 'prototypes', label: 'Prototypes' },
    { id: 'test', label: 'The test' },
    { id: 'results', label: 'Results' },
    { id: 'live', label: 'What went live' },
    { id: 'learnings', label: 'Learnings' },
  ],

  brief: {
    label: 'The brief',
    title: 'More payment methods, two constraints',
    body: [
      'Bills, recharges and payments all go through one checkout screen. Flash wanted more ways to pay on it: InstaPay, digital wallets and more cards. The live checkout listed payment methods in a dropdown, so every added method made the open list longer, and people would have to scroll to reach the one they wanted. The new screen had to hold them all, and two numbers could not get worse.',
    ],
    beforeLabel: 'Before · the live checkout',
    beforeAlt: 'The live checkout before the redesign: payment methods in a dropdown and every line of the summary expanded',
    stickers: ['All details open', 'Methods in a dropdown'],
    constraints: [
      {
        eyebrow: 'Constraint 1',
        title: 'Success rate must not drop',
        body: 'Checkout conversion is the revenue line. A design that looks cleaner but converts worse is a failure.',
      },
      {
        eyebrow: 'Constraint 2',
        title: 'Time to pay must not rise',
        body: "Every added second at checkout is drop-off risk. New options couldn't slow down the people who pay today.",
      },
    ],
  },

  // Figma 479:9391 (desktop) and 479:9467 (phone). Box kinds: screen (white),
  // decision (blue outline), action (cream), end (ink).
  flows: {
    label: 'Users and flows',
    title: 'Two paths through one checkout',
    body: [
      'People with a saved payment method and people with nothing saved land on the same checkout screen. Either of them can also apply an offer, add a donation or pay part of the total with Flash rewards before paying, and each one updates the total.',
    ],
    lanes: [
      {
        title: 'Existing user',
        sub: 'Method saved',
        paths: [
          {
            label: 'Keeps the selected method',
            steps: [['screen', 'Checkout'], ['action', 'Tap Pay'], ['end', 'Payment success']],
          },
          {
            label: 'Picks another saved method',
            steps: [
              ['screen', 'Checkout'],
              ['screen', 'Methods bottom sheet'],
              ['decision', 'Saved'],
              ['action', 'Tap Pay'],
              ['end', 'Payment success'],
            ],
          },
          {
            label: 'Adds a new method',
            steps: [
              ['screen', 'Checkout'],
              ['screen', 'Methods bottom sheet'],
              ['decision', 'New'],
              ['action', 'Tap “Add card or wallet and pay”'],
              ['screen', 'Add it, then pay'],
              ['end', 'Payment success'],
            ],
          },
        ],
      },
      {
        title: 'New user',
        sub: 'Nothing saved',
        paths: [
          {
            label: '',
            steps: [
              ['screen', 'Checkout'],
              ['action', 'Pick a method'],
              ['action', 'Tap “Add card or wallet and pay”'],
              ['screen', 'Add it, then pay'],
              ['end', 'Payment success'],
            ],
          },
        ],
      },
      {
        title: 'Add-ons',
        sub: 'Either user, on the checkout, before paying',
        paths: [
          { label: '', steps: [['action', 'Apply an offer'], ['screen', 'Discount comes off, total updates']] },
          { label: '', steps: [['action', 'Switch on the donation'], ['screen', 'Donation added, total updates']] },
          {
            label: '',
            steps: [['action', 'Switch on Pay with Flash'], ['screen', 'Rewards pay part, the card pays the rest']],
          },
          { label: 'Then', steps: [['action', 'Tap Pay, as above']] },
        ],
      },
    ] as { title: string; sub: string; paths: { label: string; steps: [string, string][] }[] }[],
  },

  // Figma 481:8464 (desktop) and 482:9901 (phone)
  directions: {
    label: 'Directions',
    title: 'Choosing where to show payment methods',
    body: [
      'I first tried a separate screen for choosing a payment method. That meant leaving checkout for a single choice. A bottom sheet kept the checkout visible, so I took that direction forward and explored how to group saved methods and new options.',
    ],
    selection: {
      title: 'Payment method selection',
      own: { label: 'Own screen', status: { label: 'Not chosen', filled: false } },
      sheet: { label: 'Bottom sheet', status: { label: 'Chosen', filled: true } },
      screens: [
        { label: 'Own screen', alt: 'Payment methods on a separate full screen, grouped into cards, wallets and other methods' },
        { label: 'Single list', alt: 'A bottom sheet over the checkout with every method in one list' },
        { label: 'Grouped by type, A', alt: 'A bottom sheet grouping cards, digital wallets and other methods into boxed sections' },
        { label: 'Grouped by type, B', alt: 'A bottom sheet grouping cards, wallets and other methods as separate rows' },
      ],
    },
    summary: {
      title: 'Payment summary',
      screens: [
        { label: 'Breakdown open under the header', short: 'Breakdown open', alt: 'Checkout with the cost breakdown open under the header' },
        { label: 'Offers first, summary collapsed', short: 'Summary collapsed', alt: 'Checkout with offers first and the summary collapsed above Pay' },
        { label: 'Offers first, summary open', short: 'Summary open', alt: 'Checkout with offers first and the full summary open above Pay' },
      ],
    },
    drafts: {
      title: 'More drafts',
      count: '7 screens',
      // labels are placeholders until Tarek names them
      alts: [
        'Draft: dark summary at the top with the amounts paid by rewards and by card',
        'Draft: summary card with the discount and Flash rewards listed',
        'Draft: collapsed summary with offers and the donation below',
        'Draft: method sheet with Flash rewards switched on at the top',
        'Draft: method screen grouping cards and wallets together',
        'Draft: summary open above offers',
        'Draft: method sheet with InstaPay marked new',
      ],
    },
    swipe: 'Swipe for more',
  },

  designs: {
    label: 'The two designs',
    title: 'A bottom sheet to hold them all',
    body: [
      'Every payment method moves into a bottom sheet, so new options can join without crowding the screen. The summary collapses to a single total and expands on demand. The two designs share all of that. They differ only in what sits next to the Pay button, so both went through the test.',
    ],
    cards: [
      {
        eyebrow: 'Design 1',
        title: 'Payment method next to Pay',
        body: 'The selected method sits right above the button, and the button repeats the amount: Pay 200.00 EGP.',
        alt: 'Bottom of design 1: the selected card, then a button that says Pay 200.00 EGP',
      },
      {
        eyebrow: 'Design 2',
        title: 'Summary next to Pay',
        body: 'The order summary sits right above the button. With the total already there, the amount on the button looked redundant, so I removed it and the button says Pay now.',
        comment: 'Spoiler: this was a bad idea. The 5-second test shows why.',
        alt: 'Bottom of design 2: the order summary with the total, then a button that says Pay now',
      },
    ],
  },

  prototypes: {
    label: 'Prototypes',
    title: 'Prototypes that behave like the real app',
    // the order is the story: what went wrong with the regular prototype, what it cost, what replaced it
    problem: [
      'I first tried a regular click-through prototype with people in the office. Dead taps, a donation toggle with no feedback and a total that never updated kept stalling them with questions.',
    ],
    decision: [
      'So I built both test prototypes with Figma variables and conditional logic. They respond like the app: methods change, offers apply and the total updates live. Doing that the regular way, with one screen for every state, would have taken more than 100 screens for a single test flow. The conditional version covers it with 29.',
    ],
    // screen counts are the frames in the two sections of the prototype file
    screens: {
      regular: {
        label: 'Regular prototype · 123 screens',
        alt: 'Canvas of the regular prototype: a wall of 123 near-identical checkout screens, one for each state, buried under prototype arrows',
      },
      conditional: {
        label: 'Conditional prototype · 29 screens',
        alt: 'Canvas of the conditional prototype: 29 screens covering the same flow, with a few short arrows per row and one line down the side',
      },
      sticker: '94 fewer screens',
      // the regular prototype was laid out for this comparison only
      note: 'Disclaimer: the regular prototype is only here for show. I never actually built 123 screens.',
      noteBy: 'Tarek',
    },
    stat: {
      value: '~60%',
      label: 'longer to finish checkout on the regular click-through prototype',
      note: 'Time to pay was one of the two numbers that could not get worse, so fake friction would have skewed the timing results.',
    },
    table: {
      title: 'What the prototype keeps track of',
      count: '4 variables',
      rows: [
        { name: 'payment method', value: 'InstaPay', note: 'changes when you pick another one' },
        { name: 'offer applied', value: 'true', note: 'the discount comes off the total' },
        { name: 'donation', value: 'off', note: 'the toggle answers when you tap it' },
        { name: 'total', value: '180.00 EGP', note: 'recalculated after every change' },
      ],
    },
  },

  test: {
    label: 'The test',
    title: '126 unmoderated usability tests, run in Maze',
    body: [
      'Tasks mirrored real checkout, and every task ran on both designs. Existing users changed a payment method and applied an offer. New users added a payment method and applied an offer. Every participant confirmed upfront that it was a test and no real money would move.',
    ],
    facts: [
      { title: '2 designs', body: 'tested against each other and the live checkout' },
      { title: '2 audiences', body: 'existing power users invited by SMS in batches of 200, plus new users' },
      { title: '3 signals', body: 'task success, time to complete, and which details people remember' },
      { title: '+ 5-second test', body: 'can people spot the total amount at a glance?' },
    ],
  },

  results: {
    label: 'Results',
    title: 'What the head-to-head found',
    body: [
      'Both designs stayed at or above 90% task success. Design 2 was a few points higher on every task, and Design 1 was faster on every task.',
    ],
    // the key shows each design again, so nobody has to remember which was which
    key: [
      {
        name: 'Design 1',
        title: 'Payment method next to Pay',
        note: 'The button says Pay 200.00 EGP',
        alt: 'Design 1: the selected card above a button that says Pay 200.00 EGP',
      },
      {
        name: 'Design 2',
        title: 'Summary next to Pay',
        note: 'The button says Pay now',
        alt: 'Design 2: the order summary above a button that says Pay now',
      },
    ],
    tasks: [
      'Change payment method · existing users',
      'Apply an offer · existing users',
      'Apply an offer · new users',
    ],
    // [Design 1, Design 2] per task
    success: { title: 'Task success rate', unit: '%', max: 100, rows: [[90, 94], [92, 97], [93, 96]] },
    time: { title: 'Time to complete', unit: ' s', max: 60, rows: [[35, 38], [29, 34], [44, 60]] },
    // stars per design, filled to the average answer (Figma 469:8041)
    rating: {
      title: 'Experience rating',
      question: 'Average answer, out of 5, to “How would you rate this checkout experience?”',
      values: ['4.7', '4.3'],
    },
    sample: '33 to 45 participants per task for existing users, 14 to 23 for new users.',
    subTitle: 'What people noticed, and what they chose',
    // one dot per tester, filled when they remembered the total (Figma 469:8284)
    recall: {
      eyebrow: '5-second test',
      title: 'People who remembered the total after five seconds',
      groups: [
        { label: 'Design 1', recalled: 12, total: 40 },
        { label: 'Design 2', recalled: 3, total: 36 },
      ],
      legend: 'One dot per tester. Filled: remembered the total.',
      note: 'Most remembered the Vodafone logo. Some mistook the 100 EGP rewards message for the amount due.',
    },
    preference: {
      eyebrow: 'Redesign or the live checkout',
      title: 'Which one people chose when shown both',
      rows: [
        { label: 'Design 1', value: 33 },
        { label: 'Design 2', value: 61 },
      ],
      live: 'the live checkout',
      comment: '21 of 37 new users picked InstaPay as their payment method.',
    },
  },

  live: {
    label: 'What went live',
    title: 'What went live, and why',
    body: [
      'Every test, on both designs, ran through the same two parts: payment methods in a bottom sheet and a summary collapsed to one total. Both designs cleared the success and time constraints.',
      'On what sits next to Pay, the result was split. Design 2 had higher task success and won preference, and Design 1 was faster on every task. So we shipped the two shared parts and parked the Pay button decision. In the quarter after launch, checkout conversion held.',
    ],
    status: { label: 'Shipped', filled: true },
    summary: {
      sticker: 'Summary in one total',
      short: 'One total',
      alt: 'Shipped checkout: the payment summary under one total amount',
    },
    sheet: {
      sticker: 'Methods in a bottom sheet',
      short: 'Bottom sheet',
      alt: 'Shipped checkout: saved and other payment methods in a bottom sheet',
    },
  },

  learnings: {
    label: 'Learnings',
    title: 'What the study taught me',
    body: ['Three things I would do differently, or do next.'],
    cards: [
      {
        title: 'We should have tested in Arabic',
        body: 'We built and tested in English only. Nobody caught it, me included, even though most Flash users speak Arabic. Arabic first is now my default.',
      },
      {
        title: 'The total belonged in the Pay button',
        body: "Design 1's button said Pay 200.00 EGP, and 12 of 40 people recalled the total. Design 2's said Pay now, because the summary sat right above it and the amount felt redundant. Recall fell to 3 of 36. Looking back, repeating the amount was helping people.",
      },
      {
        title: "What I'd run next",
        body: "The split result says neither design was the whole answer. I'd design a third option that aims for Design 2's success rate at Design 1's speed, starting with the amount back in the Pay button, and test it in Arabic.",
      },
    ],
  },

  next: { frameLabel: 'Next case study' },
};
