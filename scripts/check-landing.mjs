// Checks the landing page's case-study covers: the taller cards (2026-11-17) and
// the snap between covers (snapCovers in motion.ts). Drives a throwaway headless
// Chrome over CDP with real wheel, key and touch input, so the page sees the
// visitor's own scrolls. Run with the dev server up:  node scripts/check-landing.mjs
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';

const BASE = process.env.BASE ?? 'http://localhost:4321';
const PORT = 9355;
const DIR = new URL('../.check/chrome-landing/', import.meta.url).pathname;
mkdirSync(DIR, { recursive: true });
const chrome = spawn(
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${DIR}`, '--hide-scrollbars', '--no-first-run', '--mute-audio', 'about:blank'],
  { stdio: 'ignore' },
);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let target;
for (let i = 0; i < 40 && !target; i++) {
  try {
    target = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find((t) => t.type === 'page');
  } catch {}
  if (!target) await sleep(250);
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
  }
};
const send = (method, params = {}) =>
  new Promise((res) => {
    const i = ++id;
    pending.set(i, res);
    ws.send(JSON.stringify({ id: i, method, params }));
  });
await send('Runtime.enable');
await send('Page.enable');
const evaluate = async (expression) =>
  (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value;
const viewport = (w, h) =>
  send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 600 });
const reduce = (on) =>
  send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: on ? 'reduce' : '' }] });
const load = async (path = '/') => {
  await send('Page.navigate', { url: BASE + path });
  await sleep(1600);
  await evaluate(HELPERS);
};

let pass = 0;
let fail = 0;
const check = (name, ok, detail = '') => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? `  (${detail})` : ''}`);
};

// in the page: the covers' stops and the scroll position for a given coverage
const HELPERS = `(() => {
  const covers = [...document.querySelectorAll('.work .cover')];
  const cardTop = (c) => c.querySelector('.cover__frame').getBoundingClientRect().top;
  const stop = (i) => {
    const c = covers[i];
    const flow = c.previousElementSibling.getBoundingClientRect().bottom + scrollY;
    return Math.round(flow - parseFloat(getComputedStyle(c).top));
  };
  // the scroll position where the next card hides p of cover i
  const yAt = (i, p) => {
    const next = covers[i + 1];
    const reach = covers[i].offsetHeight - (cardTop(next) - next.getBoundingClientRect().top);
    return Math.round(stop(i + 1) - (1 - p) * reach);
  };
  const covered = (i) => {
    const a = covers[i].getBoundingClientRect();
    const next = covers[i + 1];
    const card = cardTop(next);
    return Math.min(a.height, Math.max(0, a.bottom - card)) / Math.max(1, a.height - (card - next.getBoundingClientRect().top));
  };
  const jump = (y) => { scrollTo({ top: y, behavior: 'instant' }); delete document.documentElement.dataset.coverSnap; };
  // the covers as the page orders them (site.ts caseStudies): nothing below
  // assumes which study comes first
  const order = covers.map((c) => c.dataset.cover);
  const idx = (slug) => order.indexOf(slug);
  window.__lp = { covers, order, idx, stop, yAt, covered, jump };
})()`;

const W = 640; // where the wheel turns: over the covers at every desktop size
const wheel = async (dy, steps = 1) => {
  for (let i = 0; i < steps; i++) {
    await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: W, y: 400, deltaX: 0, deltaY: dy / steps });
    if (steps > 1) await sleep(16);
  }
};
const key = async (k, code, keyCode) => {
  const base = { key: k, code, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode };
  await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...base });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
};
const y = () => evaluate('scrollY');
const order = () => evaluate('__lp.order');
const snapped = () => evaluate('document.documentElement.dataset.coverSnap ?? null');

/** park at coverage p of pair i, minus `lead` px, then scroll `lead` px with the wheel and let it rest */
const scrollInto = async (i, p, lead) => {
  const at = await evaluate(`__lp.yAt(${i}, ${p})`);
  await evaluate(`__lp.jump(${at - lead})`);
  await sleep(250);
  await wheel(lead);
  await sleep(1400);
  return { at, end: await y(), glide: await snapped() };
};

// ---------- 1. heights and rest frames ----------
const BEFORE = { 1440: 601, 1280: 530, 1512: 601 }; // card heights before 2026-11-17
await reduce(true); // rest frames: nothing plays
for (const [w, h] of [[1440, 900], [1280, 800], [1512, 982], [390, 844]]) {
  await viewport(w, h);
  await load('/');
  const r = await evaluate(`(async () => {
    const out = [];
    for (const c of __lp.covers) {
      const i = __lp.covers.indexOf(c);
      __lp.jump(__lp.stop(i));
      await new Promise((r) => setTimeout(r, 350));
      const box = (el) => { const q = el.getBoundingClientRect(); return { l: q.left, t: q.top, r: q.right, b: q.bottom, w: q.width, h: q.height }; };
      const panel = box(c.querySelector('.cover__panel'));
      const scene = c.querySelector('.cover__panel > .canvas');
      const canvas = box(scene);
      const dev = c.querySelector('.cover__panel .phone, .cover__panel .laptop');
      const u = canvas.w / (innerWidth < 600 ? 350 : 804);
      // what shows on the rest frame, plus Replay as it shows once the scene is done
      scene.dataset.state = 'done';
      await new Promise((r) => setTimeout(r, 450));
      const pieces = [...c.querySelectorAll('.cover__panel .chip, .cover__panel .cap, .cover__panel .compare__handle, .cover__panel .compare__hint, .cover__panel .replay, .cover__panel .note, .cover__panel .compare__divider')]
        .filter((el) => { const s = getComputedStyle(el); return s.display !== 'none' && s.visibility !== 'hidden' && Number(s.opacity) > 0.05 && el.getClientRects().length; })
        .map((el) => ({ k: el.className.baseVal ?? el.className, ...box(el) }));
      const rp = c.querySelector('.cover__panel .replay');
      const rb = rp && box(rp);
      const hitReplay = rb ? document.elementFromPoint(rb.l + rb.w / 2, rb.t + rb.h / 2)?.closest('.replay') === rp : false;
      scene.dataset.state = 'rest';
      out.push({ slug: c.dataset.cover, cover: box(c), card: box(c.querySelector('.cover__card')), panel, canvas, dev: dev && box(dev), u, pieces, replay: rb, hitReplay, vh: innerHeight });
    }
    return out;
  })()`);
  const cards = r.map((x) => Math.round(x.card.h));
  if (w >= 1100) {
    check(`${w}: card heights equal`, new Set(cards).size === 1, cards.join(', '));
    check(`${w}: cards about 12% taller`, Math.abs(cards[0] / BEFORE[w] - 1.12) < 0.01, `${BEFORE[w]} -> ${cards[0]}`);
    for (const x of r) {
      check(`${w} ${x.slug}: label and card fit the window with air`, x.cover.t >= 40 && x.cover.b <= h - 40, `${Math.round(x.cover.t)} to ${Math.round(x.cover.b)} of ${h}`);
    }
  } else {
    // by study, not by place: the order of the covers may change
    const was = { checkout: 833, insights: 808, lyrise: 760 }; // Poppins since 2026-11-19 (was insights 783, lyrise 735)
    check(`${w}: card heights as before (stacked layout unchanged)`, r.every((x) => Math.round(x.card.h) === was[x.slug]), r.map((x) => `${x.slug} ${Math.round(x.card.h)}`).join(', '));
  }
  for (const x of r) {
    const cx = (b) => b.l + b.w / 2;
    const cy = (b) => b.t + b.h / 2;
    check(`${w} ${x.slug}: canvas keeps its units (${w < 600 ? 350 : 804} wide)`, Math.abs(x.canvas.w - x.panel.w) < 1.5, `${x.canvas.w} vs ${x.panel.w}`);
    check(`${w} ${x.slug}: canvas centred in the panel`, Math.abs(cx(x.canvas) - cx(x.panel)) < 1 && (w < 600 || Math.abs(cy(x.canvas) - cy(x.panel)) < 1), `dy ${(cy(x.canvas) - cy(x.panel)).toFixed(1)}`);
    if (x.dev) check(`${w} ${x.slug}: device on the panel's centre line`, Math.abs(cx(x.dev) - cx(x.panel)) < 2, `dx ${(cx(x.dev) - cx(x.panel)).toFixed(1)}`);
    if (x.dev) check(`${w} ${x.slug}: device inside the panel`, x.dev.t >= x.panel.t && x.dev.b <= x.panel.b);
    const out = x.pieces.filter((p) => p.l < x.panel.l - 0.5 || p.r > x.panel.r + 0.5 || p.t < x.panel.t - 0.5 || p.b > x.panel.b + 0.5);
    check(`${w} ${x.slug}: labels, handle, hint, note and Replay inside the panel (${x.pieces.length})`, !out.length, out.map((p) => p.k).join(' | '));
  }
  // Replay (hidden with reduced motion): the scene frozen at its end, shown as done
  await reduce(false);
  for (const slug of await order()) {
    await load(`/?cover=${slug}&beat=99`);
    const x = await evaluate(`(async () => {
      const i = __lp.idx('${slug}');
      __lp.jump(__lp.stop(i));
      await new Promise((r) => setTimeout(r, 350));
      const c = __lp.covers[i];
      const scene = c.querySelector('[data-scene]');
      scene.dataset.state = 'done';
      await new Promise((r) => setTimeout(r, 450));
      const p = c.querySelector('.cover__panel').getBoundingClientRect();
      const q = c.querySelector('.cover__panel .replay').getBoundingClientRect();
      const u = scene.getBoundingClientRect().width / (innerWidth < 600 ? 350 : 804);
      const hit = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2)?.closest('.replay');
      return { right: p.right - q.right, bottom: p.bottom - q.bottom, u, w: q.width, hit: Boolean(hit), op: getComputedStyle(c.querySelector('.cover__panel .replay')).opacity };
    })()`);
    check(`${w} ${slug}: Replay 20 units from the panel's corner and clickable`, x.w > 20 && Math.abs(x.right - 20 * x.u) < 1.5 && Math.abs(x.bottom - 20 * x.u) < 1.5 && x.hit, `${x.right.toFixed(1)}, ${x.bottom.toFixed(1)}, opacity ${x.op}`);
  }
  await reduce(true);
}

// ---------- 2. the snap, 1440 x 900 (or the size given: node check-landing.mjs 1728 1117) ----------
const SW = Number(process.argv[2] || 1440);
const SH = Number(process.argv[3] || 900);
await reduce(false);
await viewport(SW, SH);
await load('/');
for (const i of [0, 1]) {
  let s = await scrollInto(i, 0.85, 80);
  const next = await evaluate(`__lp.stop(${i + 1})`);
  check(`down: ${i + 1} card 85% over, released: lands at its stop`, Math.abs(s.end - next) <= 2 && s.glide !== null, `ended ${s.end}, stop ${next}`);
  s = await scrollInto(i, 0.6, 80);
  check(`down: 60% over, released: stays`, Math.abs(s.end - s.at) <= 3 && s.glide === null, `at ${s.at}, ended ${s.end}`);
  s = await scrollInto(i, 0.15, -80);
  const prev = await evaluate(`__lp.stop(${i})`);
  check(`up: 15% still over, released: glides back to the stop before`, Math.abs(s.end - prev) <= 2 && s.glide !== null, `ended ${s.end}, stop ${prev}`);
  s = await scrollInto(i, 0.4, -80);
  check(`up: 40% still over, released: stays`, Math.abs(s.end - s.at) <= 3 && s.glide === null, `at ${s.at}, ended ${s.end}`);
  s = await scrollInto(i, 0.85, -80);
  check(`up at 85%: no pull against the way it went`, Math.abs(s.end - s.at) <= 3 && s.glide === null, `at ${s.at}, ended ${s.end}`);
  s = await scrollInto(i, 0.15, 80);
  check(`down at 15%: no pull back`, Math.abs(s.end - s.at) <= 3 && s.glide === null, `at ${s.at}, ended ${s.end}`);
}

// the glide is calm: moves one way, eases in and out, done well under a second
{
  const at = await evaluate('__lp.yAt(0, 0.82)');
  await evaluate(`__lp.jump(${at - 80})`);
  await sleep(250);
  await evaluate(`(() => { window.__trace = []; const t0 = performance.now(); const f = () => { __trace.push([performance.now() - t0, scrollY]); if (__trace.length < 150) requestAnimationFrame(f); }; requestAnimationFrame(f); })()`);
  await wheel(80);
  await sleep(1700);
  const tr = await evaluate('__trace');
  const goal = await evaluate('__lp.stop(1)');
  const glide = tr.filter(([, v], k) => k && v !== tr[k - 1][1]);
  const back = tr.some(([, v], k) => k && v < tr[k - 1][1] - 0.5);
  const over = tr.some(([, v]) => v > goal + 0.5);
  const first = tr.findIndex(([, v]) => v > at + 1);
  const steps = tr.slice(first).map(([, v], k, a) => (k ? v - a[k - 1][1] : 0)).filter((d) => d > 0);
  const ms = glide.length ? glide[glide.length - 1][0] - glide[0][0] : 0;
  check('glide: never goes back or past its stop', !back && !over, `${tr[0][1]} -> ${tr[tr.length - 1][1]}, stop ${goal}`);
  check('glide: whole move under 1 s', ms < 1000, `${Math.round(ms)} ms`);
  check('glide: biggest frame step stays small (no jump)', Math.max(...steps) < 20, `max ${Math.max(...steps).toFixed(1)} px`);
}

// the scene still starts on its own once its card has landed
{
  await evaluate('__lp.jump(0)');
  await sleep(300);
  const s = await scrollInto(1, 0.86, 80);
  await sleep(2500);
  const state = await evaluate(`__lp.covers[2].querySelector('[data-scene]').dataset.state`);
  check(`the landed scene (${(await order())[2]}) starts playing`, s.glide !== null && state !== 'rest', `state ${state}`);
}

// input during the glide hands the page back
{
  const at = await evaluate('__lp.yAt(0, 0.85)');
  await evaluate(`__lp.jump(${at - 80})`);
  await sleep(250);
  await wheel(80);
  // wait for the glide to start, then turn the wheel the other way
  for (let k = 0; k < 40 && (await snapped()) === null; k++) await sleep(25);
  await sleep(90);
  await wheel(-120);
  await sleep(1400);
  const end = await y();
  const goal = await evaluate('__lp.stop(1)');
  check('a wheel turn during the glide stops it there', end < goal - 40, `ended ${end}, stop ${goal}`);
}

// keyboard: an arrow press that crosses 80% lands; Page Down still moves on
{
  const at = await evaluate('__lp.yAt(1, 0.76)');
  await evaluate(`__lp.jump(${at})`);
  await evaluate('document.activeElement?.blur()');
  await sleep(250);
  await key('ArrowDown', 'ArrowDown', 40);
  await sleep(1500);
  const goal = await evaluate('__lp.stop(2)');
  const end = await y();
  check('arrow key past 80% lands the next card', Math.abs(end - goal) <= 2, `ended ${end}, stop ${goal}`);
  await key('PageDown', 'PageDown', 34);
  await sleep(1200);
  check('Page Down still scrolls on from a stop', (await y()) > end + 300, `${end} -> ${await y()}`);
}

// a fast scroll through the whole section ends where it ended
{
  const start = await evaluate('__lp.stop(0) - 400');
  await evaluate(`__lp.jump(${start})`);
  await sleep(300);
  await evaluate(`(() => { window.__back = 0; let last = scrollY; const f = () => { if (scrollY < last - 0.5) __back++; last = scrollY; if (!window.__stopTrace) requestAnimationFrame(f); }; window.__stopTrace = false; requestAnimationFrame(f); })()`);
  await wheel(3600, 24);
  await sleep(1800);
  await evaluate('window.__stopTrace = true');
  const end = await y();
  const last = await evaluate('__lp.stop(2)');
  check('fast wheel through all three: not held in the section', end > last, `ended ${end}, last stop ${last}`);
  check('fast wheel through all three: only ever moves the way it was spun', (await evaluate('__back')) === 0, `${await evaluate('__back')} frames went back, glide ${await snapped()}`);
}

// no snap outside the work section, nor on leaving it at either end
{
  const cases = [
    ['hero', 'Math.round(innerHeight * 0.3)', 60],
    ['tools strip', '__lp.stop(0) - 260', 60],
    ['leaving the last cover', '__lp.stop(2) + 10', 60],
    ['side projects', '__lp.stop(2) + 900', 60],
    ['back up past the first stop', '__lp.stop(0) - 10', -60],
    ['back up into the tools strip', '__lp.stop(0) - 120', -60],
  ];
  for (const [name, expr, d] of cases) {
    const at = await evaluate(expr);
    await evaluate(`__lp.jump(${at})`);
    await sleep(250);
    await wheel(d);
    await sleep(1300);
    const end = await y();
    check(`no snap: ${name}`, (await snapped()) === null && Math.abs(end - (at + d)) <= 3, `${at} + ${d} -> ${end}`);
  }
}

// a scroll the visitor did not make (find-in-page, scroll restoration): no snap
{
  const at = await evaluate('__lp.yAt(0, 0.88)');
  await evaluate(`__lp.jump(${at})`);
  await sleep(1300);
  check('scrolled by script to 88%: stays', (await y()) === at && (await snapped()) === null, `${at} -> ${await y()}`);
  await send('Page.reload');
  await sleep(2200);
  await evaluate(HELPERS);
  check('reload at 88%: scroll restored, no snap', Math.abs((await y()) - at) <= 2 && (await snapped()) === null, `${at} -> ${await y()}`);
}

// a link to a cover (the middle one: the page has to move to reach it) lands
// on it without a second move
{
  const mid = (await order())[1];
  await load(`/#${mid}`);
  await sleep(600);
  const end = await y();
  const stop = await evaluate('__lp.stop(1)');
  check(`/#${mid} lands at its stop, no snap`, (await snapped()) === null && Math.abs(end - stop) <= 1, `scrollY ${end}, stop ${stop}`);
}

// reduced motion: no glide
{
  await reduce(true);
  await load('/');
  const s = await scrollInto(0, 0.85, 80);
  check('reduced motion: 85% stays where it ended', Math.abs(s.end - s.at) <= 3 && s.glide === null, `at ${s.at}, ended ${s.end}`);
  await reduce(false);
}

// every way back to a cover lands it at its stop, and nothing moves it after
{
  const read = async (slug) => {
    await evaluate(HELPERS);
    const i = await evaluate(`__lp.idx('${slug}')`);
    const y1 = await y();
    const stop = await evaluate(`__lp.stop(${i})`);
    // the landed card is the one drawn on top (later covers stack over earlier ones)
    const top = await evaluate(`(() => { const f = __lp.covers[${i}].querySelector('.cover__copy').getBoundingClientRect(); return document.elementFromPoint(f.left + 20, f.top + 20)?.closest('.cover')?.dataset.cover ?? null; })()`);
    await sleep(1500);
    return { diff: y1 - stop, moved: (await y()) - y1, snap: await snapped(), top: top === slug ? 'own card' : top };
  };
  const ok = (r) => r.diff === 0 && r.moved === 0 && r.snap === null && r.top === 'own card';
  const ORDER = await order();
  for (const slug of ORDER) {
    for (const far of [false, true]) {
      await load('/');
      await evaluate(`document.querySelector('.cover[data-cover=${slug}] a.btn').click()`);
      await sleep(2200);
      if (far) {
        await evaluate(`scrollTo({ top: document.documentElement.scrollHeight * 0.55, behavior: 'instant' })`);
        await sleep(800);
      }
      await evaluate(`document.querySelector('.case-pin a').click()`);
      await sleep(2600);
      const r = await read(slug);
      check(`${SW}: Back to work from ${slug} (${far ? 'far down' : 'hero in view'}) lands at the stop and stays`, ok(r), JSON.stringify(r));
    }
  }
  await load('/');
  await evaluate(`document.querySelector('header nav a[href="/#work"]').click()`);
  await sleep(2500);
  let r = await read(ORDER[0]);
  check(`${SW}: the nav's Work link lands the first cover (${ORDER[0]}) at its stop`, ok(r), JSON.stringify(r));
  for (const [hash, slug] of [['work', ORDER[0]], ...ORDER.map((s) => [s, s])]) {
    await load(`/#${hash}`);
    r = await read(slug);
    check(`${SW}: /#${hash} lands at the stop and stays`, ok(r), JSON.stringify(r));
  }
}

// "Next case study" at the foot of each case page goes to the next cover in the
// landing page's order, and the last one back to the first
{
  const ORDER = await order();
  for (const [k, slug] of ORDER.entries()) {
    await load(`/work/${slug}/`);
    const href = await evaluate(`document.querySelector('.next a.next__card')?.getAttribute('href') ?? null`);
    const want = `/work/${ORDER[(k + 1) % ORDER.length]}/`;
    check(`${slug}: Next case study goes to ${want}`, href === want, String(href));
  }
}

// ---------- 3. touch at phone width ----------
await viewport(390, 844);
await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
await load('/');
{
  const at = await evaluate('__lp.yAt(0, 0.87)');
  await evaluate(`__lp.jump(${at - 120})`);
  await sleep(300);
  await send('Input.synthesizeScrollGesture', { x: 195, y: 600, yDistance: -120, speed: 600, gestureSourceType: 'touch', preventFling: true });
  await sleep(1600);
  const goal = await evaluate('__lp.stop(1)');
  const end = await y();
  check('390 touch: a drag that leaves the card 85% over lands it', Math.abs(end - goal) <= 2 && (await snapped()) !== null, `ended ${end}, stop ${goal}`);
  const start = await evaluate('__lp.stop(0) - 300');
  await evaluate(`__lp.jump(${start})`);
  await sleep(300);
  await send('Input.synthesizeScrollGesture', { x: 195, y: 760, yDistance: -650, speed: 5000, gestureSourceType: 'touch', preventFling: false });
  await sleep(2600);
  const flung = await y();
  const g = await snapped();
  const zone = await evaluate(`__lp.covers.slice(0, -1).map((_, i) => __lp.covered(i))`);
  check('390 touch: a flick runs on with its momentum and is never pulled back', g === null || Number(g) >= flung - 2, `start ${start}, ended ${flung}, glide ${g}, covered ${zone.map((v) => v.toFixed(2)).join('/')}`);
}

console.log(`\n${pass} passed, ${fail} failed`);
if (errors.length) console.log('page errors:', errors);
ws.close();
chrome.kill();
process.exit(fail || errors.length ? 1 : 0);
