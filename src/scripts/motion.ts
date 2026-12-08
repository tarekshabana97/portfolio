// Small, dependency-free behaviour for the site:
//  - entrance of the hero and scroll reveals (classes only, the motion is in CSS)
//  - which pieces take part in the cover <-> case-study view transition
//  - the page-wide "you" cursor and the Insights drag-to-compare
//  - the live size chip on the hero headline
//  - the Telther call timer
//  - the section list and the side-scrolling strips on a case study
// init() runs again after every client-side navigation (astro:page-load).

// first, so its loader is the one the rewind below wraps (listeners run in order)
import './page-warm';

const root = document.documentElement;
let cleanups: Array<() => void> = [];
let arrivedBySwap = false;
let nav: { from: string; to: string; traverse: boolean } = { from: '', to: '', traverse: false };

const caseSlug = (path: string) => path.match(/^\/work\/([^/]+)/)?.[1] ?? null;
const isHome = (path: string) => path === '/' || path === '';

/** Only the cover that is opening (or being returned to) carries transition names. */
function nameCover(slug: string | null) {
  document.querySelectorAll('.cover.vt-on').forEach((c) => c.classList.remove('vt-on'));
  if (slug) document.querySelector(`.cover[data-cover="${slug}"]`)?.classList.add('vt-on');
}

/* Going back to the landing page from a case study, two ways:
   - panel: the hero panel is still mostly on screen, so it travels into its
     cover, as when it opened (the CSS in global.css).
   - rewind: the visitor is further down and the hero has scrolled away. The page
     zooms out and glides up to its top (rewindToTop), then the panel travels.
   - shrink: the same case with reduced motion or a browser-drawn back swipe. What
     is on screen shrinks into the cover's card and fades into it (shrinkInto). */
let vtMode: '' | 'shrink' = '';
/** true while going back through rewindToTop; html[data-vt-mode='rewind'] after the swap */
let rewound = false;
let rewindScale = 0.88;
/** Forward (or back) into a case study that was left further down: its hero is
 *  off screen where the page is restored, so nothing travels and the pages
 *  cross-fade. With names on, the cover's panel flew off the top of the window
 *  to reach a hero thousands of pixels above it and left the page blank on the
 *  way (audit 2026-11-19, finding 4). */
let deepArrival = false;

/* Where the landing page was when it was left, kept beside the browser's own
   record. A back press just as the case study swaps in lets the router write
   the case study's scroll position (0) into the landing page's history entry,
   and the landing page then came back at its very top (audit 2026-11-19,
   finding 5). The entry's index says which visit the record belongs to. */
const HOME_Y = 'home-y';
function saveHomeY() {
  try {
    const index = (history.state as { index?: number } | null)?.index;
    sessionStorage.setItem(HOME_Y, JSON.stringify({ index, y: window.scrollY }));
  } catch {
    /* storage can be blocked; the browser's record is used as it is */
  }
}
function homeY(saved: { index?: number; scrollY?: number } | null): number | null {
  if (typeof saved?.scrollY !== 'number') return null;
  if (saved.scrollY > 0) return saved.scrollY;
  try {
    const rec = JSON.parse(sessionStorage.getItem(HOME_Y) ?? 'null');
    if (rec && rec.index === saved.index && typeof rec.y === 'number' && rec.y > 0) return rec.y;
  } catch {
    /* nothing saved */
  }
  return saved.scrollY;
}

/* The dot grid that shows around the zoomed-out case study is the landing page's
   own, already where it will be when the landing page appears, so the dots never
   cross-fade between two grids. Its offset on screen is measured as the landing
   page is left: where it sits now (the browser back button returns to this
   scroll position) and where it sits while the covers stack ("Back to work"
   lands the cover at its stop, where the dot layer is held still). */
const DOT = 42;
const mod = (v: number) => ((v % DOT) + DOT) % DOT;
function saveDots() {
  const layer = document.querySelector<HTMLElement>('.work__dots');
  const held = layer ? parseFloat(getComputedStyle(layer).backgroundPositionY) : NaN;
  let leave = mod(3 - window.scrollY);
  if (layer && Number.isFinite(held)) {
    const r = layer.getBoundingClientRect();
    if (r.height && r.top <= 0.5 && r.bottom >= window.innerHeight - 0.5) leave = mod(r.top + held);
  }
  const stuck = Number.isFinite(held) ? mod(held) : leave;
  try {
    sessionStorage.setItem('vt-dots', JSON.stringify({ w: window.innerWidth, h: window.innerHeight, leave, stuck }));
  } catch {
    /* storage can be blocked; the dots then simply cross-fade */
  }
}
function deskPhase(traverse: boolean): number | null {
  try {
    const d = JSON.parse(sessionStorage.getItem('vt-dots') ?? 'null');
    if (d && d.w === window.innerWidth && d.h === window.innerHeight) return traverse ? d.leave : d.stuck;
  } catch {
    /* nothing saved */
  }
  return null;
}

// A back swipe that the browser animates itself (Safari, Chrome on phones) gets no
// animation of ours on top. Capture runs before the router's own popstate listener.
let uaTransition = false;
window.addEventListener(
  'popstate',
  (e) => (uaTransition = Boolean((e as PopStateEvent & { hasUAVisualTransition?: boolean }).hasUAVisualTransition)),
  { capture: true },
);

document.addEventListener('astro:before-preparation', (event) => {
  const e = event as Event & {
    from: URL;
    to: URL;
    navigationType?: string;
    loader: () => Promise<void>;
    signal: AbortSignal;
  };
  nav = { from: e.from.pathname, to: e.to.pathname, traverse: e.navigationType === 'traverse' };
  const ua = nav.traverse && uaTransition;
  uaTransition = false;
  const to = caseSlug(nav.to);
  root.dataset.vtTo = to ? 'case' : 'home';
  delete root.dataset.vtMode;
  vtMode = '';
  rewound = false;
  if (to && isHome(nav.from)) saveDots();
  if (isHome(nav.from) && !isHome(nav.to)) saveHomeY();
  // on a traverse the history entry is already the target's: where it will be restored
  const restoreY = nav.traverse ? ((history.state as { scrollY?: number } | null)?.scrollY ?? 0) : 0;
  deepArrival = Boolean(to) && restoreY > window.innerHeight * 0.6;
  const hero = document.querySelector('.case__panel');
  if (isHome(nav.to) && hero && hero.getBoundingClientRect().bottom < window.innerHeight * 0.4) {
    // Further down a case study: zoom out, glide up to the top while the landing
    // page loads, then close the hero panel into its cover as usual (rewindToTop).
    // With reduced motion, or a browser-drawn back swipe, it shrinks in place.
    if (!ua && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const load = e.loader;
      const phase = deskPhase(nav.traverse);
      rewound = true;
      e.loader = async () => {
        await Promise.all([load(), rewindToTop(e.signal, phase)]);
      };
    } else vtMode = 'shrink';
  }
  // leaving the landing page: the clicked cover takes part, nothing else does
  nameCover(deepArrival ? null : to);
  // leaving a case study: its header takes part only when going back to the
  // landing page while the header is still on screen
  document.querySelector('.case')?.classList.toggle('vt-on', isHome(nav.to) && !vtMode);
});

document.addEventListener('astro:before-swap', (event) => {
  if (vtMode !== 'shrink') return;
  const slug = caseSlug(nav.from);
  const vt = (event as Event & { viewTransition?: ViewTransition }).viewTransition;
  vt?.ready.then(() => slug && shrinkInto(slug)).catch((err) => console.error('[shrink]', err));
});

/** Back from further down a case study, before the transition takes its picture:
 *  the live page zooms out around the middle of the window into a plain sheet on
 *  the dotted page, then glides up until its top (the hero panel) is on screen.
 *  Nothing really scrolls: the body moves and scales with `translate` and `scale`,
 *  so sticky parts and the saved scroll positions are left alone. Near the end of
 *  the glide everything but the hero panel and the header's chip, eyebrow and
 *  title fades, and what is left of the sheet becomes one piece (vt-sheet) that
 *  the transition then closes into the cover's card, while the panel and the
 *  header text travel to their places in it. */
function rewindToTop(signal: AbortSignal, phase: number | null): Promise<void> {
  const body = document.body;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const s = vw < 600 ? 0.86 : 0.88;
  rewindScale = s;
  // a point p inside the body is drawn at  top + o + t + s * (p - o)
  const top = body.getBoundingClientRect().top; // the body's top on screen now
  const o = vh / 2 - top; // zoom around the middle of the window
  const margin = (vh * (1 - s)) / 2; // where the page's top comes to rest
  const t = margin - top - o * (1 - s);
  const ease = getComputedStyle(root).getPropertyValue('--ease-move').trim() || 'ease';
  // anything above that never revealed (a jump from the section list) is shown
  // finished, so the glide passes over real content
  root.classList.add('rv-instant');
  document.querySelectorAll('[data-reveal]').forEach((el) => el.classList.add('is-in', 'is-settled'));
  document.querySelectorAll('[data-grow]').forEach((el) => el.classList.add('is-in'));
  document.querySelectorAll('[data-open]').forEach((el) => el.classList.add('is-open'));
  // the dotted page shows around the sheet, its dots already where the landing
  // page's will be (or carrying on this page's grid when that is not known)
  root.style.setProperty('--desk-y', `${phase ?? mod(3 - window.scrollY)}px`);
  root.classList.add('rewinding');
  body.style.transformOrigin = `50% ${o}px`;
  body.style.borderRadius = `${20 / s}px`;
  body.style.boxShadow = `0 0 0 ${1 / s}px var(--line)`;
  // the sheet: the page's own dots fade under a plain card colour as it zooms out
  const sheet = document.createElement('div');
  sheet.className = 'rewind-sheet';
  sheet.setAttribute('aria-hidden', 'true');
  body.prepend(sheet);
  const anims: Animation[] = [sheet.animate({ opacity: [0, 1] }, { duration: 280, easing: 'ease', fill: 'forwards' })];
  // the pinned button and section list are page chrome, not page: they fade first
  // (the "you" cursor, kept across pages, is hidden by the class instead)
  document.querySelectorAll<HTMLElement>('.case-pin, .rail').forEach((el) =>
    anims.push(el.animate({ opacity: [1, 0] }, { duration: 160, easing: 'ease', fill: 'forwards' })),
  );
  const zoom = body.animate({ scale: [1, s] }, { duration: 320, easing: ease, fill: 'forwards' });
  // a longer way up takes a little longer, but stays quick
  const glide = Math.round(Math.min(620, Math.max(380, 300 + Math.sqrt(Math.abs(t)) * 3)));
  const move = body.animate(
    { translate: ['0px 0px', `0px ${t}px`] },
    { duration: glide, delay: 220, easing: 'cubic-bezier(0.65, 0, 0.35, 1)', fill: 'forwards' },
  );
  // as the top arrives, only the pieces that travel into the cover stay
  const keep = [...document.querySelectorAll('.case .case__panel, .case .vt-text')];
  const fadeAt = { duration: 200, delay: Math.max(0, 220 + glide - 230), easing: 'ease', fill: 'forwards' as const };
  const fadeAround = (parent: Element) => {
    for (const child of Array.from(parent.children)) {
      if (child === sheet || keep.includes(child)) continue;
      if (child.matches('script, style, .you')) continue;
      if (keep.some((k) => child.contains(k))) fadeAround(child);
      else anims.push(child.animate({ opacity: [1, 0] }, fadeAt));
    }
  };
  fadeAround(body);
  const hold = (ev: Event) => ev.preventDefault();
  window.addEventListener('wheel', hold, { passive: false });
  window.addEventListener('touchmove', hold, { passive: false });
  const release = () => {
    window.removeEventListener('wheel', hold);
    window.removeEventListener('touchmove', hold);
  };
  // a cancelled navigation leaves the page as it was
  signal.addEventListener('abort', () => {
    release();
    [zoom, move, ...anims].forEach((a) => a.cancel());
    sheet.remove();
    root.classList.remove('rewinding', 'rewound');
    root.style.removeProperty('--desk-y');
    body.style.transformOrigin = body.style.borderRadius = body.style.boxShadow = '';
  });
  return Promise.all([zoom.finished, move.finished])
    .then(() => {
      release();
      if (signal.aborted) return;
      // The sheet becomes a single piece: the part on screen (down to just past
      // the bottom of the window), with the round corners and line the body had.
      // The body itself goes see-through, so the transition's picture of the
      // page is only the dotted page, which matches the landing page's.
      sheet.style.bottom = 'auto';
      sheet.style.height = `${(vh + 40 - margin) / s}px`;
      sheet.style.borderRadius = `${20 / s}px`;
      sheet.style.boxShadow = `0 0 0 ${1 / s}px var(--line)`;
      sheet.style.setProperty('view-transition-name', 'vt-sheet');
      body.style.boxShadow = '';
      root.classList.add('rewound');
    })
    .catch(() => release());
}

/** The old page (what was on screen) shrinks into the cover's card, then fades into it. */
function shrinkInto(slug: string) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const old = '::view-transition-old(root)';
  const fresh = '::view-transition-new(root)';
  const card = document.querySelector(`.cover[data-cover="${slug}"] .cover__card`)?.getBoundingClientRect();
  root.animate({ opacity: [0, 1] }, { duration: 360, delay: 60, easing: 'ease', fill: 'both', pseudoElement: fresh });
  if (!card || card.bottom < 0 || card.top > vh) {
    root.animate({ opacity: [1, 0] }, { duration: 220, easing: 'ease', fill: 'both', pseudoElement: old });
    return;
  }
  // The picture keeps its size and is cropped by its own box. The box shrinks to
  // the card's shape (in unscaled pixels) while everything scales down onto the
  // card, centred across it and lined up with its top. The box draws the card's
  // round corners and 1px line, so the case study reads as closing into its card,
  // then it fades into the real one.
  const s = Math.max(card.width / vw, card.height / vh);
  const side = (vw * s - card.width) / 2 / s;
  const css = getComputedStyle(root);
  const ease = css.getPropertyValue('--ease-move').trim() || 'ease';
  const line = css.getPropertyValue('--line').trim() || '#e6e0d0';
  root.animate(
    {
      transform: ['none', `translate(${card.left}px, ${card.top}px) scale(${s})`],
      width: [`${vw}px`, `${card.width / s}px`],
      height: [`${vh}px`, `${card.height / s}px`],
      objectPosition: ['0px 0px', `${-side}px 0px`],
      borderRadius: ['0px', `${28 / s}px`],
      boxShadow: [`0 0 0 0px ${line}`, `0 0 0 ${1 / s}px ${line}`],
    },
    { duration: 640, easing: ease, fill: 'both', pseudoElement: old },
  );
  root.animate({ opacity: [1, 0] }, { duration: 200, delay: 420, easing: 'ease', fill: 'both', pseudoElement: old });
}

document.addEventListener('astro:after-swap', () => {
  // the router replaces the attributes of <html>, so put the flags back
  root.classList.add('js');
  root.classList.toggle('you-on', youOn);
  root.dataset.vtTo = caseSlug(nav.to) ? 'case' : 'home';
  const mode = vtMode || (rewound ? 'rewind' : '');
  if (mode) root.dataset.vtMode = mode;
  else delete root.dataset.vtMode;
  // the sheet's corners, in its own (zoomed-out) pixels, for the card it closes into
  if (rewound) root.style.setProperty('--vt-sheet-r', `${20 / rewindScale}px`);
  arrivedBySwap = true;
  // Back and forward: the router restores the saved scroll position with the
  // page's smooth scrolling, so the page would still be scrolling (from the top)
  // while the transition runs, and the cover would not be where it lands. Jump
  // there now, as a browser does on a normal back.
  const saved = history.state as { index?: number; scrollX?: number; scrollY?: number } | null;
  if (nav.traverse && typeof saved?.scrollY === 'number') {
    const top = isHome(nav.to) ? (homeY(saved) ?? saved.scrollY) : saved.scrollY;
    window.scrollTo({ left: saved.scrollX ?? 0, top, behavior: 'instant' });
  }
  // A page that arrives through a transition is shown finished, before the new
  // state is captured, so the transition lands on settled elements.
  root.classList.add('rv-instant');
  document.querySelector('.hero')?.classList.add('is-in');
  // A case study opened from a link starts at the top, so only its first screen
  // is shown finished and the rest still reveals on scroll. Going back or forward
  // restores a scroll position, so everything is shown finished.
  // (All the positions are read before any class is written: reading one after
  // a write makes the browser lay the whole new page out again, every time.)
  const firstScreenOnly = Boolean(caseSlug(nav.to)) && !nav.traverse;
  const vh = window.innerHeight;
  const reveals = [...document.querySelectorAll('[data-reveal]')];
  const below = firstScreenOnly ? reveals.map((el) => el.getBoundingClientRect().top > vh) : [];
  reveals.forEach((el, i) => {
    if (!below[i]) el.classList.add('is-in', 'is-settled');
  });
  // devices that wait to be fully on screen (data-open) are shown open too,
  // unless their block is still waiting to reveal
  document.querySelectorAll('[data-open]').forEach((el) => {
    if (el.closest('[data-reveal]')?.classList.contains('is-in') ?? true) el.classList.add('is-open');
  });
  // chart bars (data-grow) are shown grown too, except the ones still below the
  // fold on a fresh arrival, which grow when they are scrolled to
  const grows = [...document.querySelectorAll('[data-grow]')];
  const growBelow = firstScreenOnly ? grows.map((el) => el.getBoundingClientRect().bottom > vh) : [];
  grows.forEach((el, i) => {
    if (growBelow[i]) return;
    if (el.closest('[data-reveal]')?.classList.contains('is-in') ?? true) el.classList.add('is-in');
  });
  nameCover(vtMode ? null : caseSlug(nav.from));
  document.querySelector('.case')?.classList.toggle('vt-on', isHome(nav.from) && !deepArrival);
  // "Back to work" links to the cover that was opened (/#insights). The router jumps
  // to the hash with the page's smooth scrolling, which would still be moving
  // when the transition takes its picture, so put the cover at the top now.
  if (!nav.traverse && isHome(nav.to)) {
    const target = location.hash ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null;
    const cover = target?.nextElementSibling as HTMLElement | null;
    const stack = cover?.classList.contains('cover') ? cover.closest<HTMLElement>('.work') : null;
    if (target && cover && stack) {
      // Land the cover exactly where it stops, the place the snap would take it
      // (stopOf in snapCovers). The anchor's scroll margin cannot say that for
      // covers that stop above the window's top, and it is worked out from the
      // stack's default height until init() measures: "Back to work" landed 98px
      // short on a phone and 445px short in a short tablet window, and the first
      // scroll then made the cover jump (audit 2026-11-19, finding 11). So the
      // stack is measured here first, as init() does.
      const all = [...stack.querySelectorAll<HTMLElement>('.cover')];
      if (all.length > 1) {
        stack.style.setProperty('--stack-h', Math.max(...all.map((c) => c.offsetHeight)) + 'px');
        const card = all[0].querySelector<HTMLElement>('.cover__frame');
        stack.style.setProperty('--stack-lbl', (card ? all[0].offsetHeight - card.offsetHeight : 0) + 'px');
      }
      const sticks = getComputedStyle(cover).position === 'sticky';
      const top = target.getBoundingClientRect().bottom + window.scrollY - (parseFloat(getComputedStyle(cover).top) || 0);
      if (sticks) window.scrollTo({ top: Math.round(top), behavior: 'instant' });
      else target.scrollIntoView({ behavior: 'instant', block: 'start' });
    } else target?.scrollIntoView({ behavior: 'instant', block: 'start' });
  }
});

// --- the "you" cursor: the visitor's pointer, page-wide, mouse only.
// Listeners are attached once; the element itself is kept across page swaps.
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');

/** "alt" when the surface under the pointer is green or dark, where a green cursor would disappear. */
const toneCache = new WeakMap<Element, string>();

// --- the whole cover card opens its case study, not only the title and button.
// A click anywhere on the card clicks its button, so the router and the view
// transition run as usual. Left alone: links and controls inside the card, the
// Insights drag-to-compare, a drag of any kind and selecting text. The keyboard
// keeps the title link and the button (the card itself is not a tab stop).
let downAt: [number, number] | null = null;
document.addEventListener('pointerdown', (e) => (downAt = [e.clientX, e.clientY]), true);
const coverButton = (e: MouseEvent) => {
  const t = e.target as Element | null;
  const card = t?.closest?.('.cover__card');
  if (!card || e.defaultPrevented) return null;
  if (t!.closest('a, button, input, label, .compare__hit, .compare__handle')) return null;
  if (downAt && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6) return null;
  if (String(window.getSelection() ?? '').trim()) return null;
  return card.querySelector<HTMLAnchorElement>('a.btn');
};
document.addEventListener('click', (e) => {
  const btn = coverButton(e);
  if (!btn || e.button !== 0) return;
  if (e.metaKey || e.ctrlKey || e.shiftKey) window.open(btn.href, '_blank', 'noopener');
  else btn.click();
});
document.addEventListener('auxclick', (e) => {
  const btn = e.button === 1 ? coverButton(e) : null;
  if (btn) window.open(btn.href, '_blank', 'noopener');
});

function toneAt(el: Element | null): string {
  if (!el) return '';
  const cached = toneCache.get(el);
  if (cached !== undefined) return cached;
  let tone = '';
  for (let n: Element | null = el; n; n = n.parentElement) {
    if (n.classList.contains('you')) continue;
    const m = getComputedStyle(n).backgroundColor.match(/[\d.]+/g);
    if (!m) continue;
    const [r, g, b, a = 1] = m.map(Number);
    if (a < 0.5) continue; // see-through, keep looking further up
    // distance from the cursor's own green (#2f5d4a)
    tone = Math.hypot(r - 47, g - 93, b - 74) < 115 ? 'alt' : '';
    break;
  }
  toneCache.set(el, tone);
  return tone;
}
/* Over anything that opens or does something, the cursor is a pointing hand, as
   the system cursor would be. The drag-to-compare keeps the arrow. */
const CLICKABLE =
  'a[href], button:not(:disabled), summary, select, label[for], [role="button"], [role="tab"], [role="link"], input[type="checkbox"], input[type="radio"], input[type="submit"], .cover__card';
function setHand(el: HTMLElement, under: Element | null) {
  const hand = Boolean(under?.closest?.(CLICKABLE)) && !under!.closest('.compare__hit, .compare__handle');
  if (hand !== el.hasAttribute('data-hand')) el.toggleAttribute('data-hand', hand);
}
let youOn = false;
let lastPoint: [number, number] | null = null;
const setYou = (on: boolean) => {
  youOn = on;
  root.classList.toggle('you-on', on);
};
window.addEventListener(
  'pointermove',
  (e) => {
    if (e.pointerType === 'touch' || !finePointer.matches) return;
    const el = document.querySelector<HTMLElement>('.you');
    if (!el) return;
    lastPoint = [e.clientX, e.clientY];
    el.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
    const tone = toneAt(e.target as Element | null);
    if (el.dataset.tone !== tone) el.dataset.tone = tone;
    setHand(el, e.target as Element | null);
    if (!youOn && document.hasFocus()) setYou(true);
  },
  { passive: true },
);
// macOS hides the cursor only for the active window, yet Chrome keeps sending
// mouse moves to a page behind another app's window. Both cursors would show.
// So while the window is not focused the system cursor is the only one. The
// first move after focus returns switches the page cursor back to none, a real
// change, which makes Chrome hide the system cursor again even when macOS
// redrew it in between (Cmd+Tab, the screenshot crosshair).
window.addEventListener('blur', () => setYou(false));
document.addEventListener('visibilitychange', () => {
  if (document.hidden) setYou(false);
});
// A native drag draws the system cursor and a drag picture while pointer events
// stop, so the "you" cursor would freeze where the drag began. Cover cards are
// one big click target and start no drags at all; anywhere else the system
// cursor takes over until the next move after the drop.
document.addEventListener('dragstart', (e) => {
  const t = e.target;
  const el = t instanceof Element ? t : t instanceof Node ? t.parentElement : null;
  if (el?.closest('.cover__card')) e.preventDefault();
  else setYou(false);
});
// Scrolling moves the page under a still pointer, so the surface is read again.
let toneFrame = 0;
window.addEventListener(
  'scroll',
  () => {
    if (!youOn || !lastPoint || toneFrame) return;
    toneFrame = requestAnimationFrame(() => {
      toneFrame = 0;
      const el = document.querySelector<HTMLElement>('.you');
      if (!el || !lastPoint) return;
      const under = document.elementFromPoint(...lastPoint);
      el.dataset.tone = toneAt(under);
      setHand(el, under);
    });
  },
  { passive: true },
);
window.addEventListener('pointerdown', () => document.querySelector('.you')?.classList.add('is-down'));
window.addEventListener('pointerup', () => document.querySelector('.you')?.classList.remove('is-down'));
// leaving the window hands the pointer back to the system
root.addEventListener('mouseleave', () => setYou(false));
finePointer.addEventListener('change', () => setYou(false));

async function startHero(hero: Element) {
  // Wait for the headline font and the portrait, so nothing swaps or pops in
  // while the entrance is playing. Never wait longer than 0.8s.
  const img = hero.querySelector<HTMLImageElement>('.stamp__img');
  const ready = Promise.all([
    document.fonts?.ready,
    img && !img.complete ? img.decode().catch(() => undefined) : undefined,
  ]);
  await Promise.race([ready, new Promise((r) => window.setTimeout(r, 800))]);
  requestAnimationFrame(() => requestAnimationFrame(() => hero.classList.add('is-in')));
}

/** A cubic-bezier timing function, as CSS draws it (x is time, y is progress). */
function bezier(x1: number, y1: number, x2: number, y2: number) {
  const at = (a: number, b: number, t: number) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  const slope = (a: number, b: number, t: number) => 3 * a * (1 - t) ** 2 + 6 * (b - a) * t * (1 - t) + 3 * (1 - b) * t * t;
  return (x: number) => {
    if (x <= 0 || x >= 1) return Math.min(1, Math.max(0, x));
    let t = x;
    for (let i = 0; i < 8; i++) {
      const d = slope(x1, x2, t);
      if (Math.abs(d) < 1e-6) break;
      t -= (at(x1, x2, t) - x) / d;
      t = Math.min(1, Math.max(0, t));
    }
    return at(y1, y2, t);
  };
}

/* --- landing page: the page finishes the move between two covers (Tarek,
   2026-11-17: "when it reaches like 80% past the previous case study have it
   snap to the top"). When a scroll the visitor made comes to rest with the next
   card over 80% of the one before, the page glides on until that card has
   landed at its stop. On the way up, once a card has come 80% of the way off
   the one before (20% or less still covered), the page glides back until that
   one is clear and at its stop. Anywhere else, the page stays where the scroll
   ended: between 20% and 80%, before the first cover lands and after the last.
   It never pulls against the way the visitor was going.

   Not CSS scroll snapping: Chrome's proximity range is a third of the window
   whatever the distance, so a card 60% over would be pulled too, and the first
   and last stops would tug as the visitor enters or leaves the section.

   It acts on rest only (scrollend: after trackpad momentum, a touch fling and
   the keyboard's own smooth scroll), only after the visitor's own wheel, touch
   or scroll keys (not after find-in-page, a link to #insights, scroll
   restoration or "Back to work"), never while a finger or the mouse button is
   down, and not at all with reduced motion. Any input during the glide hands
   the page straight back. */
function snapCovers(covers: HTMLElement[], reduce: MediaQueryList): () => void {
  const COVERED = 0.8;
  const UNCOVERED = 0.2;
  const ease = bezier(0.5, 0, 0.1, 1); // --ease-move
  const ac = new AbortController();
  const on = { passive: true, signal: ac.signal } as const;
  // the visitor's input arms a scroll; the scroll that follows it within 500ms
  // is theirs until it comes to rest
  let armedAt = -Infinity;
  let theirs = false;
  let dir = 0;
  let lastY = window.scrollY;
  let touches = 0;
  let pressed = false;
  let glide = 0;
  let glideY = NaN;
  let idle = 0;
  let wait = 0;

  const stop = () => {
    if (glide) cancelAnimationFrame(glide);
    glide = 0;
    glideY = NaN;
    window.clearTimeout(wait);
  };
  const arm = () => {
    stop();
    armedAt = performance.now();
  };
  const cardTop = (c: HTMLElement) =>
    (c.querySelector('.cover__frame') ?? c).getBoundingClientRect().top;
  /** where the page is when this cover has landed at its stop */
  const stopOf = (c: HTMLElement) => {
    const anchor = c.previousElementSibling as HTMLElement | null;
    const flowTop = (anchor ?? c).getBoundingClientRect().bottom + window.scrollY;
    return Math.round(flowTop - (parseFloat(getComputedStyle(c).top) || 0));
  };
  /** how much of cover i the next card hides now, 0 to 1 (as --p, without reduced motion) */
  const covered = (i: number) => {
    const a = covers[i].getBoundingClientRect();
    const next = covers[i + 1];
    const card = cardTop(next);
    const hidden = Math.min(a.height, Math.max(0, a.bottom - card));
    const reach = Math.max(1, a.height - (card - next.getBoundingClientRect().top));
    return hidden / reach;
  };
  const glideTo = (to: number) => {
    const from = window.scrollY;
    const d = to - from;
    if (Math.abs(d) < 2) return;
    const ms = Math.round(Math.min(560, Math.max(360, 240 + Math.sqrt(Math.abs(d)) * 18)));
    const t0 = performance.now();
    root.dataset.coverSnap = String(to); // for the checks
    const step = (now: number) => {
      // something else moved the page (find-in-page, a link): let it
      if (Number.isFinite(glideY) && Math.abs(window.scrollY - glideY) > 3) return stop();
      const k = Math.min(1, (now - t0) / ms);
      glideY = Math.round(from + d * ease(k));
      window.scrollTo({ top: glideY, behavior: 'instant' });
      glide = k < 1 ? requestAnimationFrame(step) : 0;
      if (!glide) glideY = NaN;
    };
    glide = requestAnimationFrame(step);
  };
  const rest = () => {
    window.clearTimeout(idle);
    if (touches || pressed) return; // still held: the release brings another rest
    const mine = theirs;
    theirs = false;
    if (!mine || glide || reduce.matches) return;
    // A wheel spun fast can come to rest for a moment between two turns. The
    // move waits 90ms, and any input in that time (arm) calls it off.
    window.clearTimeout(wait);
    wait = window.setTimeout(() => {
      for (let i = 0; i < covers.length - 1; i++) {
        const p = covered(i);
        if (p <= 0.002 || p >= 0.998) continue;
        if (dir > 0 && p >= COVERED) glideTo(stopOf(covers[i + 1]));
        else if (dir < 0 && p <= UNCOVERED) glideTo(stopOf(covers[i]));
        return;
      }
    }, 90);
  };

  window.addEventListener(
    'scroll',
    () => {
      const y = window.scrollY;
      if (y !== lastY && !glide) dir = Math.sign(y - lastY);
      lastY = y;
      if (!glide && performance.now() - armedAt < 500) theirs = true;
      if (!('onscrollend' in window)) {
        window.clearTimeout(idle);
        idle = window.setTimeout(rest, 180);
      }
    },
    on,
  );
  window.addEventListener('scrollend', rest, on);
  window.addEventListener('wheel', arm, on);
  window.addEventListener(
    'touchstart',
    (e) => {
      touches = e.touches.length;
      arm();
    },
    on,
  );
  const lift = (e: TouchEvent) => {
    touches = e.touches.length;
    armedAt = performance.now(); // the fling after a lift is still theirs
  };
  window.addEventListener('touchend', lift, on);
  window.addEventListener('touchcancel', lift, on);
  const SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', ' ', 'Home', 'End']);
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.defaultPrevented || !SCROLL_KEYS.has(e.key)) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest?.('input, textarea, select, [contenteditable]')) return;
      arm();
    },
    on,
  );
  // the page's own scrollbar (a click there lands on <html>)
  window.addEventListener(
    'pointerdown',
    (e) => {
      stop();
      if (e.target === root) {
        pressed = true;
        arm();
      }
    },
    on,
  );
  const release = () => {
    if (!pressed) return;
    pressed = false;
    armedAt = performance.now();
  };
  window.addEventListener('pointerup', release, on);
  window.addEventListener('pointercancel', release, on);
  // a missed pointerup (the button let go outside the window) must not block it
  window.addEventListener('pointermove', (e) => e.buttons === 0 && release(), on);
  document.addEventListener('astro:before-preparation', stop, { signal: ac.signal });
  return () => {
    ac.abort();
    stop();
    window.clearTimeout(idle);
    delete root.dataset.coverSnap;
  };
}

function init() {
  cleanups.forEach((fn) => fn());
  cleanups = [];
  const swapped = arrivedBySwap;
  arrivedBySwap = false;

  // --- after a page swap the pointer has not moved, so re-read what is under it
  const you = document.querySelector<HTMLElement>('.you');
  if (you && lastPoint) {
    you.dataset.tone = toneAt(document.elementFromPoint(...lastPoint));
  }

  // --- hero entrance
  const hero = document.querySelector('.hero');
  if (hero && !swapped) startHero(hero);

  // --- reveal on scroll
  const settle = (el: Element) => window.setTimeout(() => el.classList.add('is-settled'), 1800);
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        e.target.classList.add('is-in');
        settle(e.target);
        io.unobserve(e.target);
      }
    },
    { threshold: 0.18, rootMargin: '0px 0px -6% 0px' },
  );
  document.querySelectorAll('[data-reveal]:not(.is-in)').forEach((el) => io.observe(el));
  cleanups.push(() => io.disconnect());

  // --- a device that animates open (the LyRise laptop) starts only once all of
  // it is on screen, bottom edge included, so the moment is not missed below
  // the fold. The observed element is its first child, the device itself.
  const opener = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (e.intersectionRatio < 0.99) continue;
        const box = e.target.closest('[data-open]');
        box?.classList.add('is-open');
        opener.unobserve(e.target);
      }
    },
    { threshold: [0.99, 1] },
  );
  document.querySelectorAll('[data-open]:not(.is-open)').forEach((el) => {
    if (el.firstElementChild) opener.observe(el.firstElementChild);
  });
  cleanups.push(() => opener.disconnect());

  // --- chart bars grow pair by pair, each only once the whole pair (both
  // designs' bars for one task) is on screen, not while it is below the fold
  const grower = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (e.intersectionRatio < 0.99) continue;
        e.target.classList.add('is-in');
        grower.unobserve(e.target);
      }
    },
    { threshold: [0.99, 1] },
  );
  document.querySelectorAll('[data-grow]:not(.is-in)').forEach((el) => grower.observe(el));
  cleanups.push(() => grower.disconnect());
  if (root.classList.contains('rv-instant')) {
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('rv-instant')));
  }

  // --- landing page: covers stack while scrolling (sticky in Cover.astro).
  // --stack-h is the tallest cover (the shared sticky top, --cover-top in
  // index.astro, depends on it).
  // --p on each cover is how much of it the next cover now hides, and the part
  // under the next cover's card is clipped, so a taller cover never peeks out
  // below. --lbl hides a cover's label while it slides over the one before
  // (24px fades at both ends), so only the cards meet.
  const covers = [...document.querySelectorAll<HTMLElement>('.work .cover')];
  if (covers.length > 1) {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const stack = covers[0].closest<HTMLElement>('.work')!;
    const dots = stack.querySelector<HTMLElement>('.work__dots');
    const anchors = [...stack.querySelectorAll<HTMLElement>('.cover-anchor')];
    const DOT = 42; // the page's dot grid, see body in global.css
    let frame = 0;
    const written: Array<{ lbl: string; p: string; clip: string }> = [];
    // --stack-lbl is the label's height above the card: the shared top centres
    // the card itself in the window, not the card plus its label
    const measure = () => {
      stack.style.setProperty('--stack-h', Math.max(...covers.map((c) => c.offsetHeight)) + 'px');
      const card = covers[0].querySelector<HTMLElement>('.cover__frame');
      stack.style.setProperty('--stack-lbl', (card ? covers[0].offsetHeight - card.offsetHeight : 0) + 'px');
      if (!dots || anchors.length < 2) return;
      // The dot layer (index.astro) sticks from the moment the first cover
      // stops until the last one has landed. --work-extra is the room it needs
      // under the last cover for that, plus up to 41px so the time it stays put
      // is a whole number of dot rows: when it lets go, its dots line up with
      // the page's again and no seam shows at its edges.
      const top = parseFloat(getComputedStyle(covers[0]).top) || 0;
      const first = anchors[0].getBoundingClientRect().top + scrollY;
      const last = anchors[anchors.length - 1].getBoundingClientRect().top + scrollY;
      const held = last - first;
      const extra = dots.offsetHeight - top - covers[covers.length - 1].offsetHeight + ((DOT - (held % DOT)) % DOT);
      stack.parentElement!.style.setProperty('--work-extra', Math.max(0, Math.round(extra)) + 'px');
      // its own dots start where the page's would be at its resting place
      dots.style.backgroundPosition = `${-21 - dots.getBoundingClientRect().left}px ${3 - (first - top)}px`;
    };
    const update = () => {
      frame = 0;
      // every cover is measured first and written after, so the page is laid
      // out once per frame, not once per cover (and only changes are written)
      const vals = covers.map((c, i) => {
        const next = covers[i + 1];
        const prev = covers[i - 1];
        const sticky = getComputedStyle(c).position === 'sticky';
        // where a cover's card starts, below its label
        const cardTop = (el: HTMLElement) =>
          el.querySelector('.cover__frame')?.getBoundingClientRect().top ?? el.getBoundingClientRect().top;
        let hidden = 0;
        let reach = 1; // how much the next card hides once it has landed
        let corner = 0; // the next card's corner radius: this cover shows behind it
        if (next && sticky) {
          const a = c.getBoundingClientRect();
          const card = cardTop(next);
          hidden = Math.min(a.height, Math.max(0, a.bottom - card));
          reach = Math.max(1, a.height - (card - next.getBoundingClientRect().top));
          const nextCard = next.querySelector('.cover__card');
          corner = nextCard ? parseFloat(getComputedStyle(nextCard).borderTopLeftRadius) || 0 : 0;
        }
        // A cover's label only shows once the cover has landed on the one before
        // (the first cover's always shows). It fades in, see Cover.astro.
        let lbl = 1;
        if (prev && sticky) {
          lbl = c.getBoundingClientRect().top - parseFloat(getComputedStyle(c).top) <= 1 ? 1 : 0;
        }
        const p = reduce.matches || !hidden ? 0 : Math.min(1, hidden / reach);
        // Cut this cover where the next card starts, a corner radius further down
        // so it stays behind the next card's rounded corners; 48px of slack on
        // the other sides keeps the shadow and selection handles.
        const cut = Math.round(hidden - corner);
        return { lbl: String(lbl), p: p.toFixed(3), clip: cut > 0 ? `inset(-48px -48px ${cut}px -48px)` : '' };
      });
      covers.forEach((c, i) => {
        const v = vals[i];
        const was = written[i];
        if (was?.lbl !== v.lbl) c.style.setProperty('--lbl', v.lbl);
        if (was?.p !== v.p) c.style.setProperty('--p', v.p);
        if (was?.clip !== v.clip) c.style.clipPath = v.clip;
        written[i] = v;
      });
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const sizes = new ResizeObserver(() => {
      measure();
      onScroll();
    });
    covers.forEach((c) => sizes.observe(c));
    // anything above the covers changing height (fonts, the hero) moves them
    sizes.observe(document.body);
    const onResize = () => {
      measure();
      onScroll();
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);
    measure();
    update();
    cleanups.push(() => {
      sizes.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      cancelAnimationFrame(frame);
    });
    cleanups.push(snapCovers(covers, reduce));
  }

  // --- case study: the "on this page" list follows the section being read
  const spyLinks = document.querySelectorAll<HTMLAnchorElement>('[data-spy-link]');
  if (spyLinks.length) {
    const spy = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const id = (e.target as HTMLElement).dataset.spy || e.target.id;
          spyLinks.forEach((a) => a.classList.toggle('is-active', a.dataset.spyLink === id));
        }
      },
      // a thin band in the upper part of the window decides which section is current
      { rootMargin: '-22% 0px -68% 0px' },
    );
    document.querySelectorAll('[data-spy]').forEach((el) => spy.observe(el));
    cleanups.push(() => spy.disconnect());
  }

  // --- case study: rows of screens that scroll sideways on narrow screens.
  // A strip takes keyboard focus only while it actually scrolls, and its
  // "Swipe for more" pill goes away once it has been scrolled.
  document.querySelectorAll<HTMLElement>('[data-strip]').forEach((strip) => {
    const box = strip.closest<HTMLElement>('[data-strip-box]');
    if (!box) return;
    const sync = () => {
      // a few pixels of outline and rounding do not count as scrolling
      const scrolls = strip.scrollWidth > strip.clientWidth + 4;
      box.classList.toggle('is-static', !scrolls);
      if (scrolls) strip.tabIndex = 0;
      else strip.removeAttribute('tabindex');
    };
    const onScroll = () => {
      if (strip.scrollLeft > 8) box.classList.add('is-scrolled');
    };
    strip.addEventListener('scroll', onScroll, { passive: true });
    const ro = new ResizeObserver(sync);
    ro.observe(strip);
    cleanups.push(() => {
      strip.removeEventListener('scroll', onScroll);
      ro.disconnect();
    });
  });

  // --- looping details only run while their tile is on screen
  const live = new IntersectionObserver((entries) => {
    for (const e of entries) e.target.classList.toggle('is-live', e.isIntersecting);
  });
  document.querySelectorAll('[data-live]').forEach((el) => live.observe(el));
  cleanups.push(() => live.disconnect());

  // --- drag to compare
  // Pointer drags are handled here, on a hit area that covers the screen, the
  // parking space on both sides and the whole handle wherever it is parked.
  // The range input stays for the keyboard and screen readers only.
  document.querySelectorAll<HTMLElement>('.compare').forEach((box) => {
    const range = box.querySelector<HTMLInputElement>('.compare__range');
    const hit = box.querySelector<HTMLElement>('.compare__hit');
    const screen = box.querySelector<HTMLElement>('.phone__screen, .compare__screen');
    const handle = box.querySelector<HTMLElement>('.compare__handle');
    if (!range || !hit || !screen || !handle) return;
    const take = () => box.classList.add('is-touched');
    // how far past a screen edge the handle's centre parks (--park, in the
    // panel's units), as a share of the screen. The screen's width as drawn,
    // not its layout width: the Checkout cover lays its phone out at three
    // times its size and scales it down (.phonebig), and offsetWidth there
    // parked the handle a third of the way, half over the screen.
    const park = () =>
      ((handle.offsetWidth / 52) * (parseFloat(getComputedStyle(box).getPropertyValue('--park')) || 0)) /
      screen.getBoundingClientRect().width;
    let split = 0.5;
    const set = (value: number) => {
      const p = park();
      split = Math.min(1 + p, Math.max(-p, value));
      box.style.setProperty('--split', String(split));
      // parked at one side: only that screen is on show (its label stays, the other fades)
      box.classList.toggle('shows-after', split <= 0);
      box.classList.toggle('shows-before', split >= 1);
      range.value = String(Math.round(((split + p) / (1 + 2 * p)) * 1000));
    };
    const fromRange = () => {
      const p = park();
      return -p + (Number(range.value) / 1000) * (1 + 2 * p);
    };
    // Released with the handle still over the edge of the screen: carry it all
    // the way out, so one screen is left completely clear.
    const settle = () => {
      if (split > 0.07 && split < 0.93) return;
      box.classList.add('is-snapping');
      set(split <= 0.07 ? -1 : 2);
      window.setTimeout(() => box.classList.remove('is-snapping'), 320);
    };

    let dragging = false;
    let grab = 0; // where on the handle it was picked up, so it does not jump
    let left = 0;
    let width = 1;
    let nextX = 0;
    let frame = 0;
    const paint = () => {
      frame = 0;
      set((nextX - grab - left) / width);
    };
    hit.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      take();
      box.classList.remove('is-snapping');
      const s = screen.getBoundingClientRect();
      const h = handle.getBoundingClientRect();
      left = s.left;
      width = s.width;
      const hx = h.left + h.width / 2;
      const onHandle =
        Math.abs(e.clientX - hx) <= h.width / 2 + 6 && Math.abs(e.clientY - (h.top + h.height / 2)) <= h.height / 2 + 6;
      grab = onHandle ? e.clientX - hx : 0;
      dragging = true;
      box.classList.add('is-dragging');
      hit.setPointerCapture(e.pointerId);
      nextX = e.clientX;
      paint();
    });
    hit.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      nextX = e.clientX;
      if (!frame) frame = requestAnimationFrame(paint);
    });
    const drop = (e: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      box.classList.remove('is-dragging');
      if (hit.hasPointerCapture(e.pointerId)) hit.releasePointerCapture(e.pointerId);
      if (frame) {
        cancelAnimationFrame(frame);
        paint();
      }
      settle();
    };
    hit.addEventListener('pointerup', drop);
    hit.addEventListener('pointercancel', drop);
    // nothing in the panel may start a native drag or a text selection
    box.addEventListener('dragstart', (e) => e.preventDefault());

    // keyboard, through the range input
    range.addEventListener('input', () => {
      take();
      set(fromRange());
    });
    range.addEventListener('change', settle);
    range.addEventListener('keydown', (e) => {
      take();
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      range.value = String(Number(range.value) + (e.key === 'ArrowLeft' ? -40 : 40));
      set(fromRange());
    });
  });

  // --- the size chip under the headline shows the real size of the box
  const title = document.querySelector<HTMLElement>('.hero .title');
  const chip = document.querySelector<HTMLElement>('[data-size]');
  if (title && chip) {
    const ro = new ResizeObserver(() => {
      chip.textContent = `${Math.round(title.offsetWidth)} × ${Math.round(title.offsetHeight)}`;
    });
    ro.observe(title);
    cleanups.push(() => ro.disconnect());
  }

  // --- Telther call timer keeps counting while its tile is visible
  document.querySelectorAll<HTMLElement>('[data-call-timer]').forEach((el) => {
    let s = Number(el.dataset.callTimer) || 0;
    const tile = el.closest('[data-live]');
    const id = window.setInterval(() => {
      if (!tile?.classList.contains('is-live')) return;
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      s = s >= 599 ? Number(el.dataset.callTimer) || 0 : s + 1;
      el.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    }, 1000);
    cleanups.push(() => window.clearInterval(id));
  });
}

document.addEventListener('astro:page-load', init);
