// The pages a visitor opens next are already in hand when they click.
//
// The router (Astro's ClientRouter) fetches the next page after the click, and
// nothing moves on screen until it arrives: 350 ms typical on the live site,
// over a second at worst. Astro's own prefetch does not remove that wait here:
// its hover strategy needs the pointer on a link, and a cover card forwards a
// click anywhere on it to its button (motion.ts), so the pointer is rarely on
// the link itself; and the router asks for the page again with fetch(), which
// under the site's HTML caching (max-age=0, must-revalidate) is a round trip to
// the server even when a prefetched copy is in the browser's cache.
//
// So this keeps its own copies, in memory, of the few pages that can come next:
// on the landing page the three case studies, on a case study the landing page
// and the next case study. They are fetched once the page has settled (after
// the load event, its scenes and the browser being idle), at low priority, and
// again at every page view, so a copy is never older than the page the visitor
// is on (the browser revalidates them, a 304 when nothing changed). Each copy's
// stylesheets and module scripts that the current page does not have yet are
// fetched too, so the router's own wait for new stylesheets is a cache hit.
// When a navigation starts with a copy in hand, the router's loader is given
// that copy instead of the network. Anything else (no copy yet, a copy older
// than MAX_AGE, a form, a redirect) goes through the router as before.
//
// A full page load or a reload starts with nothing in hand, so a redeploy shows
// at once on any fresh load; an open tab picks it up on its next page view.

const MAX_AGE = 5 * 60_000;
/** how long after a page change (the view transition is about 0.65 s) before warming */
const AFTER_SWAP_MS = 1200;

type Copy = { html: string; at: number };
const copies = new Map<string, Copy>();
const inFlight = new Set<string>();
const assets = new Set<string>();

const slashed = (path: string) => (path.endsWith('/') ? path : `${path}/`);
const keyOf = (u: URL) => `${u.origin}${slashed(u.pathname)}${u.search}`;

const slow = () => {
  const c = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return Boolean(c?.saveData || /2g/.test(c?.effectiveType ?? ''));
};

/** where the visitor can go next from this page */
function targets(): URL[] {
  const here = keyOf(new URL(location.href));
  const out = new Map<string, URL>();
  const add = (href: string) => {
    const u = new URL(href, location.href);
    if (u.origin !== location.origin) return;
    u.hash = '';
    const k = keyOf(u);
    if (k !== here) out.set(k, u);
  };
  document.querySelectorAll<HTMLAnchorElement>('.cover a.btn[href], a.next__card[href]').forEach((a) => add(a.href));
  if (document.querySelector('.case')) add('/');
  return [...out.values()];
}

/** stylesheets and module scripts of a fetched page that this page lacks */
function warmAssets(html: string) {
  const have = new Set<string>();
  document.querySelectorAll<HTMLLinkElement>('link[rel=stylesheet][href]').forEach((l) => have.add(l.href));
  document.querySelectorAll<HTMLScriptElement>('script[type=module][src]').forEach((s) => have.add(s.src));
  const add = (rel: 'prefetch' | 'modulepreload', raw: string, as?: string) => {
    const href = new URL(raw.replace(/&amp;/g, '&'), location.href).href;
    if (have.has(href) || assets.has(href)) return;
    assets.add(href);
    const link = document.createElement('link');
    link.rel = rel;
    if (as) link.as = as;
    link.href = href;
    document.head.append(link);
  };
  // a regular expression over the text, not a parse: this runs while the page is live
  for (const m of html.matchAll(/<link\b[^>]*\brel="stylesheet"[^>]*>/g)) {
    const href = m[0].match(/\bhref="([^"]+)"/)?.[1];
    if (href) add('prefetch', href, 'style');
  }
  for (const m of html.matchAll(/<script\b[^>]*\btype="module"[^>]*>/g)) {
    const src = m[0].match(/\bsrc="([^"]+)"/)?.[1];
    if (src) add('modulepreload', src);
  }
}

async function fetchCopy(u: URL) {
  const k = keyOf(u);
  if (inFlight.has(k)) return;
  inFlight.add(k);
  try {
    const res = await fetch(u.href, { credentials: 'same-origin', priority: 'low' } as RequestInit);
    const type = (res.headers.get('content-type') ?? '').split(';', 1)[0].trim();
    if (!res.ok || res.redirected || type !== 'text/html') return;
    const html = await res.text();
    if (!html.includes('astro-view-transitions-enabled')) return;
    copies.set(k, { html, at: Date.now() });
    warmAssets(html);
  } catch {
    /* offline or blocked: the router fetches as before */
  } finally {
    inFlight.delete(k);
  }
}

/** The scenes on screen have their images decoded and have started (data-ready,
 *  cover-scene.ts), so warming never competes with their first frames. Scenes
 *  off screen do not play yet and are not waited for; nor is any scene with
 *  reduced motion. Never longer than 2 s. */
function scenesSettled(): Promise<void> {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return Promise.resolve();
  const waiting = () =>
    [...document.querySelectorAll<HTMLElement>('[data-scene]')].some((el) => {
      if (el.dataset.ready) return false;
      const r = el.getBoundingClientRect();
      return r.bottom > 0 && r.top < window.innerHeight && r.width > 0;
    });
  return new Promise((resolve) => {
    const t0 = performance.now();
    const check = () => {
      if (!waiting() || performance.now() - t0 > 2000) resolve();
      else window.setTimeout(check, 150);
    };
    check();
  });
}

let timer = 0;
let idleId = 0;
let generation = 0;
const ric = (window as Window & { requestIdleCallback?: (cb: () => void, o?: object) => number }).requestIdleCallback;
const cic = (window as Window & { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback;
function cancel() {
  generation += 1;
  window.clearTimeout(timer);
  if (idleId) cic?.(idleId);
  idleId = 0;
}
function schedule(delay: number) {
  cancel();
  const mine = generation;
  if (slow() || !navigator.onLine) return;
  timer = window.setTimeout(async () => {
    await scenesSettled();
    if (mine !== generation) return;
    const go = () => {
      idleId = 0;
      if (mine === generation) targets().forEach(fetchCopy);
    };
    if (ric) idleId = ric(go, { timeout: 2500 });
    else go();
  }, delay);
}

let swapped = false;
document.addEventListener('astro:after-swap', () => (swapped = true));
document.addEventListener('astro:page-load', () => {
  if (swapped) {
    swapped = false;
    schedule(AFTER_SWAP_MS);
  } else if (document.readyState === 'complete') schedule(0);
  else window.addEventListener('load', () => schedule(0), { once: true });
});

// The click: hand the router the copy in hand, if there is a fresh one.
document.addEventListener('astro:before-preparation', (event) => {
  const e = event as Event & {
    to: URL;
    formData?: FormData;
    newDocument: Document;
    signal: AbortSignal;
    loader: () => Promise<void>;
  };
  cancel();
  if (e.formData) return;
  const copy = copies.get(keyOf(e.to));
  if (!copy || Date.now() - copy.at > MAX_AGE) return;
  const fallback = e.loader;
  e.loader = async () => {
    const doc = new DOMParser().parseFromString(copy.html, 'text/html');
    doc.querySelectorAll('noscript').forEach((el) => el.remove());
    if (!doc.querySelector('[name="astro-view-transitions-enabled"]')) return fallback();
    e.newDocument = doc;
    // what the router itself does: wait for stylesheets this page does not
    // have (warmed above, so from the cache)
    const waits: Promise<unknown>[] = [];
    for (const el of doc.querySelectorAll<HTMLLinkElement>('head link[rel=stylesheet]')) {
      const href = el.getAttribute('href');
      if (!href || document.querySelector(`link[rel=stylesheet][href="${CSS.escape(href)}"]`)) continue;
      const c = document.createElement('link');
      c.rel = 'preload';
      c.as = 'style';
      c.href = href;
      waits.push(new Promise((r) => ['load', 'error'].forEach((n) => c.addEventListener(n, r))));
      document.head.append(c);
    }
    if (waits.length && !e.signal.aborted) await Promise.all(waits);
  };
});

/** for check scripts: which pages are in hand, and how old */
(window as Window & { pageWarm?: () => Record<string, number> }).pageWarm = () =>
  Object.fromEntries([...copies].map(([k, c]) => [k, Date.now() - c.at]));
