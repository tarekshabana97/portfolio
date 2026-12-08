// The share thumbnail (public/og.png, 1200 x 630): a picture of the landing
// page's hero as it is now. Run it again whenever the hero changes, or links
// shared on WhatsApp, LinkedIn and the rest keep showing the old one.
//   node scripts/make-og.mjs [base]      base: default https://tarekshabana.com
// Headless Chrome, own throwaway profile. The window is 1200 x 630 so the
// picture is the hero exactly as a visitor at that size sees it.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BASE = (process.argv[2] || 'https://tarekshabana.com').replace(/\/$/, '');
const OUT = new URL('../public/og.png', import.meta.url).pathname;
const PORT = 9391;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const profile = mkdtempSync(join(tmpdir(), 'make-og-'));
const chrome = spawn(
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ['--headless=new', `--user-data-dir=${profile}`, `--remote-debugging-port=${PORT}`, '--mute-audio', '--no-first-run', '--disable-extensions', '--hide-scrollbars', 'about:blank'],
  { stdio: 'ignore' },
);
try {
  let target;
  for (let i = 0; i < 80 && !target; i++) {
    try {
      target = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find((t) => t.type === 'page');
    } catch {}
    if (!target) await sleep(250);
  }
  if (!target) throw new Error('Chrome did not start');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg.result ?? { error: msg.error });
      pending.delete(msg.id);
    }
  };
  await new Promise((r) => (ws.onopen = r));
  const send = (method, params = {}) =>
    new Promise((res) => {
      const i = ++id;
      pending.set(i, res);
      ws.send(JSON.stringify({ id: i, method, params }));
    });
  const evaluate = async (expression) =>
    (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value;
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 630, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: BASE + '/' });
  // loaded, fonts in, and the hero's entrance finished
  for (let i = 0; i < 80; i++) {
    if ((await evaluate('document.readyState')) === 'complete') break;
    await sleep(250);
  }
  await evaluate('document.fonts.ready.then(() => true)');
  await sleep(4000);
  const shot = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 1200, height: 630, scale: 1 } });
  writeFileSync(OUT, Buffer.from(shot.data, 'base64'));
  console.log('wrote', OUT, 'from', BASE);
  ws.close();
} finally {
  chrome.kill();
  await sleep(400);
  rmSync(profile, { recursive: true, force: true });
}
