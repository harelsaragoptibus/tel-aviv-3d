// First half of the phone transit bake: opens the full map once in a desktop browser, with nothing from outside, and
// takes from it what only the full map knows: the lane every bus line drives in (asphalt, one-way streets, no houses,
// no tree trunks), and the side from which every address is seen best. Writes one JSON file for phone_transit_bake.mjs.
//   node scripts/phone_transit_survey.mjs PORT OUT.json
import { chromium } from 'playwright';
import { writeFileSync, existsSync, readFileSync } from 'node:fs';
const [port, out] = [Number(process.argv[2]), process.argv[3]];
const origin = `http://127.0.0.1:${port}`;

const lanes = `
window.__lane = await (async () => {
  const { tramPath } = await import('./tram-path.mjs?v=141');
  const STEP = 2, HALF = [7000, 7800];
  const blur = (A, sig, breaks) => { // smooth a row of numbers, never across a break
    const r = Math.ceil(sig * 2.5), w = []; for (let k = -r; k <= r; k++) w.push(Math.exp(-k * k / (2 * sig * sig)));
    const seg = new Int32Array(A.length); let n = 0; for (let i = 0; i < A.length; i++) { if (breaks.has(i)) n++; seg[i] = n; }
    return A.map((v, i) => { let s = 0, t = 0; const m = Math.min(r, (() => { let q = 0; while (q < r && i - q - 1 >= 0 && i + q + 1 < A.length && seg[i - q - 1] === seg[i] && seg[i + q + 1] === seg[i]) q++; return q; })()); // the ends stay where they are
      for (let k = -m; k <= m; k++) { s += A[i + k] * w[k + r]; t += w[k + r]; } return s / t; });
  };
  const fitCache = new Map();
  const fits = (x, y, yaw) => { const k = Math.round(x * 4) + ',' + Math.round(y * 4) + ',' + Math.round(yaw * 20); let v = fitCache.get(k); if (v === undefined) fitCache.set(k, (v = bodyFits(x, y, yaw))); return v; };
  let good = 0, all = 0;
  return { count: SHAPES.length, stat: () => [good, all], shape(i) {
    const S = SHAPES[i], rt = Object.values(ROUTES).filter((r) => r.sh === i); if (S.pts.length < 2 || !rt.length) return null;
    const rail = rt[0].t === 0;
    let P = rail ? tramPath(S, M.rails) : DRV.shapePath(S);
    if (!P || !P.length) { const X = S.pts.map((p) => p[0]), Y = S.pts.map((p) => p[1]); P = [{ X, Y, E: X.map(() => -1), V: Array.from(S.cum), L: S.len, U: [[0, 0], [S.len, S.len]] }]; }
    const X = [], Y = [], O = [], U = []; let breaks = new Set();
    for (const p of P) { // every two metres along the centre of the road, with the lane's distance from it
      if (X.length) breaks.add(X.length);
      const n = Math.max(1, Math.round(p.L / STEP)); let k = 1, u = 1; const UU = p.U.filter((q, j) => !j || q[1] > p.U[j - 1][1] - 1e-9);
      for (let j = 0; j <= n; j++) { const v = p.L * j / n; while (k < p.V.length - 1 && p.V[k] < v) k++; while (u < UU.length - 1 && UU[u][1] < v) u++;
        const f = (v - p.V[k - 1]) / (p.V[k] - p.V[k - 1] || 1), g = UU.length > 1 ? Math.max(0, Math.min(1, (v - UU[u - 1][1]) / (UU[u][1] - UU[u - 1][1] || 1))) : 0;
        X.push(p.X[k - 1] + (p.X[k] - p.X[k - 1]) * f); Y.push(p.Y[k - 1] + (p.Y[k] - p.Y[k - 1]) * f); O.push(rail ? 0 : DRV.lateral(p.E[k], 0)); U.push(UU.length > 1 ? UU[u - 1][0] + (UU[u][0] - UU[u - 1][0]) * g : UU[0][0]); }
    }
    let x = blur(X, rail ? 1.5 : 1.7, breaks), y = blur(Y, rail ? 1.5 : 1.7, breaks), o = blur(O, 4, breaks); const N = x.length;
    const seg = new Int32Array(N); { let q = 0; for (let j = 0; j < N; j++) { if (breaks.has(j)) q++; seg[j] = q; } }
    const dir = (A, B, j) => { let a = j, b = j; while (a > 0 && j - a < 2 && seg[a - 1] === seg[j]) a--; while (b < N - 1 && b - j < 2 && seg[b + 1] === seg[j]) b++; const dx = A[b] - A[a], dy = B[b] - B[a], l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; };
    const place = () => { const px = new Array(N), py = new Array(N); for (let j = 0; j < N; j++) { const [dx, dy] = dir(x, y, j); px[j] = x[j] + dy * o[j]; py[j] = y[j] - dx * o[j]; } return [blur(px, 1, breaks), blur(py, 1, breaks)]; };
    let [px, py] = place();
    if (!rail) for (let pass = 0; pass < 3; pass++) { // where a whole bus does not fit, the lane moves sideways as little as it can
      let bad = 0; const want = o.slice();
      for (let j = 0; j < N; j++) { if (Math.abs(px[j]) > HALF[0] || Math.abs(py[j]) > HALF[1]) continue; const [dx, dy] = dir(px, py, j), yaw = Math.atan2(dy, dx); if (fits(px[j], py[j], yaw)) continue; bad++;
        for (const d of [-.4, .4, -.8, .8, -1.2, 1.2, -1.7, -2.3, -3]) if (fits(px[j] + dy * d, py[j] - dx * d, yaw)) { want[j] = o[j] + d; break; } }
      if (!bad) break; const w2 = want.slice(); for (let j = 0; j < N; j++) for (let k = Math.max(0, j - 3); k <= Math.min(N - 1, j + 3); k++) if (Math.abs(want[k] - o[k]) > Math.abs(w2[j] - o[j]) && seg[k] === seg[j]) w2[j] = want[k];
      o = blur(w2, 2.5, breaks); [px, py] = place();
    }
    let a = 0, b = N - 1; const inside = (j) => Math.abs(px[j]) < HALF[0] && Math.abs(py[j]) < HALF[1]; while (a < N && !inside(a)) a++; while (b > a && !inside(b)) b--; if (b - a < 5) return null;
    if (!rail) for (let j = a; j <= b; j += 3) { const [dx, dy] = dir(px, py, j); all++; if (fits(px[j], py[j], Math.atan2(dy, dx))) good++; }
    const V = [0]; for (let j = a + 1; j <= b; j++) V.push(V[V.length - 1] + (breaks.has(j) ? 0 : Math.hypot(px[j] - px[j - 1], py[j] - py[j - 1])));
    const keep = new Uint8Array(N); // only the points the curve needs, to fifteen centimetres
    const cut = (i0, i1) => { keep[i0] = keep[i1] = 1; const st = [[i0, i1]]; while (st.length) { const [p, q] = st.pop(); if (q - p < 2) continue; const dx = px[q] - px[p], dy = py[q] - py[p], l = Math.hypot(dx, dy); let m = -1, md = .15; for (let j = p + 1; j < q; j++) { const d = l > .01 ? Math.abs((px[j] - px[p]) * dy - (py[j] - py[p]) * dx) / l : Math.hypot(px[j] - px[p], py[j] - py[p]); if (d > md) { md = d; m = j; } } if (m > 0) { keep[m] = 1; st.push([p, m], [m, q]); } } };
    { let s = a; for (let j = a + 1; j <= b; j++) if (breaks.has(j)) { cut(s, j - 1); s = j; } cut(s, b); if (rail) for (let j = a + 1; j <= b; j++) if (underground(px[j], py[j]) !== underground(px[j - 1], py[j - 1])) keep[j] = keep[j - 1] = 1; }
    const pts = [], br = [], tun = []; for (let j = a; j <= b; j++) if (keep[j]) { if (breaks.has(j)) br.push(pts.length); if (rail) tun.push(underground(px[j], py[j]) ? 1 : 0); pts.push([+px[j].toFixed(2), +py[j].toFixed(2)]); }
    const at = (d) => { if (d < U[a] - 5 || d > U[b] + 5) return -1; let lo = a, hi = b; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (U[m] <= d) lo = m; else hi = m; } const f = (d - U[lo]) / (U[hi] - U[lo] || 1); return V[lo - a] + (V[hi - a] - V[lo - a]) * Math.max(0, Math.min(1, f)); };
    const calls = {}; for (const [id, r] of Object.entries(ROUTES)) if (r.sh === i) { const c = tripCalls(r) || { st: r.st, sd: r.sd }; calls[id] = c.st.map((q, k) => [q, Math.round(at(c.sd[k]))]).filter((q) => q[1] >= 0); }
    return { i, rail, pts, br, tun, calls, len: V[V.length - 1] };
  } };
})();
`;
const index = `
window.__index = {
  open() { if (!IDX) buildIndex(); return { idx: IDX.length, addr: addresses.length }; },
  entries() { return IDX.map((e) => { if (e.k === 'stop' || e.k === 'line') return null; const o = { k: e.k, he: e.he, en: e.en, keys: e.keys, ic: e.ic }; if (e.star) o.star = PLACES.indexOf(e.star); if (e.hood) o.hood = 1; const q = e.b ? [e.b.cx, e.b.cy] : e.p; o.p = q; if (e.along) o.along = e.along; if (!e.star) o.v = this.view(q[0], q[1], e.b || null, e.hood ? 620 : e.along ? 130 : 90, e.along); if (e.b) o.b = this.house(e.b); return o; }).filter(Boolean); },
  house(b) { return [b.year || 0, b.fullF || b.floors || 0, Math.round(b.fullH || b.h), b.flags & 16 ? 1 : 0, b.style]; },
  view(x, y, b, dist0, along) { let front = null; if (b) { let bd = 40; for (let k = 0; k < 24; k++) { const a = k * Math.PI / 12, dx = Math.cos(a), dy = Math.sin(a); for (let s = 4; s < bd; s += 2) if (roadGap(x + dx * s, y + dy * s) <= 0) { bd = s; front = [dx, dy]; break; } } }
    const size = b ? Math.hypot(b.bb[2] - b.bb[0], b.bb[3] - b.bb[1]) : 0, dist = viewDistance(b, .46, b ? undefined : dist0);
    const v = goodView({ x, y, z: b ? Math.max(3, b.h * .24) : 2, ground: 0, span: Math.min(.13 * dist, size * .36), dist, sun: [.55, -.6], along, front, own: b, blocks: topAt }); return [Math.round(v.az / (Math.PI / 8)), v.pol, Math.round(dist)]; },
  streets() { return addresses.map((g) => ({ he: g.he, en: g.en, keys: g.keys, n: g.rows.length })); },
  rows(i) { return addresses[i].rows.map(([x, y, , n]) => { const b = buildingAt(x, y); return [Math.round(x), Math.round(y), String(n), this.view(x, y, b, 90), b ? this.house(b) : null]; }); },
  stops() { return TR.stops.map((s, i) => [s[0], s[1], s[2], s[3], stopEnglish(s), platformIds[i][0], stopAliases(s, stopEnglish(s)), TRAIN_ONLY.has(+s[2]) || railStop(i) ? 1 : 0]); },
  routes() { return Object.entries(ROUTES).map(([id, r]) => ({ id, s: r.s, a: r.a, t: r.t, sh: r.sh, dir: r.dir, mkt: r.mkt, o: r.o, d: destination(r.d, null, false), e: r.de || destination(r.d, null, true), st: r.st.length, st0: r.st[0] })); },
  agencies() { return Object.fromEntries(Object.entries(TR.agencies).map(([k, a]) => [k, [a.he, a.en || OP_EN[a.he] || a.he]])); },
  lines() { return [...LINE_GROUPS.values()].map((g) => [g.k, g.s, g.a, g.refs, lineSubtitle(g.refs, ROUTES, TR.stops, false, '@'), lineSubtitle(g.refs, ROUTES, TR.stops, true, '@')]); },
};
`;
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal'] });
try {
  const page = await browser.newPage({ viewport: { width: 640, height: 480 } });
  page.on('pageerror', (e) => console.error(String(e).slice(0, 400)));
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === 'cdn.jsdelivr.net') return route.continue();
    if (url.origin !== origin) return route.abort();
    if (url.pathname !== '/app.js') return route.continue();
    const response = await route.fetch(); let s = await response.text();
    const a = s.indexOf('let stepMs = 4;'), b = s.indexOf('function searchIdx(q)'); if (a < 0 || b < a) throw Error('app.js has changed: no place for the survey');
    s = s.slice(0, a) + lanes + s.slice(a, b) + index + s.slice(b);
    return route.fulfill({ response, body: s });
  });
  await page.goto(origin + '/?full=1#t=day&l=he&c=0,0,9000,0,0.1', { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__lane && window.__index, null, { timeout: 240000 });
  console.log('map ready');
  const n = await page.evaluate(() => __lane.count), shapes = [];
  for (let i = 0; i < n; i++) { shapes.push(await page.evaluate((i) => __lane.shape(i), i)); if (i % 100 === 0) console.log('line', i, 'of', n, await page.evaluate(() => __lane.stat())); }
  const get = (f) => page.evaluate(`__index.${f}`); console.log(await get('open()'));
  const entries = await get('entries()'); console.log('entries', entries.length);
  const streets = await get('streets()'); for (let i = 0; i < streets.length; i++) { streets[i].rows = await get(`rows(${i})`); if (i % 200 === 0) console.log('street', i, 'of', streets.length); }
  const data = { shapes, entries, streets, stops: await get('stops()'), routes: await get('routes()'), agencies: await get('agencies()'), lines: await get('lines()'), fit: await page.evaluate(() => __lane.stat()) };
  writeFileSync(out, JSON.stringify(data)); console.log('written', out, data.fit);
} finally { await browser.close(); }
