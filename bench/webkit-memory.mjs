// macOS WebKit launches XPC children under launchd. Match the exact
// Playwright installation and exclude processes alive before this test.
// Run one benchmark at a time. This measures RSS, not jetsam footprint.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { dirname, resolve } from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
import { webkit } from 'playwright';
import { mobileServer } from './mobile-server.mjs';

const ps = promisify(execFile);
const [out, root = '.'] = process.argv.slice(2);
if (process.platform !== 'darwin' || !out) throw Error('macOS only. Supply output.json and optional app root');
await mkdir(dirname(out), { recursive:true });
const binary = resolve(dirname(webkit.executablePath()),
  'com.apple.WebKit.WebContent.xpc/Contents/MacOS/com.apple.WebKit.WebContent.Development');
async function processes() {
  const { stdout } = await ps('ps', ['-axo', 'pid=,rss=,comm='], { maxBuffer: 8*1024*1024 });
  const result = new Map();
  for (const line of stdout.split('\n')) {
    const match = /^\s*(\d+)\s+(\d+)\s+(.+)$/.exec(line);
    if (match?.[3] === binary) result.set(+match[1], +match[2]/1024);
  }
  return result;
}
const existing = await processes();
const network = { mbps:10, latencyMs:50 };
const errors = [], samples = [];
const fail = e => errors.push(String(e));
const server = await mobileServer({ root:resolve(root), network, transfers:[], instrument() {}, fail });
let running = true, sampling, browser;
try {
  browser = await webkit.launch();
  const page = await browser.newPage({ viewport:{width:390,height:844}, deviceScaleFactor:3,
    hasTouch:true, isMobile:true, timezoneId:'Asia/Jerusalem', serviceWorkers:'block' });
  await page.route('https://**/*', r => r.abort());
  page.on('pageerror', fail);
  page.on('crash', () => fail('Page crashed'));
  page.on('console', m => {
    if (/^(Using original|street life|Graphics warm-up skipped)|CONTEXT_LOST/.test(m.text())) fail(m.text());
  });
  const start = performance.now();
  sampling = (async () => {
    while (running) {
      let max = 0;
      for (const [pid, rss] of await processes()) if (!existing.has(pid)) max = Math.max(max, rss);
      if (max) samples.push({ ms:Math.round(performance.now()-start), rssMiB:max });
      await new Promise(resolve => setTimeout(resolve, 65));
    }
  })().catch(fail);
  await page.goto(server.origin+'/#t=day&l=en', { waitUntil:'commit' });
  await page.waitForFunction(() => window.__city?.life, null, { timeout:90000 });
  const readyMs = Math.round(performance.now()-start);
  await page.waitForTimeout(1000);
  if (await page.evaluate(() => window.__city.renderer.getContext().isContextLost())) fail('Context lost');
  running = false;
  await sampling;
  if (errors.length) throw Error(errors.join('\n'));
  if (samples.length < 10) throw Error('No reliable WebContent samples for ' + binary);
  const peakMiB = Math.max(...samples.map(s => s.rssMiB));
  console.log({ readyMs, peakMiB, samples:samples.length });
  await writeFile(out, JSON.stringify({ version:browser.version(), network, readyMs, peakMiB, samples }, null, 2));
} finally {
  running = false;
  server.close();
  await browser?.close();
}
