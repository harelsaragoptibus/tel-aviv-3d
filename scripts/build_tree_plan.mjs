// Run the live fallback against local fixtures. Capture tree decisions
// before editing the streetscape, then record lamp and lane eligibility.
import { chromium } from 'playwright';
import { readFile, writeFile } from 'node:fs/promises';
import { gzipSync, gunzipSync } from 'node:zlib';
import { basename } from 'node:path';

const source = await readFile('app.js', 'utf8');
// Rebuild from the source survey even if the district files have not been refreshed yet.
const app = source.replace('loadDistricts(dataRelease)', 'null')
  .replace('await loadPacked(k, dataRelease)', 'null')
  .replace('loadPlan(dataRelease)', 'null').replace('await prepareCrowns();', `
  await prepareCrowns();
  const { encodePlan } = await import('./tree-plan.mjs?v=1');
  const counts = [treesOnRoad, treesInBuilding, treesOffGround, treesMoved, treesInLane];
  window.lamps = [];
  window.finishPlan = () => {
    const edges = window.__city.life.traffic.net.ok;
    const bytes = encodePlan(treeSource, steps, tiles, counts, edges, window.lamps);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 16384) binary += String.fromCharCode(...bytes.subarray(i, i + 16384));
    return btoa(binary);
  };
`);
if (!app.includes('window.finishPlan') || app.includes('loadPlan(dataRelease)')) throw Error('Tree preparation hooks changed');

const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] });
try {
  const page = await browser.newPage({ serviceWorkers: 'block' });
  page.on('console', m => {
    if (m.type() === 'warning' && m.text().startsWith('street life')) {
      console.error(m.text());
      page.close().catch(() => {});
    }
  });
  page.on('pageerror', e => { console.error(e); page.close().catch(() => {}); });
  const modules = ['three.module.js', 'MapControls.js', 'OrbitControls.js', 'RoundedBoxGeometry.js', 'BufferGeometryUtils.js'];
  await page.context().route('**/*', async route => {
    const url = new URL(route.request().url()), path = url.pathname.slice(1) || 'index.html';
    if (path.includes('..') || !/^[\w./@-]+$/.test(path)) return route.abort();
    const cdn = 'npm/three@0.160.0/';
    if (url.origin === 'https://cdn.jsdelivr.net' && path.startsWith(cdn) && modules.includes(basename(path))) {
      return route.fulfill({ path: 'node_modules/three/' + path.slice(cdn.length), headers: { 'access-control-allow-origin': '*' } });
    }
    if (url.origin !== 'http://localhost') return route.abort();
    if (path === 'furniture.js') {
      const body = (await readFile(path, 'utf8')).replace('  const ok = (x, y) => candidate', `
  const ok = (x, y) => {
    const value = surveyLamp(x, y);
    window.lamps.push(+value);
    return value;
  };
  const surveyLamp = (x, y) => candidate`);
      if (!body.includes('surveyLamp')) throw Error('Lamp preparation hook changed');
      return route.fulfill({ body, contentType: 'text/javascript' });
    }
    if (path === 'app.js') return route.fulfill({ body: app, contentType: 'text/javascript' });
    return route.fulfill({ path });
  });
  await page.goto('http://localhost/#t=day&l=en', { waitUntil: 'commit' });
  await page.waitForFunction(() => !!window.__city?.life, null, { timeout: 120000 });
  const b64 = await page.evaluate(() => window.finishPlan());
  const raw = Buffer.from(b64, 'base64'), file = gzipSync(raw, { level: 9 });
  console.log(raw.readUInt32LE(8), 'survey trees,', raw.readUInt32LE(12), 'crowns,', file.length, 'compressed bytes');
  if (process.argv.includes('--check')) {
    if (!raw.equals(gunzipSync(await readFile('tree-plan.bin')))) throw Error('Rebuild tree-plan.bin with npm run build:trees');
  } else await writeFile('tree-plan.bin', file);
} finally {
  await browser.close();
}
