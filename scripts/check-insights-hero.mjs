// Checks the Insights case-study hero, which hosts the cover's scene and carries
// its run on across the view transition (cover-scene.ts, data-handoff), in a
// throwaway headless Chrome, at 1440 x 900 and at phone width. A copy of
// check-hero.mjs (Checkout's) with the Insights scene, its moments and:
//  - a click on the cover mid-run at five moments: in the middle of the turn in,
//    the rename, the picker bar's dust, in the middle of the lean back and the
//    bottom bar's dust; the hero plays on from the first frame after
//    the swap within 60 ms, as one travelling piece (dev-insights-scene), and
//    mid-dust the hero's dust canvas is drawing on that first frame with the old
//    bar already off; mid-turn and mid-lean the hero's first frame has the
//    phone's pose and the camera's scale of the cover's last frame;
//  - "Back to work" in the middle of the stand-up and turn on the bottom bar:
//    the cover's first frame has the hero's pose and camera, and plays on;
//  - the lead-in, the ended state with the compare carried, a reload, the other
//    layout, a direct load, reduced motion, no Web Animations, hero clicks,
//    Replay, the drag and "Back to work", as for Checkout;
//  - the hero kit (interviews, typeface, colours) stays clear of every caption,
//    or has faded (data-wide) while that caption is on view
//    at 1344 and 1100 px panels and in the phone row;
//  - the hero shows neither of the still panel's screenshots.
// Usage: node scripts/check-insights-hero.mjs  (dev server on :4321)  ->  .check/insights-hero/
// Exits 1 if a check fails.
import { spawn, execFileSync } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';

const OUT = new URL('../.check/insights-hero/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const PORT = 9352;
const BASE = 'http://localhost:4321';
const HERO = '/work/insights/';
const chrome = spawn(
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  [
    '--headless=new',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${new URL('../.check/chrome-insights-hero/', import.meta.url).pathname}`,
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
const SCENE = '[data-scene=insights]';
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
  evaluate(`(() => { const r = document.querySelector('[data-cover=insights] .cover__panel').getBoundingClientRect(); return [r.x + 14, r.y + 14]; })()`);
const toCover = () =>
  evaluate(
    `(() => { document.documentElement.style.scrollBehavior = 'auto'; scrollTo(0, 0); document.getElementById('insights').scrollIntoView({ block: 'start' }); return scrollY; })()`,
  );
/** in-page probes: the cover's time just before the swap, the hero's just after,
 *  the hero's state a frame later and the transition's groups */
const PROBE = `(() => {
  window.__h = {};
  // the phone's pose (turn, lean in degrees) and the camera's scale
  window.__pose = (root) => {
    const m = (k) => new DOMMatrix(getComputedStyle(root.querySelector('[data-k=' + k + ']')).transform);
    const t = m('phoneT'), b = m('phoneB');
    const deg = (v) => Math.round((v * 180) / Math.PI * 100) / 100;
    return { turn: deg(Math.atan2(-t.m13, t.m11)), lean: deg(Math.atan2(b.m23, b.m22)), cam: Math.round(m('cam').a * 1000) / 1000 };
  };
  // each dust canvas: its clock, and how much of it is drawn (sampled alpha)
  window.__dust = (root) => Object.fromEntries(['dust', 'pdust'].map((k) => {
    const c = root.querySelector('.cmp-after canvas[data-' + k + ']');
    const ctx = c.getContext('2d');
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let ink = 0;
    for (let i = 3; i < d.length; i += 4 * 7) if (d[i] > 0) ink++;
    return [k, { t: +parseFloat(getComputedStyle(c).getPropertyValue('--dust')).toFixed(3), ink, old: k === 'pdust' ? getComputedStyle(root.querySelector('.cmp-after [data-k=pickOld]')).opacity : null }];
  }));
  document.addEventListener('astro:before-swap', () => {
    const c = document.querySelector('${SCENE}');
    window.__h.cover = { time: c.scene.time, now: performance.now(), state: c.dataset.state, dust: window.__dust(c), pose: window.__pose(c) };
    try { window.__h.saved = JSON.parse(sessionStorage.getItem('scene-handoff'))?.state ?? null; } catch {}
  }, { once: true });
  document.addEventListener('astro:after-swap', () => {
    const h = document.querySelector('${SCENE}');
    window.__h.hero = { time: h.scene.time, now: performance.now(), state: h.dataset.state, took: h.dataset.took ?? null, inHero: Boolean(h.closest('.case__panel')), anims: h.getAnimations({ subtree: true }).length, split: h.style.getPropertyValue('--split'), left: sessionStorage.getItem('scene-handoff') };
    requestAnimationFrame(() => {
      const g = document.getAnimations().map((a) => a.effect?.pseudoElement).filter((p) => p && p.includes('view-transition'));
      const scene = document.querySelector('${SCENE}');
      window.__h.frame = { state: scene.dataset.state, playState: scene.scene.playState, groups: [...new Set(g)], newScene: getComputedStyle(document.documentElement, '::view-transition-new(dev-insights-scene)').animationName, dust: window.__dust(scene), pose: window.__pose(scene), now: performance.now(), run: scene.scene.time - scene.scene.lead };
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
const MARK = `(() => { window.__mark = 1; document.addEventListener('astro:before-preparation', () => { document.querySelector('[data-cover=insights] ${SCENE}').style.boxShadow = 'inset 0 0 0 40px #ff0000'; }, { once: true }); return 1; })()`;

/** the phone's pose and the camera's scale at a moment of the run, frozen on the cover */
const poseAt = async (run) => {
  if (!Number.isFinite(run)) return null;
  await load(`/?cover=insights&at=${Math.round(run)}`);
  await waitFor(`document.querySelector('${SCENE}')?.dataset.state === 'frozen'`, 10000);
  await evaluate(PROBE);
  return evaluate(`window.__pose(document.querySelector('${SCENE}'))`);
};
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

  // ---- 1. a click mid-run: the rename, the picker bar's dust, the bottom bar's dust
  await load('/');
  const M = await evaluate(`document.querySelector('${SCENE}').moments`);
  const B = await evaluate(`document.querySelector('${SCENE}').scene.beats`);
  // mid-turn (the turn in to the header) and mid-lean (the reorder's lie back)
  const CLICKS = [[B[1][0] + 150, 'turn'], [4200, null], [M.pickerDustMid, 'pdust'], [B[3][0] + 500, 'lean'], [M.dustMid, 'dust']];
  const LAST = CLICKS[4][0];
  for (const [at, dusting] of CLICKS) {
    await load('/');
    await sleep(800);
    await toCover();
    const reached = await waitFor(`(() => { const s = document.querySelector('${SCENE}'); return s.dataset.state === 'play' && s.scene.time - s.scene.lead > ${at}; })()`, 40000);
    await evaluate(PROBE);
    if (dusting === null) await evaluate(MARK);
    const frames = [];
    if (dusting) frames.push(['before the click', await shot(`${L.tag}-click-${dusting ?? 'name'}-0.jpg`)]);
    await click(await centre(`[data-cover=insights] .cover__panel`));
    if (dusting) {
      // during the transition: as fast as screenshots come
      await waitFor('Boolean(window.__h.hero)', 8000);
      for (let i = 1; i <= 4; i++) frames.push([`during the move ${i}`, await shot(`${L.tag}-click-${dusting ?? 'name'}-${i}.jpg`)]);
    }
    await waitFor('Boolean(window.__h.frame)', 8000);
    let red = null;
    if (dusting === null) {
      await waitFor('Boolean(window.__h.held)', 4000);
      await shot(`${L.tag}-held.jpg`);
      red = redShare(`${L.tag}-held.jpg`);
      await evaluate(`document.getAnimations().filter((a) => a.effect?.pseudoElement).forEach((a) => a.play()); window.__mark = 0; 1`);
    }
    await vtOver();
    if (dusting) frames.push(['just after', await shot(`${L.tag}-click-${dusting ?? 'name'}-5.jpg`)]);
    const h = await evaluate('window.__h');
    const drift = h.hero && h.cover ? Math.round(h.hero.time - (h.cover.time + (h.hero.now - h.cover.now))) : null;
    check(
      `${L.tag}: click mid-run at ${at / 1000} s: the hero plays on from the cover's moment (drift ${drift} ms), from the first frame after the swap, as one travelling piece`,
      reached && h.cover?.state === 'play' && h.saved === 'play' && h.hero?.inHero && h.hero.took === 'play' && h.hero.anims > 0 && h.hero.left === null && Math.abs(drift) <= 60 && h.frame?.playState === 'running' && h.frame.groups.includes('::view-transition-group(dev-insights-scene)') && h.frame.newScene === 'none' && (red === null || red < 0.01),
      { reached, cover: h.cover, saved: h.saved, hero: h.hero, frame: { ...h.frame, groups: h.frame?.groups.filter((g) => g.includes('scene')) }, oldPictureRed: red },
    );
    if (dusting === 'turn' || dusting === 'lean') {
      // the pose carries over: the hero's first frame has the pose and camera
      // of the run at its own moment (the same moment, frozen), mid-move
      const a = h.cover?.pose, z = h.frame?.pose;
      const want = await poseAt(h.frame?.run);
      const ok = a && z && want && Math.abs(z.turn - want.turn) <= 1 && Math.abs(z.lean - want.lean) <= 1.5 && Math.abs(z.cam - want.cam) <= 0.02 && (dusting === 'turn' ? z.turn < -1 && z.turn > -29 : z.lean > 2 && z.lean < 49);
      check(`${L.tag}: click in the middle of the ${dusting === 'turn' ? 'turn in' : 'lean back'}: the hero's first frame has the run's pose and camera at that moment`, ok, { cover: a, hero: z, frozenAtThatMoment: want, run: Math.round(h.frame?.run) });
    } else if (dusting) {
      const was = h.cover?.dust?.[dusting];
      const now = h.frame?.dust?.[dusting];
      check(
        `${L.tag}: click mid-dust (${dusting === 'pdust' ? 'the picker bar' : 'the bottom bar'}): the hero's dust canvas draws the moment on its first frame${dusting === 'pdust' ? ', the old bar already off' : ''}`,
        was && now && was.t > 0 && was.t < 1 && now.t >= was.t && now.t < 1 && now.ink > 50 && (dusting !== 'pdust' || now.old === '0'),
        { cover: was, hero: now },
      );
    }
    if (dusting) sheet[`${L.tag}-${dusting}`] = frames;
    // the run carries on to its end in the hero, then rests with Replay
    if (at === LAST) {
      const done = await waitFor(`document.querySelector('${SCENE}').dataset.state === 'done'`, 15000);
      await sleep(500);
      const replayOn = await evaluate(`getComputedStyle(document.querySelector('${SCENE} [data-replay]')).opacity`);
      await click(await centre(`${SCENE} [data-replay]`));
      await sleep(400);
      const after = await hero(`({ state: s.dataset.state, path: location.pathname })`);
      check(`${L.tag}: the hero ends its run on the rest frame with Replay, and Replay plays it again in place`, done && replayOn === '1' && after.state === 'play' && after.path === HERO, { done, replayOn, after });
      // "Back to work" from mid-run: the cover carries the run on (cover-scene.ts, the hero's data-handoff="/"), nothing left saved
      await sleep(3000);
      await evaluate(`window.__b = null; document.addEventListener('astro:after-swap', () => { const c = document.querySelector('${SCENE}'); window.__b = { state: c.dataset.state, took: c.dataset.took ?? null, anims: c.getAnimations({ subtree: true }).filter((a) => !(a instanceof CSSTransition)).length, inCover: Boolean(c.closest('.cover')), saved: sessionStorage.getItem('scene-handoff') }; }, { once: true }); 1`);
      await click(await centre('.case__back'));
      await waitFor('Boolean(window.__b)', 8000);
      const b = await evaluate('window.__b');
      await sleep(400);
      const playing = await evaluate(`document.querySelector('${SCENE}').dataset.state`);
      check(`${L.tag}: "Back to work" from mid-run: the cover carries the run on and nothing is left saved`, b?.inCover && b.took === 'play' && b.anims > 0 && b.saved === null && playing === 'play', { ...b, playing });
      await sleep(1000);
      // "Back to work" in the middle of the stand-up and turn onto the bottom
      // bar: the cover's first frame has the hero's pose and camera
      await load(HERO);
      await sleep(600);
      const mid = B[8][0] + 500;
      const there = await waitFor(`(() => { const s = document.querySelector('${SCENE}'); return s.dataset.state === 'play' && s.scene.time - s.scene.lead > ${mid}; })()`, 40000);
      await evaluate(PROBE);
      await evaluate(`window.__b = null; document.addEventListener('astro:after-swap', () => requestAnimationFrame(() => { const c = document.querySelector('${SCENE}'); window.__b = { inCover: Boolean(c.closest('.cover')), took: c.dataset.took ?? null, state: c.dataset.state, pose: window.__pose(c), run: c.scene.time - c.scene.lead }; }), { once: true }); 1`);
      await click(await centre('.case__back'));
      await waitFor('Boolean(window.__b)', 8000);
      await vtOver();
      const hb = await evaluate('window.__h.cover');
      const cb = await evaluate('window.__b');
      await shot(`${L.tag}-back-mid-dive.jpg`);
      const wantB = await poseAt(cb?.run);
      // mid-dive: lying back part way, the camera between the upright whole phone's and the bar's
      const camList = (await poseAt(B[8][0] - 50)).cam, camLow = (await poseAt(B[8][0] + 1700)).cam;
      const okBack = there && hb && cb?.inCover && cb.took === 'play' && wantB && Math.abs(cb.pose.turn - wantB.turn) <= 1 && Math.abs(cb.pose.lean - wantB.lean) <= 1.5 && Math.abs(cb.pose.cam - wantB.cam) <= 0.02 && cb.pose.lean > 2 && cb.pose.lean < 48 && cb.pose.cam > camList + 0.02 && cb.pose.cam < camLow - 0.02;
      check(`${L.tag}: "Back to work" in the middle of the dive onto the bottom bar: the cover's first frame has the run's pose and camera at that moment, and plays on`, okBack, { hero: hb?.pose, cover: cb, frozenAtThatMoment: wantB });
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
  const hd = await centre(`[data-cover=insights] .compare__handle`);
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
    await evaluate(`sessionStorage.setItem('scene-handoff', JSON.stringify({ name: 'insights', to: '${HERO}', layout: '${lay}', at: Date.now(), state: 'done', compare: { split: '-0.2', classes: ['is-touched', 'shows-after'], range: '0' } })); 1`);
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
  const still = await evaluate(`document.querySelector('.case__panel').querySelectorAll('img[src*="insights-before"], img[srcset*="insights-before"], img[src*="insights-after"], img[srcset*="insights-after"]').length`);
  check(`${L.tag}: the hero shows neither of the still panel's screenshots`, still === 0, { still });

  // ---- 6. reduced motion: the rest frame only, even with values saved
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await evaluate(`sessionStorage.setItem('scene-handoff', JSON.stringify({ name: 'insights', to: '${HERO}', layout: '${L.tag}', at: Date.now(), state: 'done', compare: { split: '-0.2', classes: [], range: '0' } })); 1`);
  await load(HERO);
  await sleep(2500);
  const rm = await hero(`({ state: s.dataset.state, took: s.dataset.took ?? null, anims: s.getAnimations({ subtree: true }).filter((a) => !(a instanceof CSSTransition)).length })`);
  check(`${L.tag}: reduced motion: the rest frame only`, rm.state === 'rest' && rm.took === null && rm.anims === 0, rm);
  // at rest: the phone centred in the panel, the size of the Checkout hero's phone
  const ph = await evaluate(`(() => { const p = document.querySelector('.case__panel').getBoundingClientRect(); const f = document.querySelector('${SCENE} .phone').getBoundingClientRect(); return { off: +(f.x + f.width / 2 - (p.x + p.width / 2)).toFixed(1), w: +f.width.toFixed(1) }; })()`);
  check(`${L.tag}: the phone is centred in the hero panel, ${L.tag === 'd' ? 256 : 184.3} wide as on the Checkout hero`, Math.abs(ph.off) <= 1 && Math.abs(ph.w - (L.tag === 'd' ? 256 : 184.3)) <= 1, ph);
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
  // A caption may share room with a kit piece only if that piece has made way
  // (data-wide) while the caption is on view: frozen at the caption's moment
  // with motion on, the piece is under 5% opacity.
  const unfaded = [];
  if (r.clashes.length) {
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
    const MM = await evaluate(`document.querySelector('${SCENE}').moments`);
    const BB = await evaluate(`document.querySelector('${SCENE}').scene.beats`);
    const capAt = { lblNameP: BB[1][0] + 1300, lblNameC: MM.nameChange, lblGradC: MM.gradChange, lblListP: BB[3][0] + 1800, lblListC: MM.listChange, lblBarP: BB[8][0] + 1800, lblBarC: MM.barChange };
    for (const pair of r.clashes) {
      const [ck, ki] = pair.split(' x ');
      await load(`${HERO}?cover=insights&at=${capAt[ck]}`);
      await waitFor(`document.querySelector('${SCENE}')?.dataset.state === 'frozen'`, 8000);
      await sleep(500);
      const op = await evaluate(`(() => { const e = [...document.querySelectorAll('.case__panel .kit__item, .case__panel .kit__note')].find((e) => e.className.split(' ')[1] === ${JSON.stringify(ki)}); let o = 1; for (let n = e; n && !n.classList.contains('case__panel'); n = n.parentElement) o *= +getComputedStyle(n).opacity; return o; })()`);
      if (!(op < 0.05)) unfaded.push(`${pair} (kit at ${op})`);
    }
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await load(HERO);
    await sleep(400);
  }
  check(`the hero kit stays clear of every caption, or has made way while it shows (${tag}, panel ${r.panel} px)`, r.kit >= 3 && r.caps === 7 && unfaded.length === 0 && r.outside.length === 0, { ...r, unfaded });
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

// ---- the hero's band (scripts/hero-band.mjs)
await (await import('./hero-band.mjs')).heroBand({ slug: 'insights', wideAt: 7600, reaches: true, evaluate, send, sleep, waitFor, check });

check('no errors or warnings in the console', errors.length === 0, errors.slice(0, 6));
writeFileSync(OUT + 'sheet.json', JSON.stringify(sheet, null, 2));
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed · shots in ${OUT}`);
ws.close();
chrome.kill();
process.exit(failed ? 1 : 0);
