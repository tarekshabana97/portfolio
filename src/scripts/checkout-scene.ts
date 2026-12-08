// The animated Checkout cover, as data. One phone, one screen built as live
// markup (components/panels/CheckoutUi.astro). The rest frame, as served, is a
// drag-to-compare on that phone: the checkout before the redesign left of the
// handle, the shipped redesign right of it. The scene plays once when the
// cover comes into view (about 19 seconds) and no screen ever fades into
// another:
//   1 the handle slides from wherever the visitor left it to the right end,
//     clear of the screen, and the whole old checkout is on the phone; then
//     the phone turns once through 360 degrees where it stands
//   2 closer on the order summary: it folds to one line and gains its chevron
//   3 back out: the payment methods dropdown opens and scrolls, the new methods
//     run it long, and the full list is held on view
//   4 the list folds into one row; the row is pressed
//   5 the sheet rises as the phone lies back and the camera closes in
//   6 the camera travels down the sheet and each method arrives as it gets there
//   7 the phone stands up, the saved card is pressed, the sheet drops
//   8 the handle comes back to the middle: the compare, where the scene began
// The live screen is the right side of the compare. It turns into the old
// checkout while it is hidden (handle parked at the right edge), is then shown
// whole, and changes back part by part. The left side is a static copy drawn
// by CSS (CheckoutUi look="before").
// The phone stays centred in the panel throughout; the captions are a few
// words left of it.
// The order matters: the page scroll in beat 3 (SCROLL) is measured with the
// summary already folded. Open the list before the summary folds and the end
// of the list stays under the Pay bar.
// The engine is cover-scene.ts. A timing change is an edit to a number below.

import { mountScene, type Beat, type Framing, type Props, type SceneEvent, type SceneSpec } from './cover-scene';

// ---- switches ---------------------------------------------------------------
/** Loop while the cover is on screen. false: play once, then rest on the compare. */
export const LOOP = false;
/** How long the payment sheet takes to rise. */
export const SHEET_MS = 900;
/** The phone's turn in the opening, after the handle has cleared the screen:
 *  one eased rotation the other way round (negative), a full turn and on into
 *  the summary close-up's angle, with no stop facing front. */
export const TURN_MS = 1900;
/** The handle's slide from the middle to the right end at the start, and back
 *  to the middle at the end. From elsewhere the opening slide scales with the
 *  distance (see slideFor); already at the right end, there is no slide. */
export const SLIDE_MS = 1000;
// ------------------------------------------------------------------------------

/** the rest frame is held this long when the cover first comes into view */
const LEAD_MS = 900;
/** small interface changes: fast start, soft settle (the site's own easing) */
const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
/** camera moves, scrolling, anything that changes the layout: slow in, slow out */
const GLIDE = 'cubic-bezier(0.65, 0, 0.35, 1)';
/** the sheet: a long soft landing */
const SHEET_EASE = 'cubic-bezier(0.32, 0.72, 0, 1)';

/** Framings: scale, and the canvas point (Figma px) at the panel's centre.
 *  d = desktop panel 804 x 600, m = phone panel 350 x 444. The phone is
 *  the Insights cover's: 256 wide at x 274, y 33 (184.3 at x 83, y 30); one
 *  screen px is 0.6072 / 0.4371 canvas px. The close-ups were set when the
 *  phone was 229.2 / 134.2 wide; they are that geometry scaled about the
 *  phone's centre, so on screen they look as they did.
 *  Every framing keeps the phone on the panel's centre line. */
const FRAMINGS: Record<string, { d: Framing; m: Framing }> = {
  // the composed cover: the phone on its panel. Every whole-phone beat uses it.
  rest: { d: { s: 1, x: 402, y: 300 }, m: { s: 1, x: 175, y: 222 } },
  // the order summary card, with the phone still centred
  // (on a desktop, room for a caption on either side)
  sum: { d: { s: 1.38, x: 407.9, y: 206.1 }, m: { s: 1.45, x: 181.3, y: 137.2 } },
  // the phone lying back (TILT below): the head of the sheet, then its foot.
  // The y values are where those rows land once the phone is tipped, so they
  // only hold for that angle and the camera distance in CheckoutPanel.astro.
  tiltTop: { d: { s: 2.865, x: 402, y: 278.7 }, m: { s: 1.456, x: 175, y: 243 } },
  tiltLow: { d: { s: 2.865, x: 402, y: 399.4 }, m: { s: 1.456, x: 175, y: 259.5 } },
};

/** how far the phone lies back for the travel down the sheet, in degrees (90 = flat) */
const TILT = 58;
/** The summary close-up is seen at an angle: the phone turns about its upright
 *  axis so its face looks to the left (SUM_TURN) and leans back a little
 *  (SUM_LEAN), gently enough that the summary rows stay easy to read. */
const SUM_TURN = -22;
const SUM_LEAN = 12;
/** the change caption is read with the camera and phone still */
const CHANGE_HOLD = 1500;

const items = ['it1', 'it2', 'it3', 'it4', 'it5', 'it6', 'it7', 'it8'];
const added = ['n1', 'n2', 'n3'];
const on = { opacity: 1 };
const off = { opacity: 0 };
// never quite 0: a layer at opacity 0 may be left unrastered until it shows (0.001 rounds to nothing on screen)
const ROW_OFF = { opacity: 0.001, transform: 'translateY(8px)' };
const ROW_ON = { opacity: 1, transform: 'translateY(0px)' };
const up = { transform: 'translateY(-100%)' };
const here = { transform: 'translateY(0%)' };
const down = { transform: 'translateY(100%)' };

/** the phone on its panel: slid down by y% of the panel, tipped back by tilt degrees */
const phone = (y: number, tilt: number) => ({ transform: `translateY(${y}%) rotateX(${tilt}deg)` });
/** the phone turned around its upright axis */
const turn = (deg: number) => ({ transform: `rotateY(${deg}deg)` });
/** the phone and its shadow are two pieces that always get the same move */
type Move = Omit<SceneEvent, 'el'>;
const body = (e: Move): SceneEvent[] => [{ ...e, el: 'phoneB' }, { ...e, el: 'shadeB' }];
const spin = (e: Move): SceneEvent[] => [{ ...e, el: 'phoneT' }, { ...e, el: 'shadeT' }];

/** The two looks of the screen, per piece. `after` is the CSS as served. */
const LOOK: Record<string, { before: Props; after: Props }> = {
  // (both pages rest at the top: the old page is not scrolled at rest, so its
  // "Use Flash rewards" row sits where the page puts it, at the Pay bar)
  pad: { before: { height: '16px' }, after: { height: '8px' } },
  sum: {
    before: { backgroundColor: '#ffffff', boxShadow: 'inset 0 0 0 2px #f3f2f2' },
    after: { backgroundColor: '#f5f5f5', boxShadow: 'inset 0 0 0 2px #f5f5f5' },
  },
  sumHead: { before: { borderBottomColor: '#f5f5f5' }, after: { borderBottomColor: '#dbdada' } },
  sumRows: { before: { height: '170px' }, after: { height: '0px' } },
  sumTotal: {
    before: { height: '62px', borderTopColor: '#f5f5f5' },
    after: { height: '52px', borderTopColor: 'rgba(245, 245, 245, 0)' },
  },
  due: { before: { maxWidth: '44px' }, after: { maxWidth: '0px' } },
  amt: { before: { fontSize: '18px' }, after: { fontSize: '20px' } },
  sumChev: { before: { width: '0px' }, after: { width: '24px' } },
  plural: { before: { maxWidth: '12px' }, after: { maxWidth: '0px' } },
  row0: { before: { height: '48px' }, after: { height: '56px' } },
  // the current row slides up out of the row as the redesigned one slides in
  rowOld: { before: here, after: up },
  rowNew: { before: down, after: here },
};
/** the order summary */
const SUMMARY = ['pad', 'sum', 'sumHead', 'sumRows', 'sumTotal'];
/** the payment method row and what belongs to it */
const ROW = ['plural', 'row0', 'rowOld', 'rowNew'];

const set = (keys: string[], look: 'before' | 'after', at: number, dur = 0, ease?: string): SceneEvent[] =>
  keys.map((el) => ({ el, at, dur, to: LOOK[el][look], ease }));
/** a caption: a few words on the panel; it rises a little as it arrives */
const CAP_OFF = { opacity: 0, transform: 'translateY(8px)' };
const CAP_ON = { opacity: 1, transform: 'translateY(0px)' };
const cap = (el: string, at: number): SceneEvent => ({ el, at, dur: 300, to: CAP_ON });
const uncap = (el: string, at = 0): SceneEvent => ({ el, at, dur: 200, to: CAP_OFF });
// the hand-over: the problem caption goes out as its change comes in, so the
// two never both read at full strength (100 ms of the 200 ms exit overlap)
const HANDOVER_MS = 100;
const swap = (from: string, to: string, at: number): SceneEvent[] => [uncap(from, at), cap(to, at + HANDOVER_MS)];
/** how long a problem caption is on view before its change starts */
const READ_MS = 700;

// the list: four rows as the product has them, then one more row per new method.
// The page scrolls by whatever no longer fits above the Pay bar. The "Use Flash
// rewards" row sits under the payment row on both screens; the open list pushes
// it down under the Pay bar, out of sight, as in the old Figma frame 2034:38835,
// so it does not change these numbers.
const LIST = [192, 240, 288, 336];
const SCROLL = [11, 59, 107, 155];
const listAt = (k: number, at: number, dur: number, ease = GLIDE): SceneEvent[] => [
  { el: 'ddList', at, dur, to: { height: `${LIST[k]}px` }, ease },
  { el: 'scroll', at, dur, to: { transform: `translateY(-${SCROLL[k]}px)` }, ease },
];

const MOVE = 800; // a camera move to or from the order summary
/** into the summary beat: the summary folds once its problem has been read
 *  (caption in at MOVE + 100, fully in 300 ms later, then READ_MS) */
const FOLD_AT = MOVE + 100 + 300 + 700;
const TILT_MS = 1200; // the phone lying back, with the camera closing in
const PAN_MS = 2200; // the travel down the sheet
const ROW_EVERY = 240; // one method arrives, then the next, as the camera goes down
const DRIFT = 'cubic-bezier(0.3, 0, 0.65, 1)'; // a travel that is under way early, so the camera keeps up with the arriving methods
const STAND_MS = 1100; // the phone standing up as the camera pulls back
const OPEN_AT = 730; // into beat 3: the list opens as the camera gets back
const ADD_AT = 1500; // the first new method joins the list
const ADD_MS = 450; // each new method; one runs into the next, so the list grows in one motion
const ADD_EASE = ['cubic-bezier(0.4, 0, 1, 1)', 'linear', 'cubic-bezier(0, 0, 0.3, 1)'];
const LIST_HOLD = 1200; // the full list, scrolled to its end, stays on view this long
const FOLD_MS = 1900; // beat 4: the list folds, then the row is pressed
const PICK_AT = 1500; // into beat 7: the phone is upright and the caption is up
// the compare: --split is the handle's place as a share of the screen width;
// below 0 or above 1 it is parked beside the phone. Parked, its centre is
// --park (42) canvas units past the screen edge, as motion.ts parks it after a
// drag: the screen is 0.925 of the phone's width (256 desktop, 184.3 phone).
const MID = { '--split': 0.5 };
const PARK = { d: 42 / (256 * 0.925), m: 42 / (184.3 * 0.925) };
/** to a park, on both layouts */
const parkAt = (side: 'l' | 'r') => ({
  to: { '--split': side === 'r' ? 1 + PARK.d : -PARK.d },
  toM: { '--split': side === 'r' ? 1 + PARK.m : -PARK.m },
});
// the list caption's word: two more o's for each method that joins
const STRETCH = ['o1', 'o2', 'o3', 'o4', 'o5', 'o6'];
const O_ON = { maxWidth: '0.7em' };
const O_OFF = { maxWidth: '0em' };

// start and length are in ms (the scene's unit is 1)
let t = 0;
const beat = (b: Omit<Beat, 'start' | 'cast'>): Beat => {
  const out = { ...b, cast: [], start: t };
  t += b.length;
  return out;
};

/** The live screen becomes the old checkout while it cannot be seen. */
const toBefore = (at: number): SceneEvent[] => set(Object.keys(LOOK), 'before', at);

/** The opening, for a slide of slideMs (0: the handle is already parked right).
 *  The handle slides to the right end, so the static old checkout fills the
 *  screen; the live screen turns old behind it and is shown whole; then the
 *  phone turns once, still showing the old checkout. */
const opening = (slideMs: number): Beat => {
  const cleared = 150 + slideMs; // the handle is parked right, clear of the screen
  const swap = Math.max(cleared + 150, 300); // the handle is out of sight, the labels gone
  const turnAt = swap + 100;
  return beat({
    name: 'The handle slides to the right end, then the phone turns round and on into the angle of the close-up',
    framing: 'rest',
    // the summary beat's camera move (and the lean) starts MOVE before the
    // turn lands, so the three land together
    length: turnAt + TURN_MS - MOVE,
    events: [
      { el: 'cmpHint', at: 0, dur: 200, to: off },
      { el: 'cmpLbl', at: 0, dur: 250, to: off },
      // whichever side the visitor left lit or dimmed: put back once the labels are gone
      { el: 'sideB', at: 300, dur: 0, to: on },
      { el: 'sideA', at: 300, dur: 0, to: on },
      { el: 'cmp', at: 150, dur: slideMs, ...parkAt('r'), ease: GLIDE },
      { el: 'cmpUi', at: Math.max(0, cleared - 100), dur: 250, to: off },
      { el: 'cmpCur', at: swap, dur: 0, to: on },
      // hidden behind the old checkout: the live screen turns old, then shows whole
      ...toBefore(swap),
      { el: 'cmp', at: swap, dur: 0, ...parkAt('l') },
      // a full turn the other way and on to the close-up's angle, in one
      // eased move: it arrives travelling the way it turns, so nothing
      // overshoots or comes back (SUM_TURN is -22: -382 in all)
      ...spin({ at: turnAt, dur: TURN_MS, to: turn(SUM_TURN - 360), ease: GLIDE }),
    ],
  });
};

/** The opening slide's length for a handle at split (the share of the screen):
 *  0 when it is already parked right; otherwise SLIDE_MS from the middle,
 *  longer from further left, shorter from nearer the right. */
const slideFor = (split: number, park: number) => {
  const f = Math.min(1, Math.max(0, (1 + park - split) / (1 + 2 * park)));
  if (f < 0.02) return 0;
  return Math.round(Math.min(1500, Math.max(400, SLIDE_MS * Math.sqrt(f / 0.5))));
};

/** every beat, for an opening slide of slideMs */
const makeBeats = (slideMs: number): Beat[] => {
  t = 0;
  return [
  opening(slideMs),
  beat({
    name: 'Closer on the order summary: its problem, then it folds to one line and gains its chevron, then the change',
    framing: 'sum',
    move: MOVE,
    moveEase: GLIDE,
    // the change caption is fully in 300 ms after it starts, then held
    length: FOLD_AT + 700 + 200 + 300 + CHANGE_HOLD,
    events: [
      // the opening's turn is still coming round: it lands on the close-up's
      // angle as the camera and the lean do, and keeps that angle through the
      // problem and the fold
      ...body({ at: 0, dur: MOVE, to: phone(0, SUM_LEAN), ease: GLIDE }),
      // once everything has landed
      cap('lblSumP', MOVE + 100),
      ...set(SUMMARY, 'after', FOLD_AT, 700, GLIDE),
      ...set(['due', 'amt'], 'after', FOLD_AT, 550, GLIDE),
      ...set(['sumChev'], 'after', FOLD_AT + 600, 300),
      ...swap('lblSumP', 'lblSumC', FOLD_AT + 700 + 200 - HANDOVER_MS),
    ],
  }),
  beat({
    name: 'Back out: the dropdown opens and scrolls, the new methods run it long, the full list is held',
    framing: 'rest',
    move: MOVE,
    moveEase: GLIDE,
    length: ADD_AT + 3 * ADD_MS + LIST_HOLD,
    events: [
      // upright and facing front again as the camera pulls back (to -360,
      // which is front: the short way, not a turn back through the opening's)
      ...spin({ at: 0, dur: MOVE, to: turn(-360), ease: GLIDE }),
      ...spin({ at: MOVE + 100, dur: 0, to: turn(0) }),
      ...body({ at: 0, dur: MOVE, to: phone(0, 0), ease: GLIDE }),
      uncap('lblSumC'),
      // once the camera is back, so on a phone it never meets the phone's top on the way
      cap('lblList', MOVE + 50),
      { el: 'pressRow', at: OPEN_AT - 80, dur: 80, to: on },
      { el: 'pressRow', at: OPEN_AT + 200, dur: 250, to: off },
      // opening and scrolling start together, on the press
      ...listAt(0, OPEN_AT, 600),
      { el: 'ddChev', at: OPEN_AT, dur: 400, to: { transform: 'rotate(90deg)' } },
      ...added.flatMap((el, k) => [
        { el, at: ADD_AT + ADD_MS * k, dur: ADD_MS, to: { height: '48px' }, ease: ADD_EASE[k] },
        ...listAt(k + 1, ADD_AT + ADD_MS * k, ADD_MS, ADD_EASE[k]),
        // "long" gains two o's while this method opens its row
        ...[0, 1].map((n) => ({ el: STRETCH[2 * k + n], at: ADD_AT + ADD_MS * k + (n * ADD_MS) / 2, dur: 180, to: O_ON })),
      ]),
    ],
  }),
  beat({
    name: 'The list folds into one row; the row is pressed',
    framing: 'rest',
    length: FOLD_MS,
    events: [
      ...swap('lblList', 'lblRow', 150),
      { el: 'ddList', at: 100, dur: 550, to: { height: '0px' }, ease: GLIDE },
      { el: 'scroll', at: 100, dur: 550, to: { transform: 'translateY(0px)' }, ease: GLIDE },
      { el: 'ddChev', at: 100, dur: 400, to: { transform: 'rotate(0deg)' } },
      ...added.map((el) => ({ el, at: 680, dur: 0, to: { height: '0px' } })),
      // in view: the old row slides out as the redesigned row slides in
      ...set(ROW, 'after', 500, 550, GLIDE),
      // pressed and let go: the sheet starts on the release
      { el: 'pressRow', at: FOLD_MS - 300, dur: 80, to: on },
      { el: 'pressRow', at: FOLD_MS - 130, dur: 130, to: off },
    ],
  }),
  beat({
    name: 'The sheet rises as the phone lies back and the camera closes in on the head of the sheet',
    framing: 'tiltTop',
    move: TILT_MS,
    moveEase: GLIDE,
    length: TILT_MS,
    events: [
      uncap('lblRow'),
      ...STRETCH.map((el) => ({ el, at: 250, dur: 0, to: O_OFF })),
      { el: 'scrim', at: 0, dur: 500, to: on },
      { el: 'sheetBox', at: 0, dur: SHEET_MS, to: here, ease: SHEET_EASE },
      ...body({ at: 0, dur: TILT_MS, to: phone(0, TILT), ease: GLIDE }),
      // the hard shadow goes as the phone lies back: seen at this angle it
      // reads as part of the phone, not as a shadow on the panel
      { el: 'shade', at: 0, dur: 500, to: off },
      // the first method is on its way in as the camera lands
      { el: items[0], at: TILT_MS - 350, dur: 350, to: ROW_ON },
    ],
  }),
  beat({
    name: 'The camera travels down the sheet and each method arrives as it gets there',
    framing: 'tiltLow',
    move: PAN_MS,
    moveEase: DRIFT,
    length: PAN_MS + 100,
    events: [...items.slice(1).map((el, k) => ({ el, at: 80 + ROW_EVERY * k, dur: 350, to: ROW_ON }))],
  }),
  beat({
    name: 'The phone stands up as the camera pulls back, the saved card is pressed, the sheet drops',
    framing: 'rest',
    move: STAND_MS,
    moveEase: GLIDE,
    length: PICK_AT + 450 + 600 + 50,
    events: [
      ...body({ at: 0, dur: STAND_MS, to: phone(0, 0), ease: GLIDE }),
      // and comes back as it is nearly upright
      { el: 'shade', at: STAND_MS - 500, dur: 500, to: on },
      cap('lblSheet', STAND_MS - 150),
      // the saved Mastercard stays the method: pressed, and the sheet closes on it
      { el: 'pressCard', at: PICK_AT - 80, dur: 80, to: on },
      { el: 'pressCard', at: PICK_AT + 200, dur: 200, to: off },
      { el: 'sheetBox', at: PICK_AT + 450, dur: 600, to: down, ease: GLIDE },
      { el: 'scrim', at: PICK_AT + 450, dur: 600, to: off },
    ],
  }),
  beat({
    name: 'The handle comes back to the middle: the old checkout on its left, the redesign on its right',
    framing: 'rest',
    length: 200 + 300 + SLIDE_MS + 500,
    events: [
      uncap('lblSheet'),
      ...items.map((el) => ({ el, at: 100, dur: 0, to: ROW_OFF })),
      { el: 'cmpUi', at: 200, dur: 300, to: on },
      { el: 'cmp', at: 400, dur: SLIDE_MS, to: MID, ease: GLIDE },
      { el: 'cmpHint', at: 400 + SLIDE_MS, dur: 300, to: on },
      { el: 'cmpLbl', at: 400 + SLIDE_MS, dur: 300, to: on },
    ],
  }),
  ];
};
/** the run as served: the handle starts in the middle */
const BEATS = makeBeats(slideFor(0.5, PARK.d));

const INITIAL: SceneSpec['initial'] = {
  ...Object.fromEntries(Object.entries(LOOK).map(([k, v]) => [k, v.after])),
  phoneB: phone(0, 0),
  shadeB: phone(0, 0),
  phoneT: turn(0),
  shade: on,
  shadeT: turn(0),
  scroll: { transform: 'translateY(0px)' },
  ddList: { height: '0px' },
  ddChev: { transform: 'rotate(0deg)' },
  ...Object.fromEntries(added.map((k) => [k, { height: '0px' }])),
  pressRow: off,
  pressCard: off,
  ...Object.fromEntries(['lblSumP', 'lblSumC', 'lblList', 'lblRow', 'lblSheet'].map((k) => [k, CAP_OFF])),
  ...Object.fromEntries(STRETCH.map((k) => [k, O_OFF])),
  cmp: MID,
  cmpUi: on,
  cmpHint: on,
  cmpLbl: on,
  sideB: on,
  sideA: on,
  cmpCur: on,
  scrim: off,
  sheetBox: down,
  ...Object.fromEntries(items.map((k) => [k, ROW_OFF])),
};

export const checkoutScene: SceneSpec = {
  unit: 1,
  ease: EASE,
  cutMs: 0,
  loop: LOOP,
  leadMs: LEAD_MS,
  canvas: { d: [804, 600], m: [350, 444] },
  framings: FRAMINGS,
  beats: BEATS,
  initial: INITIAL,
  replayLeadMs: 250,
  // A run starts from the compare as the visitor left it: the handle where it
  // is, the labels, hint and touch cursor as lit or hidden as they are. Those
  // values become the tracks' first frame (held through the lead-in), and the
  // marks the drag left on the page are cleared under them.
  start: (root) => {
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
      // the visitor's dim is on the labels themselves (.shows-*): carried to their wrapper
      sideB: op('.side--before'),
      sideA: op('.side--after'),
      cmpCur: op('[data-k=cmpCur]'),
    };
    checkoutScene.reset?.(root);
    return { beats: makeBeats(slideFor(split, park)), initial };
  },
  // the compare as served: handle in the middle, nothing the visitor dragged
  reset: (root) => {
    root.style.removeProperty('--split');
    root.classList.remove('is-touched', 'shows-before', 'shows-after', 'is-snapping', 'is-dragging');
    const range = root.querySelector<HTMLInputElement>('.compare__range');
    if (range) range.value = '500';
  },
};

/** for the check script: where each beat starts and how long it runs */
export const BEAT_TIMES = BEATS.map((b) => [b.start, b.length, b.name] as const);

// the cover on the landing page and the hero of the Checkout case study
if (globalThis.document) mountScene('[data-scene="checkout"]', checkoutScene);
