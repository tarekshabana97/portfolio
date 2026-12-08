// A cover scene: one camera, one timeline, the beats written as data.
//
// The panel's .canvas holds a camera wrapper ([data-k=cam]). A framing is one
// scale plus the canvas point that sits at the panel's centre, so a cut sets
// the wrapper's transform at once and a move animates it. Everything else that
// changes is a piece marked [data-k=name]:
//  - cast pieces are on view only in the shots that list them (opacity, set at
//    each cut);
//  - event pieces change inside a beat (any property, usually opacity and
//    transform), from the state given in `initial`.
// A piece is either cast or event, never both: nest one inside the other.
//
// The whole run is one Web Animations keyframe track per piece, all the same
// length, all started together. Before the run starts and after it is
// cancelled the pieces show their CSS, which is the composed rest frame, so the
// server-rendered page is the finished cover and reduced motion keeps it.
// A scene that does not loop plays once, ends on its rest frame (its tracks
// are cancelled, state "done") and can be played again from a [data-replay]
// button in its panel. The root itself can be a piece (data-k on the root);
// pieces inside a [data-still] subtree are left alone.
// The checkout data is in checkout-scene.ts.
//
// A scene can also be the hero of its case study. The cover hands its run over
// as the page changes (data-handoff on the root names the case-study path): the
// run's beats and starting values, its time, the compare as the visitor left it
// and the layout go to sessionStorage just before the swap, and the hero builds
// the same run and carries on from that moment plus the time the change took.
// The values are used once. Without them (a direct load, a reload, another
// layout) the hero is the rest frame, as a cover is. The way back is the same
// (the hero's data-handoff is "/"): the cover carries on where the hero was, a
// paused run resumes once the cover is in view, an ended one stays ended, and
// the round trip counts as one run. Browsers without the Web Animations API
// keep the served rest frame and nothing runs.
//
// The other covers keep their place too. A scene that leaves the page without
// handing over (the covers that were not opened, or a hero left for another
// case study) holds its frame where it is (it does not snap to the rest frame
// on the old page) and leaves its state in this tab's memory (`kept`): a run
// paused at its moment, or ended with the compare as the visitor left it. A
// cover coming back takes it: an ended cover stays ended with Replay, a paused
// one shows its frame and carries on once it is in view. A hand-over of the
// same scene wins over it. The memory is the script's own, so a reload or a
// direct load starts every cover fresh. Another layout, as for a hand-over,
// gives the ended compare; reduced motion keeps the rest frame.

export type Props = Record<string, string | number>;
export type Framing = { s: number; x: number; y: number };
export type SceneEvent = {
  el: string;
  /** ms from the start of the beat */
  at: number;
  /** ms; 0 is an instant change */
  dur: number;
  to: Props;
  /** the same change on the phone layout, when its values differ */
  toM?: Props;
  /** easing for this change; the scene's own when left out */
  ease?: string;
};
export type Beat = {
  name: string;
  framing: string;
  /** pieces on view in this shot; every other cast piece is hidden at the cut */
  cast: string[];
  /** in units */
  start: number;
  /** in units */
  length: number;
  /** reach this framing with a camera move of this many ms, not a cut */
  move?: number;
  /** easing for that move; the scene's own when left out */
  moveEase?: string;
  events: SceneEvent[];
};
export type SceneSpec = {
  unit: number;
  ease: string;
  /** 0: hard cuts between framings; above 0: a move of this many ms */
  cutMs: number;
  loop: boolean;
  /** ms the rest frame is held after the cover first comes into view */
  leadMs: number;
  /** canvas size in Figma pixels: desktop panel and phone panel */
  canvas: { d: [number, number]; m: [number, number] };
  framings: Record<string, { d: Framing; m: Framing }>;
  beats: Beat[];
  /** every event piece's state at the start of the loop, with every property it animates */
  initial: Record<string, Props>;
  /** puts anything the visitor changed on the rest frame back, before a run and after it */
  reset?: (root: HTMLElement) => void;
  /** ms of rest frame before a replay starts (leadMs is for the first run) */
  replayLeadMs?: number;
  /** Called as a fresh run starts (the first play, or a replay), with the rest
   *  frame as the visitor left it. Returns beats and starting values for this
   *  run, so the run starts from what is on screen, not from the served frame.
   *  The engine holds each track's first frame through the lead-in, so anything
   *  this hook clears on the page is already held by the tracks. */
  start?: (root: HTMLElement) => Partial<Pick<SceneSpec, 'beats' | 'initial'>>;
};
type Layout = 'd' | 'm';
/** what a cover hands its case-study hero (see runScene) */
type Handoff = {
  name: string;
  to: string;
  layout: Layout;
  /** Date.now() when it was saved */
  at: number;
  state: 'play' | 'pause' | 'done' | 'rest';
  /** runs finished so far: a round trip cover, hero, cover is one run */
  runs?: number;
  pos?: number;
  lead?: number;
  beats?: Beat[];
  initial?: SceneSpec['initial'];
  compare?: CompareMarks;
};
type CompareMarks = { split: string; classes: string[]; range: string | null };
const HANDOFF_KEY = 'scene-handoff';
/** older than this, a saved hand-over is not this navigation's */
const HANDOFF_MAX_AGE = 8000;
/** what the drag leaves on the compare (motion.ts) */
const COMPARE_MARKS = ['is-touched', 'shows-before', 'shows-after'];
const slashed = (path: string) => (path.endsWith('/') ? path : `${path}/`);
/** what a scene left behind when its page changed without a hand-over, per scene name */
type Kept = Pick<Handoff, 'layout' | 'runs' | 'pos' | 'lead' | 'beats' | 'initial' | 'compare'> & {
  state: 'pause' | 'done';
};
const kept = new Map<string, Kept>();
type Change = { at: number; dur: number; to: Props; ease?: string };

export const loopLength = (spec: SceneSpec) => {
  const last = spec.beats[spec.beats.length - 1];
  return (last.start + last.length) * spec.unit;
};

function camera(f: Framing, [cw, ch]: [number, number]): Props {
  // a canvas point p lands at  centre + s * (p - f)
  const tx = ((-f.x / cw) * 100).toFixed(4);
  const ty = ((-f.y / ch) * 100).toFixed(4);
  return { transform: `translate(50%, 50%) scale(${f.s}) translate(${tx}%, ${ty}%)` };
}

/** One keyframe list for a piece: holds, then each change eases in over its duration. */
function keyframes(init: Props, changes: Change[], total: number, ease: string, name: string): Keyframe[] {
  changes.sort((a, b) => a.at - b.at);
  const frames: Keyframe[] = [{ offset: 0, ...init }];
  let cur = { ...init };
  let busyUntil = 0;
  for (const c of changes) {
    if (c.at < busyUntil) console.warn(`[scene] ${name}: change at ${c.at}ms starts before the last one ends`);
    if (c.at + c.dur > total) console.warn(`[scene] ${name}: change at ${c.at}ms runs past the loop`);
    for (const k of Object.keys(c.to)) if (!(k in init)) console.warn(`[scene] ${name}: ${k} has no initial value`);
    const a = Math.min(1, c.at / total);
    const b = Math.min(1, (c.at + c.dur) / total);
    frames.push({ offset: a, ...cur, easing: c.dur ? (c.ease ?? ease) : 'linear' });
    cur = { ...cur, ...c.to };
    frames.push({ offset: b, ...cur });
    busyUntil = c.at + c.dur;
  }
  frames.push({ offset: 1, ...cur });
  return frames;
}

/** The tracks of the whole loop for one layout, as keyframe lists per piece. */
export function tracks(spec: SceneSpec, layout: Layout): Map<string, Keyframe[]> {
  const total = loopLength(spec);
  const { beats, unit } = spec;
  const out = new Map<string, Keyframe[]>();
  const prevOf = (i: number) => beats[i === 0 ? beats.length - 1 : i - 1];

  // the camera
  const cam: Change[] = [];
  let camInit = camera(spec.framings[beats[0].framing][layout], spec.canvas[layout]);
  beats.forEach((b, i) => {
    const prev = prevOf(i);
    if (prev.framing === b.framing) return;
    const dur = b.move ?? spec.cutMs;
    const to = camera(spec.framings[b.framing][layout], spec.canvas[layout]);
    if (i === 0 && !dur) return; // the loop opens on this framing
    if (i === 0) camInit = camera(spec.framings[prev.framing][layout], spec.canvas[layout]);
    cam.push({ at: b.start * unit, dur, to, ease: b.moveEase });
  });
  out.set('cam', keyframes(camInit, cam, total, spec.ease, 'cam'));

  // cast pieces: on or off at each cut (cross-faded over a move between framings)
  const castKeys = [...new Set(beats.flatMap((b) => b.cast))];
  for (const key of castKeys) {
    const on = (b: Beat) => (b.cast.includes(key) ? 1 : 0);
    const changes: Change[] = [];
    let init: Props = { opacity: on(beats[0]) };
    beats.forEach((b, i) => {
      const prev = prevOf(i);
      if (on(prev) === on(b)) return;
      const dur = prev.framing !== b.framing && !b.move ? spec.cutMs : 0;
      if (i === 0 && !dur) return;
      if (i === 0) init = { opacity: on(prev) };
      changes.push({ at: b.start * unit, dur, to: { opacity: on(b) } });
    });
    out.set(key, keyframes(init, changes, total, spec.ease, key));
  }

  // event pieces. A beat that opens with a camera move (cutMs above 0) starts
  // its events once the camera has landed, so the two never move together.
  const byKey = new Map<string, Change[]>();
  beats.forEach((b, i) => {
    const shift = prevOf(i).framing !== b.framing && !b.move ? spec.cutMs : 0;
    for (const e of b.events) {
      if (!byKey.has(e.el)) byKey.set(e.el, []);
      const to = layout === 'm' && e.toM ? e.toM : e.to;
      byKey.get(e.el)!.push({ at: b.start * unit + shift + e.at, dur: e.dur, to, ease: e.ease });
    }
  });
  for (const [key, changes] of byKey) {
    const init = spec.initial[key];
    if (!init) {
      console.warn(`[scene] ${key} has events but no initial state`);
      continue;
    }
    out.set(key, keyframes(init, changes, total, spec.ease, key));
  }
  return out;
}

/**
 * On a case-study hero the kit (typeface, colours, people) sits beside the
 * devices, and the scene draws out to the panel's edges. The framings listed in
 * the panel's data-wide reach the kit, so for those beats `--wide` on the panel
 * goes to 1 and the kit fades (CSS in [slug].astro): out as the camera starts
 * towards the close-up (before the cut, for a cut), back in once the camera has
 * pulled back.
 */
export function wideTrack(spec: SceneSpec, wide: Set<string>): Keyframe[] {
  const total = loopLength(spec);
  const { beats, unit } = spec;
  const on = (b: Beat) => (wide.has(b.framing) ? 1 : 0);
  const changes: Change[] = [];
  let busy = 0;
  beats.forEach((b, i) => {
    if (i === 0 || on(b) === on(beats[i - 1])) return;
    const move = b.move ?? spec.cutMs;
    const t = b.start * unit;
    const from = Math.max(busy, t - 300);
    const c = on(b) ? (move ? { at: t, dur: Math.min(move, 400) } : { at: from, dur: t - from }) : { at: t + move, dur: 400 };
    changes.push({ ...c, to: { '--wide': on(b) } });
    busy = c.at + c.dur;
  });
  return keyframes({ '--wide': on(beats[0]) }, changes, total, spec.ease, 'wide');
}

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const phoneLayout = () => window.matchMedia('(max-width: 599px)').matches;

type State = 'rest' | 'play' | 'pause' | 'frozen' | 'done';

/**
 * Runs one scene: loads the images later beats need once the page is idle,
 * starts when most of the cover (or hero panel) is on screen, pauses when it
 * leaves, when the next cover slides over it or when the tab is hidden, and goes
 * back to the rest frame before the page navigates, except into its own case
 * study (data-handoff), where the hero carries the run on. `?cover=<name>&beat=<n>` (or `&at=<ms>`)
 * holds the scene on the end of beat n, for checking by script.
 */
export function runScene(root: HTMLElement, spec: SceneSpec): () => void {
  // no Web Animations: the served rest frame stays, and nothing runs
  if (typeof Element === 'undefined' || typeof Element.prototype.animate !== 'function') return () => {};
  const name = root.dataset.scene ?? '';
  // On the landing page the scene is a cover: it pauses while the next cover
  // slides over it. As a case-study hero it is the panel at the top of the page.
  const cover = root.closest<HTMLElement>('.cover');
  const panel = root.closest<HTMLElement>('.cover__panel, .case__panel') ?? root;
  const compareBox = root.matches('.compare') ? root : root.querySelector<HTMLElement>('.compare');
  const pieces = new Map<string, HTMLElement>();
  if (root.dataset.k) pieces.set(root.dataset.k, root);
  root.querySelectorAll<HTMLElement>('[data-k]').forEach((el) => {
    if (!el.closest('[data-still]')) pieces.set(el.dataset.k!, el);
  });
  const replayBtn = panel.querySelector<HTMLButtonElement>('[data-replay]');
  // the hero's framings that reach its kit (see wideTrack)
  const wide = new Set(panel !== root ? (panel.dataset.wide ?? '').split(/\s+/).filter(Boolean) : []);
  let lead = spec.leadMs;
  let runs = 0;
  // this run's beats and starting values (spec.start may change them per run)
  let active: SceneSpec = spec;
  let total = loopLength(spec);
  let anims: Animation[] = [];
  let pos = 0; // ms of local animation time, lead-in included
  /** a run taken over while it played: where it was and when (Date.now()) */
  let carry: { pos: number; at: number } | null = null;
  let ready = false;
  let inView = false;
  let state: State = 'rest';
  /** the page is changing without a hand-over: hold the frame, start nothing */
  let leaving = false;
  /** this page's scene is gone (its stop function ran) */
  let stopped = false;
  const cleanups: Array<() => void> = [];
  // ---- on screen: most of the panel, and not covered by the next cover.
  // Measured once now as well (before anything here writes to the page, so the
  // layout is read once), so a scene mounted mid-transition need not wait a
  // frame for the observer.
  const share = () => {
    const r = panel.getBoundingClientRect();
    const w = Math.max(0, Math.min(r.right, window.innerWidth) - Math.max(r.left, 0));
    const h = Math.max(0, Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0));
    return r.width * r.height ? (w * h) / (r.width * r.height) : 0;
  };
  inView = share() >= 0.6;
  /** Any of the panel within `margin` px of the window, and not all of it under
   *  the next cover's card (the stack, from 1100 px). Measured from layout, so it
   *  is right on a page just swapped in, before motion.ts has clipped the stack. */
  const peeks = (margin = 0) => {
    const r = panel.getBoundingClientRect();
    let bottom = r.bottom;
    const covers = cover ? [...document.querySelectorAll<HTMLElement>('.work .cover')] : [];
    const next = cover ? covers[covers.indexOf(cover) + 1] : undefined;
    if (next && getComputedStyle(cover!).position === 'sticky') {
      const card = (next.querySelector('.cover__frame') ?? next).getBoundingClientRect().top;
      bottom = Math.min(bottom, card);
    }
    return r.width > 0 && bottom - r.top > 1 && bottom > -margin && r.top < window.innerHeight + margin;
  };
  // The stacked hero keeps the kit row's space while its badges are hidden.
  // Crop the running scene at the panel, not at the shorter canvas. Measure
  // before the handoff's first frame, then follow font loads and resizing.
  if (panel.matches('.case__panel')) {
    const fitHeroCrop = () => {
      const outer = panel.getBoundingClientRect();
      const inner = root.getBoundingClientRect();
      const edges = {
        top: outer.top - inner.top,
        right: inner.right - outer.right,
        bottom: inner.bottom - outer.bottom,
        left: outer.left - inner.left,
      };
      for (const [edge, inset] of Object.entries(edges)) {
        root.style.setProperty(`--hero-crop-${edge}`, `${Math.min(0, inset)}px`);
      }
    };
    fitHeroCrop();
    const heroSize = new ResizeObserver(fitHeroCrop);
    heroSize.observe(panel);
    heroSize.observe(root);
    cleanups.push(() => heroSize.disconnect());
  }
  const setState = (s: State) => {
    state = s;
    if (root.dataset.state !== s) root.dataset.state = s;
    // the replay button is a tab stop only once it is on view (or while it has
    // focus, so a replay from the keyboard keeps it)
    if (replayBtn) replayBtn.tabIndex = s === 'done' || document.activeElement === replayBtn ? 0 : -1;
  };
  setState('rest');

  const params = new URLSearchParams(location.search);
  const frozen = params.get('cover') === name;

  const build = () => {
    anims.forEach((a) => a.cancel());
    anims = [];
    const layout: Layout = phoneLayout() ? 'm' : 'd';
    total = loopLength(active);
    const all = [...tracks(active, layout)].map(([key, frames]) => [pieces.get(key), frames, key] as const);
    if (wide.size) all.push([panel, wideTrack(active, wide), 'wide']);
    for (const [el, frames, key] of all) {
      if (!el) {
        console.warn(`[scene] no piece for ${key}`);
        continue;
      }
      const a = el.animate(frames, {
        duration: total,
        delay: lead,
        iterations: spec.loop ? Infinity : 1,
        // the first frame is held through the lead-in too: it is the rest frame
        // as it was when the run started
        fill: 'both',
        easing: 'linear',
      });
      a.pause();
      a.currentTime = pos;
      anims.push(a);
    }
    // played once: back to the rest frame, which is where the run ends
    if (!spec.loop && anims[0] && state !== 'frozen')
      anims[0].onfinish = () => {
        if (state === 'play') finish();
      };
  };
  const now = () => (document.timeline.currentTime as number | null) ?? performance.now();
  const readPos = () => {
    const t = anims[0]?.currentTime;
    if (typeof t === 'number') pos = t;
  };
  const play = () => {
    if (!anims.length) {
      // a fresh run: from the rest frame as it is now
      if (pos === 0 && spec.start) active = { ...spec, ...spec.start(root) };
      build();
    }
    // a run taken over mid-play went on while the page changed and until now,
    // its first play here (the page may land a moment before the scene is in view)
    if (carry) {
      pos = carry.pos + Math.max(0, Date.now() - carry.at);
      carry = null;
      if (!spec.loop && pos >= lead + total) {
        finish();
        return;
      }
    }
    const t0 = now() - pos;
    // one start time for every track keeps them on the same frame
    anims.forEach((a) => (a.startTime = t0));
    setState('play');
  };
  const pause = () => {
    readPos();
    anims.forEach((a) => {
      a.pause();
      a.currentTime = pos;
    });
    setState('pause');
  };
  /** back to the composed cover: the tracks go, the CSS is the rest frame */
  const rest = () => {
    anims.forEach((a) => a.cancel());
    anims = [];
    pos = 0;
    carry = null;
    setState('rest');
  };
  /** the run is over: the rest frame, and nothing plays until a replay */
  const finish = () => {
    spec.reset?.(root);
    anims.forEach((a) => a.cancel());
    anims = [];
    pos = 0;
    runs += 1;
    root.dataset.runs = String(runs);
    setState('done');
  };
  const replay = () => {
    if (reducedMotion() || frozen) return;
    anims.forEach((a) => a.cancel());
    anims = [];
    // the compare stays where the visitor left it: the run starts from there
    if (!spec.start) spec.reset?.(root);
    lead = spec.replayLeadMs ?? spec.leadMs;
    pos = 0;
    carry = null;
    setState('rest');
    decide();
  };

  const decide = () => {
    if (leaving || frozen || state === 'frozen' || state === 'done') return;
    if (reducedMotion()) {
      if (state !== 'rest') rest();
      return;
    }
    const covered = cover ? parseFloat(cover.style.getPropertyValue('--p') || '0') > 0.35 : false;
    const go = ready && inView && !covered && document.visibilityState === 'visible';
    if (go && state !== 'play') play();
    else if (!go && state === 'play') pause();
  };

  // ---- images for later beats: after the page is idle, then decoded
  const lazy = [...root.querySelectorAll<HTMLImageElement>('img[data-src]')];
  let loading = false;
  const load = () => {
    if (loading) return;
    loading = true;
    lazy.forEach((img) => {
      if (!img.getAttribute('src')) img.src = img.dataset.src!;
    });
    const go = () => {
      ready = true;
      root.dataset.ready = '1';
      if (frozen) freeze();
      else decide();
    };
    // nothing to wait for: at once, so a hero taking over a run shows it from
    // its first frame
    if (!lazy.length) go();
    else Promise.all(lazy.map((img) => img.decode().catch(() => undefined))).then(go);
  };
  const whenIdle = () => {
    const ric = (window as Window & { requestIdleCallback?: (cb: () => void, o?: object) => number })
      .requestIdleCallback;
    if (ric) ric(load, { timeout: 2500 });
    else window.setTimeout(load, 600);
  };
  if (reducedMotion() && !frozen) {
    // nothing will play, so nothing more to fetch
  } else if (frozen || document.readyState === 'complete') whenIdle();
  else {
    window.addEventListener('load', whenIdle, { once: true });
    cleanups.push(() => window.removeEventListener('load', whenIdle));
  }

  // ---- freeze for checks: the end of beat n (or a time in the loop)
  const freeze = () => {
    const at = params.get('at');
    const n = Number(params.get('beat') ?? 0);
    let t = 0;
    if (at !== null) t = spec.leadMs + Number(at);
    else if (n > 0) {
      const b = spec.beats[Math.min(n, spec.beats.length) - 1];
      t = spec.leadMs + (b.start + b.length) * spec.unit - 1;
    }
    pos = t;
    active = spec;
    build();
    setState('frozen');
    root.dataset.beat = String(n);
  };

  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) inView = e.intersectionRatio >= 0.6;
      decide();
    },
    { threshold: [0, 0.2, 0.4, 0.6, 0.8, 1] },
  );
  io.observe(panel);
  let frame = 0;
  const onScroll = () => {
    if (!frame)
      frame = requestAnimationFrame(() => {
        frame = 0;
        decide();
      });
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  document.addEventListener('visibilitychange', decide);
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  motion.addEventListener('change', decide);
  // the framings differ between the desktop and phone panels: rebuild in place
  const layoutQuery = window.matchMedia('(max-width: 599px)');
  const relayout = () => {
    if (!anims.length) return;
    readPos();
    const was = state;
    build();
    if (was === 'play') play();
  };
  layoutQuery.addEventListener('change', relayout);
  cleanups.push(() => {
    io.disconnect();
    cancelAnimationFrame(frame);
    window.removeEventListener('scroll', onScroll);
    document.removeEventListener('visibilitychange', decide);
    motion.removeEventListener('change', decide);
    layoutQuery.removeEventListener('change', relayout);
  });

  // ---- leaving the page. Into its own case study (data-handoff) the scene
  // plays on and hands the run over just before the swap. Anywhere else (the
  // covers that were not opened, a hero left for the next case study) it holds
  // the frame it is on, so nothing on the old page snaps while the next page
  // loads and the transition takes its picture, and once the swap is certain it
  // leaves its state in `kept` for the next time its cover is shown.
  const handoffTo = root.dataset.handoff ? slashed(root.dataset.handoff) : '';
  const goingTo = (e: Event) => {
    const to = (e as Event & { to?: URL }).to;
    return to ? slashed(to.pathname) : '';
  };
  const readCompare = (): CompareMarks | undefined =>
    compareBox
      ? {
          split: compareBox.style.getPropertyValue('--split'),
          classes: COMPARE_MARKS.filter((c) => compareBox.classList.contains(c)),
          range: compareBox.querySelector<HTMLInputElement>('.compare__range')?.value ?? null,
        }
      : undefined;
  const handOver = () => {
    if (frozen || reducedMotion()) return;
    readPos();
    const base = { name, to: handoffTo, layout: (phoneLayout() ? 'm' : 'd') as Layout, at: Date.now(), runs };
    // always something: a scene that has not started yet hands over that too
    let data: Handoff = { ...base, state: 'rest' };
    if ((state === 'play' || state === 'pause') && anims.length)
      data = { ...base, state, pos, lead, beats: active.beats, initial: active.initial };
    else if (state === 'done') data = { ...base, state, compare: readCompare() };
    try {
      sessionStorage.setItem(HANDOFF_KEY, JSON.stringify(data));
    } catch {
      /* storage blocked: the hero shows its rest frame */
    }
    // what the scene hands over is newer than anything it kept, unless it had not started
    if (data.state !== 'rest') kept.delete(name);
  };
  /** the state left for the next time this scene's cover is shown (see `kept`) */
  const keep = () => {
    if (frozen || reducedMotion()) return;
    readPos();
    const layout: Layout = phoneLayout() ? 'm' : 'd';
    if (state === 'done') kept.set(name, { state: 'done', layout, runs, compare: readCompare() });
    else if ((state === 'pause' || state === 'play') && pos > 0)
      kept.set(name, { state: 'pause', layout, runs, pos, lead, beats: active.beats, initial: active.initial });
    // not started: nothing to keep, the cover is as served (an older entry stays)
  };
  const leave = (e: Event) => {
    if (handoffTo && goingTo(e) === handoffTo) return;
    leaving = true;
    if (state === 'play') pause();
    // a cancelled navigation leaves the scene where it was, free to go on
    (e as Event & { signal?: AbortSignal }).signal?.addEventListener(
      'abort',
      () => {
        if (stopped) return;
        leaving = false;
        decide();
      },
      { once: true },
    );
  };
  const beforeSwap = (e: Event) => {
    if (handoffTo && goingTo(e) === handoffTo) handOver();
    else keep();
  };
  document.addEventListener('astro:before-preparation', leave);
  document.addEventListener('astro:before-swap', beforeSwap);
  cleanups.push(() => {
    document.removeEventListener('astro:before-preparation', leave);
    document.removeEventListener('astro:before-swap', beforeSwap);
  });

  const putCompare = (c?: CompareMarks) => {
    if (!compareBox || !c) return;
    if (c.split) compareBox.style.setProperty('--split', c.split);
    c.classes.forEach((cl) => compareBox.classList.add(cl));
    const range = compareBox.querySelector<HTMLInputElement>('.compare__range');
    if (range && c.range !== null) range.value = c.range;
  };

  // ---- taking over a cover's run (once: the saved values are cleared now).
  // True when it decided the scene's state; false when there was nothing for
  // this scene, or a run that had not started.
  const takeHandoff = (): boolean => {
    let h: Handoff | null = null;
    try {
      h = JSON.parse(sessionStorage.getItem(HANDOFF_KEY) ?? 'null');
    } catch {
      return false;
    }
    // each scene takes only its own (the landing page has three)
    if (!h || h.name !== name) return false;
    try {
      sessionStorage.removeItem(HANDOFF_KEY);
    } catch {
      /* nothing to clear */
    }
    if (frozen || reducedMotion() || h.to !== slashed(location.pathname)) return false;
    const age = Date.now() - h.at;
    const layout: Layout = phoneLayout() ? 'm' : 'd';
    // Not this navigation's, or saved for the other layout (its framings
    // differ): the hero shows its rest frame; a cover the visitor comes back
    // to never starts the run over, it shows the ended compare.
    if (age < 0 || age > HANDOFF_MAX_AGE || h.layout !== layout) {
      if (!root.closest('.case__panel')) {
        root.dataset.took = 'stale';
        setState('done');
        return true;
      }
      return false;
    }
    root.dataset.took = h.state; // for check scripts
    runs = h.runs ?? 0;
    root.dataset.runs = String(runs);
    // not started yet: as served, the lead-in and then the run (or, on a
    // cover, what it kept from before)
    if (h.state === 'rest') return false;
    if (h.state === 'done') {
      putCompare(h.compare);
      setState('done');
      return true;
    }
    if (!h.beats || !h.initial || typeof h.pos !== 'number' || typeof h.lead !== 'number') return false;
    active = { ...spec, beats: h.beats, initial: h.initial };
    lead = h.lead;
    // a playing run went on while the page changed (and goes on until its first
    // play here, see play()); a paused one waited
    pos = h.pos + (h.state === 'play' ? age : 0);
    if (h.state === 'play') carry = { pos: h.pos, at: h.at };
    if (!spec.loop && pos >= lead + loopLength(active)) {
      carry = null;
      runs += 1;
      root.dataset.runs = String(runs);
      setState('done');
      return true;
    }
    build();
    setState('pause');
    load();
    return true;
  };

  // ---- a cover coming back as it was left, when no hand-over decided it
  // (see `kept`). A paused run that is not on screen is built just after the
  // swap (see below), so the swap itself builds only what shows.
  const takeKept = () => {
    const k = kept.get(name);
    if (!k) return;
    kept.delete(name);
    root.dataset.kept = k.state; // for check scripts
    runs = k.runs ?? 0;
    root.dataset.runs = String(runs);
    const sameLayout = k.layout === (phoneLayout() ? 'm' : 'd');
    if (k.state === 'done' || !sameLayout || !k.beats || !k.initial || typeof k.pos !== 'number') {
      // ended, or a run for the other layout's framings: the ended compare,
      // never the run from its start
      if (sameLayout) putCompare(k.compare);
      setState('done');
      return;
    }
    active = { ...spec, beats: k.beats, initial: k.initial };
    lead = k.lead ?? spec.leadMs;
    pos = k.pos;
    setState('pause');
    if (peeks()) build();
    else {
      // Built ahead, never in the frame the cover is revealed (building is when
      // its layers change, and a reveal must not wait on that): when the page is
      // idle after the change, or at the visitor's first scroll input (a wheel
      // turn, a touch, a key), which comes before the page has moved.
      const ac = new AbortController();
      const ahead = () => {
        ac.abort();
        window.clearTimeout(t);
        if (!stopped && state === 'pause' && !anims.length) build();
      };
      const ric = (window as Window & { requestIdleCallback?: (cb: () => void, o?: object) => number })
        .requestIdleCallback;
      const t = window.setTimeout(() => (ric ? ric(ahead, { timeout: 800 }) : ahead()), 700);
      for (const ev of ['wheel', 'touchstart', 'keydown', 'pointerdown'])
        window.addEventListener(ev, ahead, { passive: true, capture: true, signal: ac.signal });
      cleanups.push(() => {
        ac.abort();
        window.clearTimeout(t);
      });
    }
    load();
  };
  if (!reducedMotion() && !frozen) {
    if (!takeHandoff() && !root.closest('.case__panel')) takeKept();
  }

  // ---- replay, from the button in the panel; never a click on the card
  const onReplay = (e: Event) => {
    e.preventDefault();
    e.stopPropagation();
    replay();
  };
  replayBtn?.addEventListener('click', onReplay);
  cleanups.push(() => replayBtn?.removeEventListener('click', onReplay));
  // a visitor who takes hold of the rest frame (the compare) before the scene
  // has started keeps it: the scene does not start under their hand
  const takeOver = () => {
    if (state === 'rest' && !spec.loop) {
      anims.forEach((a) => a.cancel());
      anims = [];
      setState('done');
    }
  };
  root.querySelectorAll('.compare__hit, .compare__range').forEach((el) => {
    el.addEventListener('pointerdown', takeOver);
    el.addEventListener('keydown', takeOver);
  });

  // for check scripts
  (root as HTMLElement & { scene?: object }).scene = {
    get state() {
      return state;
    },
    get time() {
      readPos();
      return pos;
    },
    get playState() {
      return anims[0]?.playState ?? 'idle';
    },
    get runs() {
      return runs;
    },
    get lead() {
      return lead;
    },
    replay,
    get total() {
      return total;
    },
    get beats() {
      return active.beats.map((b) => [b.start, b.length, b.name]);
    },
  };

  return () => {
    stopped = true;
    cleanups.forEach((fn) => fn());
    anims.forEach((a) => a.cancel());
  };
}

/**
 * Runs the scene in `selector` on every page that has one: the cover on the
 * landing page, the hero on its case study. It mounts as soon as the new page
 * is swapped in (astro:after-swap), before the view transition draws it, so a
 * hero that takes over a cover's run shows it from the first frame of the move;
 * astro:page-load covers the first load. One scene per page.
 */
export function mountScene(selector: string, spec: SceneSpec) {
  let stop: (() => void) | null = null;
  let mounted: HTMLElement | null = null;
  const mount = () => {
    const root = document.querySelector<HTMLElement>(selector);
    if (root && root === mounted) return;
    stop?.();
    stop = null;
    mounted = root;
    if (root) stop = runScene(root, spec);
  };
  document.addEventListener('astro:after-swap', mount);
  document.addEventListener('astro:page-load', mount);
}
