// Checks the Checkout case-study hero, which hosts the cover's scene and carries
// its run on across the view transition (cover-scene.ts, data-handoff), in a
// throwaway headless Chrome, at 1440 x 900 and at phone width:
//  - a click on the cover mid-run, at two moments (2 s, in the opening turn; 12.4 s): the hero is playing from the
//    first frame after the swap, at the cover's time plus the time the change
//    took (within 60 ms); the whole canvas travels as one piece
//    (dev-checkout-scene) and only the new, live picture is drawn;
//  - a click in the lead-in carries the lead-in on; a click after the run has
//    ended shows the ended state (Replay) with the compare where it was left;
//  - the saved values are used once: a reload of the case page is the rest frame;
//    saved values for the other layout are ignored;
//  - a direct load is the rest frame at first paint and then plays once;
//    reduced motion keeps the rest frame; without the Web Animations API the
//    served rest frame stays and nothing throws;
//  - a click on the hero navigates nowhere; Replay plays again; the compare drags;
//  - the way back ("Back to work", data-handoff="/" on the hero): the cover
//    carries on from the hero's moment (twice mid-run, once in the opening
//    pause), an ended run lands ended with the compare where it was left and the
//    round trip counted as one run, a run paused out of view resumes from where
//    it paused, stale or other-layout values give the ended compare, reduced
//    motion keeps the rest frame; the cover lands on its snap stop each time;
//  - no caption in the hero is larger than the page's headline;
//  - the hero shows neither the two tested designs nor their label.
// Usage: node scripts/check-hero.mjs [sheet-dir]  (dev server on :4321)  ->  .check/hero/
// Exits 1 if a check fails.
import { spawn, execFileSync } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';

const OUT = new URL('../.check/hero/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const PORT = 9347;
const BASE = 'http://localhost:4321';
const HERO = '/work/checkout/';
const chrome = spawn(
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  [
    '--headless=new',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${new URL('../.check/chrome-hero/', import.meta.url).pathname}`,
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
    // Astro's own note that reduced motion turns the view transitions off
    if (String(msg.params.args[0]?.value ?? '').startsWith('[transitions]')) return;
    errors.push(msg.params.type + ': ' + msg.params.args.map((a) => a.value ?? a.description).join(' '));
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
    await sleep(40);
  }
  return false;
};
const viewport = (w, h, dpr, mobile) =>
  send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dpr, mobile });
const shot = async (file) => {
  const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 80 });
  if (!r?.data) return null;
  writeFileSync(OUT + file, Buffer.from(r.data, 'base64'));
  return file;
};
const click = async ([x, y]) => {
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
};
const centre = (sel) =>
  evaluate(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ' · ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) : ''}`);
};
const SCENE = '[data-scene=checkout]';
const hero = (expr) => evaluate(`(() => { const s = document.querySelector('${SCENE}'); return ${expr}; })()`);
let fresh = 0;
const load = async (path) => {
  await send('Page.navigate', { url: 'about:blank' });
  await sleep(100);
  const sep = path.includes('?') ? '&' : '?';
  await send('Page.navigate', { url: `${BASE}${path}${sep}fresh=${++fresh}` });
  await waitFor(`document.readyState === 'complete' && Boolean(document.querySelector('${SCENE}'))`, 15000);
};
/** the view transition is over (the kit's late rise included) */
const vtOver = () => waitFor(`!document.getAnimations().some((a) => a.effect?.pseudoElement?.includes('view-transition'))`, 6000);
/** share of pure red pixels in a screenshot (the marker on the cover's old picture) */
const redShare = (file) =>
  Number(
    execFileSync('python3', [
      '-c',
      `from PIL import Image\nim = Image.open('${OUT + file}').convert('RGB')\nw, h = im.size\npx = im.load()\nn = sum(1 for x in range(0, w, 2) for y in range(0, h, 2) if px[x, y][0] > 200 and px[x, y][1] < 60 and px[x, y][2] < 60)\nprint(n / ((w // 2) * (h // 2)))`,
    ]).toString(),
  );
/** a point on the cover's card that is not the compare: inside the panel's top left corner */
const cardSpot = () =>
  evaluate(`(() => { const r = document.querySelector('[data-cover=checkout] .cover__panel').getBoundingClientRect(); return [r.x + 14, r.y + 14]; })()`);
const toCover = () =>
  evaluate(
    `(() => { document.documentElement.style.scrollBehavior = 'auto'; scrollTo(0, 0); document.getElementById('checkout').scrollIntoView({ block: 'start' }); return scrollY; })()`,
  );
/** in-page probes: the cover's time just before the swap, the hero's just after,
 *  the hero's state a frame later and the transition's groups */
const PROBE = `(() => {
  window.__h = {};
  document.addEventListener('astro:before-swap', () => {
    const c = document.querySelector('${SCENE}');
    window.__h.cover = { time: c.scene.time, now: performance.now(), state: c.dataset.state };
    try { window.__h.saved = JSON.parse(sessionStorage.getItem('scene-handoff'))?.state ?? null; } catch {}
  }, { once: true });
  document.addEventListener('astro:after-swap', () => {
    const h = document.querySelector('${SCENE}');
    window.__h.hero = { time: h.scene.time, now: performance.now(), state: h.dataset.state, took: h.dataset.took ?? null, inHero: Boolean(h.closest('.case__panel')), anims: h.getAnimations({ subtree: true }).length, split: h.style.getPropertyValue('--split'), left: sessionStorage.getItem('scene-handoff') };
    requestAnimationFrame(() => {
      const g = document.getAnimations().map((a) => a.effect?.pseudoElement).filter((p) => p && p.includes('view-transition'));
      const scene = document.querySelector('${SCENE}');
      window.__h.frame = { state: scene.dataset.state, playState: scene.scene.playState, groups: [...new Set(g)], newScene: getComputedStyle(document.documentElement, '::view-transition-new(dev-checkout-scene)').animationName };
      if (window.__mark) {
        // hold the move (not the scene) early on, for a screenshot
        document.getAnimations().filter((a) => a.effect?.pseudoElement).forEach((a) => { a.pause(); a.currentTime = 120; });
        window.__h.held = 1;
      }
    });
  }, { once: true });
  return 1;
})()`;
/** a red frame painted on the cover's canvas as the page is left: it is in the
 *  old picture only, so it shows mid-move only if the old picture is drawn */
/** the way back: the hero's time as it hands over, the cover's at its first
 *  running frame (or as it settles) */
const BACK = `(() => {
  window.__b = null;
  document.addEventListener('astro:before-swap', () => { const s = document.querySelector('${SCENE}'); window.__bh = { time: s.scene.time, now: performance.now(), state: s.dataset.state, saved: JSON.parse(sessionStorage.getItem('scene-handoff') ?? 'null')?.state ?? null }; }, { once: true });
  document.addEventListener('astro:after-swap', () => {
    const t0 = performance.now();
    const tick = () => {
      const c = document.querySelector('${SCENE}');
      if (c?.scene && (c.scene.playState === 'running' || c.dataset.state === 'done' || performance.now() - t0 > 2500)) {
        window.__b = { inCover: Boolean(c.closest('.cover')), took: c.dataset.took ?? null, state: c.dataset.state, time: c.scene.time, now: performance.now(), runs: c.dataset.runs ?? null, split: c.style.getPropertyValue('--split'), left: sessionStorage.getItem('scene-handoff') };
        return;
      }
      requestAnimationFrame(tick);
    };
    tick();
  }, { once: true });
  return 1;
})()`;
const backDrift = (bh, b) => (bh && b ? Math.round(b.time - (bh.time + (b.now - bh.now))) : null);
/** the cover's card label against the snap stop the landing page sets (--cover-top) */
const landing = () => evaluate(`(() => { const c = document.querySelector('[data-cover=checkout]'); const top = parseFloat(getComputedStyle(c).top); return { top: Math.round(c.getBoundingClientRect().top), stop: Math.round(top) }; })()`);
const MARK = `(() => { window.__mark = 1; document.addEventListener('astro:before-preparation', () => { document.querySelector('[data-cover=checkout] ${SCENE}').style.boxShadow = 'inset 0 0 0 40px #ff0000'; }, { once: true }); return 1; })()`;

const layouts = [
  { tag: 'd', w: 1440, h: 900, dpr: 1, mobile: false },
  { tag: 'm', w: 390, h: 844, dpr: 2, mobile: true },
];
const sheet = {};
await send('Page.enable');
await send('Runtime.enable');
await send('Network.enable');
await send('Network.setCacheDisabled', { cacheDisabled: true });

for (const L of layouts) {
  await viewport(L.w, L.h, L.dpr, L.mobile);
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });

  // ---- 1. a click mid-run, at two moments
  for (const at of [2000, 12400]) {
    await load('/');
    await sleep(800);
    await toCover();
    const reached = await waitFor(`(() => { const s = document.querySelector('${SCENE}'); return s.dataset.state === 'play' && s.scene.time - s.scene.lead > ${at}; })()`, 40000);
    await evaluate(PROBE);
    if (at === 2000) await evaluate(MARK);
    const frames = [];
    if (at === 12400) frames.push(['before the click', await shot(`${L.tag}-click-${at}-0.jpg`)]);
    await click(await centre(`[data-cover=checkout] .cover__panel`));
    if (at === 12400) {
      // during the transition: as fast as screenshots come
      await waitFor('Boolean(window.__h.hero)', 8000);
      for (let i = 1; i <= 4; i++) frames.push([`during the move ${i}`, await shot(`${L.tag}-click-${at}-${i}.jpg`)]);
    }
    await waitFor('Boolean(window.__h.frame)', 8000);
    let red = null;
    if (at === 2000) {
      await waitFor('Boolean(window.__h.held)', 4000);
      await shot(`${L.tag}-held.jpg`);
      red = redShare(`${L.tag}-held.jpg`);
      await evaluate(`document.getAnimations().filter((a) => a.effect?.pseudoElement).forEach((a) => a.play()); window.__mark = 0; 1`);
    }
    await vtOver();
    if (at === 12400) frames.push(['just after', await shot(`${L.tag}-click-${at}-5.jpg`)]);
    const h = await evaluate('window.__h');
    const drift = h.hero && h.cover ? Math.round(h.hero.time - (h.cover.time + (h.hero.now - h.cover.now))) : null;
    check(
      `${L.tag}: click mid-run at ${at / 1000} s: the hero plays on from the cover's moment (drift ${drift} ms), from the first frame after the swap, as one travelling piece`,
      reached && h.cover?.state === 'play' && h.saved === 'play' && h.hero?.inHero && h.hero.took === 'play' && h.hero.anims > 0 && h.hero.left === null && Math.abs(drift) <= 60 && h.frame?.playState === 'running' && h.frame.groups.includes('::view-transition-group(dev-checkout-scene)') && h.frame.newScene === 'none' && (red === null || red < 0.01),
      { reached, cover: h.cover, saved: h.saved, hero: h.hero, frame: { ...h.frame, groups: h.frame?.groups.filter((g) => g.includes('scene')) }, oldPictureRed: red },
    );
    if (at === 12400) sheet[L.tag] = frames;
    // the run carries on to its end in the hero, then rests with Replay
    if (at === 12400) {
      const done = await waitFor(`document.querySelector('${SCENE}').dataset.state === 'done'`, 15000);
      await sleep(500);
      const replayOn = await evaluate(`getComputedStyle(document.querySelector('${SCENE} [data-replay]')).opacity`);
      await click(await centre(`${SCENE} [data-replay]`));
      await sleep(400);
      const after = await hero(`({ state: s.dataset.state, path: location.pathname })`);
      check(`${L.tag}: the hero ends its run on the rest frame with Replay, and Replay plays it again in place`, done && replayOn === '1' && after.state === 'play' && after.path === HERO, { done, replayOn, after });
      // "Back to work" from mid-run (the replay): the cover carries on from there
      await sleep(3000);
      await evaluate(BACK);
      await click(await centre('.case__back'));
      await waitFor('Boolean(window.__b)', 8000);
      const b = await evaluate('window.__b');
      const bh = await evaluate('window.__bh');
      const d = backDrift(bh, b);
      check(`${L.tag}: "Back to work" from mid-run: the cover carries the run on (drift ${d} ms) and nothing is left saved`, b?.inCover && bh?.saved === 'play' && b.took === 'play' && b.state === 'play' && Math.abs(d) <= 60 && b.left === null, { bh, b });
      await sleep(1000);
    }
  }

  // ---- 2. a click in the lead-in, and after the run has ended
  await load('/');
  await sleep(800);
  await evaluate(PROBE);
  await toCover();
  await waitFor(`(() => { const s = document.querySelector('${SCENE}'); return s.dataset.state === 'play' && s.scene.time < s.scene.lead - 250; })()`, 8000);
  await click(await cardSpot());
  await waitFor('Boolean(window.__h.frame)', 8000);
  let h = await evaluate('window.__h');
  let drift = h.hero && h.cover ? Math.round(h.hero.time - (h.cover.time + (h.hero.now - h.cover.now))) : null;
  check(`${L.tag}: a click in the lead-in carries the lead-in on (drift ${drift} ms)`, h.saved === 'play' && h.hero?.took === 'play' && Math.abs(drift) <= 60, h);

  await load('/');
  await sleep(800);
  await toCover();
  // let the run play to its end, quickly: jump the cover's tracks to their last frame
  await waitFor(`document.querySelector('${SCENE}').dataset.state === 'play'`, 8000);
  await evaluate(`(() => { const s = document.querySelector('${SCENE}'); s.getAnimations({ subtree: true }).forEach((a) => { if (!(a instanceof CSSTransition)) a.finish(); }); return 1; })()`);
  await waitFor(`document.querySelector('${SCENE}').dataset.state === 'done'`, 4000);
  // the visitor drags the handle to the far left, then opens the case study
  const hd = await centre(`[data-cover=checkout] .compare__handle`);
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: hd[0], y: hd[1] });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: hd[0], y: hd[1], button: 'left', clickCount: 1 });
  for (let k = 1; k <= 8; k++) await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: hd[0] - k * (L.w < 600 ? 20 : 30), y: hd[1], buttons: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: hd[0] - 8 * (L.w < 600 ? 20 : 30), y: hd[1], button: 'left', clickCount: 1 });
  await sleep(500);
  const leftSplit = await evaluate(`document.querySelector('${SCENE}').style.getPropertyValue('--split')`);
  await evaluate(PROBE);
  await click(await cardSpot());
  await waitFor('Boolean(window.__h.frame)', 8000);
  await vtOver();
  h = await evaluate('window.__h');
  check(`${L.tag}: a click after the run has ended: the hero shows the ended state, the compare where it was left (${leftSplit})`, h.saved === 'done' && h.hero?.took === 'done' && h.hero.state === 'done' && h.hero.anims === 0 && h.hero.split === leftSplit && leftSplit !== '', h);
  // the compare drags in the hero, and does not navigate
  await sleep(300);
  const hh = await centre(`${SCENE} .compare__handle`);
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: hh[0], y: hh[1] });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: hh[0], y: hh[1], button: 'left', clickCount: 1 });
  for (let k = 1; k <= 6; k++) await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: hh[0] + k * 25, y: hh[1], buttons: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: hh[0] + 150, y: hh[1], button: 'left', clickCount: 1 });
  await sleep(500);
  const dragged = await hero(`({ split: s.style.getPropertyValue('--split'), path: location.pathname })`);
  check(`${L.tag}: the compare drags in the hero and does not navigate`, parseFloat(dragged.split) > parseFloat(leftSplit) + 0.2 && dragged.path === HERO, { leftSplit, dragged });

  // ---- 3. used once: a reload is the rest frame
  await send('Page.reload', { ignoreCache: true });
  await sleep(600);
  await waitFor(`document.readyState === 'complete' && Boolean(document.querySelector('${SCENE}'))`, 15000);
  const reload = await hero(`({ state: s.dataset.state, took: s.dataset.took ?? null, split: s.style.getPropertyValue('--split'), saved: sessionStorage.getItem('scene-handoff') })`);
  check(`${L.tag}: a reload of the case page does not jump into a run: the rest frame`, reload.took === null && reload.split === '' && reload.saved === null && ['rest', 'play'].includes(reload.state), reload);

  // ---- 4. saved values for the other layout are ignored (and the same values for this layout are used)
  for (const lay of [L.tag === 'd' ? 'm' : 'd', L.tag]) {
    await evaluate(`sessionStorage.setItem('scene-handoff', JSON.stringify({ name: 'checkout', to: '${HERO}', layout: '${lay}', at: Date.now(), state: 'done', compare: { split: '-0.2', classes: ['is-touched', 'shows-after'], range: '0' } })); 1`);
    await load(HERO);
    await sleep(200);
    const r = await hero(`({ state: s.dataset.state, took: s.dataset.took ?? null, split: s.style.getPropertyValue('--split') })`);
    if (lay !== L.tag) check(`${L.tag}: saved values for the other layout are ignored: the rest frame`, r.took === null && r.split === '', r);
    else check(`${L.tag}: the same values saved for this layout are used`, r.took === 'done' && r.split === '-0.2', r);
  }

  // ---- 5. a direct load: the rest frame at first paint, then it plays once
  await load(HERO);
  const first = await hero(`({ state: s.dataset.state, anims: s.getAnimations({ subtree: true }).filter((a) => !(a instanceof CSSTransition)).length, split: getComputedStyle(s).getPropertyValue('--split').trim() })`);
  const plays = await waitFor(`document.querySelector('${SCENE}').dataset.state === 'play'`, 6000);
  check(`${L.tag}: a direct load is the rest frame (the compare), then plays once`, ['rest', 'play'].includes(first.state) && first.split === '0.5' && plays, { first, plays });
  if (L.tag === 'd') sheet.direct = await shot(`${L.tag}-direct.jpg`);

  // a click on the hero navigates nowhere (on its empty side, and on the phone)
  const pr = await evaluate(`(() => { const r = document.querySelector('.case__panel').getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; })()`);
  await click([pr[0] + 12, pr[1] + pr[3] * 0.5]);
  await click(await centre(`${SCENE} .phone`));
  await sleep(900);
  check(`${L.tag}: a click on the hero navigates nowhere`, (await evaluate('location.pathname')) === HERO);

  // no caption louder than the headline
  const sizes = await evaluate(`(() => { const h1 = parseFloat(getComputedStyle(document.querySelector('h1')).fontSize); const caps = [...document.querySelectorAll('${SCENE} .slabel, ${SCENE} .chip, ${SCENE} .cap')].map((e) => parseFloat(getComputedStyle(e).fontSize)); return { h1, max: Math.max(...caps) }; })()`);
  check(`${L.tag}: no type in the hero is larger than the headline`, sizes.max <= sizes.h1, sizes);
  const pair = await evaluate(`(() => { const p = document.querySelector('.case__panel'); return { phones: p.querySelectorAll('img[src*="checkout-design"], img[srcset*="checkout-design"]').length, label: p.textContent.includes('126 usability tests') }; })()`);
  check(`${L.tag}: the hero shows neither the two tested designs nor their label`, pair.phones === 0 && !pair.label, pair);

  // ---- 6. reduced motion: the rest frame only, even with values saved
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await evaluate(`sessionStorage.setItem('scene-handoff', JSON.stringify({ name: 'checkout', to: '${HERO}', layout: '${L.tag}', at: Date.now(), state: 'done', compare: { split: '-0.2', classes: [], range: '0' } })); 1`);
  await load(HERO);
  await sleep(2500);
  const rm = await hero(`({ state: s.dataset.state, took: s.dataset.took ?? null, anims: s.getAnimations({ subtree: true }).filter((a) => !(a instanceof CSSTransition)).length })`);
  check(`${L.tag}: reduced motion: the rest frame only`, rm.state === 'rest' && rm.took === null && rm.anims === 0, rm);
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await evaluate(`sessionStorage.removeItem('scene-handoff'); 1`);
}

// ---- 7. no Web Animations API: the served rest frame, nothing throws
await viewport(1440, 900, 1, false);
const before = errors.length;
const { identifier } = await send('Page.addScriptToEvaluateOnNewDocument', { source: 'Element.prototype.animate = undefined;' });
await load(HERO);
await sleep(2500);
const noWaapi = await hero(`({ state: s.dataset.state, ready: s.dataset.ready ?? null, split: getComputedStyle(s).getPropertyValue('--split').trim() })`);
await load('/');
await sleep(1500);
await toCover();
await sleep(2000);
const noWaapiCover = await hero(`({ state: s.dataset.state, ready: s.dataset.ready ?? null })`);
await send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
check('without the Web Animations API the served rest frame stays (hero and cover) and nothing throws', noWaapi.state === 'rest' && noWaapi.ready === null && noWaapi.split === '0.5' && noWaapiCover.state === 'rest' && errors.length === before, { noWaapi, noWaapiCover, errors: errors.slice(before) });

// ---- 8. the way back, at 1440 x 900 (the hero hands its run to the cover)
await viewport(1440, 900, 1, false);
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
/** the hero playing, past `at` ms of its run (lead-in not counted; negative: inside the lead-in) */
const heroAt = async (at) => {
  await load(HERO);
  return waitFor(`(() => { const s = document.querySelector('${SCENE}'); return s.dataset.state === 'play' && s.scene.time - s.scene.lead > ${at}; })()`, 30000);
};
const goBack = async () => {
  await evaluate(BACK);
  await click(await centre('.case__back'));
  await waitFor('Boolean(window.__b)', 10000);
  await vtOver();
  await sleep(300);
  return { b: await evaluate('window.__b'), bh: await evaluate('window.__bh'), land: await landing() };
};
// the landing page puts the cover's card label at 93 px in a 1440 x 900 window (check-landing.mjs)
const landed = (land) => land.top === 93;
for (const at of [2500, 15600]) {
  const reached = await heroAt(at);
  const { b, bh, land } = await goBack();
  const d = backDrift(bh, b);
  check(`back: mid-run at ${at / 1000} s, the cover carries on (drift ${d} ms) and lands on its snap stop`, reached && bh?.saved === 'play' && b.took === 'play' && b.state === 'play' && Math.abs(d) <= 60 && landed(land) && b.left === null, { bh, b, land });
}
{
  // the opening pause: still in the lead-in, which goes on in the cover
  await load(HERO);
  const inLead = await waitFor(`(() => { const s = document.querySelector('${SCENE}'); return s.dataset.state === 'play' && s.scene.time < s.scene.lead - 150; })()`, 10000);
  const { b, bh, land } = await goBack();
  const d = backDrift(bh, b);
  check(`back: in the opening pause, the cover carries the pause on (drift ${d} ms), then the run`, inLead && b.took === 'play' && b.state === 'play' && Math.abs(d) <= 60 && b.time < 2500 && landed(land), { bh, b, land });
}
{
  // ended in the hero, the compare moved: the cover is ended too, the compare as left, one run in all
  const reached = await heroAt(500);
  await evaluate(`(() => { document.querySelector('${SCENE}').getAnimations({ subtree: true }).forEach((a) => { if (!(a instanceof CSSTransition)) a.finish(); }); document.querySelector('.case__panel').getAnimations().forEach((a) => a.finish()); return 1; })()`);
  await waitFor(`document.querySelector('${SCENE}').dataset.state === 'done'`, 4000);
  await sleep(400);
  const hd = await centre(`${SCENE} .compare__handle`);
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: hd[0], y: hd[1] });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: hd[0], y: hd[1], button: 'left', clickCount: 1 });
  for (let k = 1; k <= 6; k++) await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: hd[0] + k * 25, y: hd[1], buttons: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: hd[0] + 150, y: hd[1], button: 'left', clickCount: 1 });
  await sleep(400);
  const split = await evaluate(`document.querySelector('${SCENE}').style.getPropertyValue('--split')`);
  const { b, land } = await goBack();
  await sleep(1500);
  const later = await evaluate(`document.querySelector('${SCENE}').dataset.state`);
  check(`back: ended in the hero, the cover is ended with the compare as left (${split}), one run in all, and does not start again`, reached && b.took === 'done' && b.state === 'done' && later === 'done' && b.split === split && split !== '' && b.runs === '1' && landed(land), { b, split, later, land });
}
{
  // the round trip cover, hero, cover counts as one run
  await load('/');
  await sleep(800);
  await toCover();
  await waitFor(`(() => { const s = document.querySelector('${SCENE}'); return s.dataset.state === 'play' && s.scene.time - s.scene.lead > 1500; })()`, 30000);
  await click(await cardSpot());
  await waitFor(`location.pathname === '${HERO}'`, 8000);
  await vtOver();
  await sleep(1500);
  const { b } = await goBack();
  // to the end of the run, quickly
  await evaluate(`(() => { document.querySelector('${SCENE}').getAnimations({ subtree: true }).forEach((a) => { if (!(a instanceof CSSTransition)) a.finish(); }); return 1; })()`);
  await waitFor(`document.querySelector('${SCENE}').dataset.state === 'done'`, 4000);
  const runs = await evaluate(`document.querySelector('${SCENE}').dataset.runs`);
  check(`back: the round trip cover, hero, cover plays on throughout and counts as one run`, b.took === 'play' && b.state === 'play' && runs === '1', { b, runs });
}
{
  // scrolled down the case study, the hero paused out of view: the page glides back
  // up before the swap (motion.ts, rewindToTop), the hero is in view again and plays
  // on from its pause, and the cover carries that on
  const reached = await heroAt(6000);
  await evaluate(`(() => { document.documentElement.style.scrollBehavior = 'auto'; scrollTo(0, 1400); return 1; })()`);
  await waitFor(`document.querySelector('${SCENE}').dataset.state === 'pause'`, 4000);
  await sleep(600);
  const paused = await evaluate(`document.querySelector('${SCENE}').scene.time`);
  const { b, bh, land } = await goBack();
  const d = backDrift(bh, b);
  check(`back: from further down (the hero paused at ${Math.round(paused)} ms): it plays on from its pause as the page glides up (${Math.round(bh?.time)} ms at the swap), and the cover carries that on (drift ${d} ms)`, reached && bh?.time >= paused - 1 && bh.time - paused < 800 && b.took === bh.saved && b.state === 'play' && Math.abs(d) <= 60 && landed(land), { paused, bh, b, land });
}
{
  // a run handed over paused (a hero that stays out of view to the end, as with a
  // back swipe the browser draws itself): the cover resumes from that very moment
  const reached = await heroAt(6000);
  await evaluate(`document.addEventListener('astro:before-swap', () => { const h = JSON.parse(sessionStorage.getItem('scene-handoff')); window.__pausedAt = h.pos; sessionStorage.setItem('scene-handoff', JSON.stringify({ ...h, state: 'pause' })); }, { once: true }); 1`);
  const { b, land } = await goBack();
  const pausedAt = await evaluate('window.__pausedAt');
  const resumed = b.time - pausedAt;
  check(`back: a run handed over paused (${Math.round(pausedAt)} ms): the cover resumes from that moment once in view (${Math.round(resumed)} ms on at its first running frame)`, reached && b.took === 'pause' && b.state === 'play' && resumed >= 0 && resumed < 100 && landed(land), { pausedAt, b, land });
}
for (const [what, data] of [
  ['stale values', `{ name: 'checkout', to: '/', layout: 'd', at: Date.now() - 20000, state: 'play', pos: 9000, lead: 300, beats: [], initial: {} }`],
  ['values for the other layout', `{ name: 'checkout', to: '/', layout: 'm', at: Date.now(), state: 'play', pos: 9000, lead: 300, beats: [], initial: {} }`],
]) {
  await load(HERO);
  await sleep(300);
  // the hero hands over as usual; its values are then made stale (or the other layout's) before the cover reads them
  await evaluate(`document.addEventListener('astro:before-swap', () => sessionStorage.setItem('scene-handoff', JSON.stringify(${data})), { once: true }); 1`);
  const { b, land } = await goBack();
  await sleep(1500);
  const later = await evaluate(`document.querySelector('${SCENE}').dataset.state`);
  check(`back: ${what}: the cover shows the ended compare, not the run from its start`, b.took === 'stale' && b.state === 'done' && later === 'done' && b.left === null && landed(land), { b, later, land });
}
{
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await load(HERO);
  await sleep(800);
  const { b } = await goBack();
  await sleep(1200);
  const later = await evaluate(`(() => { const s = document.querySelector('${SCENE}'); return { state: s.dataset.state, anims: s.getAnimations({ subtree: true }).filter((a) => !(a instanceof CSSTransition)).length }; })()`);
  check('back: reduced motion, the cover keeps its rest frame and nothing is saved', b.took === null && later.state === 'rest' && later.anims === 0 && b.left === null, { b, later });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
}

// ---- the hero's band (scripts/hero-band.mjs)
await (await import('./hero-band.mjs')).heroBand({ slug: 'checkout', wideAt: 15600, reaches: true, evaluate, send, sleep, waitFor, check });

check('no errors or warnings in the console', errors.length === 0, errors.slice(0, 6));
writeFileSync(OUT + 'sheet.json', JSON.stringify(sheet, null, 2));
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed · shots in ${OUT}`);
ws.close();
chrome.kill();
process.exit(failed ? 1 : 0);
