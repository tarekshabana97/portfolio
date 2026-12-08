// The case-study hero's band, checked from each hero script (check-hero,
// check-insights-hero, check-lyrise-hero) with that script's own browser:
//  - from 1100px the hero is as tall as its cover in canvas units (600 + 36 + 36),
//    the canvas keeps its 804 x 600 units, the dot grid is at 3, 6 from the
//    panel's corner, the scene's clip is the panel's edges (band and side gaps);
//  - Replay is 20 units from the panel's corner and never on a kit piece;
//  - at the widest close-up the scene draws past the canvas's sides (no cut at
//    the canvas edge) and any kit piece it reaches has faded;
//  - the move from the cover (1440 and 1728): the window keeps its height every
//    frame, the canvas travels inside it (nested group, clipped by it), and the
//    hero's height never changes after the swap.
// `wideAt`: ms into the run inside the widest close-up; `reaches`: whether that
// close-up reaches the kit (it must have faded) or not (it must be on view).
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';

const OUT = new URL('../.check/band/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

export async function heroBand({ slug, wideAt, reaches, evaluate, send, sleep, waitFor, check }) {
  const BASE = 'http://localhost:4321';
  const HERO = `/work/${slug}/`;
  const SCENE = `[data-scene=${slug}]`;
  let n = 0;
  const go = async (path) => {
    await send('Page.navigate', { url: 'about:blank' });
    await sleep(100);
    await send('Page.navigate', { url: `${BASE}${path}${path.includes('?') ? '&' : '?'}band=${++n}` });
    await waitFor(`document.readyState === 'complete' && Boolean(document.querySelector('${SCENE}'))`, 15000);
    await sleep(300);
  };
  const size = (w, h) => send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  const near = (a, b, d = 1) => Math.abs(a - b) <= d;

  // ---- geometry at rest, at each width from 1100
  for (const [w, h] of [[1728, 1117], [1440, 900], [1280, 800], [1196, 800], [1100, 800]]) {
    await size(w, h);
    await go(HERO);
    const g = await evaluate(`(() => {
      const p = document.querySelector('.case__panel'), c = p.querySelector(':scope > ${SCENE}');
      const R = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
      const ps = getComputedStyle(p), cs = getComputedStyle(c);
      const u = parseFloat(cs.getPropertyValue('--u')) || c.getBoundingClientRect().width / parseFloat(cs.getPropertyValue('--cw'));
      const kit = [...p.querySelectorAll('.kit > *')].map(R);
      const beside = kit.length > 0 && kit.every((k) => k.b <= c.getBoundingClientRect().bottom + 40 * u);
      return { P: R(p), C: R(c), u, side: parseFloat(cs.getPropertyValue('--side')), clip: cs.clipPath, dots: [ps.backgroundPosition, ps.backgroundSize], replay: R(c.querySelector('[data-replay]')), kit, beside };
    })()`);
    const units = (px) => px / g.u;
    const side = (g.P.w - g.C.w) / 2;
    const bandTop = units(g.C.t - g.P.t);
    const ok =
      near(units(g.C.w), 804) && near(units(g.C.h), 600) && near(bandTop, 36) &&
      (!g.beside || near(units(g.P.h), 672)) && near(g.side, side) &&
      g.clip === `inset(${-36 * g.u}px ${-side}px round 28px)` && g.dots[0] === '3px 6px' && g.dots[1] === '42px 42px';
    check(`${slug} ${w}: hero ${Math.round(g.P.h)} tall = canvas 600 + 36 + 36 units${g.beside ? '' : ' + the kit row'}, dots at 3, 6, clip at the panel's edges`, ok, { P: g.P.h, C: [g.C.w, g.C.h], bandTop, u: g.u, side: g.side, clip: g.clip, dots: g.dots });
    const rg = { right: g.P.r - g.replay.r, bottom: g.P.b - g.replay.b };
    const onKit = g.kit.some((k) => g.replay.l < k.r && g.replay.r > k.l && g.replay.t < k.b && g.replay.b > k.t);
    check(`${slug} ${w}: Replay 20 units from the panel's corner${g.beside ? '' : ' (right; above the kit row)'}, on no kit piece`, near(rg.right, 20 * g.u) && (!g.beside || near(rg.bottom, 20 * g.u)) && !onKit, { rg, onKit });
    // the cover's panel, in its own units, is the same height
    if (g.beside && w >= 1280) {
      await go(`/#${slug}`);
      const cv = await evaluate(`(() => { const p = document.querySelector('[data-cover=${slug}] .cover__panel'); const c = p.querySelector('.canvas'); return { h: p.getBoundingClientRect().height, u: c.getBoundingClientRect().width / 804 }; })()`);
      check(`${slug} ${w}: the hero and its cover are the same height in canvas units (${Math.round(cv.h / cv.u)})`, near(cv.h / cv.u, units(g.P.h), 1.5), { cover: cv, hero: units(g.P.h) });
    }
  }

  // ---- the widest close-up: drawn past the canvas's sides; the kit made way
  for (const [w, h] of [[1440, 900], [1280, 800]]) {
    await size(w, h);
    await go(`${HERO}?cover=${slug}&at=${wideAt}`);
    await waitFor(`document.querySelector('${SCENE}').dataset.state === 'frozen'`, 8000);
    await sleep(400);
    const g = await evaluate(`(() => {
      const p = document.querySelector('.case__panel'), c = p.querySelector(':scope > ${SCENE}');
      const P = p.getBoundingClientRect(), C = c.getBoundingClientRect();
      return { P: [P.left, P.top, P.width, P.height], C: [C.left, C.top, C.width, C.height], panel: getComputedStyle(p).backgroundColor, kit: [...p.querySelectorAll('.kit > *')].map((e) => +getComputedStyle(e).opacity) };
    })()`);
    const file = `${slug}-wide-${w}.png`;
    const r = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(OUT + file, Buffer.from(r.data, 'base64'));
    // how far past the canvas's sides the scene draws, in px (7 px runs off the
    // panel colour, so the dot grid does not count; clear of the round corners)
    const spill = execFileSync('python3', [
      '-c',
      `from PIL import Image
im = Image.open('${OUT + file}').convert('RGB'); px = im.load()
P = ${JSON.stringify(g.P)}; C = ${JSON.stringify(g.C)}
bg = tuple(int(v) for v in '${g.panel}'[4:-1].split(',')[:3])
def far(side):
  best = 0
  for y in range(int(P[1]) + 30, int(P[1] + P[3]) - 30, 2):
    for d in range(1, int(C[0] - P[0]) - 4):
      x = int(C[0]) - d if side < 0 else int(C[0] + C[2]) + d
      if all(sum(abs(px[x + k, y][i] - bg[i]) for i in range(3)) > 60 for k in range(-3, 4)): best = max(best, d)
  return best
print(far(-1), far(1))`,
    ]).toString().trim().split(' ').map(Number);
    const kitOk = reaches ? g.kit.every((o) => o < 0.05) : g.kit.every((o) => o > 0.95);
    check(`${slug} ${w}: the widest close-up (${wideAt / 1000} s) draws past the canvas's sides (${spill.join(' and ')} px), not cut at its edge; the kit ${reaches ? 'has made way' : 'stays (nothing reaches it)'}`, (reaches ? Math.min(...spill) > 5 : true) && kitOk, { spill, kit: g.kit });
  }

  // ---- the move from the cover: one height, the canvas inside the window
  for (const [w, h] of [[1728, 1117], [1440, 900]]) {
    await size(w, h);
    await go('/');
    await evaluate(`(() => { document.documentElement.style.scrollBehavior = 'auto'; document.getElementById('${slug}').scrollIntoView({ block: 'start' }); return 1; })()`);
    await waitFor(`document.querySelector('${SCENE}').dataset.state === 'play'`, 10000);
    await sleep(1200);
    await evaluate(`(() => {
      window.__band = { win: [], hero: [], pseudo: [] };
      document.addEventListener('astro:after-swap', () => {
        const tick = () => {
          const p = document.querySelector('.case__panel');
          const g = getComputedStyle(document.documentElement, '::view-transition-group(panel-${slug})');
          const live = document.getAnimations().filter((a) => a.effect?.pseudoElement?.includes('view-transition'));
          if (p) window.__band.hero.push(p.getBoundingClientRect().height);
          if (live.length) {
            window.__band.win.push(parseFloat(g.height));
            live.forEach((a) => window.__band.pseudo.includes(a.effect.pseudoElement) || window.__band.pseudo.push(a.effect.pseudoElement));
          }
          if (window.__band.hero.length < 90) requestAnimationFrame(tick);
        };
        tick();
      }, { once: true });
      return 1;
    })()`);
    const at = await evaluate(`(() => { const r = document.querySelector('[data-cover=${slug}] .cover__panel').getBoundingClientRect(); return [r.x + 14, r.y + 14]; })()`);
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: at[0], y: at[1], button: 'left', clickCount: 1 });
    await waitFor(`(window.__band?.hero.length ?? 0) >= 90`, 8000);
    const b = await evaluate('window.__band');
    const win = b.win.filter((v) => v > 0);
    const spread = (a) => (a.length ? Math.max(...a) - Math.min(...a) : null);
    const nested = b.pseudo.includes(`::view-transition-group-children(panel-${slug})`);
    // the cover's panel is 1px short of 672 (its card's border), so the window may grow by that
    check(`${slug} ${w}: the move keeps one height (window ${Math.round(win[0])} over ${win.length} frames, hero ${Math.round(b.hero.at(-1))}), the canvas travelling inside the window`, win.length > 10 && spread(win) <= 1.5 && spread(b.hero) <= 0.5 && near(win[0], b.hero.at(-1), 1.5) && nested, { winSpread: spread(win), heroSpread: spread(b.hero), nested });
  }
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
}
