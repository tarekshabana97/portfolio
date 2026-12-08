// Full-page captures and behaviour checks of a case-study page in a throwaway
// headless Chrome. Usage: node scripts/check-case.mjs [slug]  ->  .check/case/
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';

const OUT = new URL('../.check/case/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const PORT = 9335;
const chrome = spawn(
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  [
    '--headless=new',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${new URL('../.check/chrome-case/', import.meta.url).pathname}`,
    '--hide-scrollbars',
    '--no-first-run',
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
const evaluate = async (expression) =>
  (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value;
const shot = async (name, full = false) => {
  const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: full });
  writeFileSync(OUT + name + '.png', Buffer.from(r.data, 'base64'));
};
const viewport = (w, h, dpr = 1, mobile = false) =>
  send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dpr, mobile });
const scrollThrough = async () => {
  const h = await evaluate('document.documentElement.scrollHeight');
  const vh = await evaluate('innerHeight');
  await evaluate("document.documentElement.style.scrollBehavior='auto'");
  for (let y = 0; y < h; y += Math.round(vh * 0.6)) {
    await evaluate(`window.scrollTo(0, ${y})`);
    await sleep(450);
  }
  await evaluate('window.scrollTo(0, 0)');
  await sleep(300);
};
const fullPage = async (name) => {
  const m = await send('Page.getLayoutMetrics');
  const { width, height } = m.cssContentSize;
  const r = await send('Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: true,
    clip: { x: 0, y: 0, width, height, scale: 1 },
  });
  writeFileSync(OUT + name + '.png', Buffer.from(r.data, 'base64'));
  return { width, height };
};


const slug = process.argv[2] ?? 'checkout';
// per page: the section the scroll-spy check jumps to, and the rail link it clicks
const [spyId, clickId] = { checkout: ['results', 'live'], insights: ['final', 'flow'], lyrise: ['results', 'solutions'] }[slug] ?? ['overview', 'overview'];
await send('Page.enable');
await send('Runtime.enable');
// the dev server's style modules must never come from this profile's cache
await send('Network.enable');
await send('Network.setCacheDisabled', { cacheDisabled: true });
await send('Log.enable');
const BASE = 'http://localhost:4321';
const report = {};
const overflow = () =>
  evaluate(
    "(() => { const w = document.documentElement.clientWidth; return [...document.querySelectorAll('main *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > w + 1 || r.left < -1) && !e.closest('.panel') ; }).slice(0, 6).map(e => e.className + ' ' + Math.round(e.getBoundingClientRect().right)); })()",
  );

for (const [w, h, mobile] of [[1440, 900, false], [1100, 800, false], [1024, 800, false], [768, 900, false], [390, 844, true], [360, 780, true]]) {
  await viewport(w, h, 1, mobile);
  await send('Page.navigate', { url: `${BASE}/work/${slug}/` });
  await sleep(1500);
  await scrollThrough();
  await sleep(600);
  const size = await fullPage(`${slug}-${w}`);
  report[w] = {
    size,
    scrollW: await evaluate('document.documentElement.scrollWidth'),
    overflow: await overflow(),
    hidden: await evaluate("document.querySelectorAll('[data-reveal]:not(.is-in)').length"),
  };
}

// behaviour at desktop width
await viewport(1440, 900);
await send('Page.navigate', { url: `${BASE}/work/${slug}/` });
await sleep(1500);
report.revealedAtLoad = await evaluate("[...document.querySelectorAll('[data-reveal]')].map(e => +e.classList.contains('is-in')).join('')");
report.railSticky = await evaluate("getComputedStyle(document.querySelector('.rail')).position");
await evaluate(`document.documentElement.style.scrollBehavior='auto'; document.querySelector('#${spyId}').scrollIntoView({block:'start'})`);
await sleep(300);
await shot(`d-${spyId}-300ms`);
await sleep(1500);
await shot(`d-${spyId}-done`);
report.spyAt = spyId;
report.spyActive = await evaluate("document.querySelector('.rail a.is-active')?.textContent.trim()");
report.railTop = await evaluate("Math.round(document.querySelector('.rail').getBoundingClientRect().top)");
await evaluate(`document.querySelector('.rail a[href="#${clickId}"]').click()`);
await sleep(900);
report.afterRailClick = await evaluate(`({ clicked: '${clickId}', y: Math.round(scrollY), top: Math.round(document.querySelector('#${clickId}').getBoundingClientRect().top), active: document.querySelector('.rail a.is-active')?.textContent.trim() })`);
await shot(`d-${clickId}`);

// LyRise: Tarek's outline (2026-11-18, v2/lyrise-case/copy-from-slides.md).
// These are assertions, not captures: each one prints PASS or FAIL and a FAIL
// sets the exit code.
if (slug === 'lyrise') {
  const o = await evaluate(`(() => {
    const txt = (e) => e.textContent.trim().replace(/\\s+/g, ' ');
    const rail = [...document.querySelectorAll('.rail a')].map((a) => [a.querySelector('span').textContent.trim(), txt(a).replace(/^\\d+ ?/, ''), a.getAttribute('href')]);
    const ids = [...document.querySelectorAll('.cs__main > section.sec[id]')].map((e) => e.id);
    const eyebrows = ids.map((id) => txt(document.querySelector('#' + id + ' .sec__copy .eyebrow')));
    // every element whose own text holds the 37%
    const at37 = [...document.querySelectorAll('.cs *')].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.includes('37%')));
    const sizes37 = at37.map((e) => parseFloat(getComputedStyle(e).fontSize));
    const in37Tile = at37.some((e) => e.closest('.stats, .chart, h1, h2, h3'));
    const dangling = [...document.querySelectorAll('a[href^="#"]')].map((a) => a.getAttribute('href')).filter((h) => h.length > 1 && !document.getElementById(h.slice(1)));
    const old = ['start', 'research', 'fixes', 'flow', 'looking-back'].filter((id) => document.getElementById(id));
    const body = document.querySelector('.cs').textContent;
    return {
      rail, ids, eyebrows, sizes37, in37Tile, dangling, old,
      lazy: document.querySelectorAll('.cs img[loading=lazy]').length,
      compare: document.querySelectorAll('.cs .compare').length,
      beforeAfterCards: /Answers as paragraphs|Candidates side by side/.test(body),
      oldResult: /same tasks|in usability tests|Usability tests ·/i.test(body),
      contextAlpha: document.querySelectorAll('#context .solo img').length,
      contextFeatures: document.querySelectorAll('#context .feats li').length,
      discRows: [...document.querySelectorAll('#discovery .drow h3')].map(txt),
      discPics: [...document.querySelectorAll('#discovery img')].map((i) => [i.getAttribute('loading'), +i.getAttribute('width') > 0 && +i.getAttribute('height') > 0]),
      discBoard: document.querySelectorAll('#discovery .board, #discovery .bz, #discovery .stats, #discovery .panel').length,
      // each count once as a heading or large number (his body text may say it again)
      discCounts: ['28', '16'].map((num) => [...document.querySelectorAll('#discovery h2, #discovery h3, #discovery b, #discovery strong')].filter((e) => e.textContent.trim().startsWith(num)).map((e) => e.textContent.trim())),
      survey: document.querySelectorAll('#discovery .survey .survey__q').length,
      notes: [document.querySelectorAll('#discovery .note--blue').length, document.querySelectorAll('#discovery .note--pale').length, document.querySelectorAll('#discovery .note__pin').length],
      quoteLine: document.querySelectorAll('#discovery .sec__note').length,
      solutionCards: [...document.querySelectorAll('#solutions .trio h3')].map(txt),
      flowStrip: document.querySelectorAll('#solutions .board--flow .item').length,
      resultCards: [...document.querySelectorAll('#results .pair h3')].map(txt),
      legend: [...document.querySelectorAll('#results .legend > span')].map(txt).join(' / '),
      overviewBrief: [...document.querySelectorAll('.brief .eyebrow')].map(txt),
      maxHeading: Math.max(...[...document.querySelectorAll('.cs h1, .cs h2, .cs h3')].map((e) => parseFloat(getComputedStyle(e).fontSize))),
    };
  })()`);
  const want = {
    rail: [['', 'Overview', '#overview'], ['01', 'Context', '#context'], ['02', 'Problem discovery', '#discovery'], ['03', 'The problems', '#problems'], ['04', 'The solutions', '#solutions'], ['05', 'The results', '#results']],
    ids: ['context', 'discovery', 'problems', 'solutions', 'results'],
    eyebrows: ['01 · Context', '02 · Problem discovery', '03 · The problems', '04 · The solutions', '05 · The results'],
  };
  const checks = [
    ['six rail items in order, numbered 01 to 05 after the overview', JSON.stringify(o.rail) === JSON.stringify(want.rail), o.rail],
    ['the five section ids in order', JSON.stringify(o.ids) === JSON.stringify(want.ids), o.ids],
    ['section eyebrows 01 to 05', JSON.stringify(o.eyebrows) === JSON.stringify(want.eyebrows), o.eyebrows],
    ['the 37% is in body text only: no tile, chart or heading, nothing over 16px', o.sizes37.length > 0 && !o.in37Tile && Math.max(...o.sizes37) <= 16, { sizes: o.sizes37, inTile: o.in37Tile }],
    ['no dangling anchors and none of the old ids', o.dangling.length === 0 && o.old.length === 0, { dangling: o.dangling, old: o.old }],
    ['no lazy images', o.lazy === 0, o.lazy],
    ['the old compare and its Before and After cards are not rendered', o.compare === 0 && !o.beforeAfterCards, { compare: o.compare, cards: o.beforeAfterCards }],
    ['the result is never called a usability test with the same tasks', !o.oldResult, o.oldResult],
    ['01 Context: the alpha on its own and the MVP feature list (6 items)', o.contextAlpha === 1 && o.contextFeatures === 6, { alpha: o.contextAlpha, features: o.contextFeatures }],
    ['02 Problem discovery: three rows headed by their counts, each count once as a heading, no tiles, board or frame', JSON.stringify(o.discRows) === JSON.stringify(['28 usability tests', '28 surveys', '16 user interviews']) && JSON.stringify(o.discCounts) === JSON.stringify([['28 usability tests', '28 surveys'], ['16 user interviews']]) && o.discBoard === 0, { rows: o.discRows, counts: o.discCounts, board: o.discBoard }],
    ['02: the two call pictures load eagerly with width and height', o.discPics.length === 2 && o.discPics.every(([l, s]) => l === 'eager' && s), o.discPics],
    ['02: the survey card with six questions, three question notes and three answer notes without pins, no separate quote line', o.survey === 6 && o.notes[0] === 3 && o.notes[1] === 3 && o.notes[2] === 0 && o.quoteLine === 0, { survey: o.survey, notes: o.notes, quote: o.quoteLine }],
    ['04 The solutions: three features and the four-screen flow', JSON.stringify(o.solutionCards) === JSON.stringify(['Conversation design', 'Full talent profile', 'Improved recall']) && o.flowStrip === 4, { cards: o.solutionCards, flow: o.flowStrip }],
    ['05 The results: the chart legend and the two cards', o.legend === 'Chat-only alpha / LyRiseAI Beta' && JSON.stringify(o.resultCards) === JSON.stringify(['Talent request to match', 'What I would do differently']), { legend: o.legend, cards: o.resultCards }],
    ['overview: Objective and My role', JSON.stringify(o.overviewBrief) === JSON.stringify(['Objective', 'My role']), o.overviewBrief],
    ['no heading larger than the hero 64px', o.maxHeading <= 64, o.maxHeading],
  ];
  report.outline = checks.map(([name, ok, got]) => `${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' ' + JSON.stringify(got)}`);
  // the rail follows the reader through every section
  const spySeen = [];
  for (const id of ['context', 'discovery', 'problems', 'solutions', 'results']) {
    await evaluate(`document.documentElement.style.scrollBehavior='auto'; scrollTo(0, document.getElementById('${id}').getBoundingClientRect().top + scrollY - innerHeight * 0.2 + 4)`);
    await sleep(400);
    spySeen.push(await evaluate(`document.querySelector('.rail a.is-active')?.getAttribute('href')`));
  }
  const spyOk = JSON.stringify(spySeen) === JSON.stringify(want.ids.map((i) => '#' + i));
  report.outline.push(`${spyOk ? 'PASS' : 'FAIL'} the rail highlights each section while scrolling${spyOk ? '' : ' ' + JSON.stringify(spySeen)}`);
  if (report.outline.some((l) => l.startsWith('FAIL'))) process.exitCode = 1;
}

// opened from the landing page: the first screen is finished, the rest still reveals
await send('Page.navigate', { url: BASE + '/' });
await sleep(1800);
await evaluate(`document.documentElement.style.scrollBehavior='auto'; document.querySelector('[data-cover=${slug}]').scrollIntoView({block:'center'})`);
await sleep(2400);
const c = await evaluate(`(() => { const r = document.querySelector('[data-cover=${slug}] .btn').getBoundingClientRect(); return [r.x + r.width/2, r.y + r.height/2]; })()`);
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: c[0], y: c[1] });
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: c[0], y: c[1], button: 'left', clickCount: 1 });
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: c[0], y: c[1], button: 'left', clickCount: 1 });
await sleep(350);
await shot('vt-350ms');
await sleep(1400);
await shot('vt-done');
report.afterClick = await evaluate("({ path: location.pathname, y: scrollY, revealed: [...document.querySelectorAll('[data-reveal]')].map(e => +e.classList.contains('is-in')).join('') })");
await evaluate('history.back()');
await sleep(1600);
report.afterBack = await evaluate("({ path: location.pathname, hidden: document.querySelectorAll('[data-reveal]:not(.is-in)').length })");

report.errors = errors;
console.log(JSON.stringify(report, null, 1));
ws.close();
chrome.kill();
