// Captures frames of the timed motion (hero entrance, laptop lid, cover <-> case
// study transition, the "you" cursor) in a throwaway headless Chrome.
// Usage: node scripts/check-motion.mjs   (dev server on :4321)  ->  .check/motion/
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';

const OUT = new URL('../.check/motion/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const PORT = 9334;
const chrome = spawn(
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  [
    '--headless=new',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${new URL('../.check/chrome-motion/', import.meta.url).pathname}`,
    '--hide-scrollbars',
    '--no-first-run',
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
const shot = async (name) => {
  const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 80 });
  if (!r?.data) return false; // mid-navigation, nothing to capture yet
  writeFileSync(OUT + name + '.jpg', Buffer.from(r.data, 'base64'));
  return true;
};
/** take frames as fast as the browser allows for `ms`, named with the elapsed time */
const burst = async (prefix, ms) => {
  const t0 = Date.now();
  const names = [];
  while (Date.now() - t0 < ms) {
    const t = String(Date.now() - t0).padStart(4, '0');
    if (await shot(`${prefix}-${t}`)) names.push(`${prefix}-${t}`);
    else await sleep(20);
  }
  return names;
};
const center = (sel) =>
  evaluate(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [r.x + r.width/2, r.y + r.height/2]; })()`);
const click = async ([x, y]) => {
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
};

await send('Page.enable');
await send('Runtime.enable');
await send('Log.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
const BASE = 'http://localhost:4321';
const report = {};

// warm the cache so the timed run is not measuring the dev server compiling
await send('Page.navigate', { url: BASE + '/' });
await sleep(2500);
for (const slug of ['checkout', 'insights', 'lyrise']) await evaluate(`fetch('/work/${slug}/').then(r => r.text()).then(() => 1)`);

// ---------- hero entrance
await send('Page.navigate', { url: BASE + '/' });
report.hero = await burst('hero', 2200);

// ---------- laptop lid
await evaluate("document.documentElement.style.scrollBehavior='auto'; document.querySelector('[data-cover=lyrise]').scrollIntoView({block:'center'})");
report.lid = await burst('lid', 4200);

// ---------- the page-wide "you" cursor
const you = () =>
  evaluate(
    "(() => { const k = document.querySelector('.you'); const s = getComputedStyle(k); return { on: document.documentElement.classList.contains('you-on'), opacity: s.opacity, transform: k.style.transform, tone: k.dataset.tone, fill: getComputedStyle(k.querySelector('svg')).fill, tag: getComputedStyle(k.querySelector('b')).backgroundColor, bodyCursor: getComputedStyle(document.body).cursor, count: document.querySelectorAll('.you').length }; })()",
  );
await evaluate("window.scrollTo(0, 0)");
await sleep(400);
report.youBeforeMove = await you();
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 700, y: 300 });
await sleep(250);
report.youOnPage = await you();
await shot('cursor-0-hero');
const navLink = await center('.nav nav a');
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: navLink[0], y: navLink[1] });
await sleep(250);
report.youOnLink = await you();
await shot('cursor-1-link');
// on each kind of surface
// covers are reached by their anchor: it lands a cover at its stop, on top of
// the stack, whatever the order (a sticky cover scrolled to its centre can sit
// under the next card, and the pointer then lands on the wrong cover)
await evaluate("document.documentElement.style.scrollBehavior='auto'; document.getElementById('checkout').scrollIntoView({block:'start'})");
await sleep(2200);
for (const [name, sel, dx] of [
  ['green-panel', '[data-cover=checkout] .cover__panel', -330],
  ['cream-card', '[data-cover=checkout] .cover__copy', 0],
  ['title-link', '[data-cover=checkout] .cover__title a', 0],
  ['phone-screen', '[data-cover=checkout] .phone__screen', 0],
]) {
  const c = await center(sel);
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: c[0] + dx, y: c[1] });
  await sleep(220);
  report['you-' + name] = await you();
  await shot('tone-' + name);
}
await evaluate("document.getElementById('insights').scrollIntoView({block:'start'})");
await sleep(4200);
const yp = await center('[data-cover=insights] .cover__panel');
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: yp[0] - 280, y: yp[1] + 120 });
await sleep(220);
report['you-yellow-panel'] = await you();
await shot('tone-yellow-panel');
const h = await center('[data-cover=insights] .compare__handle');
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: h[0], y: h[1] });
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: h[0], y: h[1], button: 'left', clickCount: 1 });
for (let i = 1; i <= 6; i++) await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: h[0] - i * 12, y: h[1] + 4, button: 'left', buttons: 1 });
await sleep(200);
await shot('cursor-2-dragging');
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: h[0] - 72, y: h[1] + 4, button: 'left', clickCount: 1 });
report.splitAfterMouseDrag = await evaluate("getComputedStyle(document.querySelector('[data-cover=insights] .compare')).getPropertyValue('--split')");
// the handle parked outside the screen on each side, and the snap near an edge
const setRange = (v, ev) =>
  evaluate(`(() => { const r = document.querySelector('[data-cover=insights] .compare__range'); r.value = ${v}; r.dispatchEvent(new Event('${ev}', {bubbles:true})); return getComputedStyle(document.querySelector('[data-cover=insights] .compare')).getPropertyValue('--split'); })()`);
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 30, y: 400 });
report.splitMin = await setRange(0, 'input');
await sleep(250);
await shot('compare-0-full-after');
report.splitMax = await setRange(1000, 'input');
await sleep(250);
await shot('compare-1-full-before');
await setRange(170, 'input');
await sleep(150);
await shot('compare-2-near-edge');
report.splitNearEdge = await evaluate("getComputedStyle(document.querySelector('[data-cover=insights] .compare')).getPropertyValue('--split')");
await setRange(170, 'change');
await sleep(500);
report.splitAfterSnap = await evaluate("getComputedStyle(document.querySelector('[data-cover=insights] .compare')).getPropertyValue('--split')");
await setRange(500, 'input');
report.panelCursorShown = await evaluate("getComputedStyle(document.querySelector('[data-cover=insights] .compare__cursor')).display");

// ---------- click through to each case study and back
for (const slug of ['checkout', 'lyrise']) {
  await send('Page.navigate', { url: BASE + '/' });
  await sleep(1800);
  await evaluate(`document.documentElement.style.scrollBehavior='auto'; document.getElementById('${slug}').scrollIntoView({block:'start'})`);
  await sleep(2600);
  await shot(`vt-${slug}-before`);
  await click(await center(`[data-cover=${slug}] .btn`));
  report[`vt-${slug}`] = await burst(`vt-${slug}-in`, 1100);
  await sleep(500);
  report[`named-${slug}`] = await evaluate("[...document.querySelectorAll('.vt-on .vt')].length");
  report[`url-${slug}`] = await evaluate('location.pathname');
  report[`url-${slug}-ok`] = report[`url-${slug}`] === `/work/${slug}/`;
  report[`you-${slug}`] = await you();
  await evaluate('history.back()');
  report[`vt-${slug}-back`] = await burst(`vt-${slug}-back`, 1100);
  await sleep(600);
  report[`back-${slug}`] = await evaluate(
    "({ path: location.pathname, y: scrollY, named: [...document.querySelectorAll('.cover.vt-on')].map(c => c.dataset.cover), hidden: [...document.querySelectorAll('[data-reveal]:not(.is-in)')].length })",
  );
  await shot(`vt-${slug}-after-back`);
}

report.errors = errors;
console.log(JSON.stringify(report, null, 1));
ws.close();
chrome.kill();
