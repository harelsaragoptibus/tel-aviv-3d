// Between the two halves of the phone transit bake: where a bus lane runs under a building or a deck (Atarim Square, the terminals), taken from
// the full map. There the bus is hidden, as in the full map. Adds "und" (pairs of metres along the lane) to every bus shape of the survey.
//   node scripts/phone_transit_under.mjs PORT SURVEY.json
import { chromium } from 'playwright';
import { readFileSync, writeFileSync } from 'node:fs';
const [port, file] = process.argv.slice(2), origin = `http://127.0.0.1:${port}`, D = JSON.parse(readFileSync(file)), browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal'] });
try {
  const page = await browser.newPage({ viewport: { width: 640, height: 480 } }); page.on('pageerror', (e) => console.error(String(e).slice(0, 300)));
  await page.route('**/*', async (route) => { const url = new URL(route.request().url()); if (url.hostname === 'cdn.jsdelivr.net') return route.continue(); if (url.origin !== origin) return route.abort(); if (url.pathname !== '/app.js') return route.continue();
    const response = await route.fetch(); let s = await response.text(); const a = s.indexOf('let stepMs = 4;'); if (a < 0) throw Error('app.js has changed'); return route.fulfill({ response, body: s.slice(0, a) + 'window.__under = underBuilding;\n' + s.slice(a) }); });
  await page.goto(origin + '/?full=1#t=day&l=he&c=0,0,9000,0,0.1', { waitUntil: 'commit' }); await page.waitForFunction(() => window.__under, null, { timeout: 80000 });
  let lanes = 0, metres = 0; for (const s of D.shapes) { if (!s || s.rail) continue;
    s.und = await page.evaluate(({ pts, br }) => { const B = new Set(br), hits = []; let v = 0; for (let i = 1; i < pts.length; i++) { if (B.has(i)) continue; const [a, b] = pts[i - 1], [c, d] = pts[i], l = Math.hypot(c - a, d - b), n = Math.max(1, Math.ceil(l / 1.5)); for (let k = 0; k < n; k++) if (window.__under(a + (c - a) * k / n, b + (d - b) * k / n)) hits.push(v + l * k / n); v += l; }
      const R = []; for (const h of hits) { const r = R.at(-1); if (r && h - r[1] < 9) r[1] = h; else R.push([h, h]); } return R.filter(([a, b]) => b - a > 5).map(([a, b]) => [Math.max(0, Math.round(a - 5)), Math.round(b + 5)]).flat(); }, { pts: s.pts, br: s.br }); if (s.und.length) lanes++; for (let k = 0; k < s.und.length; k += 2) metres += s.und[k + 1] - s.und[k]; }
  writeFileSync(file, JSON.stringify(D)); console.log('lanes under a building somewhere', lanes, 'of', D.shapes.filter(Boolean).length, 'metres', metres, 'of', Math.round(D.shapes.reduce((n, s) => n + (s?.len || 0), 0)));
} finally { await browser.close(); }
