// The phone edition's near detail, step 2: the walls of every house and the shared shader, pictures and models, from the full map in phone size.
//   PLAYWRIGHT=/path/to/playwright/index.mjs node scripts/phone_shell.mjs PORT RAWDIR
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'; import path from 'node:path';
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright'), [port, raw] = process.argv.slice(2), dir = path.resolve(raw) + '/'; mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--js-flags=--max-old-space-size=8000'] }), p = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
p.on('pageerror', (e) => console.log('pageerror', String(e).slice(0, 200))); await p.exposeFunction('__save', (f, s) => { writeFileSync(f, Buffer.from(s, 'base64')); return 1; });
const names = 'FACADE_VERT_PARS FACADE_FRAG_PARS FACADE_FRAG_MAIN facadeUniforms wallGeometry buildingInputs buildTileSteps KIND THREE'.split(' ');
await p.route(/\/app\.js/, async (r) => { const q = await r.fetch(), h = q.headers(); delete h['content-length']; await r.fulfill({ response: q, headers: h, body: await q.text() + '\nwindow.__bk = {' + names.map((n) => `get ${n}(){ return ${n}; }`).join(',') + '};\n' }); });
await p.goto(`http://127.0.0.1:${port}/?full=1#c=-1900,-1200,120,0.5,1.0&t=day&l=he`); await p.waitForFunction('window.__city && window.__city.life && window.__city.street', null, { timeout: 180000 }); await p.waitForTimeout(3000);
console.log(await p.evaluate(readFileSync(new URL('./phone_shell_page.js', import.meta.url), 'utf8'))); await p.evaluate((d) => { window.__shell.dir = d; }, dir);
console.log(JSON.stringify(await p.evaluate(() => window.__shell.shared()))); const L = await p.evaluate(() => window.__shell.list()); let n = 0, v = 0; const t = Date.now();
for (let i = 0; i < L.length; i += 20) { for (const r of await p.evaluate(async (l) => { const o = []; for (const k of l) o.push(await window.__shell.walls(k)); return o; }, L.slice(i, i + 20))) { n += r[0]; v += r[1]; } }
writeFileSync(dir + 'cells.json', JSON.stringify(L)); console.log('squares', L.length, 'houses', n, 'corners', v, ((Date.now() - t) / 1e3).toFixed(0) + 's'); await b.close();
