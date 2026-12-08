// Checks the animated Checkout cover (components/panels/CheckoutPanel.astro,
// scripts/checkout-scene.ts) in a throwaway headless Chrome:
//  - captures every beat through the freeze parameter (/?cover=checkout&beat=n)
//    at 1440 x 900 and at phone width, plus a contact sheet of all of them;
//  - the run is 22 s or shorter, the phone stays centred, no caption is over
//    the screen, and the live screen turned old matches the static old copy;
//  - the rest frame is the drag-to-compare, at first paint, without
//    JavaScript and with reduced motion; the run ends exactly on it;
//  - the list caption's word grows while the rest of the caption stays put;
//  - problems with the old checkout sit left of the phone (on top on a phone),
//    changes right of it (under the problem on a phone), each change after its problem;
//  - the phone face never draws a shadow of its own; the shadow plate is gone
//    while the phone lies back and back when it stands;
//  - the scene waits below the fold, plays in view, pauses out of view, when the
//    next cover slides over it and when the tab is hidden, plays once and stops;
//  - Replay plays it again and does not navigate; dragging the compare does
//    not navigate; a click mid-run opens the case study, whose hero carries the run on;
//  - the opening: the handle slides to the right end and clears the screen
//    before the phone turns; a drag before autoplay cancels it; a replay starts
//    from wherever the handle was left (far left, far right, between, never
//    touched), with no jump in its first frames and no flash of the labels;
//  - the compare drags as the Insights cover's does, measured side by side at
//    both widths (far left, middle, far right): at both ends the bar is gone and
//    the handle is off the screen; the Before and After labels sit off the screen
//    and clear of Replay.
// Usage: node scripts/check-cover.mjs   (dev server on :4321)  ->  .check/cover/
// Exits 1 if a check fails.
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';

const OUT = new URL('../.check/cover/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const PORT = 9343;
const chrome = spawn(
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  [
    '--headless=new',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${new URL('../.check/chrome-cover/', import.meta.url).pathname}`,
    '--hide-scrollbars',
    '--no-first-run',
    '--mute-audio',
    'about:blank',
  ],
  { stdio: 'ignore' },
);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let target;
for (let i = 0; i < 40; i++) {
  try {
    const list = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
    target = list.find((t) => t.type === 'page');
    if (target) break;
  } catch {}
  await sleep(250);
}
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const pending = new Map();
const errors = [];
ws.onmessage = (m) => {
  const msg = JSON.parse(m.data);
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg.result ?? msg.error);
    pending.delete(msg.id);
  } else if (msg.method === 'Runtime.exceptionThrown') {
    errors.push(msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text);
  } else if (msg.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(msg.params.type)) {
    errors.push(msg.params.type + ': ' + msg.params.args.map((a) => a.value ?? a.description).join(' '));
  } else if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
    errors.push(msg.params.entry.text + ' ' + (msg.params.entry.url ?? ''));
  }
};
const send = (method, params = {}) =>
  new Promise((res) => {
    const i = ++id;
    pending.set(i, res);
    ws.send(JSON.stringify({ id: i, method, params }));
  });
const evaluate = async (expression) =>
  (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value;
const waitFor = async (expression, ms = 8000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (await evaluate(expression)) return true;
    await sleep(80);
  }
  return false;
};
const viewport = (w, h, dpr = 1, mobile = false) =>
  send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dpr, mobile });
const rectOf = (sel) =>
  evaluate(
    `(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height }; })()`,
  );
const shot = async (file, clip) => {
  const r = await send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { ...clip, scale: 1 } } : {}) });
  if (!r?.data) return false;
  writeFileSync(OUT + file, Buffer.from(r.data, 'base64'));
  return true;
};
const click = async ([x, y]) => {
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
};
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ' · ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) : ''}`);
};
const SCENE = '[data-scene=checkout]';
const PANEL = '[data-cover=checkout] .cover__panel';
const scene = (expr) => evaluate(`(() => { const s = document.querySelector('${SCENE}'); return ${expr}; })()`);
/** the cover where it stops while the covers stack (its link target), page smooth scrolling off.
 *  From the top first: the cover is sticky, and a stuck cover is already "in view". */
const toCover = () =>
  evaluate(
    `(() => { document.documentElement.style.scrollBehavior = 'auto'; scrollTo(0, 0); document.getElementById('checkout').scrollIntoView({ block: 'start' }); return scrollY; })()`,
  );
/** a fresh load: a same-URL navigation would restore the last scroll position */
let fresh = 0;
const load = async (path) => {
  await send('Page.navigate', { url: 'about:blank' });
  await sleep(100);
  const sep = path.includes('?') ? '&' : '?';
  const [p, hash = ''] = path.split('#');
  await send('Page.navigate', { url: `${BASE}${p}${sep}fresh=${++fresh}${hash ? '#' + hash : ''}` });
};

await send('Page.enable');
await send('Runtime.enable');
await send('Log.enable');
// the profile is reused between runs: never serve yesterday's styles from its cache
await send('Network.enable');
await send('Network.setCacheDisabled', { cacheDisabled: true });
const BASE = 'http://localhost:4321';

// warm the dev server so timings are not measuring a compile
await viewport(1440, 900, 1);
await send('Page.navigate', { url: BASE + '/' });
await sleep(3000);

// ---------- 1. every beat, frozen, at both widths
const BEATS = 8;
const STILL = '[data-still]';
const LEAD = 900;
const layouts = [
  { tag: 'd', w: 1440, h: 900, dpr: 2, mobile: false },
  { tag: 'm', w: 390, h: 844, dpr: 3, mobile: true },
];
const captured = [];
for (const L of layouts) {
  await viewport(L.w, L.h, L.dpr, L.mobile);
  for (let n = 0; n <= BEATS; n++) {
    await load(`/?cover=checkout&beat=${n}`);
    await sleep(300);
    const frozen = await waitFor(`document.querySelector('${SCENE}')?.dataset.state === 'frozen'`, 10000);
    await toCover();
    // the cover reveals as it comes into view; wait for that to finish
    await waitFor(`document.querySelector('[data-cover=checkout]').classList.contains('is-in')`, 3000);
    await sleep(1100);
    const clip = await rectOf(PANEL);
    const file = `${L.tag}-beat-${n}.png`;
    await shot(file, clip);
    captured.push({ file, tag: L.tag, n });
    if (!frozen) check(`${L.tag} beat ${n} froze`, false);
    // the phone never leaves the panel's centre line (the turn and the tilt keep it there too)
    const off = await evaluate(`(() => { const p = document.querySelector('${PANEL}').getBoundingClientRect(); const s = document.querySelector('${SCENE} .phone__screen').getBoundingClientRect(); return Math.round(((s.left + s.right) / 2 - (p.left + p.right) / 2) * 10) / 10; })()`);
    // (the summary close-up, beat 2, ends with the phone turned: its drawn outline is
    // centred instead, checked in "the angled summary close-up" below)
    if (n !== 2 && Math.abs(off) > 1.5) check(`${L.tag} beat ${n}: phone centred`, false, `${off}px off centre`);
    const faceShadow = await evaluate(`getComputedStyle(document.querySelector('${SCENE} .phonebig .phone')).boxShadow`);
    if (faceShadow !== 'none') check(`${L.tag} beat ${n}: the phone face has no shadow of its own`, false, faceShadow);
    // labels never over the screen: each visible label against each visible phone screen
    const overlap = await evaluate(`(() => {
      const root = document.querySelector('${SCENE}');
      const vis = (el) => { let o = 1; for (let n = el; n && n !== root.parentElement; n = n.parentElement) o *= +getComputedStyle(n).opacity; return o > 0.05; };
      const screens = [...root.querySelectorAll('.phone__screen')].filter(vis).map((s) => s.getBoundingClientRect());
      const panel = root.getBoundingClientRect();
      const words = [...root.querySelectorAll('.slabel, .chip, .plabel, .replay')].filter(vis);
      const hits = [];
      for (const w of words) {
        const a = w.getBoundingClientRect();
        if (a.left < panel.left - 1 || a.right > panel.right + 1 || a.top < panel.top - 1 || a.bottom > panel.bottom + 1) hits.push(w.textContent.trim() + ' leaves the panel');
        for (const s of screens) {
          const x = Math.min(a.right, s.right) - Math.max(a.left, s.left);
          const y = Math.min(a.bottom, s.bottom) - Math.max(a.top, s.top);
          if (x > 1 && y > 1) hits.push(w.textContent.trim() + ' over a screen');
        }
      }
      return hits;
    })()`);
    if (overlap.length) check(`${L.tag} beat ${n}: words on the panel only`, false, overlap);
  }
}
check('beats captured', captured.length === (BEATS + 1) * layouts.length, `${captured.length} files`);

// moments inside beats (ms into the run), to see the in-between states
// the opening (slide, then the turn) is 1.6 s longer than it was: every later
// moment is OPEN_SHIFT later than in the tenth pass (checked below)
const OPEN_SHIFT = 1600;
// the summary close-up holds its change caption 1.5 s (it held 0.65 s, +850),
// and the opening's turn now runs on into it with no stop facing front (-700,
// with 350 more read time on the problem): every moment after the summary beat
// is SUM_SHIFT later again
const SUM_SHIFT = 500;
const MID = [
  ['1a-handle-sliding-away', 700],
  ['1b-old-checkout-whole', 1350],
  ['1c-turning', 2150],
  ['1d-turning-into-the-angle', 2700],
  ['2a-closing-in-on-the-summary', 3000],
  ['2b-summary-problem-on-view', 4000],
  ['2c-summary-folding', 4700],
  ['2d-folded-change-on-view', 5900],
  ['3a-list-opening', 5900 + OPEN_SHIFT + SUM_SHIFT],
  ['3b-methods-joining-word-growing', 7000 + OPEN_SHIFT + SUM_SHIFT],
  ['3c-full-list-held', 8500 + OPEN_SHIFT + SUM_SHIFT],
  ['4a-list-folding', 9400 + OPEN_SHIFT + SUM_SHIFT],
  ['4b-row-changing-change-on-view', 9900 + OPEN_SHIFT + SUM_SHIFT],
  ['4c-row-pressed', 10800 + OPEN_SHIFT + SUM_SHIFT],
  ['5a-sheet-rising-phone-lying-back', 11300 + OPEN_SHIFT + SUM_SHIFT],
  ['5b-lain-back-first-method', 12100 + OPEN_SHIFT + SUM_SHIFT],
  ['6a-methods-arriving', 12800 + OPEN_SHIFT + SUM_SHIFT],
  ['6b-travelling-down', 13600 + OPEN_SHIFT + SUM_SHIFT],
  ['6c-foot-of-the-sheet', 14400 + OPEN_SHIFT + SUM_SHIFT],
  ['7a-standing-up', 15000 + OPEN_SHIFT + SUM_SHIFT],
  ['7b-card-pressed', 16000 + OPEN_SHIFT + SUM_SHIFT],
  ['7c-sheet-dropping', 16700 + OPEN_SHIFT + SUM_SHIFT],
  ['8a-handle-coming-back', 18000 + OPEN_SHIFT + SUM_SHIFT],
  ['8b-compare-again', 19000 + OPEN_SHIFT + SUM_SHIFT],
];
const mids = [];
for (const L of layouts) {
  await viewport(L.w, L.h, L.dpr, L.mobile);
  for (const [label, at] of MID) {
    await load(`/?cover=checkout&at=${at}`);
    await sleep(300);
    await waitFor(`document.querySelector('${SCENE}')?.dataset.state === 'frozen'`, 10000);
    await toCover();
    await waitFor(`document.querySelector('[data-cover=checkout]').classList.contains('is-in')`, 3000);
    await sleep(1100);
    const file = `${L.tag}-mid-${label}.png`;
    await shot(file, await rectOf(PANEL));
    mids.push({ file, tag: L.tag, label });
    const midHits = await evaluate(`(() => {
      const root = document.querySelector('${SCENE}');
      const vis = (el) => { let o = 1; for (let n = el; n && n !== root.parentElement; n = n.parentElement) o *= +getComputedStyle(n).opacity; return o > 0.05; };
      const screens = [...root.querySelectorAll('.phone__screen')].map((s) => s.getBoundingClientRect());
      const hits = [];
      for (const w of [...root.querySelectorAll('.slabel')].filter(vis)) {
        const a = w.getBoundingClientRect();
        for (const s of screens) if (Math.min(a.right, s.right) - Math.max(a.left, s.left) > 1 && Math.min(a.bottom, s.bottom) - Math.max(a.top, s.top) > 1) hits.push(w.textContent.trim());
      }
      return hits;
    })()`);
    if (midHits.length) check(`${L.tag} ${label}: words on the panel only`, false, midHits);
  }
}
const anyOverlap = results.some((r) => r.name.includes('words on the panel') && !r.ok);
check('captions sit on the panel, never over the phone screen', !anyOverlap);
check('the phone stays on the centre line of the panel in every beat', !results.some((r) => r.name.includes('phone centred') && !r.ok));

// ---------- 2. timing: a short run, quick interface changes
await viewport(1440, 900, 1);
await load('/?cover=checkout&beat=1');
await waitFor(`document.querySelector('${SCENE}')?.dataset.state === 'frozen'`, 10000);
// every piece's changes as [start, end] ms, read from its live keyframes
const SPANS = `(() => {
  const root = document.querySelector('${SCENE}');
  const spans = {};
  for (const el of [root, ...root.querySelectorAll('[data-k]')]) {
    const a = el.getAnimations()[0];
    if (!a || !el.dataset.k) continue;
    const T = a.effect.getTiming().duration;
    const kf = a.effect.getKeyframes();
    const out = [];
    for (let i = 0; i < kf.length - 1; i++) {
      const p = kf[i], q = kf[i + 1];
      if (q.computedOffset <= p.computedOffset) continue;
      const keys = Object.keys(p).filter((k) => !['offset', 'computedOffset', 'easing', 'composite'].includes(k));
      if (keys.some((k) => String(p[k]) !== String(q[k]))) out.push([Math.round(p.computedOffset * T), Math.round(q.computedOffset * T)]);
    }
    spans[el.dataset.k] = out;
  }
  return spans;
})()`;
const timing = await evaluate(SPANS);
const camMoves = timing.cam ?? [];
// the pieces that are the product doing something
const UI = /^(pressRow|pressCard|ddList|scroll|ddChev|n\d|sum\w*|pad|due|amt|sheetBox|row\w*|flash|pay\w+|plural)$/;
const total = await scene('s.scene.total');
check('the run is 22 s or shorter', total <= 22000, `${total} ms · camera moves: ${JSON.stringify(camMoves)}`);
const durations = Object.entries(timing)
  .filter(([k]) => UI.test(k))
  .flatMap(([k, l]) => l.map(([a, b]) => [k, b - a]));
const badUi = durations.filter(([, d]) => d > 1100);
check('interface changes take 1.1 s or less', badUi.length === 0, badUi.length ? badUi : '');
writeFileSync(OUT + 'timing.json', JSON.stringify(timing, null, 1));
// the opening: the handle clears the screen (its slide done, the control faded),
// and only then does the phone turn
const turnOrder = (sp = {}) => {
  const slideEnd = Math.max(0, ...(sp.cmp ?? []).filter(([a]) => a < 1000).map(([, b]) => b));
  const uiOff = (sp.cmpUi ?? [])[0]?.[1] ?? Infinity;
  const turnStart = (sp.phoneT ?? [])[0]?.[0] ?? -1;
  return { slideEnd, uiOff, turnStart, ok: turnStart >= slideEnd && turnStart >= uiOff, turnMs: ((sp.phoneT ?? [])[0]?.[1] ?? 0) - turnStart };
};
const served = turnOrder(timing);
check('opening as served: the handle slides right and clears the screen, then the phone turns (about 1.9 s)', served.ok && served.slideEnd > 900 && served.turnMs >= 1800 && served.turnMs <= 2000, served);
// the turn runs on into the summary close-up: the camera's move in and the lean
// back start inside it and all three land together
const beat2 = await scene('s.scene.beats[1][0]');
const turnEnd = (timing.phoneT ?? [])[0]?.[1];
const camIn = (timing.cam ?? []).find(([a]) => a >= beat2 - 1) ?? [];
const leanIn = (timing.phoneB ?? [])[0] ?? [];
check('the turn, the camera move in and the lean land together, the summary beat starting inside the turn', beat2 === 2500 && camIn[0] === beat2 && leanIn[0] === beat2 && turnEnd === camIn[1] && turnEnd === leanIn[1], { beat2, turnEnd, camIn, leanIn });

// the turn, played live: the other way round (negative), one rotation of -382
// degrees that never stops facing front on its way into the close-up's angle
await load('/');
await sleep(800);
await toCover();
await waitFor(`document.querySelector('${SCENE}').dataset.state === 'play'`, 8000);
const turnSamples = await evaluate(`new Promise((done) => {
  const t = document.querySelector('${SCENE} [data-k=phoneT]');
  const out = [];
  const t0 = performance.now();
  const tick = () => {
    const m = new DOMMatrix(getComputedStyle(t).transform);
    out.push([Math.round(performance.now() - t0), Math.atan2(-m.m13, m.m11) * 180 / Math.PI]);
    if (performance.now() - t0 < 4600) requestAnimationFrame(tick); else done(out);
  };
  requestAnimationFrame(tick);
})`);
// unwrapped: each step is the shortest way from the last angle
const ang = [];
for (const [, a] of turnSamples) {
  if (!ang.length) ang.push(a);
  else { let d = a - (ang[ang.length - 1] % 360 + 360) % 360; d = ((d + 540) % 360) - 180; ang.push(ang[ang.length - 1] + d); }
}
const steps = ang.slice(1).map((a, i) => a - ang[i]);
const backwards = steps.filter((d) => d > 0.05).length;
const end = ang[ang.length - 1];
// passing front (a whole turn down): still moving, not at rest
const atFront = ang.map((a, i) => ({ a, d: steps[i - 1] ?? 0 })).filter((v, i) => i > 0 && Math.abs(v.a + 360) < 6);
const stalls = atFront.filter((v) => Math.abs(v.d) < 0.5);
check('the turn goes the other way round (negative), on to -382 degrees, and never rests facing front on the way', backwards === 0 && Math.abs(end + 382) < 1 && atFront.length > 0 && stalls.length === 0, { frames: ang.length, end: Math.round(end * 10) / 10, backwards, passingFront: atFront.map((v) => Math.round(v.d * 10) / 10), stalls: stalls.length });

// the live screen, turned old at the start, matches the static old copy on
// the compare's left (CheckoutUi .ui--before is LOOK.before written as CSS)
const PROPS = ['height', 'backgroundColor', 'boxShadow', 'borderBottomColor', 'borderTopColor', 'maxWidth', 'fontSize', 'width', 'transform'];
const looks = (q) =>
  evaluate(`(() => {
    const root = document.querySelector('${SCENE}');
    const still = root.querySelector('${STILL}');
    const live = root.querySelector('.cmp-after .ui');
    const pick = (ui) => [...ui.querySelectorAll('.scroll, .pad, .sum, .sum__head, .sum__rows, .sum__total, .sum__label .clipw, .sum__amt b, .sum__chev, h4 .clipw, .row0, .row0__old, .row0__new, .flash, .paybtn span')]
      // (an identity transform from a track is the same as none)
      .map((e) => { const cs = getComputedStyle(e); return e.className + ' ' + ${JSON.stringify(PROPS)}.map((p) => (cs[p] === 'matrix(1, 0, 0, 1, 0, 0)' ? 'none' : cs[p])).join('|'); });
    return { still: pick(still), live: pick(live) };
  })()`);
await load('/?cover=checkout&at=3100');
await waitFor(`document.querySelector('${SCENE}')?.dataset.state === 'frozen'`, 10000);
await sleep(300);
const old = await looks();
const oldDiff = old.still.filter((v, i) => v !== old.live[i]);
check('the live screen turned old matches the static old copy', old.still.length > 10 && oldDiff.length === 0, oldDiff.length ? { still: oldDiff, live: old.live.filter((v, i) => v !== old.still[i]) } : `${old.still.length} parts`);

// the run ends exactly on the rest frame: the same as served, so stopping is invisible
const restLook = () =>
  evaluate(`(() => {
    const root = document.querySelector('${SCENE}');
    const live = root.querySelector('.cmp-after .ui');
    const o = root.getBoundingClientRect();
    const r = (sel) => { const b = root.querySelector(sel).getBoundingClientRect(); return [b.x - o.x, b.y - o.y, b.width, b.height].map((v) => Math.round(v)).join(','); };
    const tf = (v) => (v === 'matrix(1, 0, 0, 1, 0, 0)' ? 'none' : v);
    const parts = [...live.querySelectorAll('[data-k]')].map((e) => { const cs = getComputedStyle(e); return e.dataset.k + ' ' + [cs.opacity, tf(cs.transform), cs.height, cs.maxWidth, cs.backgroundColor].join('|'); });
    return { split: getComputedStyle(root).getPropertyValue('--split').trim(), handle: r('.compare__handle'), divider: r('.compare__divider'), ui: +getComputedStyle(root.querySelector('[data-k=cmpUi]')).opacity, hint: +getComputedStyle(root.querySelector('[data-k=cmpHint]')).opacity, cam: getComputedStyle(root.querySelector('[data-k=cam]')).transform, parts };
  })()`);
await load(`/?cover=checkout&at=${total - 1}`);
await waitFor(`document.querySelector('${SCENE}')?.dataset.state === 'frozen'`, 10000);
await sleep(300);
const endLook = await restLook();
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
await load('/');
await sleep(1500);
const servedLook = await restLook();
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
// the rest framing is the identity: 'none' as served, a matrix of it at the end of the run
const still = (v) => v === 'none' || ((m) => m && +m[1] === 1 && +m[2] === 0 && +m[3] === 0 && +m[4] === 1 && Math.abs(+m[5]) < 0.5 && Math.abs(+m[6]) < 0.5)(v.match(/^matrix\(([-\d.e]+), ([-\d.e]+), ([-\d.e]+), ([-\d.e]+), ([-\d.e]+), ([-\d.e]+)\)$/));
const camSame = (a, b) => a === b || (still(a) && still(b));
const endDiff = {
  split: Math.abs(parseFloat(endLook.split) - parseFloat(servedLook.split)) < 0.001 ? null : [endLook.split, servedLook.split],
  handle: endLook.handle === servedLook.handle ? null : [endLook.handle, servedLook.handle],
  ui: endLook.ui === servedLook.ui ? null : [endLook.ui, servedLook.ui],
  hint: Math.abs(endLook.hint - servedLook.hint) < 0.01 ? null : [endLook.hint, servedLook.hint],
  cam: camSame(endLook.cam, servedLook.cam) ? null : [endLook.cam, servedLook.cam],
  parts: endLook.parts.filter((v, i) => v !== servedLook.parts[i] && !/^it\d/.test(v)),
};
const endOk = Object.values(endDiff).every((v) => v === null || (Array.isArray(v) && v.length === 0 && !Array.isArray(v[0])));
check('the run ends exactly on the served rest frame (the compare)', endOk && endDiff.parts.length === 0, endDiff);

// the list caption: its word grows with the methods, the rest of the caption stays put
const capAt = async (at) => {
  await load(`/?cover=checkout&at=${at}`);
  await waitFor(`document.querySelector('${SCENE}')?.dataset.state === 'frozen'`, 10000);
  await sleep(200);
  return evaluate(`(() => {
    const c = document.querySelector('${SCENE} [data-k=lblList]');
    const lines = c.querySelectorAll('.slabel__line');
    const range = document.createRange(); range.selectNodeContents(lines[0]);
    const first = range.getClientRects()[0];
    const wr = document.createRange(); wr.selectNodeContents(lines[lines.length - 1]);
    const word = wr.getBoundingClientRect();
    return { first: [Math.round(first.left * 10) / 10, Math.round(first.top * 10) / 10], word: Math.round(word.width * 10) / 10, os: [...c.querySelectorAll('.slabel__o')].filter((o) => o.getBoundingClientRect().width > 1).length };
  })()`);
};
for (const L of layouts) {
  await viewport(L.w, L.h, L.dpr, L.mobile);
  const steps = [];
  for (const at of [6400, 6800, 7250, 7700, 8400]) steps.push(await capAt(at + OPEN_SHIFT + SUM_SHIFT));
  const still = steps.every((x) => x.first[0] === steps[0].first[0] && x.first[1] === steps[0].first[1]);
  const grows = steps.every((x, i) => i === 0 || x.word >= steps[i - 1].word) && steps[steps.length - 1].os === 6 && steps[0].os === 0;
  check(`${L.tag}: "long" stretches with the methods, the rest of the caption stays put`, still && grows, steps);
}

// problems left of the phone, changes right of it (on a phone: the problem on
// top, the change under it, both over the device). Each problem shows at full
// strength first, then leaves as its change comes in: once the change has
// fully arrived the problem is gone. No caption is ever held part way.
const CAPS = ['lblSumP', 'lblSumC', 'lblList', 'lblRow', 'lblSheet'];
// the third name: the piece whose change the pair is about; the problem frame
// is taken just before its last change ahead of the problem leaving (the fold)
const PAIRS = [['lblSumP', 'lblSumC', 'sum'], ['lblList', 'lblRow', 'ddList'], [null, 'lblSheet']];
const firstOn = (k) => (timing[k] ?? [])[0] ?? [Infinity, Infinity];
const capKeys = await evaluate(`(() => {
  const root = document.querySelector('${SCENE}');
  return Object.fromEntries(${JSON.stringify(CAPS)}.map((k) => {
    const a = root.querySelector('[data-k=' + k + ']').getAnimations()[0];
    return [k, [...new Set(a.effect.getKeyframes().map((f) => +f.opacity))]];
  }));
})()`);
const heldPartWay = Object.entries(capKeys).filter(([, v]) => v.some((o) => o !== 0 && o !== 1));
check('no caption is held part way: every caption keyframe is fully on or fully off', heldPartWay.length === 0, heldPartWay.length ? heldPartWay : capKeys);
// a caption's own opacity times every ancestor's, up to the page
const seen = (k) => `(() => { let el = document.querySelector('${SCENE} [data-k=${k}]'), o = 1; for (; el; el = el.parentElement) o *= +getComputedStyle(el).opacity; return Math.round(o * 1000) / 1000; })()`;
const pairTimes = PAIRS.map(([prob, change, piece]) => {
  const [inA, inB] = firstOn(change);
  const out = prob ? (timing[prob] ?? [])[1] : null;
  // the problem alone: just before it starts to leave; the change: once fully in
  return { prob, change, probAt: prob ? Math.max(...(timing[piece] ?? []).map(([a]) => a).filter((a) => a <= out[0])) - 150 : null, changeAt: inB + 50, inA, inB, out };
});
const handover = [];
for (const L of layouts) {
  await viewport(L.w, L.h, L.dpr, L.mobile);
  const bad = [];
  for (const { prob, change, probAt, changeAt } of pairTimes) {
    for (const [moment, at] of [['problem', probAt], ['change', changeAt]]) {
      if (at == null) continue;
      await load(`/?cover=checkout&at=${at}`);
      await waitFor(`document.querySelector('${SCENE}')?.dataset.state === 'frozen'`, 10000);
      await toCover();
      await sleep(900);
      const g = await evaluate(`(() => {
        const root = document.querySelector('${SCENE}');
        const sc = root.querySelector('.phone__screen').getBoundingClientRect();
        const r = (k) => { if (!k) return null; const b = root.querySelector('[data-k=' + k + ']').getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom }; };
        return { sc: { l: sc.left, r: sc.right, t: sc.top, b: sc.bottom }, p: r(${JSON.stringify(prob)}), c: r(${JSON.stringify(change)}) };
      })()`);
      const po = prob ? await evaluate(seen(prob)) : null;
      const co = await evaluate(seen(change));
      const { sc, p: pr, c: ch } = g;
      if (moment === 'problem') {
        if (po !== 1) bad.push(`${prob} not at full strength on its own at ${at} (${po})`);
        if (co !== 0) bad.push(`${change} already on view with its problem at ${at} (${co})`);
        if (L.mobile ? !(pr.b <= sc.t) : !(pr.r < sc.l)) bad.push(`${prob} not ${L.mobile ? 'over the device' : 'left of the screen'}`);
        // the change's line, measured here while the problem is in place (once gone it sits 8 px lower)
        if (L.mobile && !(ch.t >= pr.b - 1)) bad.push(`${change} not on the line under ${prob}`);
      } else {
        if (co !== 1) bad.push(`${change} not at full strength at ${at} (${co})`);
        if (prob && po !== 0) bad.push(`${prob} still on view once ${change} has arrived (${po})`);
        if (L.mobile ? !(ch.b <= sc.t || ch.t >= sc.b) : !(ch.l > sc.r)) bad.push(`${change} not ${L.mobile ? 'clear of the device (over or under it)' : 'right of the screen'}`);
      }
      await shot(`pair-${L.tag}-${moment === 'problem' ? prob : change}.png`, await rectOf(PANEL));
    }
  }
  check(`${L.tag}: each problem at full strength on its own, then gone once its change arrives (problem ${L.mobile ? 'on top, change under it' : 'left, change right'})`, bad.length === 0, bad.length ? bad : '');
}
for (const { prob, change, inA, inB, out } of pairTimes) {
  if (!prob) continue;
  handover.push({ prob, change, problemLeaves: out, changeArrives: [inA, inB] });
}
check('each problem starts to leave before its change comes in, and has left once the change is fully in', handover.every((h) => h.problemLeaves[0] < h.changeArrives[0] && h.problemLeaves[1] <= h.changeArrives[1]), handover);

// the angled summary close-up: the phone turns (its face to the left) and leans
// back as the camera comes in, and is upright again as it pulls back. Sampled
// through the whole move in, the hold and the move out: no visible caption ever
// meets the phone's drawn outline (face, back plate and shadow, as the browser
// projects them, at the caption's own rows); while the camera holds, each
// summary caption clears it by 20 units on a desktop, and the outline sits on
// the panel's centre line.
const OUTLINE = `(() => {
  const s = document.querySelector('${SCENE}');
  const c = s.getBoundingClientRect();
  const u = c.width / (innerWidth < 600 ? 350 : 804);
  const pts = [];
  for (const host of [s.querySelector('.phonebig .phone'), s.querySelector('.phoneback'), s.querySelector('.phoneshade')]) {
    for (let k = 0; k <= 60; k++) for (const side of [0, 100]) {
      const p = document.createElement('i');
      p.style.cssText = 'position:absolute;width:0;height:0;left:' + side + '%;top:' + (k * 100 / 60) + '%';
      p.className = 'outline-pt'; host.append(p);
      const r = p.getBoundingClientRect(); pts.push([(r.left - c.left) / u, (r.top - c.top) / u]);
    }
  }
  document.querySelectorAll('.outline-pt').forEach((p) => p.remove());
  const edgeAt = (y) => { let L = Infinity, R = -Infinity; for (let i = 0; i + 2 < pts.length; i++) { const a = pts[i], b = pts[i + 2]; if ((a[1] - y) * (b[1] - y) <= 0 && a[1] !== b[1]) { const x = a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]); L = Math.min(L, x); R = Math.max(R, x); } } return [L, R]; };
  const vis = (el) => { let o = 1; for (let n = el; n && n !== s.parentElement; n = n.parentElement) o *= +getComputedStyle(n).opacity; return o; };
  const caps = {};
  for (const cap of s.querySelectorAll('.slabel')) {
    if (vis(cap) < 0.02) continue;
    const cr = cap.getBoundingClientRect();
    const t = (cr.top - c.top) / u, b = (cr.bottom - c.top) / u, l = (cr.left - c.left) / u, r = (cr.right - c.left) / u;
    let L = Infinity, R = -Infinity;
    for (let y = t; y <= b; y++) { const [a, z] = edgeAt(y); L = Math.min(L, a); R = Math.max(R, z); }
    caps[cap.dataset.k] = { op: Math.round(vis(cap) * 100) / 100, gap: Number.isFinite(L) ? Math.round((r <= (L + R) / 2 ? L - r : l - R) * 10) / 10 : 999 };
  }
  // the outline's middle across the panel's visible height
  let L = Infinity, R = -Infinity;
  for (let y = 0; y <= (innerWidth < 600 ? 444 : 600); y += 4) { const [a, z] = edgeAt(y); L = Math.min(L, a); R = Math.max(R, z); }
  return { caps, mid: Math.round(((L + R) / 2) * 10) / 10 };
})()`;
const sumStart = await scene('s.scene.beats[1][0]');
const sumLen = await scene('s.scene.beats[1][1]');
const angled = {};
for (const L of layouts) {
  await viewport(L.w, L.h, 1, L.mobile);
  const bad = [];
  const held = [];
  for (let at = sumStart; at <= sumStart + sumLen + 1000; at += 150) {
    await load(`/?cover=checkout&at=${at}`);
    await waitFor(`document.querySelector('${SCENE}')?.dataset.state === 'frozen'`, 10000);
    await sleep(150);
    const o = await evaluate(OUTLINE);
    for (const [k, v] of Object.entries(o.caps)) if (v.gap < 0) bad.push(`${at}: ${k} meets the phone (${v.gap})`);
    // the hold: the camera is in (MOVE 800 ms) and has not yet pulled back
    if (at >= sumStart + 900 && at <= sumStart + sumLen - 50) {
      held.push({ at, mid: o.mid, caps: o.caps });
      const centre = L.mobile ? 175 : 402;
      if (Math.abs(o.mid - centre) > 6) bad.push(`${at}: the outline is ${Math.round(o.mid - centre)} units off the centre line`);
      if (!L.mobile) for (const k of ['lblSumP', 'lblSumC']) if (o.caps[k]?.op === 1 && o.caps[k].gap < 20) bad.push(`${at}: ${k} clears the phone by only ${o.caps[k].gap}`);
    }
  }
  angled[L.tag] = held.filter((h, i) => i % 6 === 0);
  check(`${L.tag}: the angled summary close-up: no caption ever meets the turned phone; held, the captions clear it${L.mobile ? '' : ' by 20'} and it sits on the centre line`, bad.length === 0, bad.length ? bad.slice(0, 8) : angled[L.tag]);
}
await viewport(1440, 900, 1);

// the phone's hard shadow: gone while the phone lies back, back when it stands
const shadeAt = async (at) => {
  await load(`/?cover=checkout&at=${at}`);
  await waitFor(`document.querySelector('${SCENE}')?.dataset.state === 'frozen'`, 10000);
  return evaluate(`+getComputedStyle(document.querySelector('${SCENE} [data-k=shade]')).opacity`);
};
const shades = { rest: await shadeAt(3100), lyingBack: await shadeAt(12100 + OPEN_SHIFT + SUM_SHIFT), foot: await shadeAt(14400 + OPEN_SHIFT + SUM_SHIFT), standing: await shadeAt(15700 + OPEN_SHIFT + SUM_SHIFT), end: await shadeAt(total - 1) };
check('the shadow plate goes while the phone lies back and is back when it stands', shades.rest === 1 && shades.lyingBack === 0 && shades.foot === 0 && shades.standing === 1 && shades.end === 1, shades);

// ---------- 3. first paint of a fresh load is the complete rest frame
// recorded by a script that runs before the page's own, on the first frame
await send('Page.addScriptToEvaluateOnNewDocument', {
  source: `
    window.__firstPaint = null;
    const look = () => {
      const root = document.querySelector('[data-scene=checkout]');
      if (!root) return null;
      const op = (sel) => [...root.querySelectorAll(sel)].map((e) => +getComputedStyle(e).opacity);
      return {
        state: root.dataset.state,
        anims: root.getAnimations({ subtree: true }).length,
        cam: getComputedStyle(root.querySelector('[data-k=cam]')).transform,
        restPieces: op('[data-k=phoneB], [data-k=cmpUi], [data-k=cmpHint], [data-k=cmpLbl]'),
        offPieces: op('.is-off'),
        split: getComputedStyle(root).getPropertyValue('--split').trim(),
        screens: root.querySelectorAll('.phone__screen .ui').length,
        replay: +getComputedStyle(root.querySelector('.replay')).opacity,
        sheet: getComputedStyle(root.querySelector('.cmp-after [data-k=sheetBox]')).transform,
        lateImagesRequested: [...root.querySelectorAll('img[data-src]')].filter((i) => i.getAttribute('src')).length,
        note: Boolean(document.querySelector('[data-cover=checkout] .cover__note, [data-cover=insights] .cover__note')),
      };
    };
    document.addEventListener('DOMContentLoaded', () => requestAnimationFrame(() => (window.__firstPaint = look())));
  `,
});
await viewport(1440, 900, 1);
await load('/#checkout');
await waitFor('window.__firstPaint !== null', 8000);
const first = await evaluate('window.__firstPaint');
await sleep(150);
await shot('first-paint-150ms.png');
await sleep(2200);
await shot('first-paint-revealed.png');
const restOk =
  first &&
  first.state === 'rest' &&
  first.anims === 0 &&
  (first.cam === 'none' || first.cam === 'matrix(1, 0, 0, 1, 0, 0)') &&
  first.restPieces.every((o) => o === 1) &&
  first.offPieces.every((o) => o === 0) &&
  parseFloat(first.split) === 0.5 &&
  first.screens === 2 &&
  first.replay === 0 &&
  first.lateImagesRequested === 0 &&
  !first.note;
check('first paint: the compare complete (two screens, handle at the middle), nothing late, no Replay yet', restOk, first);

// without JavaScript the served page is the same composed cover
await send('Emulation.setScriptExecutionDisabled', { value: true });
await load('/#checkout');
await sleep(2500);
await shot('no-js.png');
const noJs = await scene(
  "({ split: getComputedStyle(s).getPropertyValue('--split').trim(), handle: +getComputedStyle(s.querySelector('.compare__handle')).opacity * +getComputedStyle(s.querySelector('[data-k=cmpUi]')).opacity, screens: s.querySelectorAll('.phone__screen .ui').length, replay: +getComputedStyle(s.querySelector('.replay')).opacity })",
);
check('without JavaScript: the compare, no Replay', parseFloat(noJs.split) === 0.5 && noJs.handle === 1 && noJs.screens === 2 && noJs.replay === 0, noJs);
await send('Emulation.setScriptExecutionDisabled', { value: false });

// ---------- 4. reduced motion: the rest frame and nothing else
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
await load('/');
await sleep(1500);
await toCover();
await sleep(5000);
const reduced = await scene(
  "({ state: s.dataset.state, anims: s.getAnimations({ subtree: true }).length, ready: s.dataset.ready ?? null, cam: getComputedStyle(s.querySelector('[data-k=cam]')).transform, split: getComputedStyle(s).getPropertyValue('--split').trim(), replay: getComputedStyle(s.querySelector('.replay')).display })",
);
await shot('reduced-motion.png', await rectOf(PANEL));
check('reduced motion: no animation, the compare only, no Replay', reduced.state === 'rest' && reduced.anims === 0 && parseFloat(reduced.split) === 0.5 && reduced.replay === 'none', reduced);
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });

// ---------- 5. play rules
await load('/');
await sleep(300);
await evaluate("document.documentElement.style.scrollBehavior = 'auto'; scrollTo(0, 0)");
await sleep(5000);
const below = await scene("({ state: s.dataset.state, ready: s.dataset.ready ?? null, anims: s.getAnimations({ subtree: true }).length })");
check('below the fold: waits at the rest frame (images loaded when idle)', below.state === 'rest' && below.anims === 0 && below.ready === '1', below);
await toCover();
await sleep(600);
const t1 = await scene('s.scene.time');
await sleep(1000);
const inView = await scene("({ state: s.dataset.state, time: s.scene.time })");
check('in view: plays', inView.state === 'play' && inView.time > t1 + 600, { t1, ...inView });
await evaluate('scrollTo(0, 0)');
await sleep(400);
const p1 = await scene("({ state: s.dataset.state, time: s.scene.time })");
await sleep(900);
const p2 = await scene("({ state: s.dataset.state, time: s.scene.time })");
check('out of view: paused', p1.state === 'pause' && Math.abs(p2.time - p1.time) < 1, { p1, p2 });
await toCover();
await sleep(500);
const back = await scene("({ state: s.dataset.state, time: s.scene.time })");
check('back in view: carries on from where it paused', back.state === 'play' && back.time >= p2.time, back);
// the next cover slides over it (the one after this cover in the page's order;
// from the last cover, the side projects take its place)
await evaluate(`(() => { const all = [...document.querySelectorAll('.work .cover')]; const next = all[all.indexOf(document.querySelector('[data-cover=checkout]')) + 1]; document.documentElement.style.scrollBehavior = 'auto'; (next ? document.getElementById(next.dataset.cover) : document.getElementById('side-projects')).scrollIntoView({ block: 'start' }); return 1; })()`);
await sleep(600);
const covered = await scene("({ state: s.dataset.state, p: s.closest('.cover').style.getPropertyValue('--p'), next: (([a]) => a)([...document.querySelectorAll('.work .cover')].map((c) => c.dataset.cover).filter((_, i, o) => o[i - 1] === 'checkout')) ?? 'side projects' })");
check(`covered by the next cover (${covered.next}): paused`, covered.state === 'pause', covered);
await toCover();
await sleep(500);
const beforeHide = await scene('s.dataset.state');
// tab hidden
await evaluate("Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange'))");
await sleep(200);
const hidden = await scene('s.dataset.state');
await evaluate("delete document.visibilityState; document.dispatchEvent(new Event('visibilitychange'))");
await sleep(200);
const shown = await scene('s.dataset.state');
check('tab hidden: paused, then plays again', beforeHide === 'play' && hidden === 'pause' && shown === 'play', { beforeHide, hidden, shown });

// plays once, then stops on the compare with Replay on view
const ended = await waitFor(`document.querySelector('${SCENE}').dataset.state === 'done'`, 30000);
await sleep(2500);
const stopped = await scene(
  "({ state: s.dataset.state, runs: s.scene.runs, anims: s.getAnimations({ subtree: true }).length, split: getComputedStyle(s).getPropertyValue('--split').trim(), replay: +getComputedStyle(s.querySelector('.replay')).opacity, tab: s.querySelector('.replay').tabIndex })",
);
await shot('done.png', await rectOf(PANEL));
check('plays once, then stops on the compare with Replay on view', ended && stopped.state === 'done' && stopped.runs === 1 && stopped.anims === 0 && parseFloat(stopped.split) === 0.5 && stopped.replay === 1 && stopped.tab === 0, stopped);
// still stopped after leaving and coming back
await evaluate('scrollTo(0, 0)');
await sleep(500);
await toCover();
await sleep(1500);
const stays = await scene("({ state: s.dataset.state, anims: s.getAnimations({ subtree: true }).length })");
check('back in view after the run: stays stopped', stays.state === 'done' && stays.anims === 0, stays);

// dragging the compare moves the handle and never opens the case study
const centre = async (sel) => {
  const r = await rectOf(sel);
  const y0 = await evaluate('scrollY');
  return [r.x + r.width / 2, r.y - y0 + r.height / 2];
};
const [hx, hy] = await centre(`${SCENE} .compare__handle`);
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: hx, y: hy });
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: hx, y: hy, button: 'left', clickCount: 1 });
for (let i = 1; i <= 8; i++) {
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: hx - i * 10, y: hy, buttons: 1 });
  await sleep(30);
}
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: hx - 80, y: hy, button: 'left', clickCount: 1 });
await sleep(900);
const dragged = await evaluate(`({ path: location.pathname, split: getComputedStyle(document.querySelector('${SCENE}')).getPropertyValue('--split').trim(), touched: document.querySelector('${SCENE}').classList.contains('is-touched') })`);
await shot('dragged.png', await rectOf(PANEL));
// a plain click on the handle, too
const [hx2, hy2] = await centre(`${SCENE} .compare__handle`);
await click([hx2, hy2]);
await sleep(900);
const clickedHandle = await evaluate('location.pathname');
check('dragging the compare moves it and does not open the case study', dragged.path === '/' && parseFloat(dragged.split) < 0.45 && dragged.touched && clickedHandle === '/', { ...dragged, clickedHandle });

// Replay: plays again from the compare as served, and does not navigate
const [rx, ry] = await centre(`${SCENE} .replay`);
await click([rx, ry]);
await sleep(700);
const replaying = await scene(
  "({ state: s.dataset.state, path: location.pathname, inline: s.style.getPropertyValue('--split'), touched: s.classList.contains('is-touched'), time: s.scene.time })",
);
await sleep(1500);
const replaying2 = await scene("({ path: location.pathname, time: s.scene.time })");
check('Replay plays the scene again (from the served compare) and does not open the case study', replaying.state === 'play' && replaying.path === '/' && replaying2.path === '/' && replaying.inline === '' && !replaying.touched && replaying2.time > replaying.time, { replaying, replaying2 });
const ended2 = await waitFor(`document.querySelector('${SCENE}').dataset.state === 'done'`, 30000);
const runs2 = await scene('s.scene.runs');
check('the replay ends on the compare too', ended2 && runs2 === 2, { ended2, runs2 });
// keyboard: Replay is a tab stop at the end, Enter replays
const kb = await evaluate(`(() => { const b = document.querySelector('${SCENE} .replay'); b.focus(); return document.activeElement === b; })()`);
await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
await sleep(500);
const kbState = await scene("({ state: s.dataset.state, path: location.pathname, focus: document.activeElement === s.querySelector('.replay') })");
check('Replay works from the keyboard and keeps focus', kb && kbState.state === 'play' && kbState.path === '/' && kbState.focus, { kb, ...kbState });

// ---------- 5b. the start: a drag before autoplay, and replays from where the handle was left
// Samples, on every frame from just before the scene starts: the handle's
// centre as a share of the screen (0 left edge, 1 right edge), whether it is
// clear of the screen, the control's opacity, each label side's opacity as
// seen (with every parent's), the hint's, and the phone's turn.
const SAMPLE = `(() => {
  const root = document.querySelector('${SCENE}');
  const sc = root.querySelector('.phone__screen'), h = root.querySelector('.compare__handle');
  // within the scene: the cover card's own entrance (.rv-card) is not the scene's doing
  const seen = (el) => { let o = 1; for (; el && el !== root.parentElement; el = el.parentElement) o *= +getComputedStyle(el).opacity; return o; };
  const r3 = (v) => Math.round(v * 1000) / 1000;
  window.__samples = [];
  const t0 = performance.now();
  const tick = () => {
    const s = sc.getBoundingClientRect(), r = h.getBoundingClientRect();
    window.__samples.push({ t: Math.round(performance.now() - t0), state: root.dataset.state,
      x: r3((r.left + r.width / 2 - s.left) / s.width), clear: r.left > s.right || r.right < s.left,
      ui: r3(seen(root.querySelector('[data-k=cmpUi]'))), before: r3(seen(root.querySelector('.chip--before'))),
      after: r3(seen(root.querySelector('.chip--after'))), hint: r3(seen(root.querySelector('[data-k=cmpHint]'))),
      turn: getComputedStyle(root.querySelector('[data-k=phoneT]')).transform,
      // still in the opening (its turn); the summary close-up turns the phone again, on purpose
      opening: root.scene.time - root.scene.lead < (root.scene.beats[1]?.[0] ?? Infinity) });
    if (performance.now() - t0 < 4200) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  return 1;
})()`;
// the cover with only its top part on view: below the 60% that starts the scene
const peek = async () => {
  await evaluate(`(() => { document.documentElement.style.scrollBehavior = 'auto'; const p = document.querySelector('${PANEL}'); scrollTo(0, 0); const r = p.getBoundingClientRect(); scrollTo(0, r.top + r.height * 0.55 - innerHeight); return 1; })()`);
  await sleep(400);
};
/** a mouse drag on the compare from the handle to x (the pointer's y stays on the handle) */
const dragTo = async (x) => {
  const h = await evaluate(`(() => { const r = document.querySelector('${SCENE} .compare__handle').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
  const y = Math.max(4, h[1]);
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: h[0], y });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: h[0], y, button: 'left', clickCount: 1 });
  for (let i = 1; i <= 10; i++) {
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: h[0] + ((x - h[0]) * i) / 10, y, buttons: 1 });
    await sleep(25);
  }
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  await sleep(700);
};
const screenX = () => evaluate(`(() => { const s = document.querySelector('${SCENE} .phone__screen').getBoundingClientRect(); return [s.left, s.right]; })()`);

// a drag before the scene has started keeps the compare: no autoplay under the hand
await viewport(1440, 900, 1);
await load('/');
await waitFor(`document.querySelector('${SCENE}')?.dataset.ready === '1'`, 15000);
await peek();
const pre = await scene("({ state: s.dataset.state })");
const [pl] = await screenX();
await dragTo(pl + 40);
await toCover();
await sleep(3000);
const held = await scene("({ state: s.dataset.state, anims: s.getAnimations({ subtree: true }).filter((a) => !(a instanceof CSSTransition)).length, split: +getComputedStyle(s).getPropertyValue('--split') })");
check('a drag before autoplay keeps the compare where it was left: the scene does not start', pre.state === 'rest' && held.state === 'done' && held.anims === 0 && held.split < 0.4, { pre, held });

const STARTS = ['far left', 'far right', 'between', 'never touched'];
const starts = {};
for (const L of layouts) {
  await viewport(L.w, L.h, L.mobile ? 3 : 1, L.mobile);
  for (const name of STARTS) {
    await load('/');
    await waitFor(`document.querySelector('${SCENE}')?.dataset.ready === '1'`, 15000);
    let x0 = 0.5;
    if (name !== 'never touched') {
      await peek();
      const [l, r] = await screenX();
      const x = name === 'far left' ? Math.max(4, l - 150) : name === 'far right' ? Math.min(L.w - 4, r + 150) : l + (r - l) * 0.3;
      await dragTo(x);
    }
    // never touched: sampled from before it comes into view, so the autoplay's start is in the samples
    if (name === 'never touched') await evaluate(SAMPLE);
    await toCover();
    if (name !== 'never touched') await sleep(600);
    const before = await scene("({ state: s.dataset.state, split: +getComputedStyle(s).getPropertyValue('--split') })");
    if (name !== 'never touched') {
      await evaluate(SAMPLE);
      const [rx, ry] = await centre(`${SCENE} .replay`);
      await click([rx, ry]);
    }
    await sleep(4600);
    const smp = await evaluate('window.__samples');
    const spans = await evaluate(SPANS);
    const order = turnOrder(spans);
    const state = await scene('s.dataset.state');
    const x0s = smp[0]?.x;
    // from the first frame to the last with the control on view
    const lit = smp.filter((v) => v.ui > 0.01);
    const firstMove = lit.findIndex((v) => Math.abs(v.x - x0s) > 0.004);
    const steps = lit.slice(1).map((v, i) => Math.abs(v.x - lit[i].x));
    // turned: the turn's matrix is no longer upright (its first value is the cosine of the angle)
    const cosOf = (m) => (m === 'none' ? 1 : +m.slice(m.indexOf('(') + 1).split(',')[0]);
    const turned = smp.filter((v) => v.opening && cosOf(v.turn) < 0.9999);
    // once the scene runs (before that, the cover's own entrance fades its labels in)
    const rises = (k) => smp.slice(1).some((v, i) => smp[i].state === 'play' && v.state === 'play' && v[k] > smp[i][k] + 0.02);
    const bad = [];
    if (!(state === 'play')) bad.push(`not playing (${state})`);
    if (lit.some((v, i) => i < 3 && Math.abs(v.x - x0s) > 0.004)) bad.push('handle moved in its first frames');
    if (Math.max(0, ...steps) > 0.12) bad.push(`handle jumped ${Math.max(...steps).toFixed(3)} of the screen in one frame`);
    if (lit.length && !(lit[lit.length - 1].x > 1)) bad.push('handle did not reach the right end');
    if (name === 'far right' && lit.some((v) => Math.abs(v.x - x0s) > 0.004)) bad.push('handle moved although it was already at the right end');
    // the handle's centre, as a share of the screen, is the split
    if (!(Math.abs(x0s - before.split) < 0.02)) bad.push(`the first frame (${x0s}) is not where the handle was left (${before.split})`);
    if (turned.some((v) => v.ui > 0.01 || !v.clear)) bad.push('the phone turned while the handle was on view or over the screen');
    if (!turned.length) bad.push('no turn');
    if (rises('before') || rises('after') || rises('hint')) bad.push('a label or the hint brightened as the run started');
    if (!order.ok) bad.push('the turn track starts before the slide is done');
    // straight to the turn from the far right: no slide to wait for
    if (name === 'far right' && !(order.turnStart <= 500)) bad.push(`turn starts ${order.turnStart} ms in, after a pause`);
    starts[`${L.tag} ${name}`] = { split: +before.split.toFixed(3), firstX: x0s, firstMoveMs: lit[firstMove]?.t ?? null, maxStep: +Math.max(0, ...steps).toFixed(3), labelsAtStart: [smp[0]?.before, smp[0]?.after], turnStartMs: order.turnStart, slideEndMs: order.slideEnd, frames: smp.length, bad };
  }
}
writeFileSync(OUT + 'starts.json', JSON.stringify(starts, null, 1));
for (const L of layouts)
  check(`${L.tag}: a run starts from where the handle was left (far left, far right, between, never touched): no jump in its first frames, no label flash, the turn only once the handle has cleared the screen`, STARTS.every((n) => starts[`${L.tag} ${n}`].bad.length === 0), Object.fromEntries(STARTS.map((n) => [n, starts[`${L.tag} ${n}`]])));
await viewport(1440, 900, 1);

// ---------- 6. a click mid-loop: the case study opens and its hero carries the run on
// (the hand-over itself is checked in detail by check-hero.mjs)
await load('/');
await sleep(1500);
await toCover();
// wait until the sheet beat is on screen
const inSheet = await waitFor(
  `(() => { const s = document.querySelector('${SCENE}'); const t = s.scene.time - ${LEAD}; return s.dataset.state === 'play' && t > 11500 + ${OPEN_SHIFT + SUM_SHIFT} && t < 14100 + ${OPEN_SHIFT + SUM_SHIFT}; })()`,
  60000,
);
await shot('click-0-before.png', await rectOf(PANEL));
const pr = await rectOf(PANEL);
await evaluate(`window.__afterClick = null; document.addEventListener('astro:before-preparation', () => requestAnimationFrame(() => {
  const s = document.querySelector('${SCENE}');
  // scene tracks only: a CSS transition (the phone lifting under the pointer) is the rest frame's own
  const tracks = s.getAnimations({ subtree: true }).filter((a) => !(a instanceof CSSTransition));
  window.__afterClick = { state: s.dataset.state, anims: tracks.length };
}), { once: true });
document.addEventListener('astro:after-swap', () => {
  const h = document.querySelector('${SCENE}');
  window.__hero = h && { state: h.dataset.state, took: h.dataset.took, inHero: Boolean(h.closest('.case__panel')) };
}, { once: true }); 1`);
const sy = await evaluate('scrollY');
await click([pr.x + pr.width * 0.5, pr.y - sy + pr.height * 0.5]);
const frames = [];
for (let i = 0; i < 8; i++) {
  if (await shot(`click-${i + 1}.png`)) frames.push(`click-${i + 1}.png`);
  await sleep(60);
}
await sleep(1200);
const after = await evaluate('window.__afterClick');
const hero = await evaluate('window.__hero');
const path = await evaluate('location.pathname');
check(
  'click mid-run: the cover plays on, the case study opens and its hero carries the run on',
  inSheet && after && after.state === 'play' && after.anims > 0 && hero?.inHero && hero.took === 'play' && hero.state === 'play' && path === '/work/checkout/',
  { inSheet, after, hero, path },
);

// ---------- 7. the compare drag, against the Insights cover's
// Reduced motion, so neither cover is animating under the pointer; the drag code is the same.
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
const dragSets = {};
const dragShots = [];
for (const L of layouts) {
  await viewport(L.w, L.h, L.mobile ? 3 : 1, L.mobile);
  for (const cover of ['insights', 'checkout']) {
    await load('/');
    await sleep(1500);
    await evaluate(`(() => { document.documentElement.style.scrollBehavior = 'auto'; scrollTo(0, 0); document.getElementById('${cover}').scrollIntoView({ block: 'start' }); })()`);
    await sleep(1200);
    const BOX = `[data-cover=${cover}] .compare`;
    const measure = () =>
      evaluate(`(() => {
        const box = document.querySelector('${BOX}');
        const u = box.getBoundingClientRect().width / parseFloat(getComputedStyle(box).getPropertyValue(innerWidth < 600 ? '--mcw' : '--cw'));
        const R = (sel) => box.querySelector(sel).getBoundingClientRect();
        const sc = R('.phone__screen'), d = R('.compare__divider'), h = R('.compare__handle');
        const n = (v) => Math.round((v / u) * 10) / 10;
        return { split: +(+getComputedStyle(box).getPropertyValue('--split')).toFixed(3), barHeight: n(d.height),
          handleClearOfScreen: n(Math.max(sc.left - h.right, h.left - sc.right)), handleOverScreen: n(Math.max(0, Math.min(h.right, sc.right) - Math.max(h.left, sc.left))),
          handleCentreFromScreenCentre: n((h.left + h.right) / 2 - (sc.left + sc.right) / 2), path: location.pathname };
      })()`);
    const geo = await evaluate(`(() => { const s = document.querySelector('${BOX} .phone__screen').getBoundingClientRect(); return [s.left, s.right]; })()`);
    const panel = await rectOf(`[data-cover=${cover}] .cover__panel`);
    const set = {};
    for (const [name, x] of [['far left', Math.max(4, geo[0] - 150)], ['middle', (geo[0] + geo[1]) / 2], ['far right', Math.min(L.w - 4, geo[1] + 150)]]) {
      const h = await evaluate(`(() => { const r = document.querySelector('${BOX} .compare__handle').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: h[0], y: h[1] });
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: h[0], y: h[1], button: 'left', clickCount: 1 });
      for (let i = 1; i <= 10; i++) {
        await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: h[0] + ((x - h[0]) * i) / 10, y: h[1], buttons: 1 });
        await sleep(25);
      }
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y: h[1], button: 'left', clickCount: 1 });
      await sleep(600);
      set[name] = await measure();
      const file = `drag-${L.tag}-${cover}-${name.replace(' ', '-')}.png`;
      await shot(file, panel);
      dragShots.push(file);
    }
    dragSets[`${L.tag} ${cover}`] = set;
  }
  const ins = dragSets[`${L.tag} insights`];
  const chk = dragSets[`${L.tag} checkout`];
  const endsClear = (v) => v.barHeight === 0 && v.handleOverScreen === 0 && v.handleClearOfScreen > 0;
  const okEnds = [ins, chk].every((x) => endsClear(x['far left']) && endsClear(x['far right']));
  const okMid = [ins, chk].every((x) => x.middle.barHeight > 0 && Math.abs(x.middle.handleCentreFromScreenCentre) < 2);
  // the same park as Insights: clear of the screen by the same canvas distance (within 1 unit)
  const samePark = ['far left', 'far right'].every((k) => Math.abs(ins[k].handleClearOfScreen - chk[k].handleClearOfScreen) < 1);
  const stayed = [ins, chk].every((x) => Object.values(x).every((v) => v.path === '/'));
  check(`${L.tag}: the compare drags as on Insights (ends: no bar, handle off the screen by the same distance; middle: centred; no navigation)`, okEnds && okMid && samePark && stayed, {
    insights: ins,
    checkout: chk,
  });
}
writeFileSync(OUT + 'drag.json', JSON.stringify(dragSets, null, 1));
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });

// the labels at rest: on the panel, never over the screen, clear of Replay
for (const L of layouts) {
  await viewport(L.w, L.h, L.mobile ? 3 : 1, L.mobile);
  await load(`/?cover=checkout&at=${total - 1}`);
  await waitFor(`document.querySelector('${SCENE}')?.dataset.state === 'frozen'`, 10000);
  await toCover();
  await sleep(1200);
  // Replay as it shows once a run is over
  await scene("(s.dataset.state = 'done', 1)");
  await sleep(400);
  const lbl = await evaluate(`(() => {
    const root = document.querySelector('${SCENE}');
    const shown = (el) => getComputedStyle(el).display !== 'none' && +getComputedStyle(el).opacity > 0.05;
    const sc = root.querySelector('.phone__screen').getBoundingClientRect();
    const rp = root.querySelector('.replay').getBoundingClientRect();
    const pn = root.getBoundingClientRect();
    const hit = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
    const out = [];
    const labels = [...root.querySelectorAll('.cmplbl .chip, .cmplbl .cap')].filter(shown);
    for (const el of labels) {
      const r = el.getBoundingClientRect();
      if (hit(r, sc)) out.push(el.textContent.trim() + ' over the screen');
      if (hit(r, rp)) out.push(el.textContent.trim() + ' over Replay');
      if (r.left < pn.left || r.right > pn.right || r.top < pn.top || r.bottom > pn.bottom) out.push(el.textContent.trim() + ' leaves the panel');
    }
    return { shown: labels.map((el) => el.textContent.trim()), replay: +getComputedStyle(root.querySelector('.replay')).opacity, problems: out };
  })()`);
  await shot(`labels-${L.tag}.png`, await rectOf(PANEL));
  const want = L.mobile ? 2 : 4;
  check(`${L.tag}: Before and After labels at rest, off the screen and clear of Replay`, lbl.shown.length === want && lbl.replay === 1 && lbl.problems.length === 0, lbl);
}

// ---------- 8. contact sheet of every beat
const NAMES = [
  'Rest frame: the compare',
  '1 · Handle slides right, the phone turns once',
  '2 · Summary: problem, fold, change',
  '3 · List opens, runs long, held',
  '4 · List folds into one row, row pressed',
  '5 · Sheet rises as the phone lies back',
  '6 · Camera travels down, each method arrives',
  '7 · Phone stands up, saved card pressed, sheet drops',
  '8 · Handle back: the compare',
];
const img = (f) => `data:image/png;base64,${readFileSync(OUT + f).toString('base64')}`;
const cell = (c) =>
  `<figure><img src="${img(c.file)}"><figcaption>${NAMES[c.n]}</figcaption></figure>`;
const midCell = (c) => `<figure><img src="${img(c.file)}"><figcaption>${c.label}</figcaption></figure>`;
const html = `<!doctype html><meta charset="utf-8"><style>
  body { margin: 0; padding: 40px; background: #f6f4ee; font: 500 18px/1.3 Inter, system-ui, sans-serif; color: #1c1b17; }
  h2 { margin: 0 0 16px; font-size: 22px; }
  .row { display: grid; gap: 20px; margin-bottom: 40px; }
  .d { grid-template-columns: repeat(3, 1fr); }
  .m { grid-template-columns: repeat(9, 1fr); }
  figure { margin: 0; }
  img { display: block; width: 100%; border-radius: 12px; }
  figcaption { margin-top: 8px; }
  .m figcaption { font-size: 13px; }
</style>
<h2>Desktop, 1440 wide</h2><div class="row d">${captured.filter((c) => c.tag === 'd').map(cell).join('')}</div>
<h2>Phone, 390 wide</h2><div class="row m">${captured.filter((c) => c.tag === 'm').map(cell).join('')}</div>`;
const midHtml = html.split('<h2>')[0] +
  `<h2>Inside the beats, desktop</h2><div class="row d">${mids.filter((c) => c.tag === 'd').map(midCell).join('')}</div>` +
  `<h2>Inside the beats, phone</h2><div class="row m" style="grid-template-columns: repeat(9, 1fr)">${mids.filter((c) => c.tag === 'm').map(midCell).join('')}</div>`;
await viewport(2000, 1000, 1);
await send('Page.navigate', { url: 'about:blank' });
const { frameTree } = await send('Page.getFrameTree');
await send('Page.setDocumentContent', { frameId: frameTree.frame.id, html });
await sleep(800);
const m = await send('Page.getLayoutMetrics');
const r = await send('Page.captureScreenshot', {
  format: 'png',
  captureBeyondViewport: true,
  clip: { x: 0, y: 0, width: m.cssContentSize.width, height: m.cssContentSize.height, scale: 1 },
});
writeFileSync(OUT + 'contact-sheet.png', Buffer.from(r.data, 'base64'));
await send('Page.setDocumentContent', { frameId: frameTree.frame.id, html: midHtml });
await sleep(800);
const m2 = await send('Page.getLayoutMetrics');
const r2 = await send('Page.captureScreenshot', {
  format: 'png',
  captureBeyondViewport: true,
  clip: { x: 0, y: 0, width: m2.cssContentSize.width, height: m2.cssContentSize.height, scale: 1 },
});
writeFileSync(OUT + 'contact-sheet-inside-beats.png', Buffer.from(r2.data, 'base64'));

// Astro says so itself whenever reduced motion is on (part 4)
const own = errors.filter((e) => !/favicon|prefer-reduced-motion setting enabled/.test(e));
check('no console errors or warnings', own.length === 0, own);
const failed = results.filter((x) => !x.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed · shots in ${OUT}`);
ws.close();
chrome.kill();
process.exit(failed.length ? 1 : 0);
