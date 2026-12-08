// Bars of the previous Insights screen turning to dust (the Insights cover,
// insights-scene.ts): the white bar under the button, and the old date picker
// bar under its label. The particles come from each bar's known shape (a
// rectangle, rounded for the picker, in its own colours), never from pixels of
// the screen. Whatever sits on the bar (the button and the voice tile, the
// picker's label and arrows) is above the canvas, so the grains under it are
// hidden until they fly out. Each canvas sits inside the live screen at the
// device resolution of the closest framing, so the grains are as sharp as the
// vector screen around them.
//
// The clock is the scene's: each canvas is a scene piece whose `--dust` (a
// registered number) runs 0 to 1. Each frame reads it and draws exactly that
// moment. The particles are seeded, so a moment always looks the same: pause,
// the freeze links (?cover=insights&at=), relayout and replay need nothing
// more. Nothing is drawn at 0 (the bar is whole) or at 1 (it is gone).

type Range = [number, number];
type Spec = {
  /** the canvas, inside the live screen */
  sel: string;
  /** the canvas's own size, in screen px of the 390 x 844 screen */
  w: number;
  h: number;
  /** the bar, in the canvas's px */
  bar: { x: number; y: number; w: number; h: number; r: number };
  cell: number;
  /** share of the run each grain is in flight */
  flight: number;
  /** the bar's fill, and the colour of its outer cells (its 1 px stroke) */
  fill: string;
  edge?: string;
  /** colours of the grains in flight */
  tints: string[];
  /** how far a grain travels right and up, and how much it wobbles */
  dx: Range;
  dy: Range;
  wob: Range;
  /** how the ragged edge clumps */
  clump: [number, number];
  /** how fast a grain fades in flight (alpha (1 - q) ** fade) and how much it shrinks */
  fade: number;
  shrink: number;
  seed: number;
};

const SPECS: Spec[] = [
  {
    // the white bar under the button (749 on the screen, the glass bar's box)
    // and the 317 px above it
    sel: '.cmp-after canvas[data-dust]',
    w: 390,
    h: 412,
    bar: { x: 0, y: 317, w: 390, h: 95, r: 0 },
    cell: 2.5,
    flight: 0.38,
    fill: '#ffffff',
    tints: ['#ffffff', '#f3f3f9', '#e7e8f3'],
    dx: [30, 150],
    dy: [70, 290],
    wob: [2, 8],
    clump: [0.21, 0.05],
    fade: 1.6,
    shrink: 0.55,
    seed: 20251115,
  },
  {
    // the old picker bar (16, 103 on the screen, 358 x 50, radius 12) and the
    // room above it, up to the top of the screen
    sel: '.cmp-after canvas[data-pdust]',
    w: 390,
    h: 180,
    bar: { x: 16, y: 103, w: 358, h: 50, r: 12 },
    // the white bar's grain size and flight; the room above is shorter, so
    // the grains blow off the top of the screen
    cell: 2.5,
    flight: 0.38,
    fill: 'rgb(39, 39, 108)',
    // the bar's inset stroke, rgb(17 17 26 / 0.5), over its fill
    edge: 'rgb(28, 28, 67)',
    // in flight the grains take the screen's pale lavender (#c8d1ff), so they
    // read over the dark gradient; the bar's own navy would not
    tints: ['rgb(200 209 255 / 0.9)', 'rgb(184 194 245 / 0.9)', 'rgb(168 178 232 / 0.9)'],
    dx: [30, 150],
    dy: [50, 170],
    wob: [2, 8],
    clump: [0.45, 0.07],
    fade: 1.6,
    shrink: 0.55,
    seed: 20251116,
  },
];
/** the closest framing's scale (desktop 1.25, phone 1.4) */
const MAX_SCALE = 1.4;

function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Particles = {
  n: number;
  x: Float32Array;
  y: Float32Array;
  delay: Float32Array;
  dx: Float32Array;
  dy: Float32Array;
  wob: Float32Array;
  phase: Float32Array;
  /** index into tints, in flight */
  tint: Uint8Array;
  /** 1 for the bar's outer cells, drawn in the edge colour while in place */
  edge: Uint8Array;
};

/** inside the rounded rectangle, shrunk by `inset` */
function inside(b: Spec['bar'], x: number, y: number, inset: number) {
  const l = b.x + inset;
  const t = b.y + inset;
  const r = b.x + b.w - inset;
  const btm = b.y + b.h - inset;
  if (x < l || x > r || y < t || y > btm) return false;
  const rad = Math.max(0, b.r - inset);
  const cx = x < l + rad ? l + rad : x > r - rad ? r - rad : x;
  const cy = y < t + rad ? t + rad : y > btm - rad ? btm - rad : y;
  return (x - cx) ** 2 + (y - cy) ** 2 <= rad * rad;
}

function makeParticles(s: Spec): Particles {
  const rnd = seeded(s.seed);
  const b = s.bar;
  const xs: number[] = [];
  const ys: number[] = [];
  const edges: boolean[] = [];
  for (let y = b.y; y < b.y + b.h; y += s.cell) {
    for (let x = b.x; x < b.x + b.w; x += s.cell) {
      const cx = x + s.cell / 2;
      const cy = y + s.cell / 2;
      // a cell partly outside a rounded corner still counts: the clip trims it
      if (b.r && !inside(b, cx, cy, -s.cell * 0.7)) continue;
      xs.push(x);
      ys.push(y);
      edges.push(!!s.edge && !inside(b, cx, cy, 1));
    }
  }
  const n = xs.length;
  const p: Particles = {
    n,
    x: new Float32Array(xs),
    y: new Float32Array(ys),
    delay: new Float32Array(n),
    dx: new Float32Array(n),
    dy: new Float32Array(n),
    wob: new Float32Array(n),
    phase: new Float32Array(n),
    tint: new Uint8Array(n),
    edge: new Uint8Array(edges.map(Number)),
  };
  const span = (r: Range) => r[0] + rnd() * (r[1] - r[0]);
  for (let i = 0; i < n; i++) {
    // a ragged edge that eats in from the left: position along the bar, plus
    // noise that is coarse (clumps) and fine (single grains)
    const along = (p.x[i] - b.x) / b.w;
    const clump = Math.sin(p.y[i] * s.clump[0] + p.x[i] * s.clump[1]) * 0.5 + 0.5;
    p.delay[i] = 0.02 + along * 0.44 + clump * 0.08 + rnd() * 0.06;
    // blown up and to the right, each grain its own way
    p.dx[i] = span(s.dx);
    p.dy[i] = -span(s.dy);
    p.wob[i] = span(s.wob);
    p.phase[i] = rnd() * Math.PI * 2;
    const r = rnd();
    p.tint[i] = r < 0.55 ? 0 : r < 0.8 ? 1 : 2;
  }
  return p;
}

/** Draws the moment t (0 to 1) of one bar's dust. */
function draw(ctx: CanvasRenderingContext2D, k: number, s: Spec, p: Particles, t: number) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  if (t <= 0 || t >= 1) return;
  ctx.setTransform(k, 0, 0, k, 0, 0);
  const b = s.bar;
  // grains still in place: the bar as it was, in its own colours, a little
  // larger than a cell so no seam shows, clipped to the bar's outline
  ctx.save();
  ctx.beginPath();
  if (b.r) ctx.roundRect(b.x, b.y, b.w, b.h, b.r);
  else ctx.rect(b.x, b.y, b.w, b.h);
  ctx.clip();
  ctx.globalAlpha = 1;
  for (const edge of [false, true]) {
    ctx.fillStyle = edge ? (s.edge ?? s.fill) : s.fill;
    for (let i = 0; i < p.n; i++) {
      if (t > p.delay[i] || !!p.edge[i] !== edge) continue;
      ctx.fillRect(p.x[i] - 0.3, p.y[i] - 0.3, s.cell + 0.6, s.cell + 0.6);
    }
  }
  ctx.restore();
  // grains in flight: they speed up as they go, drift, shrink and fade
  for (let tint = 0; tint < s.tints.length; tint++) {
    ctx.fillStyle = s.tints[tint];
    for (let i = 0; i < p.n; i++) {
      if (p.tint[i] !== tint) continue;
      const q = (t - p.delay[i]) / s.flight;
      if (q <= 0 || q >= 1) continue;
      const e = q * q;
      const x = p.x[i] + p.dx[i] * e + Math.sin(q * 5 + p.phase[i]) * p.wob[i] * q;
      const y = p.y[i] + p.dy[i] * e;
      const size = s.cell * (1 - s.shrink * q);
      ctx.globalAlpha = (1 - q) ** s.fade;
      ctx.fillRect(x, y, size, size);
    }
  }
  ctx.globalAlpha = 1;
}

/** Runs one bar's dust. Returns a stop function. */
function mountOne(root: HTMLElement, s: Spec): () => void {
  const canvas = root.querySelector<HTMLCanvasElement>(s.sel);
  const screen = canvas?.closest<HTMLElement>('.phone__screen');
  const ctx = canvas?.getContext('2d');
  if (!canvas || !screen || !ctx) return () => {};
  let particles: Particles | null = null;
  const get = () => (particles ??= makeParticles(s));
  let k = 1;
  let last = -1;
  let frame = 0;
  /** sizes the canvas; true if its size changed (which clears it) */
  const size = () => {
    // device px per screen px at the closest framing (layout size: the
    // camera's transform is not in offsetWidth)
    const dpr = window.devicePixelRatio || 1;
    k = Math.min(4, Math.max(1, (screen.offsetWidth / 390) * MAX_SCALE * dpr));
    const w = Math.round(s.w * k);
    const h = Math.round(s.h * k);
    if (canvas.width === w && canvas.height === h) return false;
    canvas.width = w;
    canvas.height = h;
    last = -1;
    return true;
  };
  /** draws the moment the scene is at, if it is not drawn yet */
  const paint = () => {
    const t = parseFloat(getComputedStyle(canvas).getPropertyValue('--dust'));
    if (Number.isFinite(t) && t !== last) {
      if ((t > 0 && t < 1) || particles) draw(ctx, k, s, get(), t);
      last = t;
    }
  };
  const tick = () => {
    frame = 0;
    const state = root.dataset.state;
    paint();
    if (state === 'play' || state === 'frozen') frame = requestAnimationFrame(tick);
    else if (state !== 'pause' && last > 0 && last < 1) {
      // stopped part way (rest after a navigation, done): the bar is gone.
      // Paused (off screen, a hidden tab, a hero about to take over a run) the
      // moment drawn above stays.
      draw(ctx, k, s, get(), 1);
      last = 1;
    }
  };
  const start = () => {
    if (!frame) frame = requestAnimationFrame(tick);
  };
  // Drawn at once as well as on the next frame: a case-study hero that takes
  // over a run mid-dust mounts just before the page's first frame is drawn.
  // A resize clears the canvas, so it redraws in the same frame.
  size();
  paint();
  const ro = new ResizeObserver(() => {
    if (size()) paint();
    start();
  });
  ro.observe(screen);
  const mo = new MutationObserver(start);
  mo.observe(root, { attributes: true, attributeFilter: ['data-state'] });
  start();
  return () => {
    ro.disconnect();
    mo.disconnect();
    cancelAnimationFrame(frame);
  };
}

/** Runs the dust of every bar for one scene root. Returns a stop function. */
export function mountDust(root: HTMLElement): () => void {
  const stops = SPECS.map((s) => mountOne(root, s));
  return () => stops.forEach((fn) => fn());
}
