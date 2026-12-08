// Checks the LyRise case-study hero, which hosts the cover's scene and carries
// its run on across the view transition (cover-scene.ts, data-handoff), in a
// throwaway headless Chrome, at 1440 x 900 and at phone width. A copy of
// check-insights-hero.mjs with the LyRise scene, its moments and:
//  - a click on the cover mid-run at three moments (a phrase travelling into
//    candidate A's card, candidate C turning into a profile, the header
//    slimming); the hero plays on from the first frame after the swap within
//    60 ms, as one travelling piece (dev-lyrise-scene), with the lid already open
//    (never shown opening a second time);
//  - a click while the cover's lid is still opening: the hero's lid is open on
//    its first frame, on the bare alpha (no compare yet), and the scene plays once;
//  - a direct load opens on the bare alpha and the compare first shows at the
//    end; "Back to work" lands on the cover's compare, lid open, and the cover
//    plays again from it;
//  - the lead-in, the ended state with the compare carried (the 54% note gone
//    after a drag, shown when untouched), a reload, the other layout, a direct
//    load, reduced motion, no Web Animations, hero clicks, Replay, the drag and
//    "Back to work";
//  - the 54% note on the after half of the hero's screen at rest;
//  - the hero kit (typeface, colours) stays clear of every caption at 1344 and
//    1100 px panels and in the phone row;
//  - the hero shows nothing of the still panel (its screenshot, the comment);
//  - at 1728, 1440 and 1280 the whole candidate close-up shows both sides of
//    the lid (sampled every 100 ms) with no kit piece or Replay on the laptop,
//    and every caption is centred over the laptop in the beige tint.
// Usage: node scripts/check-lyrise-hero.mjs  (dev server on :4321)  ->  .check/lyrise-hero/
// Exits 1 if a check fails.
import { spawn, execFileSync } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';

const OUT = new URL('../.check/lyrise-hero/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const PORT = 9353;
const BASE = 'http://localhost:4321';
const HERO = '/work/lyrise/';
const chrome = spawn(
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  [
    '--headless=new',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${new URL('../.check/chrome-lyrise-hero/', import.meta.url).pathname}`,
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
const SCENE = '[data-scene=lyrise]';
// 'open' when the lid has no tilt (the open lid keeps a flat perspective matrix), else its transform
const LID = `((t) => { if (t === 'none') return 'open'; const m = t.match(/matrix3d\\(([^)]+)\\)/); if (!m) return t; const v = m[1].split(',').map(Number); return Math.abs(v[5] - 1) < 0.001 && Math.abs(v[6]) < 0.001 && Math.abs(v[9]) < 0.001 ? 'open' : t; })(getComputedStyle(document.querySelector('${SCENE} .laptop__lid')).transform)`;
const NOTE = `+getComputedStyle(document.querySelector('${SCENE} .note')).opacity`;
// the compare's furniture as drawn, the lowest of labels, bar, handle, pill and note (0: none of it shows)
const FURN = `(() => { const s = document.querySelector('${SCENE}'); const vis = (el) => { let o = 1; for (let n = el; n && n !== s.parentElement; n = n.parentElement) o *= +getComputedStyle(n).opacity; return o; }; const v = ['.lbl', '.compare__divider', '.compare__handle', '.compare__hint', '.note'].map((q) => vis(s.querySelector(q))); return { min: +Math.min(...v).toFixed(3), max: +Math.max(...v).toFixed(3), intro: s.classList.contains('is-intro') }; })()`;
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
  evaluate(`(() => { const r = document.querySelector('[data-cover=lyrise] .cover__panel').getBoundingClientRect(); return [r.x + 14, r.y + 14]; })()`);
const toCover = () =>
  evaluate(
    `(() => { document.documentElement.style.scrollBehavior = 'auto'; scrollTo(0, 0); document.getElementById('lyrise').scrollIntoView({ block: 'start' }); return scrollY; })()`,
  );
/** in-page probes: the cover's time just before the swap, the hero's just after,
 *  the hero's state a frame later and the transition's groups */
const PROBE = `(() => {
  window.__h = {};
  document.addEventListener('astro:before-swap', () => {
    const c = document.querySelector('${SCENE}');
    window.__h.cover = { time: c.scene?.time ?? null, now: performance.now(), state: c.dataset.state, open: c.classList.contains('is-open'), mounted: Boolean(c.scene) };
    try { window.__h.saved = JSON.parse(sessionStorage.getItem('scene-handoff'))?.state ?? null; } catch {}
  }, { once: true });
  document.addEventListener('astro:after-swap', () => {
    const h = document.querySelector('${SCENE}');
    window.__h.hero = { time: h.scene?.time ?? null, now: performance.now(), state: h.dataset.state, took: h.dataset.took ?? null, inHero: Boolean(h.closest('.case__panel')), anims: h.getAnimations({ subtree: true }).filter((a) => !(a instanceof CSSTransition) && !(a instanceof CSSAnimation)).length, split: h.style.getPropertyValue('--split'), left: sessionStorage.getItem('scene-handoff'), open: h.classList.contains('is-open') };
    requestAnimationFrame(() => {
      const g = document.getAnimations().map((a) => a.effect?.pseudoElement).filter((p) => p && p.includes('view-transition'));
      const scene = document.querySelector('${SCENE}');
      window.__h.frame = { state: scene.dataset.state, playState: scene.scene?.playState ?? null, groups: [...new Set(g)], newScene: getComputedStyle(document.documentElement, '::view-transition-new(dev-lyrise-scene)').animationName, lid: ${LID}, note: ${NOTE}, furn: ${FURN}, lidMoving: scene.querySelector('.laptop__lid').getAnimations().length };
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
const MARK = `(() => { window.__mark = 1; document.addEventListener('astro:before-preparation', () => { document.querySelector('[data-cover=lyrise] ${SCENE}').style.boxShadow = 'inset 0 0 0 40px #ff0000'; }, { once: true }); return 1; })()`;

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

  // ---- 1. a click mid-run: a phrase on its way into A's card, C turning into a profile, the header slimming
  await load('/');
  await sleep(800);
  await toCover();
  await waitFor(`Boolean(document.querySelector('${SCENE}').moments)`, 8000);
  const M = await evaluate(`document.querySelector('${SCENE}').moments`);
  const CLICKS = [[M.nameFlying, 'name'], [M.rowC, 'rowc'], [M.shellHeader, 'shell']];
  const LAST = CLICKS[2][0];
  for (const [at, tag] of CLICKS) {
    await load('/');
    await sleep(800);
    await toCover();
    const reached = await waitFor(`(() => { const s = document.querySelector('${SCENE}'); return s.dataset.state === 'play' && s.scene.time - s.scene.lead > ${at}; })()`, 45000);
    await evaluate(PROBE);
    const marked = tag === 'name';
    if (marked) await evaluate(MARK);
    const frames = [];
    if (!marked) frames.push(['before the click', await shot(`${L.tag}-click-${tag}-0.jpg`)]);
    await click(await centre(`[data-cover=lyrise] .cover__panel`));
    if (!marked) {
      // during the transition: as fast as screenshots come
      await waitFor('Boolean(window.__h.hero)', 8000);
      for (let i = 1; i <= 4; i++) frames.push([`during the move ${i}`, await shot(`${L.tag}-click-${tag}-${i}.jpg`)]);
    }
    await waitFor('Boolean(window.__h.frame)', 8000);
    let red = null;
    if (marked) {
      await waitFor('Boolean(window.__h.held)', 4000);
      await shot(`${L.tag}-held.jpg`);
      red = redShare(`${L.tag}-held.jpg`);
      await evaluate(`document.getAnimations().filter((a) => a.effect?.pseudoElement).forEach((a) => a.play()); window.__mark = 0; 1`);
    }
    await vtOver();
    if (!marked) frames.push(['just after', await shot(`${L.tag}-click-${tag}-5.jpg`)]);
    const h = await evaluate('window.__h');
    const drift = h.hero?.time != null && h.cover?.time != null ? Math.round(h.hero.time - (h.cover.time + (h.hero.now - h.cover.now))) : null;
    check(
      `${L.tag}: click mid-run at ${(at / 1000).toFixed(1)} s (${tag}): the hero plays on from the cover's moment (drift ${drift} ms), from the first frame after the swap, as one travelling piece, the lid open`,
      reached && h.cover?.state === 'play' && h.saved === 'play' && h.hero?.inHero && h.hero.took === 'play' && h.hero.anims > 0 && h.hero.left === null && drift !== null && Math.abs(drift) <= 60 && h.frame?.playState === 'running' && h.frame.groups.includes('::view-transition-group(dev-lyrise-scene)') && h.frame.newScene === 'none' && h.frame.lid === 'open' && h.frame.lidMoving === 0 && (red === null || red < 0.01),
      { reached, cover: h.cover, saved: h.saved, hero: h.hero, frame: { ...h.frame, groups: h.frame?.groups.filter((g) => g.includes('scene')) }, oldPictureRed: red },
    );
    if (frames.length) sheet[`${L.tag}-${tag}`] = frames;
    // the run carries on to its end in the hero, then rests with Replay
    if (at === LAST) {
      const done = await waitFor(`document.querySelector('${SCENE}').dataset.state === 'done'`, 20000);
      await sleep(500);
      const replayOn = await evaluate(`getComputedStyle(document.querySelector('${SCENE} [data-replay]')).opacity`);
      await click(await centre(`${SCENE} [data-replay]`));
      await sleep(400);
      const after = await hero(`({ state: s.dataset.state, path: location.pathname })`);
      check(`${L.tag}: the hero ends its run on the rest frame with Replay, and Replay plays it again in place`, done && replayOn === '1' && after.state === 'play' && after.path === HERO, { done, replayOn, after });
      // "Back to work" from mid-run: the cover carries the run on (cover-scene.ts, the hero's data-handoff="/"), the lid open, nothing left saved
      await sleep(3000);
      await evaluate(`window.__b = null; document.addEventListener('astro:after-swap', () => requestAnimationFrame(() => { const c = document.querySelector('${SCENE}'); window.__b = { state: c.dataset.state, took: c.dataset.took ?? null, anims: c.getAnimations({ subtree: true }).filter((a) => !(a instanceof CSSTransition) && !(a instanceof CSSAnimation)).length, inCover: Boolean(c.closest('.cover')), saved: sessionStorage.getItem('scene-handoff'), lid: ${LID}, lidMoving: c.querySelector('.laptop__lid').getAnimations().length, furn: ${FURN} }; }), { once: true }); 1`);
      await click(await centre('.case__back'));
      await waitFor('Boolean(window.__b)', 8000);
      const b = await evaluate('window.__b');
      check(`${L.tag}: "Back to work" from mid-run: the cover carries the run on (the lid open, no lid animation, not bare) and nothing is left saved`, b?.inCover && b.took === 'play' && b.state === 'play' && b.anims > 0 && b.saved === null && b.lid === 'open' && b.lidMoving === 0 && !b.furn.intro, b);
      // the run it carries on is the hero's (the Replay one, from the compare)
      const again = await waitFor(`document.querySelector('${SCENE}').dataset.state === 'play'`, 8000);
      const opening = await evaluate(`document.querySelector('${SCENE}').scene?.beats?.[0]?.[2] ?? null`);
      check(`${L.tag}: after going back the cover plays on the hero's run (the Replay-style opening, from the compare)`, again && /slides to the right end/.test(opening ?? ''), { again, opening });
      await sleep(1000);
    }
  }

  // ---- 2a. a click while the cover's lid is still opening (no run yet, nothing handed over)
  await load('/');
  await sleep(800);
  await evaluate(PROBE);
  await toCover();
  const opening = await waitFor(`document.querySelector('${SCENE}').classList.contains('is-open')`, 6000);
  await sleep(250);
  await click(await cardSpot());
  await waitFor('Boolean(window.__h.frame)', 8000);
  let h0 = await evaluate('window.__h');
  const heroPlays = await waitFor(`document.querySelector('${SCENE}').dataset.state === 'play'`, 4000);
  check(
    `${L.tag}: a click while the cover's lid is opening: the hero's lid is open on its first frame (not swung again) on the bare alpha, then the scene plays once`,
    opening && h0.cover?.mounted === false && h0.saved === null && h0.hero?.took === null && h0.frame?.lid === 'open' && h0.frame.lidMoving === 0 && h0.frame.furn.intro && h0.frame.furn.max < 0.01 && heroPlays,
    { opening, cover: h0.cover, saved: h0.saved, hero: h0.hero, frame: { ...h0.frame, groups: undefined }, heroPlays },
  );

  // ---- 2. a click in the lead-in, and after the run has ended
  await load('/');
  await sleep(800);
  await toCover();
  await waitFor(`(() => { const s = document.querySelector('${SCENE}'); return s.dataset.state === 'play' && s.scene.time < s.scene.lead - 450; })()`, 8000);
  await evaluate(PROBE);
  await click(await cardSpot());
  await waitFor('Boolean(window.__h.frame)', 8000);
  let h = await evaluate('window.__h');
  let drift = h.hero?.time != null && h.cover?.time != null ? Math.round(h.hero.time - (h.cover.time + (h.hero.now - h.cover.now))) : null;
  check(`${L.tag}: a click in the lead-in carries the lead-in on (drift ${drift} ms), the lid open`, h.saved === 'play' && h.hero?.took === 'play' && drift !== null && Math.abs(drift) <= 60 && h.frame?.lid === 'open', h);

  await load('/');
  await sleep(800);
  await toCover();
  // let the run play to its end, quickly: jump the cover's tracks to their last frame
  await waitFor(`document.querySelector('${SCENE}').dataset.state === 'play'`, 8000);
  await evaluate(`(() => { const s = document.querySelector('${SCENE}'); s.getAnimations({ subtree: true }).forEach((a) => { if (!(a instanceof CSSTransition)) a.finish(); }); return 1; })()`);
  await waitFor(`document.querySelector('${SCENE}').dataset.state === 'done'`, 4000);
  // an untouched ended cover: the hero shows the ended state with the 54% note
  await evaluate(PROBE);
  await click(await cardSpot());
  await waitFor('Boolean(window.__h.frame)', 8000);
  await vtOver();
  const untouched = await evaluate('window.__h');
  const noteThere = await evaluate(NOTE);
  check(`${L.tag}: a click on the ended, untouched cover: the hero shows the ended state with the 54% note and the pill`, untouched.saved === 'done' && untouched.hero?.took === 'done' && untouched.hero.state === 'done' && noteThere > 0.99 && (await evaluate(`+getComputedStyle(document.querySelector('${SCENE} .compare__hint')).opacity`)) > 0.99, { hero: untouched.hero, noteThere });
  await load('/');
  await sleep(800);
  await toCover();
  await waitFor(`document.querySelector('${SCENE}').dataset.state === 'play'`, 8000);
  await evaluate(`(() => { const s = document.querySelector('${SCENE}'); s.getAnimations({ subtree: true }).forEach((a) => { if (!(a instanceof CSSTransition)) a.finish(); }); return 1; })()`);
  await waitFor(`document.querySelector('${SCENE}').dataset.state === 'done'`, 4000);
  // the visitor drags the handle to the far left, then opens the case study
  const hd = await centre(`[data-cover=lyrise] .compare__handle`);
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
  const noteGone = await evaluate(NOTE);
  check(`${L.tag}: a click after the run has ended and a drag: the hero shows the ended state, the compare where it was left (${leftSplit}) and the 54% note gone`, h.saved === 'done' && h.hero?.took === 'done' && h.hero.state === 'done' && h.hero.anims === 0 && h.hero.split === leftSplit && leftSplit !== '' && noteGone < 0.01, { ...h, noteGone });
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
    await evaluate(`sessionStorage.setItem('scene-handoff', JSON.stringify({ name: 'lyrise', to: '${HERO}', layout: '${lay}', at: Date.now(), state: 'done', compare: { split: '-0.2', classes: ['is-touched', 'shows-after'], range: '0' } })); 1`);
    await load(HERO);
    // on a direct load the scene mounts once the lid has swung (about 1.4 s)
    await waitFor(`Boolean(document.querySelector('${SCENE}').scene)`, 6000);
    await sleep(100);
    const r = await hero(`({ state: s.dataset.state, took: s.dataset.took ?? null, split: s.style.getPropertyValue('--split') })`);
    if (lay !== L.tag) check(`${L.tag}: saved values for the other layout are ignored: the rest frame`, r.took === null && r.split === '', r);
    else check(`${L.tag}: the same values saved for this layout are used`, r.took === 'done' && r.split === '-0.2', r);
  }

  // ---- 5. a direct load: the rest frame at first paint, then it plays once
  await evaluate(`sessionStorage.removeItem('scene-handoff'); 1`);
  await load(HERO);
  const first = await hero(`({ state: s.dataset.state, anims: s.getAnimations({ subtree: true }).filter((a) => !(a instanceof CSSTransition) && !(a instanceof CSSAnimation)).length, split: getComputedStyle(s).getPropertyValue('--split').trim(), furn: ${FURN} })`);
  // none of the compare until the run has started
  const shownBefore = [];
  for (const t0 = Date.now(); Date.now() - t0 < 6000; ) {
    const f = await hero(`({ st: s.dataset.state, f: ${FURN} })`);
    if (f.st === 'play') break;
    if (f.f.max > 0.01) shownBefore.push(f);
    await sleep(60);
  }
  const plays = await waitFor(`document.querySelector('${SCENE}').dataset.state === 'play'`, 8000);
  const endF = await (async () => { await waitFor(`document.querySelector('${SCENE}').dataset.state === 'play'`, 8000); await evaluate(`(() => { const s = document.querySelector('${SCENE}'); s.getAnimations({ subtree: true }).forEach((a) => { if (!(a instanceof CSSTransition) && !(a instanceof CSSAnimation)) a.finish(); }); return 1; })()`); await waitFor(`document.querySelector('${SCENE}').dataset.state === 'done'`, 4000); await sleep(400); return evaluate(FURN); })();
  check(`${L.tag}: a direct load opens on the bare alpha (no compare until the run), plays once, and ends on the whole compare`, first.state === 'rest' && first.furn.intro && first.furn.max < 0.01 && first.split === '1.2' && shownBefore.length === 0 && plays && endF.min > 0.99 && !endF.intro, { first, shownBefore: shownBefore.slice(0, 2), plays, endF });
  if (L.tag === 'd') sheet.direct = await shot(`${L.tag}-direct.jpg`);

  // a click on the hero navigates nowhere (on its empty side, and on the phone)
  const pr = await evaluate(`(() => { const r = document.querySelector('.case__panel').getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; })()`);
  await click([pr[0] + 12, pr[1] + pr[3] * 0.5]);
  await click(await centre(`${SCENE} .laptop__base`));
  await sleep(900);
  check(`${L.tag}: a click on the hero navigates nowhere`, (await evaluate('location.pathname')) === HERO);

  // no caption louder than the headline
  const sizes = await evaluate(`(() => { const h1 = parseFloat(getComputedStyle(document.querySelector('h1')).fontSize); const caps = [...document.querySelectorAll('${SCENE} .slabel, ${SCENE} .chip, ${SCENE} .cap')].map((e) => parseFloat(getComputedStyle(e).fontSize)); return { h1, max: Math.max(...caps) }; })()`);
  check(`${L.tag}: no type in the hero is larger than the headline`, sizes.max <= sizes.h1, sizes);
  const still = await evaluate(`(() => { const p = document.querySelector('.case__panel'); return { imgs: p.querySelectorAll('img').length, comment: p.querySelectorAll('.lyrise-comment').length }; })()`);
  check(`${L.tag}: the hero shows nothing of the still panel (its screenshot, the comment)`, still.imgs === 0 && still.comment === 0, still);

  // ---- 6. reduced motion: the rest frame only, even with values saved
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await evaluate(`sessionStorage.setItem('scene-handoff', JSON.stringify({ name: 'lyrise', to: '${HERO}', layout: '${L.tag}', at: Date.now(), state: 'done', compare: { split: '-0.2', classes: [], range: '0' } })); 1`);
  await load(HERO);
  await sleep(2500);
  const rm = await hero(`({ state: s.dataset.state, took: s.dataset.took ?? null, anims: s.getAnimations({ subtree: true }).filter((a) => !(a instanceof CSSTransition) && !(a instanceof CSSAnimation)).length })`);
  check(`${L.tag}: reduced motion: the rest frame only`, rm.state === 'rest' && rm.took === null && rm.anims === 0, rm);
  // at rest: the laptop centred in the panel, the lid open, the 54% note on the after half
  const rest = await evaluate(`(() => {
    const p = document.querySelector('.case__panel').getBoundingClientRect();
    const root = document.querySelector('${SCENE}');
    const f = root.querySelector('.laptop').getBoundingClientRect();
    const s = root.querySelector('.laptop__screen').getBoundingClientRect();
    const n = root.querySelector('.note').getBoundingClientRect();
    const hd = root.querySelector('.compare__handle').getBoundingClientRect();
    return { off: +(f.x + f.width / 2 - (p.x + p.width / 2)).toFixed(1), lid: ${LID}, note: +getComputedStyle(root.querySelector('.note')).opacity, fromBar: Math.round(n.left - (hd.left + hd.width / 2)), inRight: Math.round(s.right - n.right), inBottom: Math.round(s.bottom - n.bottom) };
  })()`);
  check(`${L.tag}: at rest the laptop is centred in the hero panel, the lid open, the 54% note on the after half`, Math.abs(rest.off) <= 1 && rest.lid === 'open' && rest.note > 0.99 && rest.fromBar >= 6 && rest.inRight >= 4 && rest.inBottom >= 3, rest);
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await evaluate(`sessionStorage.removeItem('scene-handoff'); 1`);
}

// ---- 8. the hero kit clears every caption: 1344 and 1100 px panels, and the phone row
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
await viewport(1440, 900, 1, false);
await load(HERO);
const gutter = await evaluate(`1440 - document.querySelector('.case__panel').getBoundingClientRect().width`);
for (const [w, mobile, tag] of [[1440, false, '1344'], [1100 + gutter, false, '1100'], [390, true, 'phone row']]) {
  await viewport(w, 900, 1, mobile);
  await load(HERO);
  await sleep(400);
  const r = await evaluate(`(() => {
    const box = (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, r: r.right, b: r.bottom }; };
    const hit = (a, b) => a.x < b.r && b.x < a.r && a.y < b.b && b.y < a.b;
    const panel = document.querySelector('.case__panel').getBoundingClientRect().width;
    const canvas = box(document.querySelector('${SCENE}'));
    const kit = [...document.querySelectorAll('.case__panel .kit__item, .case__panel .kit__note')].filter((e) => e.getClientRects().length).map((e) => ({ k: e.className.split(' ')[1], ...box(e) }));
    const caps = [...document.querySelectorAll('${SCENE} .slabel')].map((e) => ({ k: e.dataset.k, ...box(e) }));
    const clashes = [];
    for (const c of caps) for (const k of kit) if (hit(c, k)) clashes.push(c.k + ' x ' + k.k);
    const outside = caps.filter((c) => c.x < canvas.x - 0.5 || c.r > canvas.r + 0.5 || c.y < canvas.y - 0.5 || c.b > canvas.b + 0.5).map((c) => c.k);
    return { panel: Math.round(panel), kit: kit.length, caps: caps.length, clashes, outside };
  })()`);
  check(`the hero kit stays clear of every caption (${tag}, panel ${r.panel} px)`, r.kit >= 2 && r.caps === 4 && r.clashes.length === 0 && r.outside.length === 0, r);
  await shot(`kit-${tag.replace(' ', '-')}.jpg`);
}
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });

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

// ---- 9. the close-up in the hero shows the lid's sides, every 100 ms of it, and
// nothing of the kit or Replay is on the laptop; the captions sit centred over it
for (const [w, h] of [[1728, 1117], [1440, 900], [1280, 800]]) {
  await viewport(w, h, 1, false);
  await load('/work/lyrise/?cover=lyrise&beat=0');
  await waitFor(`document.querySelector('${SCENE}').dataset.state === 'frozen' && Boolean(document.querySelector('${SCENE}').lyriseSpec)`, 12000);
  await sleep(600);
  const [cs, cl] = await hero('s.scene.beats[2]');
  const SEEK = (t) => `(() => { const s = document.querySelector('${SCENE}'); const p = s.closest('.case__panel'); for (const a of [...s.getAnimations({ subtree: true }), ...p.getAnimations()].filter((a) => a.timeline === document.timeline && !(a instanceof CSSAnimation) && !(a instanceof CSSTransition))) a.currentTime = s.lyriseSpec.leadMs + ${t}; return 1; })()`;
  const rows = [];
  for (let t = cs; t <= cs + cl; t += 100) {
    await evaluate(SEEK(t));
    rows.push(
      await evaluate(`(() => {
        const s = document.querySelector('${SCENE}');
        const p = s.closest('.case__panel').getBoundingClientRect();
        const lid = s.querySelector('.laptop__lid').getBoundingClientRect();
        const vis = (e) => { let o = 1; for (let n = e; n && n !== document.body; n = n.parentElement) o *= +getComputedStyle(n).opacity; return o; };
        const hit = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
        const lap = { left: lid.left, right: lid.right, top: lid.top, bottom: s.querySelector('.laptop__base').getBoundingClientRect().bottom };
        const on = [...document.querySelectorAll('.case__panel .kit > *'), s.querySelector('.replay')].filter((e) => e.getClientRects().length && vis(e) > 0.05 && hit(e.getBoundingClientRect(), lap)).map((e) => e.className.split(' ')[0]);
        return { t: ${t}, l: Math.round(lid.left - p.left), r: Math.round(p.right - lid.right), on };
      })()`),
    );
  }
  const minL = Math.min(...rows.map((r) => r.l));
  const minR = Math.min(...rows.map((r) => r.r));
  const covered = rows.filter((r) => r.on.length);
  check(
    `${w}: the whole close-up (${cs / 1000} to ${(cs + cl) / 1000} s) shows both sides of the lid inside the hero panel, and no kit piece or Replay sits on the laptop`,
    rows.length > 50 && minL >= 8 && minR >= 8 && covered.length === 0,
    { samples: rows.length, leftGap: minL, rightGap: minR, covered: covered.slice(0, 3) },
  );
  // the captions: centred over the laptop, in the beige tint
  const caps = [];
  const runMs = await hero('s.scene.total');
  for (let t = 0; t <= runMs; t += 250) {
    await evaluate(SEEK(t));
    caps.push(
      ...(await evaluate(`(() => {
        const s = document.querySelector('${SCENE}');
        const lap = s.querySelector('.laptop').getBoundingClientRect();
        return [...s.querySelectorAll('.slabel')].filter((e) => +getComputedStyle(e).opacity > 0.05).map((e) => { const r = e.getBoundingClientRect(); return { k: e.dataset.k, off: Math.abs((r.left + r.right) / 2 - (lap.left + lap.right) / 2), color: getComputedStyle(e).color }; });
      })()`)),
    );
  }
  check(
    `${w}: every caption in the hero is centred over the laptop within 2 px, in #594a22`,
    new Set(caps.map((c) => c.k)).size === 4 && caps.every((c) => c.off <= 2 && c.color === 'rgb(89, 74, 34)'),
    { seen: caps.length, worst: Math.max(...caps.map((c) => c.off)).toFixed(1), colors: [...new Set(caps.map((c) => c.color))] },
  );
}

// ---- the hero's band (scripts/hero-band.mjs)
await (await import('./hero-band.mjs')).heroBand({ slug: 'lyrise', wideAt: 4000, reaches: true, evaluate, send, sleep, waitFor, check });

check('no errors or warnings in the console', errors.length === 0, errors.slice(0, 6));
writeFileSync(OUT + 'sheet.json', JSON.stringify(sheet, null, 2));
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed · shots in ${OUT}`);
ws.close();
chrome.kill();
process.exit(failed ? 1 : 0);
