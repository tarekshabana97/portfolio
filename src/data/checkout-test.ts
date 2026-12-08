// "Take the same test": the block near the top of the checkout case study and
// the page it opens (/work/checkout/test). Layout follows the Figma frames in
// section 403:10963 ("Checkout test page") and block 407:11645 on page 237:1252.
// The flow copies Maze's participant view; only colours, type and buttons are ours.
import { checkout } from './checkout';

const r = checkout.results;
// row 3 of the results charts is "Apply an offer · new users", [Design 1, Design 2]
const NEW_USERS = 2;

export const study = {
  // task success and time to pay for new users applying the offer
  success: r.success.rows[NEW_USERS] as [number, number],
  time: r.time.rows[NEW_USERS] as [number, number],
  rating: r.rating.values as [string, string],
  // 5-second test: recalled the total, [recalled, saw it] per design
  recall: r.recall.groups.map((g) => [g.recalled, g.total]) as [number, number][],
};

export const block = {
  chip: 'Start here · before you read on',
  eyebrow: 'Try it yourself',
  title: 'Try the checkout yourself',
  body: "Try a five-second screen test, then a checkout task, before you read the results. They're based on the Maze study I ran before launch. This is a prototype, so no money changes hands.",
  cta: 'Take the test',
  caption: 'About 2 minutes',
  card: 'You vs the testers',
  note: 'Testers’ numbers come from the 126 Maze tests. Your column fills in at the end.',
};

// the rows both scorecards share; the results page adds the rating row
export const rows = [
  { id: 'recall', label: 'Spotted the total in 5 seconds', testers: '1 in 5' },
  { id: 'finished', label: 'Finished the checkout task', testers: '9 in 10' },
  { id: 'time', label: 'Time to pay', testers: `${study.time[0]} to ${study.time[1]} s` },
];
export const ratingRow = {
  id: 'rating',
  label: 'How easy it felt, out of 5',
  testers: `${study.rating[1]} to ${study.rating[0]}`,
};

export const test = {
  back: 'Back to case study',
  title: 'Take the same test · Flash checkout',
  description:
    'The Flash checkout test from Maze, rebuilt: a five-second look at a screen, then one checkout task, and how you did next to the testers.',
  welcome: {
    title: 'Take the same test',
    body: 'This is the Flash checkout test that ran in Maze before launch, rebuilt for this site. It is only a prototype.',
    bold: 'You will not be charged.',
    after: "At the end, you'll see how you did next to the testers.",
    cta: 'Get started',
  },
  glance: {
    title: 'Check out the design and answer the question after.',
    cta: 'Start',
    phone: ['5', 'seconds'],
  },
  recall: {
    title: 'What information do you remember from the screen?',
    body: 'Try to write everything you remember.',
    placeholder: 'Type your answer here',
    phone: ["Time's up", 'The screen is hidden now'],
  },
  task: {
    title: 'Apply offer on checkout and pay.',
    body: '(again, you will not be charged)',
    start: 'Start task',
    abandon: 'Abandon task',
    abandonShort: 'Abandon',
  },
  done: {
    title: 'Task complete',
    body: "You've reached the end of this task. On to the next part of the study.",
  },
  // shown when the payment went through without the offer
  missed: {
    title: 'Oops, looks like you forgot to apply the offer',
    body: 'The payment went through without the 20 EGP discount. The task was to apply the offer, then pay.',
    results: 'See how you did',
    again: 'Try again',
  },
  rating: {
    title: 'How would you rate this checkout experience?',
    low: 'Very difficult',
    high: 'Very easy',
  },
  improve: {
    title: 'What could be improved?',
    placeholder: 'Type your answer here',
    skip: 'Skip',
  },
  thanks: {
    title: 'Thank you',
    body: "You just took the same test the testers took. Here's how you did next to them.",
    read: 'Read what the 126 tests found',
    card: 'You vs the testers',
    cardNote: 'The scorecard from the case study, with your column filled in.',
  },
  next: 'Continue',
};
