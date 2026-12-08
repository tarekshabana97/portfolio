// The animated Insights cover, as data. One phone, one screen built as live
// markup (components/panels/InsightsUi.astro). The rest frame, as served, is a
// drag-to-compare on that phone: the previous Insights screen left of the
// handle, the handed-off redesign right of it. The scene plays once when the
// cover comes into view (about 33 s, after a 0.9 s lead-in) and no screen ever
// fades into another; blocks travel, letters retype, colours change on the
// block that owns them. The phone is a 3D body the camera comes close to; it
// faces front, upright, for the opening, the gradient and the compare:
//   1 the handle slides from wherever the visitor left it to the right end,
//     clear of the screen, and the whole previous screen is on the phone
//   2 a quick push in on the top, the phone turned 30 degrees to face left
//     and leaning back: "Your Insights" retypes to "Your expenses" and the
//     gear rises in as the new word types
//   3 the swing: on in, closest of the scene, on the date picker, as the
//     phone swings round to face right, 38 degrees the other way: the old
//     date picker bar turns to dust and blows away, slowly, leaving the glass
//     picker that was under it; the date takes its new size
//   4 the long move: out to the whole screen as the phone comes round to face
//     front and lies back 50 degrees, for the reorder: the white categories
//     sheet travels down below the fold, the transactions link travels down to
//     where the list goes and retypes as its heading
//   5 a push in, close on the expenses card's top edge as it opens under the
//     heading; the first row floats in
//   6 the camera glides down the card as the other rows fade in one after
//     another, each floating just above its place, then snapping back down
//   7 back out to the whole screen: the total moves left under its new label
//     and the chart drops its day labels
//   8 the phone stands up and faces front, the whole of it in view, and the
//     background turns from flat navy to the gradient
//   9 the dive: the phone lies back again as the camera glides down the
//     screen and in until the bottom bar fills the panel: the white bar turns
//     to dust and blows away; behind it the glass bar was there all along,
//     the list showing through it; then the button turns lime
//  10 back out to the whole phone, still lying back, and the screen scrolls
//     up to the categories under the expenses
//  11 back out, facing front, the screen back at its top, and the handle comes back to the middle: the
//     compare, where the scene began
// The live screen is the right side of the compare. It turns into the
// previous screen while it is hidden (handle parked at the right edge), is
// then shown whole, and changes back part by part. The left side is a static
// copy drawn by CSS (InsightsUi look="before").
// The phone stays on the panel's centre line (the date picker close-up is
// nudged 38 px on a desktop so it spills past both sides evenly); the captions are a few words
// placed per close-up (over the phone, in the top corners, or under it; one
// line over or under it on a phone), never over the phone or its shadow.
// The engine is cover-scene.ts; the dust is insights-dust.ts. A timing change
// is an edit to a number below.

import { mountScene, type Beat, type Framing, type Props, type SceneEvent, type SceneSpec } from './cover-scene';
import { mountDust } from './insights-dust';

// ---- switches ---------------------------------------------------------------
/** Loop while the cover is on screen. false: play once, then rest on the compare. */
export const LOOP = false;
/** The handle's slide from the middle to the right end at the start, and back
 *  to the middle at the end (from elsewhere it scales with the distance). */
export const SLIDE_MS = 1000;
/** How long the white bar takes to blow away (slowed from 1200 on 2026-11-19). */
export const DUST_MS = 2000;
/** How long the old picker bar takes to blow away (the white bar's time). */
export const PICKER_DUST_MS = 2000;
/** The handle's slide back to the middle at the end. */
export const END_SLIDE_MS = 900;
// ------------------------------------------------------------------------------

/** the rest frame is held this long when the cover first comes into view */
const LEAD_MS = 900;
/** small interface changes: fast start, soft settle (the site's own easing) */
const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
/** camera moves and anything that travels: slow in, slow out */
const GLIDE = 'cubic-bezier(0.65, 0, 0.35, 1)';

/** Framings: scale, and the canvas point (Figma px) at the panel's centre.
 *  d = desktop panel 804 x 600, m = phone panel 350 x 444. The phone is
 *  centred (x 402 / 175.15); one screen px is 0.6072 / 0.4371 canvas px.
 *  The y values leave room for the captions over or under the phone at that
 *  framing's pose (POSE below), so they only hold for those angles. The date
 *  picker close-up spills past both sides of the canvas: on the case study
 *  the kit makes way for it (data-wide in [slug].astro). */
const FRAMINGS: Record<string, { d: Framing; m: Framing }> = {
  rest: { d: { s: 1, x: 402, y: 300 }, m: { s: 1, x: 175, y: 222 } },
  // close on the title, the date picker and the total: the phone's top edge
  // a quarter of the way down the panel, the captions over it
  top: { d: { s: 2.2, x: 402, y: 101 }, m: { s: 1.9, x: 175, y: 110 } },
  // closer still, on the date picker
  date: { d: { s: 4.2, x: 393, y: 102 }, m: { s: 2.5, x: 175, y: 91 } },
  // the reorder: the whole phone lying back, the captions in the top corners
  // beside its far edge. Lying back at 50 degrees the phone's outline is not
  // centred on its own centre (the near end is drawn larger and lower): y 333
  // is the canvas point that puts the outline's middle on the panel's middle
  // (measured: equal gaps over and under the phone, 2026-11-20). On a phone
  // the caption is one line over it, so the phone sits a little lower there.
  list: { d: { s: 1.55, x: 402, y: 333 }, m: { s: 1.3, x: 175, y: 233 } },
  // the expenses: close enough that a row fills the panel's width, on the
  // list heading as the card opens, then travelling down the card as the rows
  // arrive, the phone turning and lying flatter as it goes. No captions on
  // these two.
  // back out after the expenses, a little further than the reorder so the
  // change caption's long lines clear the phone; the scroll to the
  // categories at the end uses it too
  listOut: { d: { s: 1.3, x: 402, y: 333 }, m: { s: 1.15, x: 175, y: 240 } },
  rows: { d: { s: 3.4, x: 405, y: 338 }, m: { s: 2.15, x: 175, y: 248 } },
  rowsLow: { d: { s: 3.4, x: 399, y: 362 }, m: { s: 2.15, x: 175, y: 262 } },
  // the gradient: the whole phone upright and facing front, the caption in
  // the top right corner beside it (one line over it on a phone, so the phone
  // sits a little smaller and lower there)
  whole: { d: { s: 1, x: 402, y: 300 }, m: { s: 0.85, x: 175, y: 216 } },
  // lying back again, close on the bottom bar so its whole width fills the
  // panel; the captions under the phone's near edge. Like the reorder's, these
  // y values hold only for that lean.
  low: { d: { s: 2.5, x: 402, y: 446 }, m: { s: 1.6, x: 175, y: 306 } },
};

/** The phone's pose: leaned back (rotateX) around its centre, turned around its
 *  upright axis (rotateY; + faces right). On a phone the turns are halved.
 *  The swing: the face looks left for the title, and the push in on the
 *  date picker swings it round to look right. Then it comes back round as the
 *  phone lies back for the reorder, stands up facing front for the gradient,
 *  and lies back again as the camera dives down onto the bottom bar. One move
 *  runs into the next; it faces front, upright, only at the start, for the
 *  gradient and at the compare. */
const POSE = {
  front: { turn: 0, lean: 0, turnM: 0 },
  top: { turn: -30, lean: 14, turnM: -15 },
  date: { turn: 38, lean: 20, turnM: 19 },
  list: { turn: 0, lean: 50, turnM: 0 },
  // the travel down the expenses: turning a little to face right, flatter
  rows: { turn: 14, lean: 58, turnM: 8 },
  whole: { turn: 0, lean: 0, turnM: 0 },
  low: { turn: 0, lean: 50, turnM: 0 },
};
const lean = (deg: number) => ({ transform: `rotateX(${deg}deg)` });
const turn = (deg: number) => ({ transform: `rotateY(${deg}deg)` });
/** the phone and its shadow always get the same move */
const pose = (p: keyof typeof POSE, at: number, dur: number, ease = GLIDE): SceneEvent[] => {
  const q = POSE[p];
  return [
    ...['phoneB', 'shadeB'].map((el) => ({ el, at, dur, to: lean(q.lean), ease })),
    ...['phoneT', 'shadeT'].map((el) => ({ el, at, dur, to: turn(q.turn), toM: turn(q.turnM), ease })),
  ];
};

const on = { opacity: 1 };
const off = { opacity: 0 };
// never quite 0: a layer at opacity 0 may be left unrastered until it shows
const ROW_OFF = { opacity: 0.001, transform: 'translateY(0px) scale(1)' };
const ROW_ON = { opacity: 1, transform: 'translateY(0px) scale(1)' };
/** the float: a row fades in as it lifts off its place and hovers a little
 *  above it (app px, and a touch larger, as if nearer), then snaps back down */
const FLOAT = 'translateY(-12px) scale(1.04)';

// the letters that retype (the same keys as InsightsUi.astro)
const keys = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => `${prefix}${i + 1}`);
const TITLE_OLD = keys('t', 8); // Insights
const TITLE_NEW = keys('u', 8); // expenses
const LINK_OLD = [...keys('a', 5), ...keys('c', 15), 'cCh']; // over 18 transactions ›
const LINK_NEW = keys('b', 18); // Your expenses (18)
const OPEN = { maxWidth: '0.62em' };
const SHUT = { maxWidth: '0em' };
const ROWS = ['r1', 'r2', 'r3'];

/** The two looks of the screen, per piece. `after` is the CSS as served;
 *  `before` is .ui--before in InsightsUi.astro. */
const LOOK: Record<string, { before: Props; after: Props }> = {
  bg: { before: { '--top': '#2c2c84' }, after: { '--top': '#151533' } },
  ...Object.fromEntries(TITLE_OLD.map((k) => [k, { before: OPEN, after: SHUT }])),
  ...Object.fromEntries(TITLE_NEW.map((k) => [k, { before: SHUT, after: OPEN }])),
  gear: { before: { opacity: 0, transform: 'translateY(6px)' }, after: { opacity: 1, transform: 'translateY(0px)' } },
  pickGlass: { before: off, after: on },
  pickOld: { before: on, after: off },
  pdust: { before: { '--dust': 0 }, after: { '--dust': 1 } },
  pickTxt: { before: { fontSize: '16px' }, after: { fontSize: '18px' } },
  spent: { before: { opacity: 0, transform: 'translateY(6px)' }, after: { opacity: 0.8, transform: 'translateY(0px)' } },
  amt: { before: { transform: 'translate(76px, -26px) scale(1.11)' }, after: { transform: 'translate(0px, 0px) scale(1)' } },
  chart: { before: { color: 'rgb(255, 255, 255)' }, after: { color: 'rgb(200, 209, 255)' } },
  line: { before: { strokeWidth: '2px' }, after: { strokeWidth: '3px' } },
  xl: { before: { transform: 'scaleY(1)' }, after: { transform: 'scaleY(0)' } },
  link: { before: { transform: 'translate(74px, -277px) scale(1.25)' }, after: { transform: 'translate(0px, 0px) scale(1)' } },
  ...Object.fromEntries(LINK_OLD.map((k) => [k, k === 'cCh' ? { before: { maxWidth: '14px' }, after: { maxWidth: '0px' } } : { before: OPEN, after: SHUT }])),
  ...Object.fromEntries(LINK_NEW.map((k) => [k, { before: SHUT, after: OPEN }])),
  viewAll: { before: off, after: on },
  // the card fades in as it grows; never shorter than its two corners, so it
  // never shows as a sliver
  exp: { before: { height: '32px', opacity: 0.001 }, after: { height: '260px', opacity: 1 } },
  ...Object.fromEntries(ROWS.map((k) => [k, { before: ROW_OFF, after: ROW_ON }])),
  cats: { before: { transform: 'translateY(0px)' }, after: { transform: 'translateY(328px)' } },
  // the white sheet's content, and the redesign's categories that replace it
  // while it is below the fold (never on view as it changes)
  catsOld: { before: on, after: { opacity: 0 } },
  catsNew: { before: { opacity: 0 }, after: on },
  white: { before: on, after: off },
  dust: { before: { '--dust': 0 }, after: { '--dust': 1 } },
  btn: {
    before: { backgroundColor: 'rgb(44, 44, 132)', color: 'rgb(255, 255, 255)', fontSize: '16px' },
    after: { backgroundColor: 'rgb(203, 241, 94)', color: 'rgb(44, 44, 132)', fontSize: '18px' },
  },
};

const set = (keys: string[], look: 'before' | 'after', at: number, dur = 0, ease?: string): SceneEvent[] =>
  keys.map((el) => ({ el, at, dur, to: LOOK[el][look], ease }));
/** letters, one after another: each folds shut or opens over `dur`, `every` ms apart */
const type = (keys: string[], look: 'before' | 'after', at: number, every: number, dur: number): SceneEvent[] =>
  keys.map((el, i) => ({ el, at: at + i * every, dur, to: LOOK[el][look], ease: 'linear' }));

/** a caption: a few words on the panel; it rises a little as it arrives */
const CAP_OFF = { opacity: 0, transform: 'translateY(8px)' };
const CAP_ON = { opacity: 1, transform: 'translateY(0px)' };
const cap = (el: string, at: number): SceneEvent => ({ el, at, dur: 300, to: CAP_ON });
const uncap = (el: string, at = 0): SceneEvent => ({ el, at, dur: 200, to: CAP_OFF });
// the hand-over: the problem caption goes out as its change comes in
const HANDOVER_MS = 100;
const swap = (from: string, to: string, at: number): SceneEvent[] => [uncap(from, at), cap(to, at + HANDOVER_MS)];
const CAPTIONS = ['lblNameP', 'lblNameC', 'lblGradC', 'lblListP', 'lblListC', 'lblBarP', 'lblBarC'];
/** how long a problem caption is on view before its change starts */
const READ_MS = 700;
const MOVE = 800; // a camera move between framings
/** a move that also turns or leans the phone a long way: slower, so it reads */
/** a quick arrival: under way gently, most of the distance early, a long soft
 *  landing with no overshoot */
const ARRIVE = 'cubic-bezier(0.45, 0, 0.1, 1)';
/** the lie-back into the reorder: the long move of the scene */
const LIE_MS = 1400;
/** the stand-up: from lying back to upright and facing front, for the gradient */
const STAND_MS = 1200;
/** the dive: from the whole screen upright, lying back as the camera glides
 *  down and in onto the bottom bar */
const DIVE_MS = 1500;
/** each change caption stays this long at full strength, camera still and
 *  nothing on the screen changing, before it starts to leave */
const HOLD_MS = 1500;

// the compare: --split is the handle's place as a share of the screen width;
// below 0 or above 1 it is parked beside the phone, its centre --park (42)
// canvas units past the screen edge, as motion.ts parks it after a drag. The
// screen is 0.925 of the phone's width (256 desktop, 184.3 phone).
const MID = { '--split': 0.5 };
const PARK = { d: 42 / (256 * 0.925), m: 42 / (184.3 * 0.925) };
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

/** The live screen becomes the previous screen while it cannot be seen. */
const toBefore = (at: number): SceneEvent[] => set(Object.keys(LOOK), 'before', at);

/** The opening, for a slide of slideMs (0: the handle is already parked right). */
const opening = (slideMs: number): Beat => {
  const cleared = 150 + slideMs; // the handle is parked right, clear of the screen
  const hidden = Math.max(cleared + 150, 300); // out of sight, the labels gone
  return beat({
    name: 'The handle slides to the right end: the previous screen fills the phone',
    framing: 'rest',
    length: hidden + 300,
    events: [
      { el: 'cmpHint', at: 0, dur: 200, to: off },
      { el: 'cmpLbl', at: 0, dur: 250, to: off },
      // whichever side the visitor left lit or dimmed: put back once the labels are gone
      { el: 'sideB', at: 300, dur: 0, to: on },
      { el: 'sideA', at: 300, dur: 0, to: on },
      { el: 'cmp', at: 150, dur: slideMs, ...parkAt('r'), ease: GLIDE },
      { el: 'cmpUi', at: Math.max(0, cleared - 100), dur: 250, to: off },
      { el: 'cmpCur', at: hidden, dur: 0, to: on },
      // hidden behind the static previous screen: the live screen turns old, then shows whole
      ...toBefore(hidden),
      { el: 'cmp', at: hidden, dur: 0, ...parkAt('l') },
    ],
  });
};

const slideFor = (split: number, park: number) => {
  const f = Math.min(1, Math.max(0, (1 + park - split) / (1 + 2 * park)));
  if (f < 0.02) return 0;
  return Math.round(Math.min(1500, Math.max(400, SLIDE_MS * Math.sqrt(f / 0.5))));
};

// beat 2: the name
const RENAME = MOVE + 300; // the title starts to retype
const NEW_AT = RENAME + 7 * 45 + 90 + 40; // the first new letter starts
const NAME_TYPED = NEW_AT + 7 * 50 + 90; // the last new letter is in
const GEAR_AT = NEW_AT + 100; // the gear rises in as the new word types
// the change caption comes in over the last letters; fully on 400 ms later
const NAME_SWAP = NAME_TYPED - 300;
const NAME_DONE = Math.max(NAME_SWAP + 400, NAME_TYPED, GEAR_AT + 350);
// beat 3: the date picker
const G = { dust: 1350 };
/** the push in on the date picker; it lands before the dust */
const DATE_MOVE = 1100;
const PICK_SETTLE = G.dust + PICKER_DUST_MS - 500; // the date takes its new size as the last grains leave
const REBRAND_DONE = Math.max(G.dust + PICKER_DUST_MS, PICK_SETTLE + 400);
// beats 4 to 7: the reorder, each moment after the last
// The link leaves before the total moves: the total settles lower (under its
// new label), where the link was.
const A = LIE_MS + 500;
/** the expenses: the card opens first, then the rows fade in one after the
 *  other, each whole row at once (Tarek, 2026-11-19): it floats just above its
 *  place, then snaps back down */
const CARD_MS = 500;
const ROW_EVERY = 420; // between one row and the next, the camera travelling down with them
const ROW_UP = 280; // fading in as it lifts
const ROW_HOVER = 140; // still, above its place
const ROW_DOWN = 150; // the snap back down: picks up speed, no bounce
const R = {
  cap: LIE_MS,
  cats: A, // the white sheet travels down below the fold
  link: A + 600, // the link travels down to the list heading's place
  retype: A + 1250, // ...and retypes
};
/** the expenses close-up (Tarek, 2026-11-19: more dramatic): the camera pushes
 *  in on the card's top edge as it opens, then glides down the card as the
 *  rows float in one after the other, then pulls back out to the whole screen
 *  for the total and the chart */
const ZOOM_MS = 1100;
const CARD_AT = 350; // in the zoom beat, the camera still coming in
const ROW_AT = CARD_AT + CARD_MS - 50; // the first row, as the card finishes opening
const ROWS_DONE = ROW_AT + (ROWS.length - 1) * ROW_EVERY + ROW_UP + ROW_HOVER + ROW_DOWN;
const PAN_MS = 1500; // from the heading down to the last row, an even travel
const PAN_EASE = 'cubic-bezier(0.35, 0, 0.6, 1)';
const PAN_HOLD = 300; // the whole list in view, still, before the pull back
const PULL_MS = 1100;
/** as the last row arrives the screen scrolls up so the whole card clears the
 *  bottom bar (the third row sat half under it); back up on the pull out,
 *  before the total moves */
const ROWS_SCROLL = { transform: 'translateY(-80px)' };
const OUT = {
  total: PULL_MS + 100, // the total moves left, "You spent" arrives
  chart: PULL_MS + 650, // the day labels fold, the line and grid take the new colour
};
const REORDER_DONE = OUT.chart + 400;
// beat 8: the phone stands up, then the background turns to the gradient
const GRAD_AT = STAND_MS + 300;
const GRAD_MS = 900;
const GRAD_DONE = GRAD_AT + GRAD_MS;
const rowsIn = (at: number): SceneEvent[] =>
  ROWS.flatMap((el, i) => {
    const t0 = at + i * ROW_EVERY;
    return [
      { el, at: t0, dur: ROW_UP, to: { opacity: 1, transform: FLOAT }, ease: 'cubic-bezier(0.25, 0, 0.2, 1)' },
      { el, at: t0 + ROW_UP + ROW_HOVER, dur: ROW_DOWN, to: ROW_ON, ease: 'cubic-bezier(0.55, 0, 1, 0.45)' },
    ];
  });
const LINK_TYPED = R.retype + 20 * 20 + 60 + 50 + 17 * 25 + 60;
/** the reorder's first part ends once the heading has typed and settled */
const LIST_LEN = LINK_TYPED + 250;
// beat 9: the dust
const DUST_AT = DIVE_MS + READ_MS;
const LIME_AT = DUST_AT + DUST_MS + 100;
const BAR_DONE = LIME_AT + 450;
// beat 10: back to the whole phone, still lying back, and the screen scrolls
// up to the categories under the expenses (Figma 6:52697: 216 px)
const UNTOP = { transform: 'translateY(0px)' };
// far enough that the whole categories section (header, three cards, View
// all) sits above the bottom bar (Tarek, 2026-11-19)
const SCROLLED = { transform: 'translateY(-466px)' };
const OUTBAR_MS = 1100;
const SCROLL_AT = OUTBAR_MS + 200;
const SCROLL_MS = 2000;
const SCROLL_DONE = SCROLL_AT + SCROLL_MS;

/** every beat, for an opening slide of slideMs */
const makeBeats = (slideMs: number): Beat[] => {
  t = 0;
  return [
    opening(slideMs),
    beat({
      name: 'Closer on the top: "Your Insights" retypes to "Your expenses", the gear rises in',
      framing: 'top',
      move: MOVE,
      moveEase: ARRIVE,
      length: NAME_DONE + HOLD_MS,
      events: [
        // the phone turns and leans as the camera comes in, and lands with it
        ...pose('top', 0, MOVE, ARRIVE),
        cap('lblNameP', MOVE - 150),
        // "Insights" folds away from its last letter, then "expenses" types in
        ...type([...TITLE_OLD].reverse(), 'after', RENAME, 45, 90),
        ...type(TITLE_NEW, 'after', RENAME + 7 * 45 + 90 + 40, 50, 90),
        ...set(['gear'], 'after', GEAR_AT, 350),
        ...swap('lblNameP', 'lblNameC', NAME_SWAP),
      ],
    }),
    beat({
      name: 'The date picker: the old picker bar turns to dust over the glass picker',
      framing: 'date',
      move: DATE_MOVE,
      moveEase: ARRIVE,
      // no caption here, so no hold: the lie back starts as the last grains go
      // (Tarek, 2026-11-19: it paused too long after the dust)
      length: REBRAND_DONE + 100,
      events: [
        // closer on the date picker; landed before the dust
        ...pose('date', 0, DATE_MOVE, ARRIVE),
        uncap('lblNameC'),
        // the glass picker shows under the dust as it starts drawing the whole
        // old bar; the bar's own layer goes one frame later
        { el: 'pickGlass', at: G.dust, dur: 0, to: on },
        { el: 'pdust', at: G.dust, dur: PICKER_DUST_MS, to: { '--dust': 1 }, ease: 'linear' },
        { el: 'pickOld', at: G.dust + 20, dur: 0, to: off },
        ...set(['pickTxt'], 'after', PICK_SETTLE, 400, GLIDE),
      ],
    }),
    beat({
      name: 'The reorder: the categories go down, the link becomes the list heading',
      framing: 'list',
      move: LIE_MS,
      moveEase: GLIDE,
      length: LIST_LEN,
      events: [
        // the phone comes round to face front and lies back as the camera
        // pulls out to the whole screen
        ...pose('list', 0, LIE_MS),
        cap('lblListP', R.cap),
        ...set(['cats'], 'after', R.cats, 650, GLIDE),
        ...set(['link'], 'after', R.link, 650, GLIDE),
        // "over 18 transactions ›" folds away from its end, then the heading types in
        ...type([...LINK_OLD].reverse(), 'after', R.retype, 20, 60),
        ...type(LINK_NEW, 'after', R.retype + 20 * 20 + 60 + 50, 25, 60),
        ...set(['viewAll'], 'after', LINK_TYPED - 50, 300),
      ],
    }),
    beat({
      name: 'Close on the expenses card: it opens, the first row floats in',
      framing: 'rows',
      move: ZOOM_MS,
      moveEase: ARRIVE,
      length: ZOOM_MS,
      events: [
        uncap('lblListP'),
        // the turn and the flatter lean run through the push in and the
        // travel down as one move
        ...pose('rows', 0, ZOOM_MS + PAN_MS, PAN_EASE),
        ...set(['exp'], 'after', CARD_AT, CARD_MS, GLIDE),
        // the rows run on into the glide down the card
        ...rowsIn(ROW_AT),
      ],
    }),
    beat({
      name: 'Down the card as the rows float in one after the other',
      framing: 'rowsLow',
      move: PAN_MS,
      moveEase: PAN_EASE,
      length: Math.max(PAN_MS, ROWS_DONE - ZOOM_MS) + PAN_HOLD,
      events: [{ el: 'scroll', at: 100, dur: PAN_MS, to: ROWS_SCROLL, ease: PAN_EASE }],
    }),
    beat({
      name: 'Back out to the whole screen: the total moves left, the chart drops its day labels',
      framing: 'listOut',
      move: PULL_MS,
      moveEase: GLIDE,
      length: REORDER_DONE + HOLD_MS,
      events: [
        ...pose('list', 0, PULL_MS),
        { el: 'scroll', at: 0, dur: PULL_MS, to: { transform: 'translateY(0px)' }, ease: GLIDE },
        ...set(['amt'], 'after', OUT.total, 500, GLIDE),
        ...set(['spent'], 'after', OUT.total + 150, 350),
        ...set(['chart', 'line', 'xl'], 'after', OUT.chart, 400, GLIDE),
        // the change caption is fully in as the chart settles
        cap('lblListC', OUT.chart + HANDOVER_MS),
      ],
    }),
    beat({
      name: 'The phone stands up and faces front: the background turns to the gradient',
      framing: 'whole',
      move: STAND_MS,
      moveEase: GLIDE,
      length: GRAD_DONE + HOLD_MS,
      events: [
        ...pose('whole', 0, STAND_MS),
        uncap('lblListC'),
        // landed and still, then the background takes the gradient: a colour
        // change on itself, the caption coming in with it
        cap('lblGradC', GRAD_AT),
        ...set(['bg'], 'after', GRAD_AT, GRAD_MS, GLIDE),
        // below the fold, out of sight: the white sheet's categories become
        // the redesign's, ready for the scroll at the end
        ...set(['catsOld', 'catsNew'], 'after', 0, 0),
      ],
    }),
    beat({
      name: 'Down and in on the bottom bar, the phone lying back again: the white bar turns to dust over the glass bar, then the button turns lime',
      framing: 'low',
      move: DIVE_MS,
      moveEase: GLIDE,
      length: BAR_DONE + HOLD_MS,
      events: [
        // the dive: the phone lies back again as the camera glides down the
        // screen and in until the bar fills the panel, then holds still
        ...pose('low', 0, DIVE_MS),
        uncap('lblGradC'),
        cap('lblBarP', DIVE_MS),
        { el: 'dust', at: DUST_AT, dur: DUST_MS, to: { '--dust': 1 }, ease: 'linear' },
        // the bar's own layer goes one frame after the dust has taken its place
        { el: 'white', at: DUST_AT + 20, dur: 0, to: off },
        ...set(['btn'], 'after', LIME_AT, 450),
        ...swap('lblBarP', 'lblBarC', LIME_AT + 50),
      ],
    }),
    beat({
      name: 'Back out to the whole phone, still lying back: the screen scrolls up to the categories',
      framing: 'listOut',
      move: OUTBAR_MS,
      moveEase: GLIDE,
      length: SCROLL_DONE + 900,
      events: [
        uncap('lblBarC'),
        { el: 'scroll', at: SCROLL_AT, dur: SCROLL_MS, to: SCROLLED, ease: GLIDE },
      ],
    }),
    beat({
      name: 'The handle comes back to the middle: the previous screen on its left, the redesign on its right',
      framing: 'rest',
      move: MOVE,
      moveEase: GLIDE,
      length: MOVE + 100 + END_SLIDE_MS + 300,
      events: [
        // facing front and upright again before the handle slides back
        ...pose('front', 0, MOVE),
        // back to the top of the screen as the phone stands up
        { el: 'scroll', at: 0, dur: MOVE, to: UNTOP, ease: GLIDE },
        { el: 'cmpUi', at: MOVE - 100, dur: 300, to: on },
        { el: 'cmp', at: MOVE + 100, dur: END_SLIDE_MS, to: MID, ease: GLIDE },
        { el: 'cmpHint', at: MOVE + 100 + END_SLIDE_MS, dur: 300, to: on },
        { el: 'cmpLbl', at: MOVE + 100 + END_SLIDE_MS, dur: 300, to: on },
      ],
    }),
  ];
};
/** the run as served: the handle starts in the middle */
const BEATS = makeBeats(slideFor(0.5, PARK.d));

const INITIAL: SceneSpec['initial'] = {
  ...Object.fromEntries(Object.entries(LOOK).map(([k, v]) => [k, v.after])),
  ...Object.fromEntries(CAPTIONS.map((k) => [k, CAP_OFF])),
  cmp: MID,
  cmpUi: on,
  scroll: UNTOP,
  cmpHint: on,
  cmpLbl: on,
  sideB: on,
  sideA: on,
  cmpCur: on,
  phoneB: lean(0),
  shadeB: lean(0),
  phoneT: turn(0),
  shadeT: turn(0),
};

export const insightsScene: SceneSpec = {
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
  // a run starts from the compare as the visitor left it (see checkout-scene.ts)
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
      sideB: op('.side--before'),
      sideA: op('.side--after'),
      cmpCur: op('[data-k=cmpCur]'),
    };
    insightsScene.reset?.(root);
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
/** for the check script: the moments worth a still, in ms into the run */
export const MOMENTS = (() => {
  const s = (i: number) => BEATS[i].start;
  return {
    renamed: s(1) + NAME_TYPED,
    gradient: s(7) + GRAD_AT + GRAD_MS / 2,
    pickerDustStart: s(2) + G.dust + 150,
    pickerDustMid: s(2) + G.dust + PICKER_DUST_MS / 2,
    pickerDustLate: s(2) + G.dust + PICKER_DUST_MS * 0.8,
    reorderCats: s(3) + R.cats + 400,
    reorderLink: s(3) + R.link + 400,
    reorderRetype: s(3) + R.retype + 600,
    reorderCard: s(4) + CARD_AT + 300,
    reorderList: s(4) + ROW_AT + ROW_UP,
    reorderRows: s(5) + PAN_MS / 2,
    reorderRowsIn: s(5) + PAN_MS + PAN_HOLD / 2,
    reorderTotal: s(6) + OUT.total + 500,
    dustStart: s(8) + DUST_AT + 200,
    dustMid: s(8) + DUST_AT + DUST_MS / 2,
    dustLate: s(8) + DUST_AT + DUST_MS * 0.8,
    lime: s(8) + LIME_AT + 450,
    scrolling: s(9) + SCROLL_AT + SCROLL_MS / 2,
    scrolled: s(9) + SCROLL_DONE + 450,
    // each change caption, halfway through its hold
    nameChange: s(1) + NAME_DONE + HOLD_MS / 2,
    pickerChange: s(2) + REBRAND_DONE - 50,
    gradChange: s(7) + GRAD_DONE + HOLD_MS / 2,
    listChange: s(6) + REORDER_DONE + HOLD_MS / 2,
    barChange: s(8) + BAR_DONE + HOLD_MS / 2,
  };
})();

// The cover on the landing page and the hero on its case study (cover-scene.ts
// mounts it as soon as a page is swapped in, and the hero takes over a run the
// cover hands it). The dust canvases mount beside it, on the same root: they
// draw whatever moment the scene's tracks are at, so a hero that takes over a
// run mid-dust draws the dust from its first frame.
if (globalThis.document) {
  const SELECTOR = '[data-scene="insights"]';
  mountScene(SELECTOR, insightsScene);
  let stopDust: (() => void) | null = null;
  let mounted: HTMLElement | null = null;
  const mount = () => {
    const root = document.querySelector<HTMLElement>(SELECTOR);
    if (root && root === mounted) return;
    stopDust?.();
    stopDust = null;
    mounted = root;
    if (!root) return;
    (root as HTMLElement & { moments?: typeof MOMENTS }).moments = MOMENTS;
    stopDust = mountDust(root);
  };
  document.addEventListener('astro:after-swap', mount);
  document.addEventListener('astro:page-load', mount);
}
