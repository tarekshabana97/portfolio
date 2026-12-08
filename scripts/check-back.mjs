// Going back from a case study to the landing page, from the middle of the page.
// Opens each case study from its cover, scrolls about halfway down, goes back
// (browser back, or the pinned "Back to work" button), pauses the transition and
// steps through it frame by frame. Also checks the pinned button and the hero
// transition from the top of the page still work.
// Usage: node scripts/check-back.mjs [width] [height] [back|button] [slug]
//   (dev server on :4321)  ->  .check/back-mid/<w>-<slug>-<how>/frame-NNN.jpg + .mp4
import { spawn, execFileSync } from 'node:child_process';
import { writeFileSync, mkdirSync, rmSync } from 'node:fs';

const W = Number(process.argv[2] || 1440);
const H = Number(process.argv[3] || 900);
const HOW = process.argv[4] || 'back';
const ONLY = process.argv[5];
const PHONE = W < 600;
const OUT = new URL('../.check/back-mid/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const PORT = 9341;
const profile = new URL('../.check/chrome-back-mid/', import.meta.url).pathname;
const chrome = spawn(
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--hide-scrollbars', '--no-first-run', '--mute-audio', 'about:blank'],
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
  } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
    errors.push('console: ' + msg.params.args.map((a) => a.value ?? a.description).join(' '));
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
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r?.exceptionDetails) errors.push('eval: ' + (r.exceptionDetails.exception?.description ?? r.exceptionDetails.text).slice(0, 300));
  return r?.result?.value;
};
const shot = async (file) => {
  const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 88 });
  if (r?.data) writeFileSync(file, Buffer.from(r.data, 'base64'));
  return Boolean(r?.data);
};
const center = (sel) =>
  evaluate(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [r.x + r.width/2, r.y + r.height/2]; })()`);
const click = async ([x, y]) => {
  const touch = PHONE;
  if (touch) {
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    return;
  }
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
};
const jump = (y) =>
  evaluate(`(() => { const h = document.documentElement; h.style.scrollBehavior = 'auto'; window.scrollTo(0, ${y}); h.style.scrollBehavior = ''; return Math.round(scrollY); })()`);

await send('Page.enable');
await send('Runtime.enable');
await send('Log.enable');
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: PHONE ? 2 : 1, mobile: PHONE });
if (PHONE) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
const BASE = 'http://localhost:4321';

// Pause every view-transition animation as soon as the script-made ones exist too.
const freeze = `(async () => {
  const t0 = performance.now(); let a = [];
  const vt = () => document.getAnimations().filter(x => x.effect?.pseudoElement?.startsWith('::view-transition'));
  while (performance.now() - t0 < 5000) {
    a = vt();
    if (a.some(x => x.effect.pseudoElement === '::view-transition-old(root)')) break;
    await new Promise(r => requestAnimationFrame(r));
  }
  await Promise.resolve();
  a = vt();
  a.forEach(x => x.pause()); window.__vt = a;
  return { count: a.length, mode: document.documentElement.dataset.vtMode || 'panel',
    longest: Math.max(...a.map(x => { const t = x.effect.getComputedTiming(); return t.endTime; })) };
})()`;
const seek = (ms) =>
  evaluate(`(async () => { window.__vt.forEach(a => a.currentTime = ${ms}); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); return 1; })()`);

const report = { W, H, HOW };
await send('Page.navigate', { url: BASE + '/' });
await sleep(2500);
for (const slug of ONLY ? [ONLY] : ['checkout', 'insights', 'lyrise']) {
  // a fresh landing page each time, so history is landing -> case study
  await send('Page.navigate', { url: 'about:blank' });
  await sleep(300);
  await send('Page.navigate', { url: BASE + '/' });
  await sleep(1800);
  // the cover's anchor lands it at its stop, on top of the stack, whatever the order
  await evaluate(`(() => { const h = document.documentElement; h.style.scrollBehavior='auto'; document.getElementById('${slug}').scrollIntoView({block:'start'}); h.style.scrollBehavior=''; })()`);
  await sleep(1600);
  await evaluate(`document.querySelector('[data-cover=${slug}] .btn').click()`);
  await sleep(1800);
  const r = { url: await evaluate('location.pathname') };
  // halfway down, like a visitor reading the results
  const mid = await evaluate('Math.round((document.documentElement.scrollHeight - innerHeight) * 0.45)');
  r.scrollY = await jump(mid);
  await sleep(1400);
  r.pin = await evaluate(`(() => { const a = document.querySelector('.case__back'); const b = a.getBoundingClientRect();
    const top = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
    const rail = document.querySelector('.rail'); const rr = rail && getComputedStyle(rail).display !== 'none' ? rail.getBoundingClientRect() : null;
    return { rect: [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)], onTop: a.contains(top), text: a.textContent.trim(),
      railTop: rr ? Math.round(rr.top) : null, overlap: rr ? b.bottom > rr.top && b.right > rr.left : null }; })()`);
  const dir = `${OUT}${W}-${slug}-${HOW}/`;
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  // the hero's height in its canvas units (the band: 600 + 36 + 36 from 1100px)
  r.heroUnits = await evaluate(`(() => { const p = document.querySelector('.case__panel'); const c = p.querySelector(':scope > .canvas'); return +(p.getBoundingClientRect().height / (c.getBoundingClientRect().width / (${PHONE} ? 350 : 804))).toFixed(1); })()`);
  await shot(dir + 'before.jpg');
  if (HOW === 'button') evaluate(`document.querySelector('.case__back').click()`);
  else evaluate('history.back()');
  r.vt = (await evaluate(freeze)) ?? { count: 0 };
  if (!r.vt.count) { r.url2 = await evaluate('location.pathname'); report[slug] = r; continue; }
  await seek(240);
  r.probe240 = await evaluate(`(() => { const h = document.documentElement; const anims = window.__vt.map(a => ({ pe: a.effect.pseudoElement, kf: a.effect.getKeyframes().map(k => Object.keys(k).filter(x => !['offset','easing','composite','computedOffset'].includes(x)).join(',')).join('|'), t: a.currentTime, ps: a.playState, delay: a.effect.getTiming().delay })); const o = getComputedStyle(h, '::view-transition-old(root)'); const n = getComputedStyle(h, '::view-transition-new(root)'); return { anims, mode: h.dataset.vtMode, oz: o.zIndex, oo: o.opacity, ot: o.transform, oc: o.clipPath, ob: o.mixBlendMode, oa: o.animationName, nz: n.zIndex, no: n.opacity, rules: [...document.styleSheets].flatMap(ss => { try { return [...ss.cssRules].map(r => r.cssText).filter(t => t.includes('vt-mode')); } catch { return []; } }) }; })()`);
  const end = Math.min(Math.ceil(r.vt.longest || 700), 1000);
  let i = 0;
  for (let ms = 0; ms <= end; ms += 40) {
    await seek(ms);
    await shot(`${dir}frame-${String(i++).padStart(3, '0')}.jpg`);
  }
  await evaluate('window.__vt.forEach(a => a.finish())');
  await sleep(900);
  await shot(dir + 'after.jpg');
  r.after = await evaluate(`(() => { const c = document.querySelector('[data-cover=${slug}] .cover__card').getBoundingClientRect(); return { url: location.pathname + location.hash, y: Math.round(scrollY), card: [Math.round(c.x), Math.round(c.y), Math.round(c.width), Math.round(c.height)] }; })()`);
  // the cover's panel in its canvas units: the same height as the hero's from 1100px
  r.coverUnits = await evaluate(`(() => { const p = document.querySelector('[data-cover=${slug}] .cover__panel'); const c = p.querySelector('.canvas'); return +(p.getBoundingClientRect().height / (c.getBoundingClientRect().width / (${PHONE} ? 350 : 804))).toFixed(1); })()`);
  if (W >= 1100) r.sameHeight = Math.abs(r.heroUnits - r.coverUnits) <= 1.5;
  // a clip at real speed: hold the page, play the frames at 25 fps, hold the landing
  try {
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-loop', '1', '-t', '0.7', '-i', dir + 'before.jpg', '-framerate', '25', '-i', dir + 'frame-%03d.jpg', '-loop', '1', '-t', '0.9', '-i', dir + 'after.jpg',
      '-filter_complex', '[0:v]fps=25,format=yuv420p,setsar=1[a];[1:v]fps=25,format=yuv420p,setsar=1[b];[2:v]fps=25,format=yuv420p,setsar=1[c];[a][b][c]concat=n=3:v=1,scale=trunc(iw/2)*2:trunc(ih/2)*2[v]',
      '-map', '[v]', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', `${OUT}${W}-${slug}-${HOW}.mp4`]);
  } catch (e) { r.ffmpeg = String(e.message).slice(0, 200); }
  report[slug] = r;
}

// the hero still travels into its cover when the visitor goes back from the top
if (!ONLY) {
  await send('Page.navigate', { url: 'about:blank' });
  await sleep(300);
  await send('Page.navigate', { url: BASE + '/' });
  await sleep(1800);
  await evaluate(`document.getElementById('checkout').scrollIntoView({block:'start'})`);
  await sleep(1600);
  await evaluate(`document.querySelector('[data-cover=checkout] .btn').click()`);
  await sleep(1800);
  await jump(120);
  await sleep(400);
  evaluate('history.back()');
  report.topBack = await evaluate(freeze);
  // the window's height on every step of the move back (one height from 1440 up)
  report.topBack.windowHeights = [];
  for (let ms = 0; ms <= 640; ms += 80) {
    await seek(ms);
    report.topBack.windowHeights.push(Math.round(await evaluate(`parseFloat(getComputedStyle(document.documentElement, '::view-transition-group(panel-checkout)').height)`)));
  }
  await seek(320);
  await shot(`${OUT}${W}-checkout-top-back-320.jpg`);
  report.topBack.panelGroup = await evaluate(`getComputedStyle(document.documentElement, '::view-transition-group(panel-checkout)').width`);
  await evaluate('window.__vt.forEach(a => a.finish())');
  await sleep(600);
}
report.errors = errors;
console.log(JSON.stringify(report, null, 1));
ws.close();
chrome.kill();
