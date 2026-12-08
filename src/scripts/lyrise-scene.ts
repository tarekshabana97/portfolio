// The animated LyRise cover, as data. One laptop, one screen built as live
// markup (components/panels/LyriseUi.astro). The rest frame is a
// drag-to-compare on that laptop: the chat-only alpha left of the handle, the
// redesign's Results screen right of it. The laptop arrives as it always has
// (the lid swings up from the front once the whole laptop is on screen), and
// the scene plays once after that (about 20 s, after a 0.3 s settle). On a
// first run the lid opens onto the bare alpha, with nothing of the compare on
// it (labels, bar, handle, pill, note, Replay): they show for the first time at
// the end. No screen ever fades into another: phrases travel, blocks fold and
// grow, sentences retype, colours change on the block that owns them.
//   0 first run: the live screen takes the static alpha's place (one frame).
//     Replay, or a cover landed on by going back: the labels, pill and note
//     leave, the handle slides from wherever the visitor left it to the right
//     end, clear of the screen, and the whole alpha is on the laptop
//   1 the problem, in the band above the lid: each candidate was a paragraph
//   2 closer on candidate A: the reply's opening retypes; a profile card opens
//     and pushes the paragraph down; the paragraph's phrases lift out and
//     travel up into the card (name, role, years, place, use cases); what is
//     left of the paragraph folds away; the summary, the match and the buttons
//     arrive, and Book interview fills solid blue
//   3 back out: now each one is a profile
//   4 the problem: hard to tell who to pick; candidates B and C turn into
//     profiles the same way, faster; all three side by side
//   5 the rest of the screen: the sidebar and the scrollbar slide away, the
//     header slims, the grey turns white, the assistant block folds, the
//     thread settles with the request in view, the message box rises
//   6 the handle comes back to the middle: the compare, where the scene began
// The live screen is the right side of the compare. It turns into the alpha
// while it is hidden (handle parked at the right edge), is then shown whole,
// and changes back part by part. The left side is a static copy drawn by CSS
// (LyriseUi look="before").
// The laptop keeps its rest size and place throughout, apart from the push in
// to candidate A; captions are one line in the band above the lid (under the
// laptop on a phone), never over the screen.
// The engine is cover-scene.ts. A timing change is an edit to a number below.

import { runScene, type Beat, type Framing, type Props, type SceneEvent, type SceneSpec } from './cover-scene';

// ---- switches ---------------------------------------------------------------
/** Loop while the cover is on screen. false: play once, then rest on the compare. */
export const LOOP = false;
/** The handle's slide from the middle to the right end at the start, and back. */
export const SLIDE_MS = 1000;
// ------------------------------------------------------------------------------

/** the lid's swing and the display coming on (LyriseScene.astro): the scene waits for it */
const LID_MS = 1350;
/** a short settle once the lid is open and the display is on, before the first beat */
const LEAD_MS = 300;
const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
const GLIDE = 'cubic-bezier(0.65, 0, 0.35, 1)';

/** Framings: scale, and the canvas point (Figma px) at the panel's centre.
 *  d = desktop panel 804 x 600, m = phone panel 350 x 370. The laptop is the
 *  still panel's (713 wide at 46, 82; 318 wide at 16, 28 on a phone); its
 *  screen is 600 x 426.7 at 103, 97 (267.6 x 190.3 at 41.4, 34.7), so one
 *  screen px is 0.4167 (0.1858) canvas px. Every framing keeps the laptop on
 *  the panel's centre line (x 402.5 / 175). */
const FRAMINGS: Record<string, { d: Framing; m: Framing }> = {
  // the laptop at its own size and place: the compare, and every captioned
  // moment (captions in the band above the lid; under the laptop on a phone)
  rest: { d: { s: 1, x: 402, y: 300 }, m: { s: 1, x: 175, y: 185 } },
  // candidate A: its card and its paragraph pushed under it (screen y 443)
  close: { d: { s: 1.8, x: 402.5, y: 281.6 }, m: { s: 2.3, x: 175, y: 117 } },
};

const on = { opacity: 1 };
const off = { opacity: 0 };
const OFF = 0.001; // never quite 0: a layer at 0 may be left unrastered until it shows
const add = { before: { opacity: OFF }, after: { opacity: 1 } };
const rise = (px: number) => ({
  before: { opacity: OFF, transform: `translateY(${px}px)` },
  after: { opacity: 1, transform: 'translateY(0px)' },
});
const wipeIn = { before: { clipPath: 'inset(0px 100% 0px 0px)' }, after: { clipPath: 'inset(0px 0% 0px 0px)' } };
const wipeOut = { before: { clipPath: 'inset(0px 0% 0px 0px)' }, after: { clipPath: 'inset(0px 100% 0px 0px)' } };
const shift = (y0: number, y1 = 0) => ({ before: { transform: `translateY(${y0}px)` }, after: { transform: `translateY(${y1}px)` } });

const INTER = '"Inter Variable", sans-serif';
const GEIST = '"Geist LyRise", sans-serif';
const INK = 'rgb(34, 34, 34)'; // the alpha's text
const CLEAR = 'rgba(0, 0, 0, 0)';

const ROWS = ['A', 'B', 'C'] as const;
type Row = (typeof ROWS)[number];
/** the phrases that travel, with the field's colour and weight on the card */
const FLY = {
  name: { color: 'rgb(13, 20, 36)', w: 600, w0: 700, size: 15 },
  role: { color: 'rgb(67, 76, 94)', w: 400, w0: 400, size: 13 },
  years: { color: 'rgb(103, 112, 130)', w: 400, w0: 400, size: 13 },
  place: { color: 'rgb(103, 112, 130)', w: 400, w0: 400, size: 13 },
  ucl: { color: 'rgb(103, 112, 130)', w: 400, w0: 400, size: 12 },
  uc: { color: 'rgb(67, 76, 94)', w: 500, w0: 400, size: 12 },
} as const;
type Fly = keyof typeof FLY;
const FLIES = Object.keys(FLY) as Fly[];
/** the alpha's paragraph text size */
const PARA_PX = 16.5;
/** how far a card pushes its paragraph down as it opens (the row's height) */
const PUSH = 176;
/** how many lines each alpha paragraph runs to (16.5 px Inter, 1070 wide, 29 px
 *  lines, 20 px apart); the rows' places on the alpha follow from it, and the
 *  check script measures it */
const LINES = { A: 2, B: 3, C: 3 } as const;
const paraMax = (K: Row) => `${LINES[K] * 29 + 1}px`;
/** the panel's height with one, two and three rows */
const PANEL = [0, 178, 355, 532];

/** Where each phrase starts its travel, per row: from its place in the
 *  paragraph (pushed down by PUSH) to its field, in screen px. Measured from
 *  the page (see measure()); the fallback is only for a page without fonts. */
type Starts = Record<string, Props>;

/** The two looks of the screen, per piece. `after` is the CSS as served;
 *  `before` is .ui--before in LyriseUi.astro. Travelling fields are not here:
 *  their starting state is measured (flyStart). */
const LOOK: Record<string, { before: Props; after: Props }> = {
  area: { before: { backgroundColor: 'rgb(245, 245, 245)' }, after: { backgroundColor: 'rgb(255, 255, 255)' } },
  ascroll: { before: { transform: 'translateX(0px)' }, after: { transform: 'translateX(22px)' } },
  side: { before: { transform: 'translateX(0px)' }, after: { transform: 'translateX(-290px)' } },
  hdr: {
    before: { height: '74px', borderBottomColor: 'rgb(238, 238, 238)' },
    after: { height: '56px', borderBottomColor: 'rgba(0, 0, 0, 0)' },
  },
  hdrOld: wipeOut,
  hdrNew: wipeIn,
  newChat: { before: { clipPath: 'inset(0px 0px 0px 0%)' }, after: { clipPath: 'inset(0px 0px 0px 100%)' } },
  me: {
    before: { transform: 'translate(-20px, 2px) scale(1.4286)', backgroundColor: 'rgb(248, 0, 97)', color: 'rgb(255, 255, 255)' },
    after: { transform: 'translate(0px, 0px) scale(1)', backgroundColor: 'rgb(237, 240, 245)', color: 'rgb(67, 76, 94)' },
  },
  meA: { before: { maxWidth: '1em' }, after: { maxWidth: '0em' } },
  meN: { before: { maxWidth: '0em' }, after: { maxWidth: '1em' } },
  think: { before: { height: '194px' }, after: { height: '0px' } },
  req: shift(-160),
  aMark: { before: { opacity: OFF, transform: 'scale(0.6)' }, after: { opacity: 1, transform: 'scale(1)' } },
  intro: { before: { transform: 'translate(-46px, 93.8px) scale(1.1)' }, after: { transform: 'translate(0px, 0px) scale(1)' } },
  introOld: wipeOut,
  introNew: wipeIn,
  list: { before: { transform: 'translate(-67px, 91px)' }, after: { transform: 'translate(0px, 0px)' } },
  pnl: { before: { height: '0px', opacity: OFF }, after: { height: '532px', opacity: 1 } },
  // B and C wait under A's paragraph, 20 px apart (CSS .ui--before .row--b/c)
  rowB: shift(-98),
  rowC: shift(-168),
  divB: add,
  divC: add,
  gen: rise(8),
  dock: shift(160),
  ...Object.fromEntries(
    ROWS.flatMap((K) => [
      [`para${K}`, { before: { maxHeight: paraMax(K), transform: 'translateY(0px)' }, after: { maxHeight: '0px', transform: `translateY(${PUSH}px)` } }],
      ...FLIES.map((f) => [`ph${K}${f}`, { before: { color: INK }, after: { color: CLEAR } }]),
      [`ava${K}`, { before: { opacity: OFF, transform: 'scale(0.6)' }, after: { opacity: 1, transform: 'scale(1)' } }],
      [`brief${K}`, add],
      [`pin${K}`, add],
      [`mt${K}`, wipeIn],
      [`bar${K}`, add],
      [`fill${K}`, { before: { transform: 'scaleX(0)' }, after: { transform: 'scaleX(1)' } }],
      [`sum${K}`, wipeIn],
      [`chip${K}`, add],
      [`ucLow${K}`, { before: { maxWidth: '1em' }, after: { maxWidth: '0em' } }],
      [`ucCap${K}`, { before: { maxWidth: '0em' }, after: { maxWidth: '1em' } }],
      [`more${K}`, rise(6)],
      [`sl${K}`, rise(6)],
      [`vp${K}`, rise(6)],
      [
        `bk${K}`,
        {
          before: { opacity: OFF, transform: 'translateY(6px)', backgroundColor: 'rgb(255, 255, 255)', color: 'rgb(43, 89, 240)' },
          after: { opacity: 1, transform: 'translateY(0px)', backgroundColor: 'rgb(43, 89, 240)', color: 'rgb(255, 255, 255)' },
        },
      ],
    ]),
  ),
};
/** a travelling field's state at the end, as served */
const flyEnd = (f: Fly): Props => ({
  opacity: 1,
  transform: 'translate(0px, 0px) scale(1)',
  color: FLY[f].color,
  fontFamily: GEIST,
  fontWeight: FLY[f].w,
});

const set = (keys: string[], look: 'before' | 'after', at: number, dur = 0, ease?: string): SceneEvent[] =>
  keys.map((el) => ({ el, at, dur, to: LOOK[el][look], ease }));
const to = (el: string, at: number, dur: number, props: Props, ease?: string): SceneEvent => ({ el, at, dur, to: props, ease });

/** a caption: a few words on the panel; it rises a little as it arrives */
const CAP_OFF = { opacity: 0, transform: 'translateY(8px)' };
const CAP_ON = { opacity: 1, transform: 'translateY(0px)' };
const cap = (el: string, at: number): SceneEvent => ({ el, at, dur: 300, to: CAP_ON });
const uncap = (el: string, at = 0): SceneEvent => ({ el, at, dur: 200, to: CAP_OFF });
// the problem caption has fully left (200) before its change starts to arrive
const HANDOVER_MS = 200;
const swap = (from: string, to: string, at: number): SceneEvent[] => [uncap(from, at), cap(to, at + HANDOVER_MS)];
const CAPTIONS = ['lblCardP', 'lblCardC', 'lblPickP', 'lblPickC'];
/** how long a problem caption is on view, camera still, before anything moves */
const READ_MS = 800;
const MOVE = 800; // a camera move between framings
/** each change caption stays this long at full strength, camera still and
 *  nothing on the screen changing, before it starts to leave */
const HOLD_MS = 1500;

// the compare: --split is the handle's place as a share of the screen width;
// below 0 or above 1 it is parked beside the screen, its centre --park (42)
// canvas units past the screen edge, as motion.ts parks it after a drag.
const MID = { '--split': 0.5 };
const PARK = { d: 42 / 600, m: 42 / 267.6 };
const parkAt = (side: 'l' | 'r') => ({
  to: { '--split': side === 'r' ? 1 + PARK.d : -PARK.d },
  toM: { '--split': side === 'r' ? 1 + PARK.m : -PARK.m },
});

// start and length are in ms (the scene's unit is 1)
let t = 0;
const beat = (b: Omit<Beat, 'start' | 'cast'>): Beat => {
  const out = { ...b, cast: [], start: t };
  t += b.length;
  return out;
};

/** The live screen becomes the alpha while it cannot be seen. */
const toBefore = (at: number, starts: Starts): SceneEvent[] => [
  ...set(Object.keys(LOOK), 'before', at),
  ...Object.entries(starts).map(([el, props]) => to(el, at, 0, props)),
];

/** A first run (the lid opening for the first time in this page view): the lid
 *  opens onto the alpha with no compare on it (LyriseScene.astro, .is-intro: the
 *  handle parked past the right edge, the labels, bar, handle, pill and note
 *  hidden), so there is nothing to clear away. The live screen turns into the
 *  alpha behind the static copy and takes its place in one frame. */
const INTRO_SPLIT = 1.2;
const bareOpening = (starts: Starts): Beat =>
  beat({
    name: 'The lid is open on the alpha: the live screen takes the static copy\'s place',
    framing: 'rest',
    length: 100,
    // at 50, not 0: a change at the very start would share its keyframe with the
    // starting values and show through the lead-in
    events: [
      to('sideB', 50, 0, on),
      to('sideA', 50, 0, on),
      to('cmpCur', 50, 0, on),
      ...toBefore(50, starts),
      { el: 'cmp', at: 50, dur: 0, ...parkAt('l') },
    ],
  });

const opening = (slideMs: number, starts: Starts): Beat => {
  const cleared = 150 + slideMs;
  const hidden = Math.max(cleared + 150, 300);
  return beat({
    name: 'The handle slides to the right end: the alpha fills the laptop',
    framing: 'rest',
    length: hidden + 300,
    events: [
      to('cmpHint', 0, 200, off),
      to('cmpLbl', 0, 250, off),
      to('note', 0, 250, off),
      to('sideB', 300, 0, on),
      to('sideA', 300, 0, on),
      { el: 'cmp', at: 150, dur: slideMs, ...parkAt('r'), ease: GLIDE },
      to('cmpUi', Math.max(0, cleared - 100), 250, off),
      to('cmpCur', hidden, 0, on),
      ...toBefore(hidden, starts),
      { el: 'cmp', at: hidden, dur: 0, ...parkAt('l') },
    ],
  });
};

const slideFor = (split: number, park: number) => {
  const f = Math.min(1, Math.max(0, (1 + park - split) / (1 + 2 * park)));
  if (f < 0.02) return 0;
  return Math.round(Math.min(1500, Math.max(400, SLIDE_MS * Math.sqrt(f / 0.5))));
};

/** One phrase: it leaves its place in the paragraph and travels to its field.
 *  The paragraph's copy goes and the field's takes its place in the same
 *  frame, at the same spot; the typeface changes halfway along. */
const lift = (K: Row, f: Fly, at: number, dur: number): SceneEvent[] => [
  to(`ph${K}${f}`, at, 0, { color: CLEAR }),
  to(`${f}${K}`, at, 0, { opacity: 1 }),
  to(`${f}${K}`, at, dur, flyEnd(f), GLIDE),
];

/** The rows under row K, and where they stand while it is built. Each row's
 *  translateY: [as it waits, once K's card has opened, once K's paragraph has folded]. */
const FOLLOW: Record<Row, Array<[string, number, number, number]>> = {
  A: [
    ['rowB', -98, -98 + PUSH, 0],
    ['rowC', -168, -168 + PUSH, -70],
  ],
  B: [['rowC', -70, -70 + PUSH, 0]],
  C: [],
};

/** Candidate A, in the close-up: the card opens and pushes the paragraph
 *  down, the phrases travel up into it, the rest of the paragraph folds. */
const buildA = (t0: number): SceneEvent[] => {
  const K = 'A';
  const e: SceneEvent[] = [];
  // the card opens; the paragraph and the rows under it move down out of its way
  e.push(to('pnl', t0, 0, { opacity: 1 }), to('pnl', t0, 450, { height: `${PANEL[1]}px` }, GLIDE));
  e.push(to(`para${K}`, t0, 450, { transform: `translateY(${PUSH}px)` }, GLIDE));
  for (const [row, , y1] of FOLLOW.A) e.push(to(row, t0, 450, { transform: `translateY(${y1}px)` }, GLIDE));
  // the name, then the avatar beside it
  e.push(...lift(K, 'name', t0 + 500, 500), ...set([`ava${K}`], 'after', t0 + 750, 250));
  // role, years and place, each with its icon as it lands
  e.push(...lift(K, 'role', t0 + 1050, 500), ...lift(K, 'years', t0 + 1140, 500), ...lift(K, 'place', t0 + 1230, 500));
  e.push(...set([`brief${K}`], 'after', t0 + 1550, 200), ...set([`pin${K}`], 'after', t0 + 1640, 200));
  // the use cases: the label, then the use case (its first letter turns capital on the way), its chip, "+4"
  e.push(...lift(K, 'ucl', t0 + 1850, 500), ...lift(K, 'uc', t0 + 1940, 550));
  e.push(...set([`ucLow${K}`, `ucCap${K}`], 'after', t0 + 2215));
  e.push(...set([`chip${K}`], 'after', t0 + 2400, 200), ...set([`more${K}`], 'after', t0 + 2520, 200));
  // what is left of the paragraph folds away; the rows under it close up
  e.push(to(`para${K}`, t0 + 2800, 450, { maxHeight: '0px' }, GLIDE));
  for (const [row, , , y2] of FOLLOW.A) e.push(to(row, t0 + 2800, 450, { transform: `translateY(${y2}px)` }, GLIDE));
  e.push(...set(FLIES.map((f) => `ph${K}${f}`), 'after', t0 + 3250));
  // the summary types in under the facts
  e.push(to(`sum${K}`, t0 + 3300, 400, LOOK[`sum${K}`].after, 'linear'));
  // the match, and its bar fills
  e.push(to(`mt${K}`, t0 + 3780, 300, LOOK[`mt${K}`].after, 'linear'), ...set([`bar${K}`], 'after', t0 + 3780, 200));
  e.push(...set([`fill${K}`], 'after', t0 + 3880, 400, GLIDE));
  // the actions; Book interview arrives outlined and fills solid blue
  e.push(...set([`sl${K}`], 'after', t0 + 4350, 200), ...set([`vp${K}`], 'after', t0 + 4430, 200));
  e.push(to(`bk${K}`, t0 + 4510, 200, { opacity: 1, transform: 'translateY(0px)' }));
  e.push(to(`bk${K}`, t0 + 4800, 300, { backgroundColor: 'rgb(43, 89, 240)', color: 'rgb(255, 255, 255)' }));
  return e;
};
const A_MS = 5100;

/** Candidates B and C, at full laptop size: A's sequence step for step, about
 *  2.3 times as fast. The card opens and pushes the paragraph and the rows under
 *  it down; the phrases travel up into it; what is left of the paragraph folds
 *  and the rows under it close up; then the summary, the match and the buttons. */
const buildRow = (K: 'B' | 'C', t0: number): SceneEvent[] => {
  const e: SceneEvent[] = [];
  const n = K === 'B' ? 2 : 3;
  // the card opens; the paragraph and the rows under it move down out of its way
  e.push(to('pnl', t0, PUSH_MS, { height: `${PANEL[n]}px` }, GLIDE), ...set([`div${K}`], 'after', t0, 200));
  e.push(to(`para${K}`, t0, PUSH_MS, { transform: `translateY(${PUSH}px)` }, GLIDE));
  for (const [row, , y1] of FOLLOW[K]) e.push(to(row, t0, PUSH_MS, { transform: `translateY(${y1}px)` }, GLIDE));
  // the name, then the avatar beside it
  e.push(...lift(K, 'name', t0 + 300, 350), ...set([`ava${K}`], 'after', t0 + 400, 200));
  // role, years and place, each with its icon as it lands
  e.push(...lift(K, 'role', t0 + 450, 350), ...lift(K, 'years', t0 + 490, 350), ...lift(K, 'place', t0 + 530, 350));
  e.push(...set([`brief${K}`], 'after', t0 + 620, 150), ...set([`pin${K}`], 'after', t0 + 660, 150));
  // the use cases: the label, then the use case (its first letter turns capital on the way), its chip, "+4"
  e.push(...lift(K, 'ucl', t0 + 600, 350), ...lift(K, 'uc', t0 + 640, 380));
  e.push(...set([`ucLow${K}`, `ucCap${K}`], 'after', t0 + 830));
  e.push(...set([`chip${K}`], 'after', t0 + 900, 150), ...set([`more${K}`], 'after', t0 + 950, 150));
  // what is left of the paragraph folds away; the rows under it close up
  e.push(to(`para${K}`, t0 + ROW_FOLD, PUSH_MS, { maxHeight: '0px' }, GLIDE));
  for (const [row, , , y2] of FOLLOW[K]) e.push(to(row, t0 + ROW_FOLD, PUSH_MS, { transform: `translateY(${y2}px)` }, GLIDE));
  e.push(...set(FLIES.map((f) => `ph${K}${f}`), 'after', t0 + ROW_FOLD + PUSH_MS));
  // the summary types in under the facts
  e.push(to(`sum${K}`, t0 + 1440, 250, LOOK[`sum${K}`].after, 'linear'));
  // the match, and its bar fills
  e.push(to(`mt${K}`, t0 + 1640, 200, LOOK[`mt${K}`].after, 'linear'), ...set([`bar${K}`], 'after', t0 + 1640, 150));
  e.push(...set([`fill${K}`], 'after', t0 + 1700, 300, GLIDE));
  // the actions; Book interview arrives outlined and fills solid blue
  e.push(...set([`sl${K}`], 'after', t0 + 1850, 150), ...set([`vp${K}`], 'after', t0 + 1880, 150));
  e.push(to(`bk${K}`, t0 + 1910, 150, { opacity: 1, transform: 'translateY(0px)' }));
  e.push(to(`bk${K}`, t0 + 2070, 180, { backgroundColor: 'rgb(43, 89, 240)', color: 'rgb(255, 255, 255)' }));
  return e;
};
/** B's and C's push and fold (A's take 450) */
const PUSH_MS = 300;
/** when B's or C's leftover paragraph starts to fold, once every phrase has landed */
const ROW_FOLD = 1120;
const ROW_MS = 2250;
/** C starts once B's paragraph has folded and the rows have closed up, so the
 *  two never move at once; B's summary, match and buttons finish as C's card opens */
const C_AFTER_B = ROW_FOLD + PUSH_MS;

/** slideMs: the handle's slide off the compare; null for a first run (bareOpening) */
const makeBeats = (slideMs: number | null, starts: Starts): Beat[] => {
  t = 0;
  const INTRO = MOVE + 100; // the reply's opening retypes, once the camera is in
  const BUILD = INTRO + 800; // candidate A's card opens
  const PICK = HANDOVER_MS + 300 + READ_MS; // B starts once the problem has been read
  const PICKED = PICK + C_AFTER_B + ROW_MS; // C is done
  return [
    slideMs === null ? bareOpening(starts) : opening(slideMs, starts),
    beat({
      name: 'The problem, above the lid: each candidate was a paragraph',
      framing: 'rest',
      length: 100 + 300 + READ_MS,
      events: [cap('lblCardP', 100)],
    }),
    beat({
      name: "Closer on candidate A: the opening retypes, the card opens, the paragraph's phrases travel into it, the rest folds, the match and the buttons arrive",
      framing: 'close',
      move: MOVE,
      moveEase: GLIDE,
      length: BUILD + A_MS + 200,
      events: [
        // the caption leaves as the camera moves in: in the close-up the screen
        // fills the panel, band included, so its change comes once the camera is back
        uncap('lblCardP'),
        to('introOld', INTRO, 300, LOOK.introOld.after, 'linear'),
        to('introNew', INTRO + 300, 400, LOOK.introNew.after, 'linear'),
        ...buildA(BUILD),
      ],
    }),
    beat({
      name: 'Back to the whole laptop: now each one is a profile',
      framing: 'rest',
      move: MOVE,
      moveEase: GLIDE,
      length: MOVE + 300 + HOLD_MS,
      events: [cap('lblCardC', MOVE)],
    }),
    beat({
      name: 'Hard to tell who to pick: B and C turn into profiles; all three in one place',
      framing: 'rest',
      length: PICKED + 100 + HANDOVER_MS + 300 + HOLD_MS,
      events: [
        ...swap('lblCardC', 'lblPickP', 0),
        ...buildRow('B', PICK),
        ...buildRow('C', PICK + C_AFTER_B),
        ...swap('lblPickP', 'lblPickC', PICKED + 100),
      ],
    }),
    beat({
      name: 'The rest of the screen: sidebar and scrollbar away, the header slims, the grey turns white, the thread settles, the message box rises',
      framing: 'rest',
      length: 2400,
      events: [
        uncap('lblPickC'),
        // the alpha's sidebar and scrollbar, and its header
        ...set(['side', 'ascroll'], 'after', 200, 400, GLIDE),
        ...set(['hdrOld', 'newChat'], 'after', 200, 250, 'linear'),
        ...set(['hdr', 'me'], 'after', 450, 300),
        ...set(['meA'], 'after', 500, 120, 'linear'),
        ...set(['meN'], 'after', 620, 120, 'linear'),
        ...set(['hdrNew'], 'after', 760, 250, 'linear'),
        // the grey turns white, the assistant block folds away
        ...set(['area'], 'after', 1080, 350),
        ...set(['think'], 'after', 1080, 350, GLIDE),
        // the thread settles where the redesign has it: the request comes into view
        ...set(['list', 'intro', 'req'], 'after', 1480, 450, GLIDE),
        ...set(['aMark'], 'after', 1780, 220),
        ...set(['gen'], 'after', 1980, 250),
        ...set(['dock'], 'after', 1980, 350, GLIDE),
      ],
    }),
    beat({
      name: 'The handle comes back to the middle: the alpha on its left, the redesign on its right',
      framing: 'rest',
      length: 300 + SLIDE_MS + 300,
      events: [
        to('cmpUi', 0, 300, on),
        { el: 'cmp', at: 300, dur: SLIDE_MS, to: MID, ease: GLIDE },
        to('cmpHint', 300 + SLIDE_MS, 300, on),
        to('cmpLbl', 300 + SLIDE_MS, 300, on),
        to('note', 300 + SLIDE_MS, 300, on),
      ],
    }),
  ];
};

// ---- the phrases' starting places ------------------------------------------
/** From the page: each phrase in the static alpha (left side) against its
 *  field in the live screen, both from their row's top left in frame px
 *  (offsetLeft and offsetTop ignore transforms, so the lid, the camera and the
 *  rows' own moves do not matter). Left edges meet; the phrase's middle meets
 *  the scaled field's middle. */
export function measure(root: HTMLElement): Starts {
  const starts: Starts = {};
  for (const K of ROWS) {
    const k = K.toLowerCase();
    for (const f of FLIES) {
      const ph = root.querySelector<HTMLElement>(`.ui--before [data-ph="${k}-${f}"]`);
      const fe = root.querySelector<HTMLElement>(`.cmp-after [data-f="${k}-${f}"]`);
      if (!ph || !fe) continue;
      const para = ph.offsetParent as HTMLElement;
      const s = PARA_PX / FLY[f].size;
      const px = para.offsetLeft + ph.offsetLeft;
      // each card pushes its paragraph down before the phrases leave
      const py = para.offsetTop + ph.offsetTop + PUSH;
      const dx = px - fe.offsetLeft;
      const dy = py + ph.offsetHeight / 2 - (fe.offsetHeight * s) / 2 - fe.offsetTop;
      starts[`${f}${K}`] = {
        opacity: OFF,
        transform: `translate(${dx.toFixed(2)}px, ${dy.toFixed(2)}px) scale(${s.toFixed(4)})`,
        color: INK,
        fontFamily: INTER,
        fontWeight: FLY[f].w0,
      };
    }
  }
  return starts;
}

export const makeSpec = (starts: Starts): SceneSpec => {
  const flyInit = Object.fromEntries(ROWS.flatMap((K) => FLIES.map((f) => [`${f}${K}`, flyEnd(f)])));
  const INITIAL: SceneSpec['initial'] = {
    ...Object.fromEntries(Object.entries(LOOK).map(([k, v]) => [k, v.after])),
    ...flyInit,
    ...Object.fromEntries(CAPTIONS.map((k) => [k, CAP_OFF])),
    cmp: MID,
    cmpUi: on,
    cmpHint: on,
    cmpLbl: on,
    sideB: on,
    sideA: on,
    cmpCur: on,
    note: on,
  };
  // a first run: the bare alpha, nothing of the compare on show
  const BARE: SceneSpec['initial'] = {
    ...INITIAL,
    cmp: { '--split': INTRO_SPLIT },
    cmpUi: off,
    cmpHint: off,
    cmpLbl: off,
    note: off,
  };
  const spec: SceneSpec = {
    unit: 1,
    ease: EASE,
    cutMs: 0,
    loop: LOOP,
    leadMs: LEAD_MS,
    canvas: { d: [804, 600], m: [350, 370] },
    framings: FRAMINGS,
    // as a first run plays it (also what ?cover=lyrise freezes and the check reads)
    beats: makeBeats(null, starts),
    initial: BARE,
    replayLeadMs: 250,
    // A first run starts from the bare alpha; any other (Replay, a cover landed
    // on by going back) from the compare as the visitor left it (see checkout-scene.ts)
    start: (root) => {
      if (root.classList.contains('is-intro')) {
        spec.reset?.(root);
        return { beats: makeBeats(null, starts), initial: BARE };
      }
      const cs = getComputedStyle(root);
      const raw = parseFloat(cs.getPropertyValue('--split'));
      const split = Number.isFinite(raw) ? raw : 0.5;
      const park = window.matchMedia('(max-width: 599px)').matches ? PARK.m : PARK.d;
      const op = (sel: string) => {
        const el = root.querySelector(sel);
        return { opacity: el ? +getComputedStyle(el).opacity : 1 };
      };
      const initial = {
        ...INITIAL,
        cmp: { '--split': split },
        cmpHint: op('[data-k=cmpHint]'),
        sideB: op('.side--before'),
        sideA: op('.side--after'),
        cmpCur: op('[data-k=cmpCur]'),
      };
      spec.reset?.(root);
      return { beats: makeBeats(slideFor(split, park), starts), initial };
    },
    reset: (root) => {
      // the compare is on show from now on (the tracks hold the bare look while they run)
      root.classList.remove('is-intro');
      root.style.removeProperty('--split');
      root.classList.remove('is-touched', 'shows-before', 'shows-after', 'is-snapping', 'is-dragging');
      const range = root.querySelector<HTMLInputElement>('.compare__range');
      if (range) range.value = '500';
    },
  };
  return spec;
};

/** for the check script: the moments worth a still, in ms into the run */
export const moments = (spec: SceneSpec) => {
  const s = (i: number) => spec.beats[i].start;
  const BUILD = s(2) + MOVE + 100 + 800;
  const PICK = s(4) + HANDOVER_MS + 300 + READ_MS;
  return {
    alphaWhole: s(1) - 1,
    cardProblem: s(1) + 100 + 300 + READ_MS / 2,
    introRetyped: BUILD - 50,
    cardOpen: BUILD + 470,
    nameFlying: BUILD + 750,
    factsLanded: BUILD + 1850,
    useCaseFlying: BUILD + 2200,
    folded: BUILD + 3300,
    matched: BUILD + 4300,
    booked: BUILD + A_MS,
    cardChange: s(3) + MOVE + 300 + HOLD_MS / 2,
    pickProblem: s(4) + HANDOVER_MS + 300 + READ_MS / 2,
    rowB: PICK + 700,
    rowC: PICK + C_AFTER_B + 700,
    pickChange: s(5) - HOLD_MS / 2,
    shellHeader: s(5) + 1050,
    shellThread: s(5) + 1750,
    shellDone: s(6) - 1,
  };
};
/** for the check script: when each candidate's card is built, in ms into the run */
export const windows = (spec: SceneSpec) => {
  const s = (i: number) => spec.beats[i].start;
  const BUILD = s(2) + MOVE + 100 + 800;
  const PICK = s(4) + HANDOVER_MS + 300 + READ_MS;
  return {
    A: [BUILD, BUILD + A_MS],
    B: [PICK, PICK + ROW_MS],
    C: [PICK + C_AFTER_B, PICK + C_AFTER_B + ROW_MS],
  };
};

// ---- start: once the lid is open (motion.ts adds .is-open to [data-open]) ----
// The cover on the landing page and the hero on its case study. Mounted as soon
// as a page is swapped in (astro:after-swap) as well as on astro:page-load, as
// cover-scene.ts's mountScene does, so a hero that takes over the cover's run
// shows it from the first frame of the move. A page that arrives through a
// transition shows the lid open at once (motion.ts, html.rv-instant): there is
// no swing to wait for, so the scene starts now and the lid is never shown
// opening twice. A direct load waits for the swing, as before.
let stops: Array<() => void> = [];
let mounted: HTMLElement | null = null;
const INTRO_KEY = 'lyrise-bare';
/** the faces the laptop screen is set in (LyriseUi.astro) */
const FACES = ['400 16px "Inter Variable"', '400 16px Poppins', '500 16px Poppins', '600 16px Poppins', '700 16px Poppins'];
const slashed = (p: string) => (p.endsWith('/') ? p : p + '/');
const phone = () => window.matchMedia('(max-width: 599px)').matches;
/** the cover was still bare when it was clicked open: read once, then cleared */
const takeBare = (root: HTMLElement) => {
  let v: { to: string; at: number; m: boolean } | null = null;
  try {
    v = JSON.parse(sessionStorage.getItem(INTRO_KEY) ?? 'null');
    sessionStorage.removeItem(INTRO_KEY);
  } catch {
    return false;
  }
  if (!v || !root.closest('.case__panel')) return false;
  const age = Date.now() - v.at;
  return v.to === slashed(location.pathname) && age >= 0 && age < 8000 && v.m === phone();
};
const mount = (e: Event) => {
  const root = document.querySelector<HTMLElement>('[data-scene="lyrise"]');
  if (root && root === mounted) return;
  stops.forEach((fn) => fn());
  stops = [];
  mounted = root;
  if (!root) return;
  const frozen = new URLSearchParams(location.search).get('cover') === 'lyrise';
  if (frozen) root.classList.add('is-open', 'lid-now');
  // A first run: the lid has not opened yet in this page view (a first arrival
  // or a direct load, the lid still closed) and the scene will play. The lid
  // opens onto the bare alpha (.is-intro) and the compare first shows at the
  // end of the run. Not with reduced motion, without Web Animations, for a
  // check link, or for a page that arrives through a transition (the lid is
  // shown open at once, on the compare, as on going back), except a hero
  // clicked open while the cover was still bare (INTRO_KEY).
  const swapped = e.type === 'astro:after-swap';
  const canPlay =
    !frozen &&
    typeof Element.prototype.animate === 'function' &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const bare = canPlay && (swapped ? takeBare(root) : !root.classList.contains('is-open'));
  if (bare) root.classList.add('is-intro');
  // the hero, arriving through a transition: open now, without the swing (as
  // motion.ts shows it, whichever of the two runs first), so a run taken over
  // from the cover is on its first frame
  if (swapped && !frozen && root.closest('.case__panel')) {
    root.classList.add('is-open', 'lid-now');
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('lid-now')));
  }
  // a visitor who takes hold of the compare before the scene starts keeps it
  let touched = false;
  const touch = () => {
    touched = true;
    // the compare taken from the keyboard before the run: it is on show, and stays
    root.classList.remove('is-intro');
  };
  root.querySelector('.compare__hit')?.addEventListener('pointerdown', touch);
  root.querySelector('.compare__range')?.addEventListener('keydown', touch);
  let timer = 0;
  let cancelled = false;
  const go = () => {
    if (cancelled) return;
    const spec = makeSpec(measure(root));
    const r = root as HTMLElement & { moments?: object; windows?: object; lyriseSpec?: SceneSpec };
    r.moments = moments(spec);
    r.windows = windows(spec);
    r.lyriseSpec = spec;
    stops.push(runScene(root, spec));
    // a hero opened from an ended cover: the compare as it was left
    if (root.dataset.state === 'done') root.classList.remove('is-intro');
    // the engine's own take-over listens from now on; hand it a hold that came earlier
    if (touched) root.querySelector('.compare__range')?.dispatchEvent(new KeyboardEvent('keydown'));
  };
  // The phrases are measured in their fonts: at once when those are in, else
  // when they arrive. Only the faces the laptop screen is set in count. The
  // page-wide document.fonts.status also waits for any other face still on its
  // way, and while it waited (Poppins 700 was not preloaded) a cover coming back
  // from its case study showed the finished compare for a moment before its
  // run took over (audit 2026-11-19, finding 3).
  const goWithFonts = () => {
    if (FACES.every((f) => document.fonts.check(f))) go();
    else Promise.all(FACES.map((f) => document.fonts.load(f))).then(go, go);
  };
  const whenOpen = () => {
    if (!root.classList.contains('is-open')) return false;
    if (frozen || swapped || document.documentElement.classList.contains('rv-instant')) goWithFonts();
    else timer = window.setTimeout(goWithFonts, LID_MS);
    return true;
  };
  let mo: MutationObserver | undefined;
  if (!whenOpen()) {
    mo = new MutationObserver(() => {
      if (whenOpen()) mo?.disconnect();
    });
    mo.observe(root, { attributes: true, attributeFilter: ['class'] });
  }
  // leaving for the case study while still bare (the lid opening, or the
  // lead-in not reached): the hero opens bare too
  const leave = (ev: Event) => {
    const to = (ev as Event & { to?: URL }).to;
    if (!root.dataset.handoff || !to || !root.classList.contains('is-intro')) return;
    if (slashed(to.pathname) !== slashed(root.dataset.handoff)) return;
    if (root.dataset.state !== 'rest') return;
    try {
      sessionStorage.setItem(INTRO_KEY, JSON.stringify({ to: slashed(to.pathname), at: Date.now(), m: phone() }));
    } catch {
      /* storage blocked: the hero opens on the compare */
    }
  };
  document.addEventListener('astro:before-swap', leave);
  stops.push(() => {
    document.removeEventListener('astro:before-swap', leave);
    cancelled = true;
    mo?.disconnect();
    window.clearTimeout(timer);
    root.querySelector('.compare__hit')?.removeEventListener('pointerdown', touch);
    root.querySelector('.compare__range')?.removeEventListener('keydown', touch);
  });
};
if (globalThis.document) {
  document.addEventListener('astro:after-swap', mount);
  document.addEventListener('astro:page-load', mount);
}
