// Second half of the phone transit bake: packs what phone_transit_survey.mjs took from the full map into three small files.
//   phone/lines.bin  every bus line and its driving lane; stretches that lines share are stored once
//   phone/stops.bin  the stops, by name and number (read when a stop or a bus is first asked for)
//   phone/find.bin   places, streets, addresses and lines for the search field (read when the field is first used)
//   node scripts/phone_transit_survey.mjs PORT SURVEY.json && node scripts/phone_transit_under.mjs PORT SURVEY.json && node scripts/phone_transit_bake.mjs SURVEY.json
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { pack, readLines, shapeLine } from '../phone-transit.js';
import { norm, withBare } from '../find.js';
const D = JSON.parse(readFileSync(process.argv[2])), root = new URL('../phone/', import.meta.url); mkdirSync(root, { recursive: true });
const save = (name, head, cols) => { const raw = pack(head, cols), gz = gzipSync(raw, { level: 9 }); writeFileSync(new URL(name, root), gz); console.log(name, (raw.length / 1e3).toFixed(0), 'KB,', (gz.length / 1e3).toFixed(0), 'KB packed'); return raw; };

// ---- the lanes. A stretch that runs within TOL of one already stored, in the same direction, is taken from the store.
const Q = 10, TOL = .22, CELL = 12, X = [], Y = [], owner = []; const grid = new Map(), runsOf = [];
const cellKey = (i, j) => i * 100003 + j;
const addSeg = (k) => { const x0 = X[k], y0 = Y[k], x1 = X[k + 1], y1 = Y[k + 1], n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 6) || 1, seen = new Set(); for (let i = 0; i <= n; i++) { const key = cellKey(Math.floor((x0 + (x1 - x0) * i / n) / CELL), Math.floor((y0 + (y1 - y0) * i / n) / CELL)); if (seen.has(key)) continue; seen.add(key); let a = grid.get(key); if (!a) grid.set(key, (a = [])); a.push(k); } };
const segDist = (k, x, y) => { const dx = X[k + 1] - X[k], dy = Y[k + 1] - Y[k], l2 = dx * dx + dy * dy || 1e-9, t = ((x - X[k]) * dx + (y - Y[k]) * dy) / l2, u = Math.max(0, Math.min(1, t)); return [Math.hypot(x - X[k] - dx * u, y - Y[k] - dy * u), u, dx / Math.sqrt(l2), dy / Math.sqrt(l2)]; };
let owners = 0;
function store(P) { // -> the numbers of its points in the store
  const S = []; for (let i = 0; i + 1 < P.length; i++) { const [a, b] = P[i], [c, d] = P[i + 1], l = Math.hypot(c - a, d - b), n = Math.max(1, Math.ceil(l / 3)); for (let k = 0; k < n; k++) S.push([a + (c - a) * k / n, b + (d - b) * k / n, (c - a) / (l || 1), (d - b) / (l || 1), k ? -1 : i]); } S.push([...P.at(-1), S.at(-1)?.[2] ?? 1, S.at(-1)?.[3] ?? 0, P.length - 1]);
  const out = [], id = owners++; let lit = [];
  const flush = () => { if (!lit.length) return; const at = X.length; for (const [x, y] of lit) { X.push(x); Y.push(y); owner.push(id); } for (let k = at; k + 1 < X.length; k++) addSeg(k); for (let k = at; k < X.length; k++) out.push(k); lit = []; };
  for (let i = 0; i < S.length;) {
    let best = 0, bk = -1, be = -1; const [x, y, dx, dy] = S[i], seen = new Set();
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const k of grid.get(cellKey(Math.floor(x / CELL) + a, Math.floor(y / CELL) + b)) || []) { if (seen.has(k)) continue; seen.add(k); const q = segDist(k, x, y); if (q[0] > TOL || q[2] * dx + q[3] * dy < .96) continue;
      let j = i, m = k; for (;;) { if (j + 1 >= S.length) break; let ok = -1; for (let f = m; f < m + 8 && f + 1 < X.length && owner[f + 1] === owner[k]; f++) { const z = segDist(f, S[j + 1][0], S[j + 1][1]); if (z[0] <= TOL && z[2] * S[j + 1][2] + z[3] * S[j + 1][3] > .9) { ok = f; break; } } if (ok < 0) break; m = ok; j++; }
      if (j - i > best) { best = j - i; bk = k; be = m; } }
    if (best >= 14 && be > bk) { lit.push([x, y]); flush(); for (let k = bk + 1; k <= be; k++) out.push(k); i += best; lit.push([S[i][0], S[i][1]]); i++; if (i >= S.length) break; }
    else { if (S[i][4] >= 0) lit.push(P[S[i][4]]); i++; }
  }
  flush(); return out;
}
const bus = (s) => { const r = D.routes.find((r) => r.sh === s.i); return `${r.a}|${r.s}|${r.dir}`; };
const shapes = D.shapes.filter(Boolean).map((s) => ({ ...s, key: bus(s) })).sort((a, b) => b.pts.length - a.pts.length), no = new Map(); let given = 0;
for (const s of shapes) { given += s.pts.length; no.set(s.i, runsOf.length); const pieces = [], cuts = [0, ...s.br, s.pts.length], ids = [], br = [];
  for (let k = 0; k + 1 < cuts.length; k++) { const P = s.pts.slice(cuts[k], cuts[k + 1]).map(([a, b]) => [Math.round(a * Q) / Q, Math.round(b * Q) / Q]); if (P.length < 2) continue; if (ids.length) br.push(ids.length); ids.push(...(s.rail ? (() => { const at = X.length; for (const [x, y] of P) { X.push(x); Y.push(y); owner.push(-1); } return P.map((_, i) => at + i); })() : store(P))); }
  const runs = []; for (const i of ids) { const r = runs.at(-1); if (r && r[0] + r[1] === i) r[1]++; else runs.push([i, 1]); } runsOf.push({ runs, br, s, ids }); }
console.log('points', given, 'kept', X.length, 'stretches', runsOf.reduce((n, r) => n + r.runs.length, 0));

const routes = D.routes.filter((r) => r.t !== 2).sort((a, b) => a.id - b.id), words = [], wordNo = new Map(), word = (w) => { w = w || ''; if (!wordNo.has(w)) { wordNo.set(w, words.length); words.push(w); } return wordNo.get(w); };
const agency = Object.keys(D.agencies);
// where each stop stands along the packed lane
const cumOf = (ids, br) => { const B = new Set(br), c = [0]; for (let i = 1; i < ids.length; i++) c.push(c[i - 1] + (B.has(i) ? 0 : Math.hypot(X[ids[i]] - X[ids[i - 1]], Y[ids[i]] - Y[ids[i - 1]]))); return c; };
const callN = [], callStop = [], callAt = []; let shift = 0;
for (const r of routes) { const n = no.get(r.sh); if (n === undefined) { callN.push(0); continue; } const { s, ids, br } = runsOf[n], c = cumOf(ids, br), k = c.at(-1) / s.len; shift = Math.max(shift, Math.abs(c.at(-1) - s.len)); const list = s.calls[r.id] || []; callN.push(list.length); for (const [id, d] of list) { callStop.push(id); callAt.push(Math.round(d * k)); } }
const zz = (n) => (n << 1) ^ (n >> 31), delta = (A, f = 1) => { let p = 0; return A.map((v) => { const q = Math.round(v * f), d = zz(q - p); p = q; return d; }); };
const run = runsOf.flatMap((r) => r.runs);
const raw = save('lines.bin', { q: Q, agencies: agency.map((a) => [+a, ...D.agencies[a]]), words: (routes.forEach((r) => { word(r.s); word(r.d); word(r.e); }), words), breaks: runsOf.map((r, i) => [i, ...r.br]).filter((r) => r.length > 1),
  tunnels: runsOf.map((r, i) => { const c = cumOf(r.ids, r.br), out = []; if (!r.s.rail) { const k = c.at(-1) / r.s.len, u = (r.s.und || []).map((v) => Math.round(v * k)); return u.length ? [i, ...u] : null; } r.s.tun.forEach((t, k) => { if (t && !(k && r.s.tun[k - 1])) out.push(Math.round(c[k])); if (!t && k && r.s.tun[k - 1]) out.push(Math.round(c[k])); }); if (out.length % 2) out.push(Math.ceil(c.at(-1))); return [i, ...out]; }).filter(Boolean) },
{ x: delta(X, Q), y: delta(Y, Q), runN: runsOf.map((r) => r.runs.length), runAt: delta(run.map((r) => r[0])), runLen: run.map((r) => r[1]), id: delta(routes.map((r) => +r.id)), name: routes.map((r) => word(r.s)), to: routes.map((r) => word(r.d)), toEn: routes.map((r) => word(r.e)), agency: routes.map((r) => agency.indexOf(r.a)), kind: routes.map((r) => r.t), dir: routes.map((r) => +r.dir || 0), shape: routes.map((r) => (no.get(r.sh) ?? -1) + 1), callN, callStop: delta(callStop), callAt: delta(callAt) });
{ // read it back and hold it against the survey
  const L = readLines(new Uint8Array(raw)); let worst = 0, sum = 0, n = 0; runsOf.forEach((r, i) => { if (i % 7) return; const l = shapeLine(L, i); for (const [x, y] of r.s.pts) { let d = 1e9; for (let k = 1; k < l.n; k++) { const ax = l.x[k - 1], ay = l.y[k - 1], dx = l.x[k] - ax, dy = l.y[k] - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); d = Math.min(d, Math.hypot(x - ax - dx * t, y - ay - dy * t)); } worst = Math.max(worst, d); sum += d; n++; } });
  console.log(`packed lanes against the survey: mean ${(sum / n).toFixed(3)} m, worst ${worst.toFixed(2)} m; longest change of length ${shift.toFixed(0)} m`); }

const same = (a, b) => (a === b ? 0 : a);
save('stops.bin', { he: D.stops.map((s) => s[3]), en: D.stops.map((s) => same(s[4], s[3])), alias: D.stops.map((s, i) => [i, ...s[6]]).filter((a) => a.length > 1) },
  { x: delta(D.stops.map((s) => s[0]), 4), y: delta(D.stops.map((s) => s[1]), 4), code: D.stops.map((s) => +s[2] || 0), group: delta(D.stops.map((s) => s[5])), rail: D.stops.map((s) => s[7]) });

const poles = [1.13, .98, .8, .6], view = (v) => (v ? (((v[0] % 16) + 16) % 16) | poles.indexOf(v[1]) << 4 : 0), far = (v) => (v ? Math.min(255, Math.round(v[2] / 4)) : 0), yr = (b) => (b && b[0] > 1850 ? Math.min(255, b[0] - 1850) : 0);
const E = D.entries.filter((e) => !e.star), sfx = [''], sno = (s) => { let i = sfx.indexOf(s); if (i < 0) i = sfx.push(s) - 1; return i; }, S = D.streets, A = S.flatMap((s) => s.rows), num = A.map((r) => r[2].match(/^(\d*)(.*)$/));
const plain = (e) => { const k = e.k === 'street' || e.hood ? withBare([norm(e.he), norm(e.en)]) : [norm(e.he)]; return k.length === e.keys.filter(Boolean).length && k.every((v, i) => v === e.keys.filter(Boolean)[i]); };
save('find.bin', { he: E.map((e) => e.he), en: E.map((e) => same(e.en, e.he)), keys: E.map((e, i) => [i, ...e.keys]).filter((k, i) => !plain(E[i])), ic: [...new Set(E.map((e) => e.ic))].join('|'), streets: S.map((s) => s.he), streetsEn: S.map((s) => same(s.en, s.he)), streetKeys: S.map((s, i) => [i, ...s.keys]).filter((k, i) => { const w = withBare([norm(S[i].he), norm(S[i].en)]); return w.join('|') !== S[i].keys.join('|'); }), sfx: (num.forEach((m) => sno(m[2])), sfx), lines: D.lines.map(([k, s, a, refs, he, en]) => [k, s, +a, refs.map(Number), he, same(en, he)]) },
  { x: delta(E.map((e) => e.p[0])), y: delta(E.map((e) => e.p[1])), what: E.map((e) => (e.k === 'street' ? 1 : e.hood ? 2 : 3)), icon: E.map((e) => [...new Set(E.map((e) => e.ic))].indexOf(e.ic)), view: E.map((e) => view(e.v)), far: E.map((e) => far(e.v)), year: E.map((e) => yr(e.b)), floors: E.map((e) => Math.min(255, e.b?.[1] || 0)), high: E.map((e) => Math.min(255, e.b?.[2] || 0)),
    count: S.map((s) => s.rows.length), ax: delta(A.map((r) => r[0])), ay: delta(A.map((r) => r[1])), no: num.map((m) => +m[1] || 0), sf: num.map((m) => sno(m[2])), av: A.map((r) => view(r[3])), af: A.map((r) => far(r[3])), ayear: A.map((r) => yr(r[4])), afloors: A.map((r) => Math.min(255, r[4]?.[1] || 0)), ahigh: A.map((r) => Math.min(255, r[4]?.[2] || 0)) });
