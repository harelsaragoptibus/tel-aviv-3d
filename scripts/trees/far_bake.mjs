// node scripts/trees/far_bake.mjs PORT OUTDIR, then
// python scripts/trees/far_pack.py OUTDIR DEST  (create DEST/tex first).
// Keep the old loopback origin, but serve the entire page from disk here.
// Loading the map at a narrow viewport used to bake 4-row models against
// the 2-row phone texture. A bake should not start the live city, either.
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const [port, out] = process.argv.slice(2);
if (!/^\d+$/.test(port) || !out) throw new Error('Expected PORT OUTDIR');
const origin = new URL('http://127.0.0.1:' + port).origin;
const repo = new URL('../../', import.meta.url);
const vendor = {
  '/three.js': import.meta.resolve('three'),
  '/BufferGeometryUtils.js': import.meta.resolve('three/addons/utils/BufferGeometryUtils.js'),
};
const html = `<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,">
<script type="importmap">{"imports":{"three":"/three.js","three/addons/utils/BufferGeometryUtils.js":"/BufferGeometryUtils.js"}}</script>`;

async function serve(route) {
  const url = new URL(route.request().url()), path = url.pathname;
  if (url.origin !== origin) return route.abort();
  if (path === '/') return route.fulfill({ contentType: 'text/html', body: html });
  let src = vendor[path];
  if (/^\/[a-zA-Z0-9_-]+\.m?js$/.test(path) || path === '/scripts/trees/far_page.js' || path === '/tex/scan/leaf.webp') {
    src ??= new URL(path.slice(1), repo);
  }
  if (!src) return route.abort();
  return route.fulfill({ path: fileURLToPath(src), contentType: path.endsWith('.webp') ? 'image/webp' : 'text/javascript' });
}

const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 }, serviceWorkers: 'block' });
  await page.route('**/*', serve);
  page.on('console', m => { if (m.type() === 'error') console.warn(m.text().slice(0, 500)); });
  const at = await page.goto(origin + '/');
  if (!at.ok()) throw new Error('Local bake page unavailable');
  const data = await page.evaluate(async () => (await import('/scripts/trees/far_page.js?v=143')).bakeFarTrees());
  for (const name of ['colour', 'normal']) {
    const bytes = Buffer.from(data[name], 'base64');
    if (bytes.length !== data.w * data.h * 4) throw new Error('Incomplete ' + name + ' atlas');
    await writeFile(out + '/' + name + '.raw', bytes);
    delete data[name];
  }
  await writeFile(out + '/far.json', JSON.stringify(data));
  console.log(data.w, data.h, data.kinds.length);
} finally {
  await browser.close();
}
