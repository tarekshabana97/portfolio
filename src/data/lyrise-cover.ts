// Copy and content for the animated LyRise cover (LyriseScene.astro,
// LyriseUi.astro, lyrise-scene.ts). Kept apart from site.ts so the cover can be
// built without touching the shared copy file.
//
// One set of content for both sides of the compare. The after side is the
// redesign's Results screen (Figma W2P9Ril8uISEuknQ7oMu41, 04 Results
// 252:11252). The before side is the chat-only alpha's layout (from the only
// capture of it, deck node 358:43837) answering the same request with the same
// three candidates: Tarek asked (2026-11-15) for them to be called Candidate A,
// B and C and written as one paragraph each, in the same format. Every
// statement in a paragraph is taken from that candidate's card; nothing is added.

export type Candidate = {
  key: 'a' | 'b' | 'c';
  name: string;
  role: string;
  years: string;
  place: string;
  match: number;
  /** the card's summary line, word for word */
  summary: string;
  /** the use case on the card's chip, as the chip writes it */
  useCase: string;
};

export const candidates: Candidate[] = [
  {
    key: 'a',
    name: 'Candidate A',
    role: 'ML Engineer',
    years: '8 years',
    place: 'Beirut (GMT+3)',
    match: 96,
    summary:
      'Machine learning engineer with experience on NLP tasks, working in TensorFlow, PyTorch, Flask, PostgreSQL and Elasticsearch.',
    useCase: 'Product recommendations',
  },
  {
    key: 'b',
    name: 'Candidate B',
    role: 'ML Engineer',
    years: '6 years',
    place: 'Beirut (GMT+3)',
    match: 86,
    summary:
      '6+ years in machine learning with a focus on NLP, including text classification and summarization. Knows TensorFlow, Keras, PyTorch and BERT.',
    useCase: 'Product recommendations',
  },
  {
    key: 'c',
    name: 'Candidate C',
    role: 'ML Engineer',
    years: '5 years',
    place: 'Beirut (GMT+3)',
    match: 81,
    summary:
      'Computer vision background with production models for imaging interpretation. Less direct work on recommendation systems than the role asks for.',
    useCase: 'Imaging interpretation',
  },
];

/** The words of each before paragraph, in order. `fly` parts are the phrases
 *  that lift out and travel to the card; the rest folds away with the
 *  paragraph. The sentence pattern is the same for all three. */
export const paragraph = (c: Candidate) =>
  [
    { fly: 'name', text: c.name },
    { text: ' is an ' },
    { fly: 'role', text: c.role },
    { text: ' with ' },
    { fly: 'years', text: c.years },
    { text: ' of experience, based in ' },
    { fly: 'place', text: c.place },
    { text: `. ${c.summary} ` },
    { fly: 'ucLabel', text: 'Relevant use cases' },
    { text: ' include ' },
    // the chip writes it with a capital; the paragraph in the middle of a sentence
    { fly: 'uc', text: c.useCase.charAt(0).toLowerCase() + c.useCase.slice(1) },
    { text: '.' },
  ] as const;

export const request =
  "I'm looking for an ML engineer with experience building product recommendation systems for e-commerce platforms";
export const intro = {
  // the alpha's own opening, with three candidates
  before: 'Based on the job description, I have identified three suitable candidates:',
  after: 'Thanks for your patience. Here are 3 anonymized candidates that match your ML engineer role.',
};

export const lyriseCover = {
  // one line each, centered above the lid (wording unconfirmed by Tarek)
  scene: {
    cardProblem: ['Each candidate was a paragraph'],
    cardChange: ['Now each one is a profile'],
    // source: lyrise.ts summary, "employers could not tell which candidate to pick"
    pickProblem: ['Hard to tell who to pick'],
    // source: lyrise.ts solutions.flow body, "People compare three candidates in one place"
    pickChange: ['All three in one place'],
    replay: 'Replay',
  },
  // the case page compare's labels (lyrise.ts context.compare, kept but not rendered)
  before: 'Before',
  beforeCaption: 'Chat-only alpha',
  after: 'After',
  afterCaption: 'Talent profiles',
  hint: 'Drag to compare',
  cursor: 'you',
  range: 'Compare the chat-only alpha and the redesign',
  altBefore:
    'The chat-only alpha: the assistant answers with one paragraph of plain text per candidate, in a gray chat with a sidebar of past chats',
  altAfter:
    'The redesign: the request, then three anonymized candidates as rows with a match score, years of experience, a use case and buttons to view a profile or book an interview',
};
