// Checks a built or deployed copy of the site in a throwaway headless Chrome.
//   node scripts/check-deploy.mjs https://tarekshabana.com
//   node scripts/check-deploy.mjs http://127.0.0.1:8788        (npx wrangler dev on dist/)
// Extra Chrome flags can be passed in CHROME_ARGS, for example right after a DNS
// change: CHROME_ARGS='--host-resolver-rules=MAP tarekshabana.com 104.21.65.37'
// For every page at 1440 and at 390 (phone): console errors, failed requests,
// fonts, broken images, sideways scroll. Then on the landing page: the covers
// animate, a cover click hands over to its case-study hero, and "Back to work"
// returns to the cover. Screenshots go to .check/deploy/. Audio is muted.
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BASE = (process.argv[2] || 'http://127.0.0.1:8788').replace(/\/$/, '');
const OUT = new URL('../.check/deploy/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const PAGES = ['/', '/work/checkout/', '/work/checkout/test/', '/work/insights/', '/work/lyrise/', '/no-such-page/'];
const PORT = 9341;
const profile = mkdtempSync(join(tmpdir(), 'check-deploy-'));
const chrome = spawn(
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  [
    '--headless=new',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${profile}`,
    '--hide-scrollbars',
    '--no-first-run',
    '--mute-audio',
    ...(process.env.CHROME_ARGS ? [process.env.CHROME_ARGS] : []),
    'about:blank',
  ],
  { stdio: 'ignore' },
);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let target;
for (let i = 0; i < 60 && !target; i++) {
  try {
    target = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find((t) => t.type === 'page');
  } catch {}
  if (!target) await sleep(250);
}
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const pending = new Map();
let log = { errors: [], bad: [] };
const reqs = new Map();
ws.onmessage = (m) => {
  const msg = JSON.parse(m.data);
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg.result ?? { error: msg.error });
    pending.delete(msg.id);
    return;
  }
  const p = msg.params;
  if (msg.method === 'Runtime.exceptionThrown') log.errors.push(p.exceptionDetails.exception?.description ?? p.exceptionDetails.text);
  else if (msg.method === 'Runtime.consoleAPICalled' && p.type === 'error') log.errors.push(p.args.map((a) => a.value ?? a.description).join(' '));
  else if (msg.method === 'Log.entryAdded' && p.entry.level === 'error') log.errors.push(`${p.entry.text} ${p.entry.url ?? ''}`);
  else if (msg.method === 'Network.requestWillBeSent') reqs.set(p.requestId, p.request.url);
  else if (msg.method === 'Network.responseReceived' && p.response.status >= 400) log.bad.push(`${p.response.status} ${p.response.url}`);
  else if (msg.method === 'Network.loadingFailed' && !p.canceled) log.bad.push(`failed ${p.errorText} ${reqs.get(p.requestId)}`);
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
  if (r.data) writeFileSync(OUT + name + '.jpg', Buffer.from(r.data, 'base64'));
};
const go = async (path, wait = 2500) => {
  await send('Page.navigate', { url: 'about:blank' });
  await sleep(200);
  log = { errors: [], bad: [] };
  await send('Page.navigate', { url: BASE + path });
  await sleep(wait);
};
// every <video> and <audio> muted from the first frame, on every page
await send('Page.enable');
await send('Page.addScriptToEvaluateOnNewDocument', {
  source: `new MutationObserver(() => document.querySelectorAll('video,audio').forEach(v => { v.muted = true; v.volume = 0; })).observe(document, { childList: true, subtree: true });`,
});
await send('Runtime.enable');
await send('Log.enable');
await send('Network.enable');
await send('Network.setCacheDisabled', { cacheDisabled: true });

const report = { base: BASE, pages: {}, flow: {} };
for (const [label, w, h, phone] of [['1440', 1440, 900, false], ['390', 390, 844, true]]) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: phone ? 2 : 1, mobile: phone });
  await send('Emulation.setTouchEmulationEnabled', { enabled: phone, maxTouchPoints: phone ? 5 : 0 });
  for (const path of PAGES) {
    await go(path);
    // scroll to the bottom and back so everything below the fold loads
    await evaluate(`(async () => { const h = document.documentElement; h.style.scrollBehavior = 'auto';
      for (let y = 0; y < h.scrollHeight; y += innerHeight * 0.8) { scrollTo(0, y); await new Promise(r => setTimeout(r, 120)); }
      await new Promise(r => setTimeout(r, 600)); scrollTo(0, 0); h.style.scrollBehavior = ''; })()`);
    await sleep(500);
    const r = await evaluate(`(async () => { await document.fonts.ready;
      const fonts = [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family.replace(/"/g, ''));
      const broken = [...document.images].filter(i => i.complete && i.naturalWidth === 0 && i.currentSrc).map(i => i.currentSrc);
      return { title: document.title, fonts: [...new Set(fonts)], images: document.images.length, broken,
        sideways: document.documentElement.scrollWidth > innerWidth + 1 ? document.documentElement.scrollWidth : 0 }; })()`);
    const expected404 = path === '/no-such-page/' ? (b) => b === `404 ${BASE}${path}` : () => false;
    r.errors = log.errors;
    r.bad = log.bad.filter((b) => !expected404(b));
    if (path === '/no-such-page/') r.got404 = log.bad.some(expected404);
    report.pages[`${label} ${path}`] = r;
    await shot(`${label}${path.replace(/\//g, '_') || '_'}`);
  }

  // covers animate, cover click opens the case study, Back to work returns to the cover
  const flow = {};
  for (const slug of ['insights', 'checkout', 'lyrise']) {
    await go('/', 1800);
    await evaluate(`(() => { const h = document.documentElement; h.style.scrollBehavior = 'auto'; document.getElementById('${slug}').scrollIntoView({ block: 'start' }); h.style.scrollBehavior = ''; })()`);
    await sleep(2200);
    const playing = await evaluate(`document.getAnimations().filter(a => a.playState === 'running' && a.effect?.target?.closest?.('[data-cover=${slug}]')).length`);
    await shot(`${label}-cover-${slug}`);
    const vt = evaluate(`new Promise(res => { const t0 = performance.now(); (function f() {
      const n = document.getAnimations().filter(a => a.effect?.pseudoElement?.startsWith('::view-transition')).length;
      if (n) return res(n); if (performance.now() - t0 > 4000) return res(0); requestAnimationFrame(f); })(); })`);
    await evaluate(`document.querySelector('[data-cover=${slug}] .btn').click()`);
    const toCase = await vt;
    await sleep(1800);
    const caseUrl = await evaluate('location.pathname');
    const hero = await evaluate(`!!document.querySelector('.case__panel')`);
    await shot(`${label}-case-${slug}`);
    await evaluate(`(() => { const h = document.documentElement; h.style.scrollBehavior = 'auto'; scrollTo(0, (h.scrollHeight - innerHeight) * 0.4); h.style.scrollBehavior = ''; })()`);
    await sleep(800);
    const vt2 = evaluate(`new Promise(res => { const t0 = performance.now(); (function f() {
      const n = document.getAnimations().filter(a => a.effect?.pseudoElement?.startsWith('::view-transition')).length;
      if (n) return res(n); if (performance.now() - t0 > 4000) return res(0); requestAnimationFrame(f); })(); })`);
    await evaluate(`document.querySelector('.case__back').click()`);
    const back = await vt2;
    await sleep(1800);
    const after = await evaluate(`(() => { const c = document.querySelector('[data-cover=${slug}] .cover__card').getBoundingClientRect();
      return { url: location.pathname + location.hash, cardTop: Math.round(c.top), inView: c.top < innerHeight && c.bottom > 0,
        playing: document.getAnimations().filter(a => a.playState === 'running' && a.effect?.target?.closest?.('[data-cover=${slug}]')).length }; })()`);
    await shot(`${label}-back-${slug}`);
    flow[slug] = { coverAnimations: playing, transitionToCase: toCase, caseUrl, hero, transitionBack: back, after, errors: log.errors, bad: log.bad };
  }
  report.flow[label] = flow;
}

console.log(JSON.stringify(report, null, 1));
ws.close();
chrome.kill();
await sleep(300);
rmSync(profile, { recursive: true, force: true });
