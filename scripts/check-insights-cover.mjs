// Checks the animated Insights cover (components/panels/InsightsScene.astro,
// InsightsUi.astro, scripts/insights-scene.ts, scripts/insights-dust.ts) in a
// throwaway headless Chrome:
//  - every beat and the moments inside them, frozen (/?cover=insights&beat=n
//    or &at=ms), at 1440 x 900 and at phone width, with contact sheets: the
//    phone sits where the camera puts it, on the panel's centre line except
//    in the two panned close-ups; no caption is over the screen;
//  - the phone turns, leans and the camera comes close enough to read, and is
//    front-facing and upright at rest and at both ends of the run; its body
//    plates and shadow plate show only while it plays, the shadow plate is the
//    rest frame's box shadow to the pixel;
//  - no caption ever meets the phone's drawn outline (face, back plate and
//    shadow as the browser projects them), sampled across the whole run;
//  - the run is 38 s or shorter and ends exactly on the served rest frame;
//  - the live screen turned old matches the static previous screen;
//  - both sides show the same content (month, total, chart line, count, rows);
//  - every shared part keeps one box on both sides (at rest, run start, run end,
//    and in the middle of each turn and lean);
//  - nothing on the phone is a raster image; the dust draws while the bar
//    goes and nothing is left of it at rest; the glass bar blurs (drawn, at
//    rest and with the phone turned) and no ancestor of it fades or filters;
//  - first paint is the complete rest frame (the compare), and so is the page
//    without JavaScript and with reduced motion (no animation, no Replay);
//  - the scene waits below the fold, plays in view, plays once and stops on
//    the compare with Replay on view;
//  - dragging the compare moves it and never navigates; at both ends the bar
//    is gone and the handle is clear of the screen, in the middle it is centred;
//  - Replay plays it again and does not navigate, by mouse and keyboard;
//  - no console errors or warnings.
// Usage: node scripts/check-insights-cover.mjs   (dev server on :4321)  ->  .check/insights-cover/
// Exits 1 if a check fails.
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';

const OUT = new URL('../.check/insights-cover/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const PORT = 9347;
const chrome = spawn(
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  [
    '--headless=new',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${new URL('../.check/chrome-insights-cover/', import.meta.url).pathname}`,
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
const SCENE = '[data-scene=insights]';
const PANEL = '[data-cover=insights] .cover__panel';
const scene = (expr) => evaluate(`(() => { const s = document.querySelector('${SCENE}'); return ${expr}; })()`);
const toCover = () =>
  evaluate(
    `(() => { document.documentElement.style.scrollBehavior = 'auto'; scrollTo(0, 0); document.getElementById('insights').scrollIntoView({ block: 'start' }); return scrollY; })()`,
  );
let fresh = 0;
const BASE = 'http://localhost:4321';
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
await send('Network.enable');
await send('Network.setCacheDisabled', { cacheDisabled: true });

// Computed styles of every element of a screen, in document order, the dust
// canvas left out (only the live screen has it). Used to compare the live
// screen with the static previous screen, and the end of the run with the rest frame.
const LOOKS = `(sel) => {
  const ui = document.querySelector(sel);
  const props = ['opacity', 'transform', 'max-width', 'height', 'width', 'background-color', 'color', 'font-size', 'box-shadow', 'stroke-width'];
  return [...ui.querySelectorAll('*')].filter((e) => !e.closest('canvas')).map((e) => {
    const cs = getComputedStyle(e);
    return props.map((p) => cs.getPropertyValue(p)).join('|') + '|' + cs.getPropertyValue('--top').trim();
  });
}`;
const OLD_STILL = `${SCENE} .ui--before`;
const LIVE = `${SCENE} .cmp-after .ui`;
// an identity transform reads 'none' as served and as a matrix after a track: the same picture
const round = (s) =>
  s.replaceAll('matrix(1, 0, 0, 1, 0, 0)', 'none').replace(/-?\d+\.\d+/g, (n) => String(Math.round(parseFloat(n) * 10) / 10));

// warm the dev server
await viewport(1440, 900, 1);
await send('Page.navigate', { url: BASE + '/' });
await sleep(3000);

// ---------- 1. beats and moments, frozen, at both widths
const layouts = [
  { tag: 'd', w: 1440, h: 900, dpr: 2, mobile: false },
  { tag: 'm', w: 390, h: 844, dpr: 3, mobile: true },
];
const WORDS_OFF_SCREEN = `(() => {
  const root = document.querySelector('${SCENE}');
  const vis = (el) => { let o = 1; for (let n = el; n && n !== root.parentElement; n = n.parentElement) o *= +getComputedStyle(n).opacity; return o > 0.05; };
  // the screen as drawn: its four projected corners (turned or leaning, its
  // bounding box is far larger than the screen itself)
  const scr = root.querySelector('.phone__screen');
  const quad = [[0, 0], [100, 0], [100, 100], [0, 100]].map(([x, y]) => { const p = document.createElement('i'); p.style.cssText = 'position:absolute;width:0;height:0;left:' + x + '%;top:' + y + '%'; scr.append(p); const r = p.getBoundingClientRect(); p.remove(); return [r.left, r.top]; });
  const inQuad = (x, y) => { let sign = 0; for (let i = 0; i < 4; i++) { const [ax, ay] = quad[i], [bx, by] = quad[(i + 1) % 4]; const c = (bx - ax) * (y - ay) - (by - ay) * (x - ax); if (c !== 0) { if (sign && Math.sign(c) !== sign) return false; sign = Math.sign(c); } } return true; };
  const panel = root.getBoundingClientRect();
  const hits = [];
  for (const w of [...root.querySelectorAll('.slabel, .chip, .replay')].filter(vis)) {
    const a = w.getBoundingClientRect();
    if (a.left < panel.left - 1 || a.right > panel.right + 1 || a.top < panel.top - 1 || a.bottom > panel.bottom + 1) hits.push(w.textContent.trim() + ' leaves the panel');
    let over = quad.some(([x, y]) => x > a.left + 1 && x < a.right - 1 && y > a.top + 1 && y < a.bottom - 1);
    for (let i = 0; i <= 12 && !over; i++) for (let j = 0; j <= 8 && !over; j++) over = inQuad(a.left + 1 + ((a.width - 2) * i) / 12, a.top + 1 + ((a.height - 2) * j) / 8);
    if (over) hits.push(w.textContent.trim() + ' over the screen');
  }
  return hits;
})()`;
// The phone's drawn outline (face, back plate and shadow plate, as the browser
// projects them; after check-cover.mjs) against every visible caption: the gap
// in canvas units beside it (desktop) or over and under it (phone, where the
// captions sit above or below the device). Also where the camera puts the
// phone's centre and where the outline's middle is.
const OUTLINE = `(() => {
  const s = document.querySelector('${SCENE}');
  const c = s.getBoundingClientRect();
  const phone = innerWidth < 600;
  const W = phone ? 350 : 804, H = phone ? 444 : 600, PX = phone ? 175.15 : 402;
  const u = c.width / W;
  const pts = [], rim = [];
  const at = (host, css, list) => { const p = document.createElement('i'); p.style.cssText = 'position:absolute;width:0;height:0;' + css; p.className = 'outline-pt'; host.append(p); const r = p.getBoundingClientRect(); list.push([(r.left - c.left) / u, (r.top - c.top) / u]); };
  for (const host of [s.querySelector('.phonebig .phone'), s.querySelector('.phoneback'), s.querySelector('.phoneshade')]) {
    for (let k = 0; k <= 60; k++) for (const side of [0, 100]) at(host, 'left:' + side + '%;top:' + (k * 100 / 60) + '%', pts);
    for (let j = 0; j <= 40; j++) for (const tp of [0, 100]) at(host, 'top:' + tp + '%;left:' + (j * 2.5) + '%', rim);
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
    const side = Number.isFinite(L) ? (r <= (L + R) / 2 ? L - r : l - R) : Infinity;
    let top = Infinity, bot = -Infinity;
    for (const [x, y] of [...pts, ...rim]) if (x >= l && x <= r) { top = Math.min(top, y); bot = Math.max(bot, y); }
    const over = Math.max(top - b, t - bot);
    // beside the outline (desktop), or over or under it (phone); a caption with
    // nothing of the phone in its columns or its rows is measured the other way
    const gap = !Number.isFinite(over) ? side : !Number.isFinite(side) ? over : Math.max(side, over);
    caps[cap.dataset.k] = { op: Math.round(vis(cap) * 100) / 100, gap: Number.isFinite(gap) ? Math.round(gap * 10) / 10 : 999 };
  }
  let L = Infinity, R = -Infinity;
  for (let y = 0; y <= H; y += 4) { const [a, z] = edgeAt(y); L = Math.min(L, a); R = Math.max(R, z); }
  const m = new DOMMatrix(getComputedStyle(s.querySelector('[data-k=cam]')).transform);
  return { caps, mid: Math.round(((L + R) / 2) * 10) / 10, cam: Math.round((m.e / u + m.a * PX) * 10) / 10, centre: PX, s: Math.round(m.a * 1000) / 1000 };
})()`;
// the phone's pose: turn (rotateY, + faces right) and lean (rotateX, + lies back), in degrees
const POSE = `(() => {
  const s = document.querySelector('${SCENE}');
  const m = (k) => new DOMMatrix(getComputedStyle(s.querySelector('[data-k=' + k + ']')).transform);
  const t = m('phoneT'), b = m('phoneB'), st = m('shadeT'), sb = m('shadeB');
  const deg = (v) => Math.round((v * 180) / Math.PI * 10) / 10;
  return { turn: deg(Math.atan2(-t.m13, t.m11)), lean: deg(Math.atan2(b.m23, b.m22)), shadeTurn: deg(Math.atan2(-st.m13, st.m11)), shadeLean: deg(Math.atan2(sb.m23, sb.m22)) };
})()`;
// the two close-ups that pan on a desktop (the date picker, the bottom bar):
// the camera puts the phone off the centre line there on purpose
// only the date picker close-up is off the centre line (a nudge of 38 px on a
// desktop, so it spills past both sides of the canvas evenly)
// the date picker close-up, and the travel down the expenses (it follows the
// rows as the phone turns), sit off the centre line on a desktop
const PANNED = /^(beat-3|beat-5|beat-6|pickerDust|pickerChange|reorderCard|reorderList|reorderRows)/;
const frozenAt = async (query) => {
  await load(`/?cover=insights&${query}`);
  await sleep(300);
  const ok = await waitFor(`document.querySelector('${SCENE}')?.dataset.state === 'frozen'`, 10000);
  await toCover();
  await waitFor(`document.querySelector('[data-cover=insights]').classList.contains('is-in')`, 3000);
  await sleep(900);
  return ok;
};
const sheets = {};
let beats = [];
let moments = {};
let total = 0;
const overlaps = [];
const offCentre = [];
for (const L of layouts) {
  await viewport(L.w, L.h, L.dpr, L.mobile);
  sheets[L.tag] = [];
  await frozenAt('beat=0');
  beats = await scene('s.scene.beats');
  moments = await scene('s.moments');
  total = await scene('s.scene.total');
  const stops = [
    ...beats.map((b, i) => [`beat-${i + 1}`, `beat=${i + 1}`]),
    ...Object.entries(moments).map(([k, at]) => [k, `at=${at}`]),
  ];
  for (const [name, q] of stops) {
    const ok = await frozenAt(q);
    if (!ok) check(`${L.tag} ${name} froze`, false);
    const file = `${L.tag}-${name}.png`;
    await shot(file, await rectOf(PANEL));
    sheets[L.tag].push(file);
    // the phone's drawn outline sits where the camera puts it (the turn and
    // the lean add only the near side and the shadow: up to 12 units, plus a
    // unit for each degree of turn and one for each 10 of lean, the near side
    // drawn larger), and the
    // camera keeps it on the centre line except in the nudged close-up
    const o = await evaluate(OUTLINE);
    const camOff = o.cam - o.centre;
    const pz = await evaluate(POSE);
    const tol = 12 + Math.abs(pz.turn) + Math.abs(pz.lean) / 10;
    if (Math.abs(o.mid - o.cam) > tol) offCentre.push(`${L.tag} ${name}: outline ${Math.round(o.mid - o.cam)} units from where the camera puts the phone`);
    if (!(PANNED.test(name) && !L.mobile) && Math.abs(camOff) > 4) offCentre.push(`${L.tag} ${name}: camera ${Math.round(camOff)} units off the centre line`);
    if (PANNED.test(name) && !L.mobile && Math.abs(camOff) > 50) offCentre.push(`${L.tag} ${name}: panned ${Math.round(camOff)} units`);
    const hits = await evaluate(WORDS_OFF_SCREEN);
    if (hits.length) overlaps.push(`${L.tag} ${name}: ${hits.join(', ')}`);
  }
}
check('the phone sits where the camera puts it, on the centre line in every beat and moment except the nudged date picker close-up (up to 50 units)', offCentre.length === 0, offCentre);

// ---------- 1b. shared parts keep one box on both sides
// Every part that both screens have and the redesign does not move on purpose
// has the same rectangle, in px of the 390 x 844 screen, on the previous
// screen (the compare's left side, and the live screen turned old at the start
// of the run) and on the redesign (the right side at rest and at the end of
// the run): the drag across the compare changes only fills. The bottom
// container is the white bar on one side and the glass bar on the other.
const SHARED = [
  ['status bar', '.sbar', '.sbar'],
  ['back arrow', '.back', '.back'],
  ['title line', '.ttl', '.ttl'],
  ['date bar', '.picker', '.picker'],
  ['date bar left arrow', '.picker__chev', '.picker__chev'],
  ['date bar right arrow', '.picker__chev--r', '.picker__chev--r'],
  ['chart', '.chart', '.chart'],
  ['chart grid', '.chart__grid', '.chart__grid'],
  ['axis labels', '.chart__y', '.chart__y'],
  ['bottom container', '.white', '.glass'],
  ['Add expense button', '.cta', '.cta'],
  ['mic tile', '.mic', '.mic'],
  ['mic icon', '.mic svg', '.mic svg'],
];
const BOXES = `((sel, pick) => {
  const ui = document.querySelector(sel).querySelector('.ui__in');
  const o = ui.getBoundingClientRect();
  const k = o.width / 390;
  const shared = ${JSON.stringify(SHARED)};
  return Object.fromEntries(shared.map(([name, b, a]) => {
    const els = [...ui.querySelectorAll(pick === 'before' ? b : a)].filter((e) => !e.closest('canvas'));
    return [name, els.map((e) => { const r = e.getBoundingClientRect(); return [r.x - o.x, r.y - o.y, r.width, r.height].map((v) => Math.round((v / k) * 100) / 100); })];
  }));
})`;
const boxDiff = (ref, got) => {
  const out = [];
  for (const [name, list] of Object.entries(ref)) {
    const g = got[name] ?? [];
    if (g.length !== list.length || !list.length) { out.push(`${name}: ${list.length} vs ${g.length} parts`); continue; }
    list.forEach((r, i) => { if (r.some((v, j) => Math.abs(v - g[i][j]) > 0.5)) out.push(`${name}: ${JSON.stringify(r)} vs ${JSON.stringify(g[i])}`); });
  }
  return out;
};
const boxMiss = [];
let boxRef = null;
const OPENING_END = beats[0][0] + beats[0][1] - 20;
for (const L of layouts) {
  await viewport(L.w, L.h, L.dpr, L.mobile);
  // at rest: the compare as served (reduced motion keeps it still)
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await load('/');
  await sleep(1500);
  await toCover();
  await sleep(600);
  const ref = await evaluate(`(${BOXES})('${SCENE} .cmp-after .ui', 'after')`);
  boxRef ??= ref;
  const sides = { [`${L.tag} rest, before side`]: await evaluate(`(${BOXES})('${OLD_STILL}', 'before')`) };
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  // the start of the run: the live screen turned old, whole on the phone
  await frozenAt(`at=${OPENING_END}`);
  sides[`${L.tag} run start, live screen`] = await evaluate(`(${BOXES})('${LIVE}', 'before')`);
  sides[`${L.tag} run start, before side`] = await evaluate(`(${BOXES})('${OLD_STILL}', 'before')`);
  // in the middle of each turn and lean the two looks are under one transform:
  // the live screen and the static previous screen keep one box at any angle
  const MOVES = [['turning in', beats[1][0] + 400], ['pushing in', beats[2][0] + 450], ['lying back', beats[3][0] + 700], ['pushing in on the expenses', beats[4][0] + 400], ['down the expenses', beats[5][0] + 550], ['back out of the expenses', beats[6][0] + 500], ['standing up', beats[7][0] + 600], ['diving to the bar', beats[8][0] + 750], ['out of the bar', beats[9][0] + 500], ['facing front', beats[10][0] + 400]];
  // facing front, the live screen is still scrolling back up from the
  // categories: the parts that scroll (the chart and its axis) are left out there
  const SCROLLS = new Set(['chart', 'chart grid', 'axis labels']);
  for (const [what, at] of MOVES) {
    await frozenAt(`at=${at}`);
    const old = await evaluate(`(${BOXES})('${OLD_STILL}', 'before')`);
    if (what === 'facing front') for (const n of SCROLLS) delete old[n];
    for (const d of boxDiff(old, await evaluate(`(${BOXES})('${LIVE}', 'after')`))) boxMiss.push(`${L.tag} ${what} (${at} ms): ${d}`);
  }
  // the end of the run: the compare again
  await frozenAt(`at=${total - 1}`);
  sides[`${L.tag} run end, live screen`] = await evaluate(`(${BOXES})('${LIVE}', 'after')`);
  sides[`${L.tag} run end, before side`] = await evaluate(`(${BOXES})('${OLD_STILL}', 'before')`);
  for (const [where, got] of Object.entries(sides)) for (const d of boxDiff(ref, got)) boxMiss.push(`${where}: ${d}`);
}
check('shared parts (date bar, bottom container, button, mic tile, status bar, back arrow, title, chart, axis) keep one box on both sides within 0.5 px, at rest, run start, mid-turn, mid-lean and run end, both widths', boxMiss.length === 0, boxMiss.length ? boxMiss.slice(0, 8) : `${SHARED.length} parts`);
check('captions sit on the panel, never over the phone screen', overlaps.length === 0, overlaps);
check('the run is 38 s or shorter', total <= 38000, `${total} ms · ${beats.map((b) => b[1]).join(' + ')}`);

// ---------- 1c. the turned, leaning phone and the captions
// Every 200 ms of the run, at both widths: no visible caption ever meets the
// phone's drawn outline. While a change caption holds (halfway through its
// hold) it clears the outline by 12 units on a desktop, 6 on a phone.
const capMiss = [];
const holdGaps = {};
for (const L of layouts) {
  await viewport(L.w, L.h, 1, L.mobile);
  for (let at = beats[1][0]; at <= total; at += 200) {
    await load(`/?cover=insights&at=${at}`);
    await waitFor(`document.querySelector('${SCENE}')?.dataset.state === 'frozen'`, 10000);
    await sleep(100);
    const o = await evaluate(OUTLINE);
    for (const [k, v] of Object.entries(o.caps)) if (v.gap < 0) capMiss.push(`${L.tag} ${at}: ${k} meets the phone (${v.gap})`);
  }
  for (const [k, cap] of [['nameChange', 'lblNameC'], ['gradChange', 'lblGradC'], ['listChange', 'lblListC'], ['barChange', 'lblBarC']]) {
    await load(`/?cover=insights&at=${moments[k]}`);
    await waitFor(`document.querySelector('${SCENE}')?.dataset.state === 'frozen'`, 10000);
    await sleep(100);
    const g = (await evaluate(OUTLINE)).caps[cap];
    holdGaps[`${L.tag} ${cap}`] = g?.gap;
    if (!g || g.op < 1 || g.gap < (L.mobile ? 6 : 12)) capMiss.push(`${L.tag} ${k}: ${cap} ${g ? `clears the phone by ${g.gap}` : 'not on view'}`);
  }
}
check('no caption ever meets the turned or leaning phone (every 200 ms, both widths); held, each change caption clears it by 12 units (6 on a phone)', capMiss.length === 0, capMiss.length ? capMiss.slice(0, 8) : holdGaps);

// The moves are there and big enough to read, at both widths: about 2.2 times
// closer and turned -30 degrees on the header (-15 on a phone), about 4 times
// and swung round to +38 on the date picker, lying back 50 for the reorder, still lying back
// with the camera about 2.5 times closer on the bottom bar; the shadow plate always has the phone's pose; front-facing and upright
// at both ends of the run, with the camera at rest.
const poseMiss = [];
const poses = {};
for (const L of layouts) {
  await viewport(L.w, L.h, 1, L.mobile);
  const want = {
    [beats[0][0] + beats[0][1] - 20]: { name: 'run start', turn: [0, 0], lean: [0, 0], s: [1, 1] },
    [moments.nameChange]: { name: 'header', turn: L.mobile ? [-18, -12] : [-35, -25], lean: [10, 18], s: L.mobile ? [1.7, 2.1] : [2, 2.4] },
    [moments.pickerChange]: { name: "date picker", turn: L.mobile ? [16, 22] : [32, 42], lean: [16, 24], s: L.mobile ? [2.3, 2.7] : [3.9, 4.4] },
    [moments.reorderCats]: { name: 'reorder', turn: [0, 0], lean: [45, 55], s: L.mobile ? [1.2, 1.4] : [1.45, 1.65] },
    [moments.reorderRowsIn]: { name: 'expenses close-up', turn: L.mobile ? [6, 10] : [12, 16], lean: [54, 62], s: L.mobile ? [2.05, 2.25] : [3.3, 3.5] },
    [moments.gradChange]: { name: 'gradient, upright', turn: [0, 0], lean: [0, 0], s: L.mobile ? [0.8, 0.9] : [0.95, 1.05] },
    [moments.barChange]: { name: 'bottom bar', turn: [0, 0], lean: [45, 55], s: L.mobile ? [1.45, 1.8] : [2.3, 2.8] },
    [total - 1]: { name: 'run end', turn: [0, 0], lean: [0, 0], s: [1, 1] },
  };
  for (const [at, w] of Object.entries(want)) {
    await load(`/?cover=insights&at=${at}`);
    await waitFor(`document.querySelector('${SCENE}')?.dataset.state === 'frozen'`, 10000);
    await sleep(100);
    const p = await evaluate(POSE);
    const sc = (await evaluate(OUTLINE)).s;
    poses[`${L.tag} ${w.name}`] = { ...p, s: sc };
    const inR = (v, [a, b]) => v >= a - 0.05 && v <= b + 0.05;
    if (!inR(p.turn, w.turn) || !inR(p.lean, w.lean) || !inR(sc, w.s)) poseMiss.push(`${L.tag} ${w.name}: turn ${p.turn}, lean ${p.lean}, camera ${sc}`);
    if (p.turn !== p.shadeTurn || p.lean !== p.shadeLean) poseMiss.push(`${L.tag} ${w.name}: the shadow's pose differs`);
  }
}
check('the phone turns, leans and the camera comes in enough to read (header, date picker, reorder, bottom bar); front-facing, upright and at rest at both ends; the shadow keeps the phone\'s pose', poseMiss.length === 0, poseMiss.length ? poseMiss : poses);

// The body plates and the shadow plate show only while the scene plays; at
// rest the phone is the flat rest frame with its own box shadow. Facing front
// the shadow plate is that box shadow to the pixel, so nothing jumps as a run
// starts or ends.
await viewport(1440, 900, 1);
const BODY = `(() => {
  const s = document.querySelector('${SCENE}');
  const ph = s.querySelector('.phonebig .phone');
  const cs = getComputedStyle(ph);
  const p = ph.getBoundingClientRect(), sh = s.querySelector('.phoneshade').getBoundingClientRect();
  return { state: s.dataset.state, shadow: cs.boxShadow, plates: [...s.querySelectorAll('.phoneside, .phoneshade')].map((e) => getComputedStyle(e).visibility).filter((v, i, a) => a.indexOf(v) === i), so: Math.round(((sh.x - p.x) / (p.width / 256)) * 100) / 100, size: [Math.round((sh.width - p.width) * 100) / 100, Math.round((sh.height - p.height) * 100) / 100], radius: [cs.borderRadius, getComputedStyle(s.querySelector('.phoneshade')).borderRadius] };
})()`;
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
await load('/');
await sleep(1500);
await toCover();
await sleep(600);
const bodyRest = await evaluate(BODY);
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
await frozenAt(`at=${beats[0][0] + beats[0][1] - 20}`);
const bodyPlay = await evaluate(BODY);
const shadowRest = bodyRest.shadow.match(/([\d.]+)px ([\d.]+)px 0px/);
check('at rest: no body plates, the box shadow; playing: the plates and the shadow plate, no box shadow; facing front the plate is the box shadow (offset 8 units, same size)',
  bodyRest.state === 'rest' && bodyRest.plates.join() === 'hidden' && shadowRest && bodyPlay.plates.join() === 'visible' && bodyPlay.shadow === 'none' && Math.abs(bodyPlay.so - 8) < 0.05 && bodyPlay.size.every((v) => Math.abs(v) < 0.3),
  { bodyRest, bodyPlay });

// contact sheets
for (const [tag, files] of Object.entries(sheets)) {
  const html = `<body style="margin:0;background:#222;display:grid;grid-template-columns:repeat(${tag === 'd' ? 3 : 5},1fr);gap:8px;padding:8px;font:12px sans-serif;color:#ddd">${files
    .map((f) => `<figure style="margin:0"><img src="${f}" style="width:100%;display:block"><figcaption>${f}</figcaption></figure>`)
    .join('')}</body>`;
  writeFileSync(OUT + `sheet-${tag}.html`, html);
  await viewport(1600, 900, 1);
  await send('Page.navigate', { url: 'file://' + OUT + `sheet-${tag}.html` });
  await sleep(800);
  const m = await send('Page.getLayoutMetrics');
  const r = await send('Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: true,
    clip: { x: 0, y: 0, width: m.cssContentSize.width, height: m.cssContentSize.height, scale: 1 },
  });
  writeFileSync(OUT + `contact-sheet-${tag}.png`, Buffer.from(r.data, 'base64'));
}

// ---------- 2. the screens: same content, vector only, old copy matches, end matches rest
await viewport(1440, 900, 1);
const openingEnd = beats[0][0] + beats[0][1] - 20;
await frozenAt(`at=${openingEnd}`);
const turnedOld = await evaluate(`(${LOOKS})('${LIVE}')`);
const stillOld = await evaluate(`(${LOOKS})('${OLD_STILL}')`);
const oldDiff = turnedOld.map((v, i) => (round(v) === round(stillOld[i]) ? null : { i, live: v, still: stillOld[i] })).filter(Boolean);
check('the live screen turned old matches the static previous screen', turnedOld.length > 50 && turnedOld.length === stillOld.length && oldDiff.length === 0, oldDiff.length ? oldDiff.slice(0, 6) : `${turnedOld.length} parts`);

// the gear comes with the redesign: not on the old look at the end of the
// opening (live screen turned old) nor on the static before side of the compare
const GEAR = (sel) => `(() => { const g = document.querySelector('${sel} .gear'); if (!g) return null; let o = 1; for (let n = g; n && !n.classList.contains('ui'); n = n.parentElement) o *= +getComputedStyle(n).opacity; return Math.round(o * 1000) / 1000; })()`;
const gearOld = { liveAtOpeningEnd: await evaluate(GEAR(LIVE)), stillBefore: await evaluate(GEAR(OLD_STILL)) };
check('no gear on the old look (end of the opening, and the before side of the compare)', gearOld.liveAtOpeningEnd === 0 && gearOld.stillBefore === 0, gearOld);

// the rebrand's parts are not on the old look either: a flat background (the
// gradient's top colour is the old navy) and the old picker bar over a hidden glass picker
const REBRAND = (sel) => `(() => {
  const ui = document.querySelector('${sel}');
  const seen = (el) => { let o = 1; for (let n = el; n && !n.classList.contains('ui'); n = n.parentElement) o *= +getComputedStyle(n).opacity; return Math.round(o * 1000) / 1000; };
  return { top: getComputedStyle(ui.querySelector('.bg')).getPropertyValue('--top').trim(), glass: seen(ui.querySelector('.picker__glass')), oldBar: seen(ui.querySelector('.picker__old')) };
})()`;
const rebrandOld = { liveAtOpeningEnd: await evaluate(REBRAND(LIVE)), stillBefore: await evaluate(REBRAND(OLD_STILL)) };
const flat = (v) => /^(#2c2c84|rgb\(44, 44, 132\))$/i.test(v.top) && v.glass === 0 && v.oldBar === 1;
check('no gradient and no glass picker on the old look (end of the opening, and the before side of the compare)', flat(rebrandOld.liveAtOpeningEnd) && flat(rebrandOld.stillBefore), rebrandOld);

// caption holds, read from the scene's own tracks (one WAAPI animation per
// piece, keyframe offsets over the run): when each caption is fully on, and
// how long it then stays with the camera still and no other piece changing,
// before it starts to leave
const holds = await evaluate(`(() => {
  const root = document.querySelector('${SCENE}');
  const tracks = [root, ...root.querySelectorAll('[data-k]')].flatMap((el) =>
    el.getAnimations().map((a) => ({ k: el.dataset.k, total: a.effect.getTiming().duration, frames: a.effect.getKeyframes() })));
  const props = (f) => JSON.stringify(Object.fromEntries(Object.entries(f).filter(([p]) => !['offset', 'computedOffset', 'easing', 'composite'].includes(p))));
  const changes = (tr) => {
    const out = [];
    for (let i = 1; i < tr.frames.length; i++) {
      if (props(tr.frames[i]) !== props(tr.frames[i - 1])) out.push([tr.frames[i - 1].computedOffset * tr.total, tr.frames[i].computedOffset * tr.total]);
    }
    return out;
  };
  const caps = ['lblNameP', 'lblNameC', 'lblGradC', 'lblListP', 'lblListC', 'lblBarP', 'lblBarC'];
  const busy = tracks.filter((tr) => !caps.includes(tr.k)).flatMap((tr) => changes(tr).map(([a, b]) => ({ k: tr.k, a, b })));
  return caps.map((k) => {
    const tr = tracks.find((x) => x.k === k);
    const c = tr ? changes(tr) : [];
    if (c.length !== 2) return { k, error: c };
    const [[inA, inB], [outA, outB]] = c; // fade in, fade out
    // the last change of any other piece (camera included) still running once the caption is fully on
    const late = busy.filter((x) => x.b > inB && x.a < outA);
    const lastBusy = Math.max(inB, ...late.map((x) => x.b));
    return { k, from: Math.round(inA), to: Math.round(outB), shown: Math.round(outB - inA), full: Math.round(outA - inB), still: Math.round(outA - lastBusy) };
  });
})()`);
const changeHolds = holds.filter((h) => /C$/.test(h.k));
check(
  'every change caption stays 1.5 s at full strength, camera still and its change over, before it leaves',
  holds.length === 7 && holds.every((h) => !h.error) && changeHolds.every((h) => h.still >= 1498),
  holds.map((h) => (h.error ? `${h.k}: ${JSON.stringify(h.error)}` : `${h.k} ${h.from}-${h.to}: shown ${h.shown}, full ${h.full}, still ${h.still}`)),
);

await frozenAt(`at=${total - 1}`);
const endLook = await evaluate(`(${LOOKS})('${LIVE}')`);
const endSplit = await scene("getComputedStyle(s).getPropertyValue('--split').trim()");
await load('/');
await sleep(1500);
const restLook = await evaluate(`(${LOOKS})('${LIVE}')`);
const endDiff = endLook.map((v, i) => (round(v) === round(restLook[i]) ? null : { i, end: v, rest: restLook[i] })).filter(Boolean);
check('the run ends exactly on the served rest frame (the compare)', Math.abs(parseFloat(endSplit) - 0.5) < 0.001 && endDiff.length === 0, endDiff.length ? endDiff.slice(0, 6) : `split ${endSplit}`);

const content = await evaluate(`(() => {
  const read = (sel) => {
    const ui = document.querySelector(sel);
    const text = (q) => [...ui.querySelectorAll(q)].map((e) => e.textContent.replace(/\\s+/g, ' ').trim());
    return {
      month: text('.picker__txt'),
      total: text('.amt'),
      line: ui.querySelector('.chart__plot path').getAttribute('d'),
      count: (ui.querySelector('.link').textContent.match(/\\d+/g) || []),
      rows: text('.row'),
      cats: text('.cat__name'),
      rasters: ui.querySelectorAll('img, picture, image, video').length + [...ui.querySelectorAll('*')].filter((e) => /url\\(/.test(getComputedStyle(e).backgroundImage)).length,
    };
  };
  return { before: read('${OLD_STILL}'), after: read('${LIVE}') };
})()`);
const same = ['month', 'total', 'line', 'rows', 'cats'].every((k) => JSON.stringify(content.before[k]) === JSON.stringify(content.after[k]));
check('both sides show the same content: July 2025, the same total, line, 18 expenses and categories', same && content.before.month[0] === 'July 2025' && content.before.count.includes('18'), content.before);
check('nothing on the phone is a raster image (no img, picture, image, video or background url)', content.before.rasters === 0 && content.after.rasters === 0, { before: content.before.rasters, after: content.after.rasters });

// ---------- 3. the dust and the glass
const inkOf = `(() => { const c = document.querySelector('${SCENE} canvas[data-dust]'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 16) if (d[i] > 8) n++; return n; })()`;
const dustProbe = async (at) => {
  await frozenAt(`at=${at}`);
  await sleep(200);
  return evaluate(`(() => {
    const s = document.querySelector('${SCENE}');
    const live = s.querySelector('.cmp-after .ui');
    const white = +getComputedStyle(live.querySelector('.white')).opacity;
    const t = +getComputedStyle(live.querySelector('canvas[data-dust]')).getPropertyValue('--dust');
    return { white, t, ink: ${inkOf} };
  })()`);
};
const dBefore = await dustProbe(moments.dustStart - 400);
const dMid = await dustProbe(moments.dustMid);
const dLate = await dustProbe(moments.dustLate);
await shot('dust-late.png', await rectOf(PANEL));
const dAfter = await dustProbe(moments.lime);
check('the dust: nothing drawn before it starts (the bar is whole), drawn while it goes, gone after', dBefore.white === 1 && dBefore.ink === 0 && dMid.white === 0 && dMid.ink > 200 && dLate.ink > 0 && dLate.ink < dMid.ink && dAfter.ink === 0, { dBefore, dMid, dLate, dAfter });

// the picker's dust: the same, and the glass picker shows only once the dust has taken the old bar's place
const pickerProbe = async (at) => {
  await frozenAt(`at=${at}`);
  await sleep(200);
  return evaluate(`(() => {
    const s = document.querySelector('${SCENE}');
    const live = s.querySelector('.cmp-after .ui');
    const c = live.querySelector('canvas[data-pdust]');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let ink = 0; for (let i = 3; i < d.length; i += 16) if (d[i] > 8) ink++;
    return { oldBar: +getComputedStyle(live.querySelector('.picker__old')).opacity, glass: +getComputedStyle(live.querySelector('.picker__glass')).opacity, t: +getComputedStyle(c).getPropertyValue('--dust'), ink };
  })()`);
};
const pBefore = await pickerProbe(moments.pickerDustStart - 400);
const pMid = await pickerProbe(moments.pickerDustMid);
await shot('picker-dust-mid.png', await rectOf(PANEL));
const pLate = await pickerProbe(moments.pickerDustLate);
const pAfter = await pickerProbe(moments.reorderCats);
check('the picker dust: the old bar whole and no glass before, drawn while it goes, gone after with the glass picker in place', pBefore.oldBar === 1 && pBefore.glass === 0 && pBefore.ink === 0 && pMid.oldBar === 0 && pMid.glass === 1 && pMid.ink > 200 && pLate.ink > 0 && pLate.ink < pMid.ink && pAfter.ink === 0 && pAfter.glass === 1, { pBefore, pMid, pLate, pAfter });
const glass = await evaluate(`(() => {
  const s = document.querySelector('${SCENE}');
  const g = s.querySelector('.cmp-after .glass');
  const cs = getComputedStyle(g);
  const bad = [];
  for (let n = g.parentElement; n && n !== s.parentElement; n = n.parentElement) {
    const c = getComputedStyle(n);
    if (+c.opacity < 1 || c.filter !== 'none' || c.mask !== 'none' && c.mask !== '' && c.mask !== 'none 0% 0% / auto repeat border-box border-box add match-source') bad.push((n.className || n.tagName) + ' ' + [c.opacity, c.filter].join('/'));
  }
  return { backdrop: cs.backdropFilter || cs.webkitBackdropFilter, bad };
})()`);
check('the glass bar blurs what is under it, and no ancestor fades or filters (at the dust)', /blur\(12px\)/.test(glass.backdrop) && glass.bad.length === 0, glass);
// and the blur is drawn, with the phone turned on the bottom bar and at rest:
// the bar's pixels change when its backdrop filter is taken off (full-panel
// captures, the cover settled, as the visitor sees it)
const blurDrawn = async (q) => {
  if (q) await frozenAt(q);
  else {
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await load('/');
    await sleep(1500);
    await toCover();
    await sleep(900);
  }
  const box = await evaluate(`(() => { const p = document.querySelector('${PANEL}').getBoundingClientRect(); const g = document.querySelector('${SCENE} .cmp-after .glass').getBoundingClientRect(); return [g.x - p.x, g.y - p.y, g.width, g.height]; })()`);
  const grab = async () => (await send('Page.captureScreenshot', { format: 'png', clip: { ...(await rectOf(PANEL)), scale: 1 } })).data;
  const on = await grab();
  await evaluate(`document.querySelector('${SCENE} .cmp-after .glass').style.setProperty('backdrop-filter', 'none', 'important')`);
  await sleep(300);
  const off = await grab();
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  // compare only the bar's own box: decode both captures in the page
  const diff = await evaluate(`(async () => {
    const img = async (b64) => { const i = new Image(); i.src = 'data:image/png;base64,' + b64; await i.decode(); return i; };
    const [x, y, w, h] = ${JSON.stringify(box)}.map(Math.round);
    const px = (i) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.drawImage(i, -x, -y); return g.getImageData(0, 0, w, h).data; };
    const a = px(await img('${on}')), b = px(await img('${off}'));
    let n = 0;
    for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) n++;
    return Math.round((n / (w * h)) * 1000) / 1000;
  })()`);
  return diff;
};
const blur = { turnedBottom: await blurDrawn(`at=${moments.barChange}`), rest: await blurDrawn(null) };
check('the glass bar\'s blur is drawn with the phone turned on the bottom bar and at rest (a share of its pixels change without it)', blur.turnedBottom > 0.03 && blur.rest > 0.03, blur);

// ---------- 4. first paint, no JavaScript, reduced motion
await send('Page.addScriptToEvaluateOnNewDocument', {
  source: `
    window.__firstPaint = null;
    const look = () => {
      const root = document.querySelector('[data-scene=insights]');
      if (!root || !root.querySelector('.cmp-after .ui .cta')) return null;
      const live = root.querySelector('.cmp-after .ui');
      return {
        state: root.dataset.state,
        anims: root.getAnimations({ subtree: true }).length,
        cam: getComputedStyle(root.querySelector('[data-k=cam]')).transform,
        rest: [...root.querySelectorAll('[data-k=cmpUi], [data-k=cmpHint], [data-k=cmpLbl]')].map((e) => +getComputedStyle(e).opacity),
        off: [...root.querySelectorAll('.is-off')].map((e) => +getComputedStyle(e).opacity),
        split: getComputedStyle(root).getPropertyValue('--split').trim(),
        screens: root.querySelectorAll('.phone__screen .ui').length,
        replay: +getComputedStyle(root.querySelector('.replay')).opacity,
        white: +getComputedStyle(live.querySelector('.white')).opacity,
        btn: getComputedStyle(live.querySelector('.cta')).backgroundColor,
        exp: getComputedStyle(live.querySelector('.exp')).height,
      };
    };
    document.addEventListener('DOMContentLoaded', () => requestAnimationFrame(() => (window.__firstPaint = look())));
  `,
});
await load('/#insights');
await waitFor('window.__firstPaint !== null', 8000);
const first = await evaluate('window.__firstPaint');
await sleep(150);
await shot('first-paint-150ms.png');
const firstOk =
  first &&
  first.state === 'rest' &&
  first.anims === 0 &&
  (first.cam === 'none' || first.cam === 'matrix(1, 0, 0, 1, 0, 0)') &&
  first.rest.every((o) => o === 1) &&
  first.off.every((o) => o === 0) &&
  parseFloat(first.split) === 0.5 &&
  first.screens === 2 &&
  first.replay === 0 &&
  first.white === 0 &&
  first.btn === 'rgb(203, 241, 94)' &&
  first.exp === '260px';
check('first paint: the compare complete (both screens live, handle at the middle, redesign on the right), no Replay yet', firstOk, first);

await send('Emulation.setScriptExecutionDisabled', { value: true });
await load('/#insights');
await sleep(2500);
await shot('no-js.png', await rectOf(PANEL));
const noJs = await scene(
  "({ split: getComputedStyle(s).getPropertyValue('--split').trim(), handle: +getComputedStyle(s.querySelector('[data-k=cmpUi]')).opacity, screens: s.querySelectorAll('.phone__screen .ui').length, replay: +getComputedStyle(s.querySelector('.replay')).opacity })",
);
check('without JavaScript: the compare, no Replay', parseFloat(noJs.split) === 0.5 && noJs.handle === 1 && noJs.screens === 2 && noJs.replay === 0, noJs);
await send('Emulation.setScriptExecutionDisabled', { value: false });

await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
await load('/');
await sleep(1500);
await toCover();
await sleep(5000);
const reduced = await scene(
  "({ state: s.dataset.state, anims: s.getAnimations({ subtree: true }).length, split: getComputedStyle(s).getPropertyValue('--split').trim(), replay: getComputedStyle(s.querySelector('.replay')).display })",
);
await shot('reduced-motion.png', await rectOf(PANEL));
check('reduced motion: no animation, the compare only, no Replay', reduced.state === 'rest' && reduced.anims === 0 && parseFloat(reduced.split) === 0.5 && reduced.replay === 'none', reduced);
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });

// ---------- 5. play rules
await load('/');
await sleep(300);
await evaluate("document.documentElement.style.scrollBehavior = 'auto'; scrollTo(0, 0)");
await sleep(4000);
const below = await scene("({ state: s.dataset.state, anims: s.getAnimations({ subtree: true }).length })");
check('below the fold: waits at the rest frame', below.state === 'rest' && below.anims === 0, below);
await toCover();
await sleep(600);
const t1 = await scene('s.scene.time');
await sleep(1000);
const inView = await scene("({ state: s.dataset.state, time: s.scene.time })");
check('in view: plays', inView.state === 'play' && inView.time > t1 + 600, { t1, ...inView });
const ended = await waitFor(`document.querySelector('${SCENE}').dataset.state === 'done'`, total + 8000);
await sleep(1500);
const stopped = await scene(
  "({ state: s.dataset.state, runs: s.scene.runs, anims: s.getAnimations({ subtree: true }).length, split: getComputedStyle(s).getPropertyValue('--split').trim(), replay: +getComputedStyle(s.querySelector('.replay')).opacity, tab: s.querySelector('.replay').tabIndex })",
);
await shot('done.png', await rectOf(PANEL));
check('plays once, then stops on the compare with Replay on view', ended && stopped.state === 'done' && stopped.runs === 1 && stopped.anims === 0 && parseFloat(stopped.split) === 0.5 && stopped.replay === 1 && stopped.tab === 0, stopped);
await evaluate('scrollTo(0, 0)');
await sleep(500);
await toCover();
await sleep(1500);
const stays = await scene("({ state: s.dataset.state, anims: s.getAnimations({ subtree: true }).length })");
check('back in view after the run: stays stopped', stays.state === 'done' && stays.anims === 0, stays);

// Replay, by mouse: plays again, no navigation
const centre = async (sel) => {
  const r = await rectOf(sel);
  const y0 = await evaluate('scrollY');
  return [r.x + r.width / 2, r.y - y0 + r.height / 2];
};
await click(await centre(`${SCENE} .replay`));
await sleep(700);
const replaying = await scene("({ state: s.dataset.state, path: location.pathname, time: s.scene.time })");
await sleep(1500);
const replaying2 = await scene("({ path: location.pathname, time: s.scene.time })");
check('Replay plays the scene again and does not open the case study', replaying.state === 'play' && replaying.path === '/' && replaying2.path === '/' && replaying2.time > replaying.time, { replaying, replaying2 });
const ended2 = await waitFor(`document.querySelector('${SCENE}').dataset.state === 'done'`, total + 8000);
const runs2 = await scene('s.scene.runs');
check('the replay ends on the compare too', ended2 && runs2 === 2, { ended2, runs2 });
const kb = await evaluate(`(() => { const b = document.querySelector('${SCENE} .replay'); b.focus(); return document.activeElement === b; })()`);
await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
await sleep(500);
const kbState = await scene("({ state: s.dataset.state, path: location.pathname, focus: document.activeElement === s.querySelector('.replay') })");
check('Replay works from the keyboard, keeps focus and does not navigate', kb && kbState.state === 'play' && kbState.path === '/' && kbState.focus, { kb, ...kbState });

// ---------- 6. the compare drag, at both widths (reduced motion, so nothing plays under it)
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
const dragSets = {};
for (const L of layouts) {
  await viewport(L.w, L.h, L.mobile ? 3 : 1, L.mobile);
  await load('/');
  await sleep(1500);
  await toCover();
  await sleep(1200);
  const measure = () =>
    evaluate(`(() => {
      const box = document.querySelector('${SCENE}');
      const u = box.getBoundingClientRect().width / parseFloat(getComputedStyle(box).getPropertyValue(innerWidth < 600 ? '--mcw' : '--cw'));
      const R = (sel) => box.querySelector(sel).getBoundingClientRect();
      const sc = R('.phone__screen'), d = R('.compare__divider'), h = R('.compare__handle');
      const n = (v) => Math.round((v / u) * 10) / 10;
      return { split: +(+getComputedStyle(box).getPropertyValue('--split')).toFixed(3), barHeight: n(d.height),
        handleClearOfScreen: n(Math.max(sc.left - h.right, h.left - sc.right)), handleOverScreen: n(Math.max(0, Math.min(h.right, sc.right) - Math.max(h.left, sc.left))),
        handleCentreFromScreenCentre: n((h.left + h.right) / 2 - (sc.left + sc.right) / 2), path: location.pathname };
    })()`);
  const geo = await evaluate(`(() => { const s = document.querySelector('${SCENE} .phone__screen').getBoundingClientRect(); return [s.left, s.right]; })()`);
  const set = {};
  for (const [name, x] of [['far left', Math.max(4, geo[0] - 150)], ['far right', Math.min(L.w - 4, geo[1] + 150)], ['middle', (geo[0] + geo[1]) / 2]]) {
    const h = await evaluate(`(() => { const r = document.querySelector('${SCENE} .compare__handle').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: h[0], y: h[1] });
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: h[0], y: h[1], button: 'left', clickCount: 1 });
    for (let i = 1; i <= 10; i++) {
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: h[0] + ((x - h[0]) * i) / 10, y: h[1], buttons: 1 });
      await sleep(25);
    }
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y: h[1], button: 'left', clickCount: 1 });
    await sleep(600);
    set[name] = await measure();
    await shot(`drag-${L.tag}-${name.replace(' ', '-')}.png`, await rectOf(PANEL));
  }
  dragSets[L.tag] = set;
  const endsClear = (v) => v.barHeight === 0 && v.handleOverScreen === 0 && v.handleClearOfScreen > 0;
  const ok = endsClear(set['far left']) && endsClear(set['far right']) && set.middle.barHeight > 0 && Math.abs(set.middle.handleCentreFromScreenCentre) < 2 && Object.values(set).every((v) => v.path === '/');
  check(`${L.tag}: the compare drags (ends: no bar, handle clear of the screen; middle: centred; never navigates)`, ok, set);
}
writeFileSync(OUT + 'drag.json', JSON.stringify(dragSets, null, 1));
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });

// ---------- 7. console
// Astro logs a notice about reduced motion and view transitions; that one is not ours
const own = errors.filter((e) => !/favicon|prefer-reduced-motion setting enabled/.test(e));
check('no console errors or warnings', own.length === 0, own);

writeFileSync(OUT + 'results.json', JSON.stringify(results, null, 1));
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed${failed.length ? ' · FAILED: ' + failed.map((f) => f.name).join('; ') : ''}`);
ws.close();
chrome.kill();
process.exit(failed.length ? 1 : 0);
