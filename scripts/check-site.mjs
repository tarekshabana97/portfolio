// Drives a throwaway headless Chrome over CDP to check the local site.
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';

const OUT = new URL('../.check/shots/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const PORT = 9333;
const chrome = spawn(
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  [
    '--headless=new',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${new URL('../.check/chrome/', import.meta.url).pathname}`,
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
const shot = async (name, full = false) => {
  const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: full });
  writeFileSync(OUT + name + '.png', Buffer.from(r.data, 'base64'));
};
const viewport = (w, h, dpr = 1, mobile = false) =>
  send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dpr, mobile });
const scrollThrough = async () => {
  const h = await evaluate('document.documentElement.scrollHeight');
  const vh = await evaluate('innerHeight');
  await evaluate("document.documentElement.style.scrollBehavior='auto'");
  for (let y = 0; y < h; y += Math.round(vh * 0.6)) {
    await evaluate(`window.scrollTo(0, ${y})`);
    await sleep(450);
  }
  await evaluate('window.scrollTo(0, 0)');
  await sleep(300);
};
const fullPage = async (name) => {
  const m = await send('Page.getLayoutMetrics');
  const { width, height } = m.cssContentSize;
  const r = await send('Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: true,
    clip: { x: 0, y: 0, width, height, scale: 1 },
  });
  writeFileSync(OUT + name + '.png', Buffer.from(r.data, 'base64'));
  return { width, height };
};

await send('Page.enable');
await send('Runtime.enable');
await send('Log.enable');
const BASE = 'http://localhost:4321';
const report = {};

// ---------- desktop
await viewport(1440, 900);
await send('Page.navigate', { url: BASE + '/' });
await sleep(400);
await shot('d-hero-400ms');
await sleep(500);
await shot('d-hero-900ms');
await sleep(1800);
await shot('d-hero-done');
report.sizeChip = await evaluate("document.querySelector('[data-size]').textContent");
report.heroClass = await evaluate("document.querySelector('.hero').className");

// scroll parallax check
await evaluate("document.documentElement.style.scrollBehavior='auto'; window.scrollTo(0, 300)");
await sleep(300);
report.drift = await evaluate(
  "[...document.querySelectorAll('[data-drift]')].map(e => e.className.split(' ')[1] + ':' + getComputedStyle(e).translate)",
);
await shot('d-hero-scrolled-300');

// cover entering: capture mid-reveal
await evaluate('window.scrollTo(0, 560)');
await sleep(260);
await shot('d-cover-reveal-260ms');
await sleep(1600);
await shot('d-cover-revealed');

// insights
// covers are found by name and reached by their anchor (it lands a cover at its
// stop, on top of the stack), so the order of the covers does not matter here
await evaluate("document.documentElement.style.scrollBehavior='auto'; document.getElementById('insights').scrollIntoView({block:'start'})");
await sleep(1500);
await shot('d-insights-sweep-1500ms');
await sleep(2200);
report.splitAfterSweep = await evaluate("getComputedStyle(document.querySelector('[data-cover=insights] .compare')).getPropertyValue('--split')");
await evaluate(
  "(() => { const r = document.querySelector('[data-cover=insights] .compare__range'); r.value = 820; r.dispatchEvent(new Event('input', {bubbles:true})); })()",
);
await sleep(400);
await shot('d-insights-dragged');
report.splitAfterDrag = await evaluate("getComputedStyle(document.querySelector('[data-cover=insights] .compare')).getPropertyValue('--split')");

// hover selection on the checkout cover
await evaluate("document.documentElement.style.scrollBehavior='auto'; document.getElementById('checkout').scrollIntoView({block:'start'})");
await sleep(700);
const box = await evaluate(
  "(() => { const r = document.querySelector('[data-cover=checkout] .cover__panel').getBoundingClientRect(); return [r.x + r.width/2, r.y + r.height/2]; })()",
);
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: box[0], y: box[1] });
await sleep(500);
await shot('d-cover-hover');

// rest of the page
await scrollThrough();
await sleep(1200);
report.desktop = await fullPage('d-full');

// click through to the checkout case study, catching frames of the transition
await evaluate("document.documentElement.style.scrollBehavior='auto'; document.getElementById('checkout').scrollIntoView({block:'start'})");
await sleep(600);
const btn = await evaluate(
  "(() => { const r = document.querySelector('[data-cover=checkout] .btn').getBoundingClientRect(); return [r.x + r.width/2, r.y + r.height/2]; })()",
);
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: btn[0], y: btn[1] });
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: btn[0], y: btn[1], button: 'left', clickCount: 1 });
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: btn[0], y: btn[1], button: 'left', clickCount: 1 });
for (const t of [120, 240, 380, 560]) {
  await sleep(t === 120 ? 120 : 130);
  await shot(`d-vt-${t}ms`);
}
await sleep(1200);
report.caseUrl = await evaluate('location.pathname');
report.caseHtmlClass = await evaluate('document.documentElement.className');
await shot('d-case-checkout');
report.casePage = await fullPage('d-case-full');

// back to the landing page
await evaluate('history.back()');
await sleep(250);
await shot('d-vt-back-250ms');
await sleep(1500);
report.backUrl = await evaluate('location.pathname');
report.backScroll = await evaluate('scrollY');
await shot('d-back');

// other case pages
for (const slug of ['insights', 'lyrise']) {
  await send('Page.navigate', { url: `${BASE}/work/${slug}/` });
  await sleep(1500);
  await shot(`d-case-${slug}`);
}

// ---------- widths in between
for (const w of [1100, 1024, 768]) {
  await viewport(w, 900);
  await send('Page.navigate', { url: BASE + '/' });
  await sleep(1200);
  await scrollThrough();
  await sleep(1200);
  report['w' + w] = await fullPage(`w-${w}`);
  report['overflow' + w] = await evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth');
}

// ---------- phone
for (const w of [390, 360]) {
  await viewport(w, 844, 2, true);
  await send('Page.navigate', { url: BASE + '/' });
  await sleep(1500);
  await scrollThrough();
  await sleep(1500);
  report['m' + w] = await fullPage(`m-${w}`);
  report['overflowM' + w] = await evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth');
}
await viewport(390, 844, 2, true);
await send('Page.navigate', { url: BASE + '/work/checkout/' });
await sleep(1500);
await fullPage('m-case-checkout');

report.errors = errors;
console.log(JSON.stringify(report, null, 1));
ws.close();
chrome.kill();
