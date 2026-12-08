// Checks the animated LyRise cover (components/panels/LyriseScene.astro,
// LyriseUi.astro, scripts/lyrise-scene.ts, data/lyrise-cover.ts) in a
// throwaway headless Chrome:
//  - every beat and the moments inside them, frozen (/?cover=lyrise&beat=n or
//    &at=ms), at 1440 x 900 and at phone width, with contact sheets: the
//    laptop stays on the panel's centre line, no caption, label or note is
//    over the screen or off the panel;
//  - the run length, and that it ends exactly on the served rest frame;
//  - the live screen turned old matches the static alpha, and nothing from the
//    redesign is on the alpha (fields, avatars, match, buttons, panel, mark,
//    request bubble, message box, new header);
//  - the paragraphs run to 2, 3 and 3 lines and no travelling phrase breaks over a
//    line; every phrase has a measured start; both sides carry the same
//    request, candidates, years, places and use cases;
//  - nothing on the screen is a raster image;
//  - every change caption stays 1.5 s at full strength with nothing moving;
//  - candidates B and C (and A, as a baseline), every 50 ms at both widths: no
//    card part on paragraph text that has not moved, no travelling word on
//    another row's paragraph;
//  - captions in #594a22, centred on the laptop within 2 px, with air to the
//    panel's top and to the lid on a desktop, never meeting the labels, the
//    note, the pill or Replay;
//  - the 54% note is hidden while the scene plays and back at the end; at rest
//    it sits on the after half of the screen (clear of the bar, the screen's
//    edges, the handle, the pill, the labels and Replay), leaves on a drag in
//    either direction with the "Drag to compare" pill and comes back with it;
//  - the lid starts folded below the fold (as before), opens in view, and the
//    scene starts only after it; plays once, stops on the compare, Replay on view;
//  - a first run: from first paint until the run starts none of the compare
//    (labels, bar, handle, pill, note, Replay) is visible; all of it is at the end;
//  - reduced motion: no scene, no Replay, the lid simply open on the full compare;
//  - dragging: at both ends the bar is gone and the handle clear of the
//    screen; a drag never navigates; Replay by mouse and keyboard;
//  - no console errors or warnings.
// GPU live playback is not proven here (headless): check it in a shown browser.
// Usage: node scripts/check-lyrise-cover.mjs   (dev server on :4321)  ->  .check/lyrise-cover/
// Exits 1 if a check fails.
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';

const OUT = new URL('../.check/lyrise-cover/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const PORT = 9348;
const chrome = spawn(
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  [
    '--headless=new',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${new URL('../.check/chrome-lyrise-cover/', import.meta.url).pathname}`,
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
const mouse = async (type, [x, y]) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
const click = async (p) => {
  await mouse('mouseMoved', p);
  await mouse('mousePressed', p);
  await mouse('mouseReleased', p);
};
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ' · ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) : ''}`);
};
const SCENE = '[data-scene=lyrise]';
const PANEL = '[data-cover=lyrise] .cover__panel';
const SCREEN = `${SCENE} .laptop__screen`;
const scene = (expr) => evaluate(`(() => { const s = document.querySelector('${SCENE}'); return ${expr}; })()`);
const toCover = () =>
  evaluate(
    `(() => { document.documentElement.style.scrollBehavior = 'auto'; scrollTo(0, 0); document.getElementById('lyrise').scrollIntoView({ block: 'start' }); return scrollY; })()`,
  );
let fresh = 0;
const BASE = 'http://localhost:4321';
const load = async (path) => {
  await send('Page.navigate', { url: 'about:blank' });
  await sleep(100);
  const sep = path.includes('?') ? '&' : '?';
  await send('Page.navigate', { url: `${BASE}${path}${sep}fresh=${++fresh}` });
};

await send('Page.enable');
await send('Runtime.enable');
await send('Log.enable');
await send('Network.enable');
await send('Network.setCacheDisabled', { cacheDisabled: true });

// Computed styles of every element of a screen, in document order. Travelling
// fields (.f) are compared on opacity only: their starting transform is
// measured, the static copy's is the served CSS, and both are invisible.
const LOOKS = `(sel) => {
  const ui = document.querySelector(sel);
  const props = ['opacity', 'transform', 'max-width', 'max-height', 'height', 'width', 'background-color', 'color', 'clip-path', 'border-bottom-color', 'box-shadow'];
  return [...ui.querySelectorAll('*')].filter((e) => !e.closest('svg') || e.tagName === 'svg').map((e) => {
    const cs = getComputedStyle(e);
    if (e.closest('.f')) return 'f|' + cs.opacity;
    return props.map((p) => cs.getPropertyValue(p)).join('|');
  });
}`;
const OLD_STILL = `${SCENE} .ui--before`;
const LIVE = `${SCENE} .cmp-after .ui`;
const round = (s) =>
  s.replaceAll('matrix(1, 0, 0, 1, 0, 0)', 'none').replace(/-?\d+\.\d+/g, (n) => String(Math.round(parseFloat(n) * 10) / 10));

// ---------- 0. warm the dev server
await viewport(1440, 900, 1);
await send('Page.navigate', { url: BASE + '/' });
await sleep(3000);

// ---------- 1. beats and moments, frozen, at both widths
const layouts = [
  { tag: 'd', w: 1440, h: 900, dpr: 2, mobile: false },
  { tag: 'm', w: 390, h: 844, dpr: 3, mobile: true },
];
// visible words on the panel: inside the panel, never over the screen
const WORDS = `(() => {
  const root = document.querySelector('${SCENE}');
  const vis = (el) => { let o = 1; for (let n = el; n && n !== root.parentElement; n = n.parentElement) o *= +getComputedStyle(n).opacity; return o > 0.05 && getComputedStyle(el).display !== 'none'; };
  const screen = root.querySelector('.laptop__screen').getBoundingClientRect();
  const body = root.querySelector('.laptop').getBoundingClientRect();
  const panel = root.closest('.cover__panel').getBoundingClientRect();
  const hits = [];
  for (const w of [...root.querySelectorAll('.slabel, .lbl, .note, .replay')].filter(vis)) {
    const onScreen = w.classList.contains('note');
    const a = w.getBoundingClientRect();
    const name = w.textContent.replace(/\\s+/g, ' ').trim().slice(0, 30);
    if (a.left < panel.left - 1 || a.right > panel.right + 1 || a.top < panel.top - 1 || a.bottom > panel.bottom + 1) hits.push(name + ' leaves the panel');
    // captions keep clear of the whole laptop; labels of its screen (the note
    // is meant to be on the screen: placed by its own check below)
    if (onScreen) continue;
    const s = w.classList.contains('slabel') ? body : screen;
    const x = Math.min(a.right, s.right) - Math.max(a.left, s.left);
    const y = Math.min(a.bottom, s.bottom) - Math.max(a.top, s.top);
    if (x > 1 && y > 1) hits.push(name + (s === body ? ' over the laptop' : ' over the screen'));
  }
  return hits;
})()`;
const CENTRED = `(() => { const p = document.querySelector('${PANEL}').getBoundingClientRect(); const s = document.querySelector('${SCREEN}').getBoundingClientRect(); return Math.round(((s.left + s.right) / 2 - (p.left + p.right) / 2) * 10) / 10; })()`;
const frozenAt = async (query) => {
  await load(`/?cover=lyrise&${query}`);
  await sleep(300);
  const ok = await waitFor(`document.querySelector('${SCENE}')?.dataset.state === 'frozen'`, 12000);
  await toCover();
  await waitFor(`document.querySelector('[data-cover=lyrise]').classList.contains('is-in')`, 3000);
  await sleep(900);
  return ok;
};
const sheets = {};
let beats = [];
let moments = {};
let total = 0;
const overlaps = [];
const offCentre = [];
const notePlace = {};
const noteDrag = [];
for (const L of layouts) {
  await viewport(L.w, L.h, L.dpr, L.mobile);
  sheets[L.tag] = [];
  await frozenAt('beat=0');
  beats = await scene('s.scene.beats');
  moments = await scene('s.moments');
  total = await scene('s.scene.total');
  const stops = [
    ...beats.map((b, i) => [`beat-${i + 1}`, `beat=${i + 1}`]),
    ...Object.entries(moments).map(([k, at]) => [k, `at=${Math.round(at)}`]),
  ];
  for (const [name, q] of stops) {
    const ok = await frozenAt(q);
    if (!ok) check(`${L.tag} ${name} froze`, false);
    const file = `${L.tag}-${name}.png`;
    await shot(file, await rectOf(PANEL));
    sheets[L.tag].push(file);
    const off = await evaluate(CENTRED);
    if (Math.abs(off) > 1.5) offCentre.push(`${L.tag} ${name}: ${off}px`);
    const hits = await evaluate(WORDS);
    if (hits.length) overlaps.push(`${L.tag} ${name}: ${hits.join(', ')}`);
  }
  // the end as a finished run shows it: Replay on, next to the labels, the note and the hint
  await frozenAt(`at=${Math.round(total) - 1}`);
  await evaluate(`document.querySelector('${SCENE}').dataset.state = 'done'`);
  await sleep(500);
  const clash = await evaluate(`(() => {
    const root = document.querySelector('${SCENE}');
    const els = [...root.querySelectorAll('.lbl, .note, .replay, .compare__hint, .compare__handle')].filter((e) => +getComputedStyle(e).opacity > 0.05);
    const out = [];
    for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) {
      const a = els[i].getBoundingClientRect(), b = els[j].getBoundingClientRect();
      if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1)
        out.push(els[i].className.split(' ')[0] + ' / ' + els[j].className.split(' ')[0]);
    }
    return out;
  })()`);
  await shot(`${L.tag}-done.png`, await rectOf(PANEL));
  if (clash.length) overlaps.push(`${L.tag} done: ${clash.join(', ')} overlap`);
  notePlace[L.tag] = await evaluate(`(() => {
    const root = document.querySelector('${SCENE}');
    const n = root.querySelector('.note').getBoundingClientRect();
    const s = root.querySelector('.laptop__screen').getBoundingClientRect();
    const h = root.querySelector('.compare__handle').getBoundingClientRect();
    const bar = h.left + h.width / 2;
    return { op: +getComputedStyle(root.querySelector('.note')).opacity, fromBar: Math.round(n.left - bar), inTop: Math.round(n.top - s.top), inRight: Math.round(s.right - n.right), inBottom: Math.round(s.bottom - n.bottom) };
  })()`);
  // a short drag each way, from the end frame: the note leaves with the pill
  for (const dir of [-1, 1]) {
    await frozenAt(`at=${Math.round(total) - 1}`);
    // as a finished run leaves it: the tracks cancelled, the CSS rest frame on show
    await evaluate(`(() => { const s = document.querySelector('${SCENE}'); s.getAnimations({ subtree: true }).forEach((a) => a.cancel()); s.dataset.state = 'done'; })()`);
    await sleep(500);
    const h = await rectOf(`${SCENE} .compare__handle`);
    const sy = await evaluate('scrollY');
    const from = [h.x + h.width / 2, h.y + h.height / 2 - sy];
    await mouse('mousePressed', from);
    for (let i = 1; i <= 6; i++) await mouse('mouseMoved', [from[0] + dir * 10 * i, from[1]]);
    await mouse('mouseReleased', [from[0] + dir * 60, from[1]]);
    await sleep(500);
    noteDrag.push({
      at: `${L.tag} ${dir < 0 ? 'left' : 'right'}`,
      note: await evaluate(`+getComputedStyle(document.querySelector('${SCENE} .note')).opacity`),
      pill: await evaluate(`+getComputedStyle(document.querySelector('${SCENE} .compare__hint')).opacity`),
    });
  }
}
const placeOk = Object.values(notePlace).every((p) => p.op > 0.99 && p.fromBar >= 6 && p.inTop >= 4 && p.inRight >= 4 && p.inBottom >= 3);
check('the 54% note sits on the after half at rest, at least 6 px from the bar and inside the screen', placeOk, notePlace);
check('a drag either way takes the note away with the "Drag to compare" pill', noteDrag.length === 4 && noteDrag.every((d) => d.note < 0.01 && d.pill < 0.01), noteDrag);
check('the laptop stays on the centre line of the panel in every beat and moment', offCentre.length === 0, offCentre);
check('captions sit beside the laptop, labels off the screen, all on the panel, and the labels, note, pill, handle and Replay clear of each other at the end', overlaps.length === 0, overlaps);
check('the run is 22.5 s or shorter', total <= 22500, `${total} ms · ${beats.map((b) => b[1]).join(' + ')}`);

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

// ---------- 1b. the builds, sampled every 50 ms, and the captions, at both widths
// One frozen page per width, its tracks seeked (time-based ones only: the
// laptop's scroll float is a view-timeline animation).
const SEEK = (t) => `(() => { const s = document.querySelector('${SCENE}'); for (const a of s.getAnimations({ subtree: true }).filter((a) => a.timeline === document.timeline && !(a instanceof CSSAnimation) && !(a instanceof CSSTransition))) a.currentTime = s.lyriseSpec.leadMs + ${t}; return 1; })()`;
// a card part (field, avatar, icon, chip, summary, match, buttons) on the text
// of a paragraph still on view, or a travelling word on another row's paragraph
const BUILD_HITS = `(() => {
  const s = document.querySelector('${SCENE}');
  const ui = s.querySelector('.cmp-after .ui');
  const screen = s.querySelector('.laptop__screen').getBoundingClientRect();
  const op = (el) => { let o = 1; for (let n = el; n && n !== s; n = n.parentElement) o *= +getComputedStyle(n).opacity; return o; };
  const cut = (a, c) => ({ l: Math.max(a.left ?? a.l, c.left ?? c.l), t: Math.max(a.top ?? a.t, c.top ?? c.t), r: Math.min(a.right ?? a.r, c.right ?? c.r), b: Math.min(a.bottom ?? a.b, c.bottom ?? c.b) });
  const ok = (x) => x.r - x.l > 0.5 && x.b - x.t > 0.5;
  const textRects = (el) => { const rg = document.createRange(); rg.selectNodeContents(el); return [...rg.getClientRects()]; };
  const paraText = {};
  for (const K of ['a', 'b', 'c']) {
    const p = ui.querySelector('.row--' + K + ' .para');
    const box = cut(p.getBoundingClientRect(), screen);
    paraText[K] = [];
    if (op(p) < 0.05 || !ok(box)) continue;
    const walk = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
    for (let n; (n = walk.nextNode()); ) {
      if (!n.textContent.trim() || /, 0\\)$/.test(getComputedStyle(n.parentElement).color)) continue; // a lifted phrase is transparent
      for (const r of textRects(n)) { const x = cut(r, box); if (ok(x)) paraText[K].push(x); }
    }
  }
  const hits = [];
  for (const K of ['a', 'b', 'c']) {
    for (const el of ui.querySelectorAll('.row--' + K + ' :is(.f, .ava, .ico, .chip, .more4, .sum, .mt, .bar, .sl, .vp, .bk)')) {
      if (op(el) < 0.05 || /inset\\(0px (0px 0px )?100%/.test(getComputedStyle(el).clipPath)) continue;
      const tf = getComputedStyle(el).transform;
      const flying = el.classList.contains('f') && tf !== 'none' && tf !== 'matrix(1, 0, 0, 1, 0, 0)';
      const rects = el.matches('.f, .sum') ? textRects(el) : [el.getBoundingClientRect()];
      for (const P of ['a', 'b', 'c']) {
        if (flying && P === K) continue; // a word leaving its own paragraph
        if (rects.some((r) => paraText[P].some((q) => { const x = cut(r, q); return x.r - x.l > 1 && x.b - x.t > 1; })))
          hits.push((flying ? 'word ' : 'part ') + el.dataset.k + ' on paragraph ' + P.toUpperCase());
      }
    }
  }
  return hits;
})()`;
const CAPS = `(() => {
  const s = document.querySelector('${SCENE}');
  const op = (el) => { let o = 1; for (let n = el; n && n !== s.parentElement; n = n.parentElement) o *= +getComputedStyle(n).opacity; return o; };
  const lap = s.querySelector('.laptop').getBoundingClientRect();
  const lid = s.querySelector('.laptop__lid').getBoundingClientRect();
  const panel = s.closest('.cover__panel').getBoundingClientRect();
  const hit = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
  const caps = [...s.querySelectorAll('.slabel')].filter((e) => op(e) > 0.05);
  const furniture = [...s.querySelectorAll('.lbl, .note, .compare__hint, .replay')].filter((e) => op(e) > 0.05);
  const ink = document.createElement('canvas').getContext('2d');
  return caps.map((e) => {
    const cs = getComputedStyle(e);
    const r = e.getBoundingClientRect();
    ink.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
    const m = ink.measureText(e.textContent.trim());
    const base = r.top + (parseFloat(cs.lineHeight) - (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent)) / 2 + m.fontBoundingBoxAscent;
    return {
      k: e.dataset.k,
      color: cs.color,
      off: +((r.left + r.right) / 2 - (lap.left + lap.right) / 2).toFixed(1),
      above: Math.round(base - m.actualBoundingBoxAscent - panel.top),
      toLid: Math.round(lid.top - base - m.actualBoundingBoxDescent),
      clash: furniture.filter((f) => hit(f.getBoundingClientRect(), r)).map((f) => f.className.split(' ')[0]),
    };
  });
})()`;
const builds = {};
const capsSeen = { d: [], m: [] };
for (const L of layouts) {
  await viewport(L.w, L.h, 1, L.mobile);
  await frozenAt('beat=0');
  await waitFor(`Boolean(document.querySelector('${SCENE}').windows)`, 4000);
  const win = await scene('s.windows');
  for (const K of ['A', 'B', 'C']) {
    const bad = [];
    let n = 0;
    for (let t = win[K][0] - 100; t <= win[K][1] + 100; t += 50, n++) {
      await evaluate(SEEK(t));
      const hits = await evaluate(BUILD_HITS);
      if (hits.length) bad.push(`+${Math.round(t - win[K][0])} ms: ${hits.slice(0, 3).join(', ')}`);
    }
    builds[`${L.tag} ${K}`] = { samples: n, bad };
  }
  // every caption, and the furniture, through the whole run every 100 ms
  for (let t = 0; t <= total; t += 100) {
    await evaluate(SEEK(t));
    for (const c of await evaluate(CAPS)) capsSeen[L.tag].push({ t, ...c });
  }
}
const buildLine = (K) => Object.entries(builds).filter(([k]) => k.endsWith(K)).map(([k, v]) => `${k}: ${v.samples} samples, ${v.bad.length} bad`).join(' · ');
check(
  'B and C, every 50 ms at both widths: no card part on paragraph text that has not moved, no travelling word on another row\'s paragraph',
  ['d B', 'd C', 'm B', 'm C'].every((k) => builds[k].samples > 40 && builds[k].bad.length === 0),
  buildLine('B') + ' · ' + buildLine('C') + ' · ' + JSON.stringify(Object.fromEntries(Object.entries(builds).filter(([, v]) => v.bad.length).map(([k, v]) => [k, v.bad.slice(0, 3)]))),
);
check('A, the same probe (baseline)', ['d A', 'm A'].every((k) => builds[k].bad.length === 0), buildLine('A'));
const capKeys = (tag) => [...new Set(capsSeen[tag].map((c) => c.k))].sort().join();
const allCaps = [...capsSeen.d, ...capsSeen.m];
check(
  'every caption shows in the beige tint #594a22 (never the black ink), at both widths',
  capKeys('d') === 'lblCardC,lblCardP,lblPickC,lblPickP' && capKeys('m') === capKeys('d') && allCaps.every((c) => c.color === 'rgb(89, 74, 34)'),
  [...new Set(allCaps.map((c) => c.color))],
);
const worstOff = Math.max(...allCaps.map((c) => Math.abs(c.off)));
check('every caption is centred on the laptop within 2 px (over it on a desktop, under it on a phone)', worstOff <= 2, `worst ${worstOff} px`);
const dAir = capsSeen.d.map((c) => Math.min(c.above, c.toLid));
check('on a desktop each caption has air above and below: 16 px or more to the panel\'s top edge and to the lid', Math.min(...dAir) >= 16, `ink to the panel's top ${Math.min(...capsSeen.d.map((c) => c.above))} px or more, to the lid ${Math.min(...capsSeen.d.map((c) => c.toLid))} px or more`);
const capClash = allCaps.filter((c) => c.clash.length);
check('no caption ever meets the Before and After labels, the 54% note, "Drag to compare" or Replay', capClash.length === 0, capClash.slice(0, 4));

// ---------- 2. the screens
await viewport(1440, 900, 2);
const openingEnd = beats[0][0] + beats[0][1] - 20;
await frozenAt(`at=${openingEnd}`);
await shot('alpha-turned-old.png', await rectOf(SCREEN));
const turnedOld = await evaluate(`(${LOOKS})('${LIVE}')`);
const stillOld = await evaluate(`(${LOOKS})('${OLD_STILL}')`);
const oldDiff = turnedOld.map((v, i) => (round(v) === round(stillOld[i]) ? null : { i, live: v, still: stillOld[i] })).filter(Boolean);
check(
  'the live screen turned old matches the static alpha',
  turnedOld.length > 100 && turnedOld.length === stillOld.length && oldDiff.length === 0,
  oldDiff.length ? oldDiff.slice(0, 6) : `${turnedOld.length} parts`,
);

// nothing from the redesign on the alpha: invisible, clipped away or off the screen
const REDESIGN_ON_OLD = (sel) => `(() => {
  const ui = document.querySelector('${sel}');
  const screen = ui.getBoundingClientRect();
  const opacity = (el) => { let o = 1; for (let n = el; n && n !== ui; n = n.parentElement) o *= +getComputedStyle(n).opacity; return o; };
  const out = [];
  for (const q of ['.f', '.ava', '.ico', '.bar', '.chip', '.more4', '.sl', '.vp', '.bk', '.gen', '.amark', '.pnl', '.row__div']) {
    for (const el of ui.querySelectorAll(q)) if (opacity(el) > 0.01) out.push(q + ' ' + opacity(el).toFixed(3));
  }
  for (const q of ['.mt', '.sum', '.intro__new', '.hdr__new']) {
    for (const el of ui.querySelectorAll(q)) if (!/100%/.test(getComputedStyle(el).clipPath)) out.push(q + ' not clipped: ' + getComputedStyle(el).clipPath);
  }
  for (const q of ['.req', '.dock']) {
    const r = ui.querySelector(q).getBoundingClientRect();
    const hdr = ui.querySelector('.hdr').getBoundingClientRect();
    if (r.bottom > hdr.bottom + 0.5 && r.top < screen.bottom - 0.5) out.push(q + ' on the screen');
  }
  if (ui.querySelector('.me__n').getBoundingClientRect().width > 0.5) out.push('avatar N');
  return out;
})()`;
const redesignOnOld = { live: await evaluate(REDESIGN_ON_OLD(LIVE)), still: await evaluate(REDESIGN_ON_OLD(OLD_STILL)) };
check('nothing from the redesign is on the alpha (live screen turned old, and the static left side)', redesignOnOld.live.length === 0 && redesignOnOld.still.length === 0, redesignOnOld);

const paras = await evaluate(`(() => {
  const ui = document.querySelector('${OLD_STILL}');
  return [...ui.querySelectorAll('.para')].map((p) => ({
    lines: Math.round(p.scrollHeight / 29),
    broken: [...p.querySelectorAll('.ph')].filter((s) => s.getClientRects().length !== 1).map((s) => s.textContent),
  }));
})()`);
check('the alpha paragraphs run to 2, 3 and 3 lines (the rows are placed for that) and no travelling phrase breaks over a line', paras.length === 3 && paras.map((p) => p.lines).join() === '2,3,3' && paras.every((p) => p.broken.length === 0), paras);
const starts = await scene(`Object.keys(s.lyriseSpec.initial).length && s.lyriseSpec.beats[0].events.filter((e) => /^(name|role|years|place|ucl|uc)[ABC]$/.test(e.el) && e.dur === 0).map((e) => e.el + ' ' + e.to.transform)`);
check('every travelling phrase has a measured start (18)', starts?.length === 18 && starts.every((x) => /translate\(-?\d/.test(x)), starts?.slice(0, 4));

const content = await evaluate(`(() => {
  const read = (sel) => {
    const ui = document.querySelector(sel);
    const t = (q) => [...ui.querySelectorAll(q)].map((e) => e.textContent.replace(/\\s+/g, ' ').trim());
    return {
      request: t('.req'),
      phrases: t('.ph').map((x) => x.toLowerCase()),
      fields: t('.f').map((x) => x.replace(/^(.)\\1/, '$1').toLowerCase()),
      rasters: ui.querySelectorAll('img, picture, image, video, canvas').length + [...ui.querySelectorAll('*')].filter((e) => /url\\(/.test(getComputedStyle(e).backgroundImage)).length,
    };
  };
  return { before: read('${OLD_STILL}'), after: read('${LIVE}') };
})()`);
// the use case field holds both first letters (one folded); compare without it
const norm = (a) => a.map((x) => x.replace(/^pp/, 'p').replace(/^ii/, 'i'));
check(
  'both sides carry the same request, names, roles, years, places and use cases',
  JSON.stringify(content.before.request) === JSON.stringify(content.after.request) &&
    JSON.stringify(norm(content.before.phrases)) === JSON.stringify(norm(content.after.fields)) &&
    content.before.phrases.length === 18,
  { before: content.before.phrases.slice(0, 6), after: content.after.fields.slice(0, 6) },
);
check('nothing on the screen is a raster image', content.before.rasters === 0 && content.after.rasters === 0, { before: content.before.rasters, after: content.after.rasters });

// caption holds, from the scene's own tracks
const holds = await evaluate(`(() => {
  const root = document.querySelector('${SCENE}');
  const tracks = [root, ...root.querySelectorAll('[data-k]')].flatMap((el) =>
    el.getAnimations().map((a) => ({ k: el.dataset.k, total: a.effect.getTiming().duration, frames: a.effect.getKeyframes() })));
  const props = (f) => JSON.stringify(Object.fromEntries(Object.entries(f).filter(([p]) => !['offset', 'computedOffset', 'easing', 'composite'].includes(p))));
  const changes = (tr) => {
    const out = [];
    for (let i = 1; i < tr.frames.length; i++)
      if (props(tr.frames[i]) !== props(tr.frames[i - 1])) out.push([tr.frames[i - 1].computedOffset * tr.total, tr.frames[i].computedOffset * tr.total]);
    return out;
  };
  const caps = ['lblCardP', 'lblCardC', 'lblPickP', 'lblPickC'];
  const busy = tracks.filter((tr) => !caps.includes(tr.k)).flatMap((tr) => changes(tr).map(([a, b]) => ({ k: tr.k, a, b })));
  return caps.map((k) => {
    const tr = tracks.find((x) => x.k === k);
    const c = tr ? changes(tr) : [];
    if (c.length !== 2) return { k, error: c };
    const [[inA, inB], [outA, outB]] = c;
    const late = busy.filter((x) => x.b > inB && x.a < outA);
    const lastBusy = Math.max(inB, ...late.map((x) => x.b));
    return { k, from: Math.round(inA), to: Math.round(outB), full: Math.round(outA - inB), still: Math.round(outA - lastBusy) };
  });
})()`);
check(
  'every change caption stays 1.5 s at full strength, nothing moving, before it leaves',
  holds.length === 4 && holds.every((h) => !h.error) && holds.filter((h) => /C$/.test(h.k)).every((h) => h.still >= 1498),
  holds.map((h) => (h.error ? `${h.k}: ${JSON.stringify(h.error)}` : `${h.k} ${h.from}-${h.to}: full ${h.full}, still ${h.still}`)),
);

const NOTE = `+getComputedStyle(document.querySelector('${SCENE} .note')).opacity`;
await frozenAt(`at=${Math.round(moments.cardOpen)}`);
const noteMid = await evaluate(NOTE);
await frozenAt(`at=${total - 1}`);
const noteEnd = await evaluate(NOTE);
const endLook = await evaluate(`(${LOOKS})('${LIVE}')`);
const endSplit = await scene("getComputedStyle(s).getPropertyValue('--split').trim()");
check('the 54% note is hidden while the scene plays and back at the end', noteMid < 0.01 && noteEnd > 0.99, { noteMid, noteEnd });
await load('/');
await sleep(1500);
await toCover();
await sleep(400);
const restLook = await evaluate(`(${LOOKS})('${LIVE}')`);
const endDiff = endLook.map((v, i) => (round(v) === round(restLook[i]) ? null : { i, end: v, rest: restLook[i] })).filter(Boolean);
check('the run ends exactly on the served rest frame (the compare)', Math.abs(parseFloat(endSplit) - 0.5) < 0.001 && endDiff.length === 0, endDiff.length ? endDiff.slice(0, 6) : `split ${endSplit}`);

// ---------- 3. the lid, then the scene, once
await viewport(1440, 900, 1);
await load('/');
await sleep(1500);
// the compare's furniture, each as drawn (its own opacity times its parents')
const FURNITURE = `(() => {
  const s = document.querySelector('${SCENE}');
  const vis = (el) => { let o = 1; for (let n = el; n && n !== s.parentElement; n = n.parentElement) o *= +getComputedStyle(n).opacity; return +o.toFixed(3); };
  const f = Object.fromEntries([['labels', '.lbl'], ['bar', '.compare__divider'], ['handle', '.compare__handle'], ['pill', '.compare__hint'], ['note', '.note'], ['replay', '.replay']].map(([k, sel]) => [k, vis(s.querySelector(sel))]));
  // the redesign (the live screen, right of the handle): 1 if any of it is uncovered, 0 if fully clipped away
  f.redesign = getComputedStyle(s.querySelector('.cmp-after')).clipPath.endsWith('100%)') ? 0 : 1;
  return f;
})()`;
const LID = `getComputedStyle(document.querySelector('${SCENE} .laptop__lid')).transform`;
const below = { open: await scene("s.classList.contains('is-open')"), lid: await evaluate(LID), state: await scene('s.dataset.state') };
// a first run: nothing of the compare from first paint (the closed lid, below
// the fold) through the lid opening until the run has started
const bare = [{ st: 'closed', ...(await evaluate(FURNITURE)) }];
await toCover();
await waitFor(`document.querySelector('${SCENE}').classList.contains('is-open')`, 4000);
for (let i = 0; i < 8; i++) {
  bare.push({ st: 'opening', ...(await evaluate(FURNITURE)) });
  await sleep(70);
}
const stateDuringLid = await scene('s.dataset.state');
let playing = false;
for (const t0 = Date.now(); Date.now() - t0 < 5000; ) {
  const f = await evaluate(FURNITURE);
  const st = await scene('s.dataset.state');
  bare.push({ st, ...f });
  if (st === 'play') {
    playing = true;
    break;
  }
  await sleep(60);
}
// and through the short settle after the lid (the lead-in) the screen stays the
// static alpha: the live screen fully clipped away
const settle = [];
while (playing) {
  const r = await scene(`({ t: s.scene.time, lead: s.scene.lead, clip: getComputedStyle(s.querySelector('.cmp-after')).clipPath })`);
  if (r.t >= r.lead - 20) break;
  settle.push(r);
  await sleep(25);
}
const leaked = settle.filter((r) => !/100%\)$/.test(r.clip));
check('through the settle after the lid the screen stays the static alpha (the live screen clipped away)', settle.length > 0 && leaked.length === 0, { samples: settle.length, leaked: leaked.slice(0, 3) });
const bareShown = bare.filter((f) => !('redesign' in f) || Object.entries(f).some(([k, v]) => k !== 'st' && v > 0.01));
check('a first run: from first paint until the run starts only the alpha shows: none of the compare (labels, bar, handle, pill, note, Replay) and none of the redesign', playing && bare.length > 5 && bareShown.length === 0, { samples: bare.length, shown: bareShown.slice(0, 3) });
await shot('live-start.png', await rectOf(PANEL));
check(
  'below the fold the lid is folded and nothing plays; in view the lid opens first, then the scene plays',
  !below.open && !/^matrix3d\(1, 0, 0, 0, 0, 1/.test(below.lid) && stateDuringLid !== 'play' && playing,
  { below, stateDuringLid, playing },
);
const done = await waitFor(`document.querySelector('${SCENE}').dataset.state === 'done'`, total + 4000);
await sleep(600); // the pill fades in over 0.3 s
const replayOn = await evaluate(`+getComputedStyle(document.querySelector('${SCENE} .replay')).opacity`);
await shot('live-done.png', await rectOf(PANEL));
check('it plays once and stops on the compare with Replay on view', done && replayOn > 0.99, { done, replayOn });
const endFurniture = await evaluate(FURNITURE);
check('at the end of the first run the whole compare is there (labels, bar, handle, pill, note, Replay, and the redesign right of the handle)', Object.values(endFurniture).every((v) => v > 0.99), endFurniture);

// drag: both ends clear, never navigates
const hit = await rectOf(`${SCENE} .compare__hit`);
const scr = await rectOf(SCREEN);
const y = hit.y + hit.height / 2 - (await evaluate('scrollY'));
const url0 = await evaluate('location.href');
const dragTo = async (x) => {
  const h = await rectOf(`${SCENE} .compare__handle`);
  const sy = await evaluate('scrollY');
  const from = [h.x + h.width / 2, h.y + h.height / 2 - sy];
  await mouse('mousePressed', from);
  for (let i = 1; i <= 8; i++) await mouse('mouseMoved', [from[0] + ((x - from[0]) * i) / 8, from[1]]);
  await mouse('mouseReleased', [x, from[1]]);
  await sleep(500);
  const hh = await rectOf(`${SCENE} .compare__handle`);
  const bar = (await rectOf(`${SCENE} .compare__divider`)).height;
  return { clear: hh.x + hh.width <= scr.x + 0.5 || hh.x >= scr.x + scr.width - 0.5, bar };
};
const leftEnd = await dragTo(hit.x - 40);
const rightEnd = await dragTo(hit.x + hit.width + 40);
check(
  'dragging to either end clears the screen (bar gone, handle off the screen) and never navigates',
  leftEnd.clear && rightEnd.clear && leftEnd.bar < 1 && rightEnd.bar < 1 && (await evaluate('location.href')) === url0,
  { leftEnd, rightEnd, y },
);
// Replay by mouse, then by keyboard
const rp = await rectOf(`${SCENE} .replay`);
const sy = await evaluate('scrollY');
await click([rp.x + rp.width / 2, rp.y + rp.height / 2 - sy]);
const replayed = await waitFor(`document.querySelector('${SCENE}').dataset.state === 'play'`, 3000);
const runsAfterClick = await scene('s.scene.runs');
check('Replay plays it again and does not navigate', replayed && (await evaluate('location.href')) === url0, { replayed, runsAfterClick });
// the run that Replay started ends with the note and the pill back
const doneAgain = await waitFor(`document.querySelector('${SCENE}').dataset.state === 'done'`, total + 4000);
await sleep(800);
const back = {
  doneAgain,
  note: await evaluate(`+getComputedStyle(document.querySelector('${SCENE} .note')).opacity`),
  pill: await evaluate(`+getComputedStyle(document.querySelector('${SCENE} .compare__hint')).opacity`),
};
check('after Replay the note comes back with the pill', back.doneAgain && back.note > 0.99 && back.pill > 0.99, back);

// ---------- 4. reduced motion: no scene, no Replay, the lid open
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
await load('/');
await sleep(1500);
await toCover();
await sleep(2500);
const rm = {
  state: await scene('s.dataset.state'),
  anims: await scene('s.getAnimations({ subtree: true }).length'),
  replay: await evaluate(`getComputedStyle(document.querySelector('${SCENE} .replay')).display`),
  lid: await evaluate(LID),
};
const rmF = await evaluate(FURNITURE);
check('reduced motion: the rest frame only (no scene, no Replay, the lid open on the full compare)', rm.state === 'rest' && rm.anims === 0 && rm.replay === 'none' && !/matrix3d\((?!1, 0, 0, 0, 0, 1)/.test(rm.lid) && rmF.labels > 0.99 && rmF.bar > 0.99 && rmF.handle > 0.99 && rmF.pill > 0.99 && rmF.note > 0.99, { ...rm, furniture: rmF });
await shot('reduced-motion.png', await rectOf(PANEL));
await send('Emulation.setEmulatedMedia', { features: [] });

// the reduced-motion pass makes Astro warn that view transitions are off (filtered as in check-cover.mjs)
const own = errors.filter((e) => !/favicon|prefer-reduced-motion setting enabled/.test(e));
check('no console errors or warnings', own.length === 0, own.slice(0, 8));

ws.close();
chrome.kill();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed · ${OUT}`);
process.exit(failed.length ? 1 : 0);
