// Walks the "Take the same test" page (/work/checkout/test) in a throwaway
// headless Chrome, step by step, at desktop and phone size, and saves a
// screenshot of every step to .check/test/. Usage: node scripts/check-test.mjs
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';

const OUT = new URL('../.check/test/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const PORT = 9336;
const chrome = spawn(
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  [
    '--headless=new',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${new URL('../.check/chrome-test/', import.meta.url).pathname}`,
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
  const r = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(OUT + name + '.png', Buffer.from(r.data, 'base64'));
};
const viewport = (w, h, mobile = false) =>
  send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile });
const click = (sel) => evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return 'missing ${sel}'; el.click(); return 'ok'; })()`);
const fx = (sel) => `#fx-' + document.querySelector('.mz').dataset.design + ' ${sel}`;
const clickFx = (sel) =>
  evaluate(`(() => { const el = document.querySelector('#fx-' + document.querySelector('.mz').dataset.design + ' ${sel}'); if (!el) return 'missing'; el.click(); return 'ok'; })()`);
const type = (sel, text) =>
  evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); el.value = ${JSON.stringify(text)}; el.dispatchEvent(new Event('input', { bubbles: true })); })()`);

await send('Page.enable');
await send('Runtime.enable');
await send('Network.enable');
await send('Network.setCacheDisabled', { cacheDisabled: true });
await send('Log.enable');
const URL_ = 'http://localhost:4321/work/checkout/test';
const report = { steps: {} };

async function walk(prefix, w, h, mobile, { answer, offer, method }) {
  await viewport(w, h, mobile);
  await send('Page.navigate', { url: URL_ });
  await sleep(1500);
  const step = () => evaluate("document.querySelector('.mz').dataset.step");
  // the back button: where it sits and whether anything covers its middle
  const backAt = () =>
    evaluate(
      "(() => { const b = document.querySelector('.to-case'); const r = b.getBoundingClientRect(); const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), onTop: b.contains(top), href: b.getAttribute('href') }; })()",
    );
  const log = async (name) => {
    await sleep(350);
    await shot(`${prefix}-${name}`);
    report.steps[`${prefix}-${name}`] = await step();
    report.back ??= {};
    report.back[`${prefix}-${name}`] = await backAt();
  };
  const details = () =>
    evaluate(
      "(() => { const fx = document.querySelector('#fx-' + document.querySelector('.mz').dataset.design); return { open: fx.dataset.details, h: Math.round(fx.querySelector('.dt__in').getBoundingClientRect().height), rows: [...fx.querySelectorAll('.dt__row')].filter(r => r.offsetParent && getComputedStyle(r).display !== 'none').map(r => r.innerText.replace(/\\s+/g, ' ')) }; })()",
    );
  report[prefix] = await evaluate("({ glance: document.querySelector('.mz').dataset.glance, task: document.querySelector('.mz').dataset.design, scrollW: document.documentElement.scrollWidth })");
  await log('01-welcome');
  await click('[data-go="glance"]');
  await log('02-glance');
  await click('[data-go="showing"]');
  await log('03-showing');
  await sleep(5000);
  await log('04-recall-empty');
  await type('[data-field="recall"]', answer);
  await log('04b-recall-typed');
  await click('[data-needs="recall"]');
  await log('05-task-start');
  await click('.foot--start .btn');
  await log('06-task-home');
  await clickFx('[data-act="checkout"]');
  await sleep(400);
  await log('07-sheet');
  await clickFx(`[data-act="pick"][data-m="${method}"]`);
  await sleep(400);
  await log('08-checkout');
  // the breakdown under the total opens and closes
  await clickFx('[data-act="details"]');
  await sleep(400);
  await log('08b-details-open');
  report[prefix].detailsOpen = await details();
  if (offer) {
    await clickFx('[data-act="offer"]');
    await log('09-offer');
  }
  await clickFx('[data-act="donate"]');
  await sleep(300);
  await log('09b-donate');
  report[prefix].detailsWithExtras = await details();
  await clickFx('[data-act="donate"]');
  await clickFx('[data-act="details"]');
  await sleep(400);
  report[prefix].detailsClosed = await details();
  await sleep(800);
  if (!offer) {
    // paying without the offer: the payment goes through, the task stays open
    await clickFx('[data-act="pay"]');
    await sleep(1800);
    await log('10a-paid-no-offer');
    report[prefix].afterNoOffer = await step();
    // the panel says the offer was missed; Try again goes back to the start
    await sleep(900);
    await log('10a2-missed');
    report[prefix].missedStep = await step();
    await click('[data-try-again]');
    await log('10b-back-home');
    await clickFx('[data-act="checkout"]');
    await sleep(500);
    await log('10c-checkout-again');
    report[prefix].sheetOnReturn = await evaluate("document.querySelector('#fx-' + document.querySelector('.mz').dataset.design).dataset.sheet");
    await clickFx('[data-act="offer"]');
    await log('10d-offer');
  }
  await clickFx('[data-act="pay"]');
  await log('10-processing');
  await sleep(1500);
  await log('11-success');
  await sleep(900);
  await log('12-done');
  await click('[data-after-task]');
  await log('13-rating');
  await click('[data-star="4"]');
  await log('13b-rating-4');
  await click('[data-needs="rating"]');
  await log('14-improve');
  await click('.step[data-for~="improve"] .btn--ghost');
  await log('15-thanks');
  report[prefix].results = await evaluate(
    "[...document.querySelectorAll('.score--full .score__row')].map(r => r.innerText.replace(/\\n+/g, ' | '))",
  );
  report[prefix].line = await evaluate("document.querySelector('[data-out=line]').textContent");
  // retry on the other design, abandoning it
  await click('[data-retry]');
  await log('16-retry-start');
  await click('.foot--start .btn');
  await sleep(300);
  await click(mobile ? '.bar [data-abandon]' : '.foot--task [data-abandon]');
  await log('17-after-retry');
  report[prefix].lineAfterRetry = await evaluate("document.querySelector('[data-out=line]').textContent");
}

await walk('d', 1440, 900, false, { answer: 'Vodafone logo, 200 EGP, an offer', offer: true, method: 'instapay' });
await walk('m', 390, 844, true, { answer: 'vodafone and a lime button', offer: false, method: 'card' });
// a smaller laptop
await viewport(1280, 720);
await send('Page.navigate', { url: URL_ });
await sleep(1200);
await click('[data-go="glance"]');
await click('[data-go="showing"]');
await sleep(400);
await shot('s-1280-showing');
await sleep(5000);
await type('[data-field="recall"]', 'x');
await click('[data-needs="recall"]');
await click('.foot--start .btn');
await sleep(300);
await shot('s-1280-task');
// a missed offer, then "See how you did" straight to the results
{
  await send('Page.navigate', { url: URL_ });
  await sleep(1200);
  await click('[data-go="glance"]');
  await click('[data-go="showing"]');
  await sleep(5300);
  await type('[data-field="recall"]', 'vodafone');
  await click('[data-needs="recall"]');
  await click('.foot--start .btn');
  await sleep(300);
  await clickFx('[data-act="checkout"]');
  await sleep(400);
  await clickFx('[data-act="pick"][data-m="card"]');
  await sleep(500);
  await clickFx('[data-act="pay"]');
  await sleep(2800);
  report.missed = { step: await evaluate("document.querySelector('.mz').dataset.step") };
  await shot('s-1280-missed');
  await click('[data-see-results]');
  await sleep(500);
  report.missed.after = await evaluate("document.querySelector('.mz').dataset.step");
  report.missed.results = await evaluate("[...document.querySelectorAll('.score--full .score__row')].map(r => r.innerText.replace(/\\n+/g, ' | '))");
  await shot('s-1280-missed-results');
}
await send('Page.navigate', { url: URL_ });
await sleep(1200);
await click('[data-go="glance"]');
await click('[data-go="showing"]');
await sleep(5300);
await type('[data-field="recall"]', 'x');
await click('[data-needs="recall"]');
await click('.foot--start .btn');
await sleep(300);
// both designs with the breakdown open, whichever one the visit drew
report.bothDesigns = {};
for (const d of [1, 2]) {
  report.bothDesigns[d] = await evaluate(`(async () => {
    const mz = document.querySelector('.mz');
    mz.dataset.design = '${d}';
    const fx = document.getElementById('fx-${d}');
    Object.assign(fx.dataset, { screen: 'checkout', method: 'card', sheet: '0', modal: '', offer: '1', donate: '1', details: '0' });
    fx.querySelector('[data-act="details"]').click();
    await new Promise((r) => setTimeout(r, 500));
    const dt = fx.querySelector('.dt__in').getBoundingClientRect();
    const pay = fx.querySelector('[data-act="pay"]').getBoundingClientRect();
    return { open: fx.dataset.details, dtH: Math.round(dt.height), dtBottom: Math.round(dt.bottom), payTop: Math.round(pay.top), expanded: fx.querySelector('[data-act="details"]').getAttribute('aria-expanded') };
  })()`);
  await shot(`s-1280-details-d${d}`);
}

// the block on the case page that opens the test
report.block = {};
for (const [w, h, mobile] of [[1440, 900, false], [768, 1000, false], [390, 844, true]]) {
  await viewport(w, h, mobile);
  await send('Page.navigate', { url: 'http://localhost:4321/work/checkout/' });
  await sleep(1500);
  await evaluate("document.documentElement.style.scrollBehavior='auto'; document.querySelector('#try').scrollIntoView({ block: 'start' })");
  await sleep(2200);
  await shot(`b-${w}`);
  report.block[w] = await evaluate(
    "({ shown: document.querySelector('#try').classList.contains('is-in'), href: document.querySelector('#try .btn').href, target: document.querySelector('#try .btn').target, scrollW: document.documentElement.scrollWidth, rail: document.querySelector('.rail a.is-active')?.textContent.trim() })",
  );
}

report.errors = errors;
console.log(JSON.stringify(report, null, 1));
ws.close();
chrome.kill();
