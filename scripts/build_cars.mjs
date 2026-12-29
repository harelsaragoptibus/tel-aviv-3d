// Offline only: turn the published car models into the packed fleet.
//   CAR_SOURCES=<folder of name.glb> node scripts/build_cars.mjs [--only=tucson,cx5]
// Sources, authors and licences are listed in car-models.mjs and the README.
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { MeshoptSimplifier as opt } from 'meshoptimizer';
import { chromium } from 'playwright';
import { cars } from './car-models.mjs';
await opt.ready;
const out = process.argv.find((a) => a.startsWith('--out='))?.slice(6) || 'mdl';
const src = process.env.CAR_SOURCES, only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',');
if (!src) throw Error('Set CAR_SOURCES to the folder that holds the source models');
const NEAR = 32000, FAR = 4600, MINI = 1250, WHEEL = 2400, chunks = [], palette = [], images = ['plate'], rims = [], models = [];
let offset = 0;
const append = (a) => { const b = Buffer.alloc(Math.ceil(a.byteLength / 4) * 4); Buffer.from(a.buffer, a.byteOffset, a.byteLength).copy(b); chunks.push(b); offset += b.length; };
// the alpha of a palette tile is its surface: paint, plain, glossy or metal
const ALPHA = { paint: 255, gloss: 88, metal: 40, glass: 128, lamp: 88, tail: 88, amber: 88, tyre: 128, matte: 128, cabin: 128, clear: 128, mirror: 40 };
const tile = (color, cls) => { const k = color + '|' + ALPHA[cls]; let i = palette.indexOf(k); if (i < 0) i = palette.push(k) - 1; if (i > 63) throw Error('Palette is full'); return i; };
const name = (e) => { const s = e instanceof RegExp ? e.source : e; if (typeof s !== 'string' || !s) throw Error('Not a material name: ' + e); return s; };
const f32 = (s) => { const b = Buffer.from(s, 'base64'); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const u32 = (s) => new Uint32Array(f32(s).buffer);

// the same corners, joined by place alone
function placed(m) { const map = new Map(), pos = [], nor = [], uv = [], to = []; for (let i = 0; i < m.pos.length / 3; i++) { const k = [0, 1, 2].map((c) => Math.round(m.pos[i * 3 + c] * 2500)).join(); let j = map.get(k); if (j === undefined) { map.set(k, (j = pos.length / 3)); for (let c = 0; c < 3; c++) { pos.push(m.pos[i * 3 + c]); nor.push(m.nor[i * 3 + c]); } uv.push(m.uv[i * 2], m.uv[i * 2 + 1]); } to.push(j); } const idx = []; for (let t = 0; t < m.idx.length; t += 3) { const a = to[m.idx[t]], b = to[m.idx[t + 1]], c = to[m.idx[t + 2]]; if (a !== b && b !== c && a !== c) idx.push(a, b, c); } return { ...m, pos: new Float32Array(pos), nor: new Float32Array(nor), uv: new Float32Array(uv), idx: new Uint32Array(idx) }; }
const solid = (P, N, idx, color, cls) => ({ pos: new Float32Array(P), nor: new Float32Array(N), uv: new Float32Array(P.length / 3 * 2), idx: new Uint32Array(idx), kind: 3, cls, color });
function disc(x, y, z, r, face, n = 20) { const P = [x, y, z], N = [0, 0, face], I = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; P.push(x + Math.cos(a) * r, y + Math.sin(a) * r, z); N.push(0, 0, face); const b = 1 + i, c = 1 + (i + 1) % n; I.push(...(face > 0 ? [0, b, c] : [0, c, b])); } return { ...solid(P, N, I, '#0c0d0e', 'matte'), disc: true }; }
// A tyre with cut tread costs more than the car: turn a plain one instead.
function turnedTyre(q, f, n = 44) { const r = q.r, h = (q.z[1] - q.z[0]) / 2, z0 = Math.abs(q.c[2]), prof = [[r * .7, -h * .9], [r * .93, -h], [r * .99, -h * .82], [r, -h * .6], [r, h * .6], [r * .99, h * .82], [r * .93, h * .98], [r * .8, h], [r * .69, h * .9]], P = [], N = [], I = [];
  for (let i = 0; i < n; i++) { const a = i / n * 6.283185, C = Math.cos(a), S = Math.sin(a); prof.forEach(([R, z], k) => { const b = prof[Math.max(0, k - 1)], c = prof[Math.min(prof.length - 1, k + 1)], dr = c[0] - b[0], dz = c[1] - b[1], l = Math.hypot(dr, dz); P.push(q.c[0] + C * R, q.c[1] + S * R, (z0 + z) * f); N.push(C * dz / l, S * dz / l, -dr / l * f); }); }
  const m = prof.length; for (let i = 0; i < n; i++) for (let k = 0; k < m - 1; k++) { const a = i * m + k, b = (i + 1) % n * m + k; I.push(...(f > 0 ? [a, b, b + 1, a, b + 1, a + 1] : [a, b + 1, b, a, a + 1, b + 1])); } return { ...solid(P, N, I, '#101112', 'tyre'), turned: true }; }
// Across the street a wheel is a round tyre around a picture of its own rim.
function farWheels(W, spec, picture, share, n = 24) {
  const T = [[], [], []], D = [[], [], []], U = [];
  for (const q of W) { const f = q.c[2] > 0 ? 1 : -1, r = q.r, half = (q.z[1] - q.z[0]) / 2, out = Math.abs(q.c[2]) - (spec.track || 0) + half, o = T[0].length / 3, o2 = D[0].length / 3, prof = [[r, -half, 1, 0], [r, half * .75, .9, .4], [r * (share + 1) / 2, half, .15, 1], [r * share, half * .93, 0, 1]], m = prof.length;
    D[0].push(q.c[0], r, (out - half * .2) * f); D[1].push(0, 0, f); U.push(.5, .5);
    for (let i = 0; i < n; i++) { const a = i / n * 6.283185, C = Math.cos(a), S = Math.sin(a); for (const [R, z, nr, nz] of prof) { T[0].push(q.c[0] + C * R, r + S * R, (out - half + z) * f); T[1].push(C * nr, S * nr, nz * f); } D[0].push(q.c[0] + C * r * share, r + S * r * share, (out - half * .08) * f); D[1].push(C * .15, S * .15, f * .98); U.push(.5 + C / 2, .5 - S / 2);
      const e = (i + 1) % n; for (let k = 0; k < m - 1; k++) { const p = o + i * m + k, w = o + e * m + k; T[2].push(...(f > 0 ? [p, w, w + 1, p, w + 1, p + 1] : [p, w + 1, w, p, p + 1, w + 1])); } D[2].push(...(f > 0 ? [o2, o2 + 1 + i, o2 + 1 + e] : [o2, o2 + 1 + e, o2 + 1 + i])); } }
  const rim = solid(...D, '#888888', 'matte'); rim.uv = new Float32Array(U); rim.rimPicture = picture; return [solid(...T, '#101112', 'tyre'), rim].map((m) => ({ ...m, fixed: true }));
}

// Weld corners that share a place and nearly a normal; give each surface an
// outward side from where it was seen, so paint never reflects inside out.
// normals: 'geometry' in a car file: the source's own are uneven, so take
// them from the surface: faces that meet at a corner within 30 degrees agree.
function resurface(p, where) {
  const inside = (t) => where === 'geometry' || where.some((b) => { let c = [0, 0, 0]; for (let j = 0; j < 9; j++) c[j % 3] += p.pos[t * 9 + j] / 3; c[2] = Math.abs(c[2]); return c.every((v, k) => v >= b[k] && v <= b[k + 3]); });
  const wedge = (t, j) => { const P = p.pos, o = t * 9, a = o + j * 3, b = o + (j + 1) % 3 * 3, c = o + (j + 2) % 3 * 3, u = [0, 1, 2].map((k) => P[b + k] - P[a + k]), v = [0, 1, 2].map((k) => P[c + k] - P[a + k]); return Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (Math.hypot(...u) * Math.hypot(...v) || 1)))); };
  const n = p.pos.length / 9, at = new Map(), F = new Float64Array(n * 4), key = (o) => Math.round(p.pos[o] * 2000) + ',' + Math.round(p.pos[o + 1] * 2000) + ',' + Math.round(p.pos[o + 2] * 2000);
  for (let t = 0; t < n; t++) { const o = t * 9, P = p.pos, u = [P[o + 3] - P[o], P[o + 4] - P[o + 1], P[o + 5] - P[o + 2]], v = [P[o + 6] - P[o], P[o + 7] - P[o + 1], P[o + 8] - P[o + 2]], f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], s = f[0] * p.look[t * 3] + f[1] * p.look[t * 3 + 1] + f[2] * p.look[t * 3 + 2] < 0 ? -1 : 1; F.set([f[0] * s, f[1] * s, f[2] * s, Math.hypot(...f) || 1e-12], t * 4); if (p.seen[t]) for (let j = 0; j < 3; j++) { const k = key(o + j * 3); if (!at.has(k)) at.set(k, []); at.get(k).push(t * 3 + j); } }
  for (let t = 0; t < n; t++) if (inside(t)) for (let j = 0; j < 3; j++) { const q = [0, 0, 0]; for (const h of at.get(key(t * 9 + j * 3)) || [t * 3 + j]) { const g = Math.floor(h / 3), dot = (F[t * 4] * F[g * 4] + F[t * 4 + 1] * F[g * 4 + 1] + F[t * 4 + 2] * F[g * 4 + 2]) / (F[t * 4 + 3] * F[g * 4 + 3]); if (dot < .8) continue; const w = wedge(g, h % 3) * Math.min(1, (dot - .8) / .1) * Math.sqrt(F[g * 4 + 3]) / F[g * 4 + 3]; for (let c = 0; c < 3; c++) q[c] += F[g * 4 + c] * w; } const l = Math.hypot(...q) || 1; for (let c = 0; c < 3; c++) p.nor[t * 9 + j * 3 + c] = q[c] / l; }
}

function weld(p, kind, tyreTest) {
  const pos = [], nor = [], uv = [], idx = [], map = new Map(), n = p.pos.length / 9, vis = new Uint8Array(n), key = (o) => Math.round(p.pos[o] * 4000) + ',' + Math.round(p.pos[o + 1] * 4000) + ',' + Math.round(p.pos[o + 2] * 4000);
  const near = new Set(); for (let t = 0; t < n; t++) if (p.seen[t] > 1) { vis[t] = 1; for (let j = 0; j < 3; j++) near.add(key(t * 9 + j * 3)); }
  for (let t = 0; t < n; t++) {
    const o = t * 9, a = p.pos.subarray(o, o + 3), b = p.pos.subarray(o + 3, o + 6), c = p.pos.subarray(o + 6, o + 9), u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], A = Math.hypot(...f);
    if (A < 1e-9) continue;
    if (!vis[t]) { if (A > 4e-4) continue; let k = 0; for (let j = 0; j < 3; j++) k += near.has(key(o + j * 3)); if (k < 2) continue; }
    if (tyreTest && !tyreTest(p.pos, o)) continue;
    const L = p.look.subarray(t * 3, t * 3 + 3), out = f[0] * L[0] + f[1] * L[1] + f[2] * L[2] < 0 ? -1 : 1, ids = [];
    for (let j = 0; j < 3; j++) {
      let q = [p.nor[o + j * 3], p.nor[o + j * 3 + 1], p.nor[o + j * 3 + 2]]; const d = q[0] * f[0] + q[1] * f[1] + q[2] * f[2]; if (!(Math.abs(d) > A * .12)) q = f.map((x) => x / A * out); else if (d * out < 0) q = q.map((x) => -x);
      const k = key(o + j * 3) + (p.image ? ',' + Math.round(p.uv[(t * 3 + j) * 2] * 500) + ',' + Math.round(p.uv[(t * 3 + j) * 2 + 1] * 500) : ''); let list = map.get(k); if (!list) map.set(k, (list = []));
      let i = list.find((i) => nor[i * 3] * q[0] + nor[i * 3 + 1] * q[1] + nor[i * 3 + 2] * q[2] > .88);
      if (i === undefined) { i = pos.length / 3; list.push(i); pos.push(p.pos[o + j * 3], p.pos[o + j * 3 + 1], p.pos[o + j * 3 + 2]); nor.push(...q); uv.push(p.uv[(t * 3 + j) * 2], p.uv[(t * 3 + j) * 2 + 1]); }
      ids.push(i); }
    if (ids[0] !== ids[1] && ids[1] !== ids[2] && ids[0] !== ids[2]) idx.push(...(out < 0 ? [ids[0], ids[2], ids[1]] : ids));
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), uv: new Float32Array(uv), idx: new Uint32Array(idx) };
}
const quad = (x, y, z0, w, h, dir, slope, v0, v1) => { const zs = [-w / 2, w / 2], P = [], N = [], U = []; for (const yy of [0, 1]) for (const zz of [0, 1]) { P.push(x - dir * slope * (yy - .5) * h, y + (yy - .5) * h, z0 + zs[zz]); N.push(dir, 0, 0); U.push(dir > 0 ? 1 - zz : zz, v1 + (v0 - v1) * yy); } return { pos: new Float32Array(P), nor: new Float32Array(N), uv: new Float32Array(U), idx: new Uint32Array(dir > 0 ? [0, 2, 1, 1, 2, 3] : [0, 1, 2, 1, 3, 2]), kind: 0, image: 'plate' }; };
const slot = (image) => { let i = images.indexOf(image); if (i < 0) i = images.push(image) - 1; if (i > 4) throw Error('Texture slots are full'); return i; };

// Seen from across the street only the silhouette and the colours count:
// join everything that touches, whatever its normal, so it can melt together.
function coarse(m) {
  if (m.image === 'plate') return m; const map = new Map(), pos = [], nor = [], uv = [], to = [];
  for (let i = 0; i < m.pos.length / 3; i++) { const q = [0, 1, 2].map((k) => Math.round(m.pos[i * 3 + k] * (m.cls === 'paint' ? 90 : 250))), side = m.kind === 3 ? 0 : (m.nor[i * 3 + 1] > .75 ? 1 : 0); const k = q.join() + ',' + side; let j = map.get(k); if (j === undefined) { map.set(k, (j = pos.length / 3)); pos.push(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]); nor.push(0, 0, 0); uv.push(m.uv[i * 2], m.uv[i * 2 + 1]); } for (let c = 0; c < 3; c++) nor[j * 3 + c] += m.nor[i * 3 + c]; to.push(j); }
  for (let j = 0; j < nor.length; j += 3) { const l = Math.hypot(nor[j], nor[j + 1], nor[j + 2]) || 1; for (let c = 0; c < 3; c++) nor[j + c] /= l; }
  const idx = []; for (let t = 0; t < m.idx.length; t += 3) { const a = to[m.idx[t]], b = to[m.idx[t + 1]], c = to[m.idx[t + 2]]; if (a !== b && b !== c && a !== c) idx.push(a, b, c); }
  return { ...m, pos: new Float32Array(pos), nor: new Float32Array(nor), uv: new Float32Array(uv), idx: new Uint32Array(idx) };
}

// one existing corner per grid cell, repeats removed
function grid(idx, pos, q) {
  const cell = new Map(), out = [], had = new Set(), at = (i) => { const k = [0, 1, 2].map((c) => Math.round(pos[i * 3 + c] / q)).join(); if (!cell.has(k)) cell.set(k, i); return cell.get(k); };
  for (let t = 0; t < idx.length; t += 3) { const v = [at(idx[t]), at(idx[t + 1]), at(idx[t + 2])]; if (v[0] === v[1] || v[1] === v[2] || v[0] === v[2]) continue; const k = v.slice().sort((a, b) => a - b).join(); if (had.has(k)) continue; had.add(k); out.push(...v); }
  return new Uint32Array(out);
}

// Pieces under a hand's width say nothing at thirty metres.
function crumbs(m, size, small) {
  if (m.image === 'plate' || (m.kind === 2 && !small)) return m; const up = Int32Array.from({ length: m.pos.length / 3 }, (_, i) => i), at = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let t = 0; t < m.idx.length; t += 3) { const a = at(m.idx[t]); up[at(m.idx[t + 1])] = a; up[at(m.idx[t + 2])] = a; }
  const box = new Map(); for (const i of m.idx) { const r = at(i); let b = box.get(r); if (!b) box.set(r, (b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9])); for (let c = 0; c < 3; c++) { b[c] = Math.min(b[c], m.pos[i * 3 + c]); b[c + 3] = Math.max(b[c + 3], m.pos[i * 3 + c]); } }
  const big = (i) => { const b = box.get(at(i)); return Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) > size; }; const idx = []; for (let t = 0; t < m.idx.length; t += 3) if (big(m.idx[t]) !== !!small) idx.push(m.idx[t], m.idx[t + 1], m.idx[t + 2]); return { ...m, idx: new Uint32Array(idx) };
}
// the full surface's normal closest to a corner, among those that face like it
function nearest(T, pos, i, f) { const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], q = .03; let best = null, bd = 1e9; const a = Math.round(x / q), b = Math.round(y / q), c = Math.round(z / q);
  for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) for (let w = -1; w <= 1; w++) for (const j of T.cell.get((a + u) + ',' + (b + v) + ',' + (c + w)) || []) { const n = [T.nor[j * 3], T.nor[j * 3 + 1], T.nor[j * 3 + 2]], d = (n[0] * f[0] + n[1] * f[1] + n[2] * f[2]) / f[3]; if (d < .8) continue; const e = Math.hypot(T.pos[j * 3] - x, T.pos[j * 3 + 1] - y, T.pos[j * 3 + 2] - z) + (1 - d) * .05; if (e < bd) { bd = e; best = n; } }
  return best; }
const lookup = (m) => { const cell = new Map(); for (let j = 0; j < m.pos.length / 3; j++) { const k = [0, 1, 2].map((c) => Math.round(m.pos[j * 3 + c] / .03)).join(); let l = cell.get(k); if (!l) cell.set(k, (l = [])); l.push(j); } return { pos: m.pos, nor: m.nor, cell }; };
// Normals of a thinned surface: faces that meet within 42 degrees share one.
function reshade(m, idx) {
  if (m.image === 'plate' || (m.fixed && m.kind >= 3) || !idx.length) return [m, idx]; const F = [], by = new Map();
  for (let t = 0; t < idx.length; t += 3) { const [a, b, c] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3], P = m.pos, u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], v = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]], f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...f) || 1; F.push([...f, l]); for (let j = 0; j < 3; j++) { const i = idx[t + j]; if (!by.has(i)) by.set(i, []); by.get(i).push(t / 3); } }
  const pos = [], nor = [], uv = [], out = [], made = new Map();
  for (let t = 0; t < idx.length; t += 3) for (let j = 0; j < 3; j++) { const i = idx[t + j], f = F[t / 3], n = [0, 0, 0]; for (const q of by.get(i)) { const g = F[q]; if ((f[0] * g[0] + f[1] * g[1] + f[2] * g[2]) / (f[3] * g[3]) > .74) for (let c = 0; c < 3; c++) n[c] += g[c]; } let l = Math.hypot(...n) || 1; // the thick surface's own normal where it still fits this face: reflections then run smooth over few triangles
    if (m.true) { const s = nearest(m.true, m.pos, i, f); if (s) { n[0] = s[0]; n[1] = s[1]; n[2] = s[2]; l = 1; } }
    const k = i + ',' + n.map((x) => Math.round(x / l * 20)).join(); let o = made.get(k); if (o === undefined) { made.set(k, (o = pos.length / 3)); pos.push(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]); nor.push(...n.map((x) => x / l)); uv.push(m.uv[i * 2], m.uv[i * 2 + 1]); } out.push(o); }
  return [{ ...m, pos, nor, uv }, out];
}

function pack(parts, spec, budget, far) {
  if (!far) parts = parts.flatMap((m) => m.fixed || m.kind === 1 || m.cls === 'paint' || m.image ? [m] : [crumbs(m, .22), { ...crumbs(m, .22, true), fine: true }]).filter((m) => m.idx.length).map((m) => m.cls === 'matte' && !m.fixed && !m.image && !m.kind ? { ...placed(m), again: true } : m);
  if (far) parts = [...parts.filter((m) => m.kind < 3), ...(far > 1 ? parts.mini : parts.far)];
  if (far) parts = parts.map((m) => m.fixed ? m : crumbs(m.cls === 'paint' ? { ...coarse(m), true: lookup(m) } : coarse(m), m.kind === 3 ? .05 : far > 1 ? .3 : .13));
  // one tolerance for the whole car, in millimetres, raised until it fits
  let e = far ? .006 : .0005, done;
  for (;;) { let n = 0; done = parts.map((m) => { const paint = m.cls === 'paint' && !far, k = far && m.cls === 'paint' ? Math.min(e, far > 1 ? .03 : .010) : m.fixed ? 0 : far && m.kind ? Math.min(e, far > 1 ? .04 : .012) : far && m.image !== 'plate' && m.cls !== 'paint' ? Math.min(e, far > 1 ? .06 : .02) : paint ? Math.min((spec.paint || .0009) * 3, .004) : m.fine ? e * .35 : m.kind === 1 && !far ? Math.min(e, .002) : e; if (m.idx.length < 30 || !k) return m.idx; const nw = far ? (m.cls === 'paint' || m.kind === 1 ? .06 : .02) : paint ? .3 : m.fine ? .008 : .02, [ix] = opt.simplifyWithAttributes(m.idx, m.pos, 3, m.nor, 3, [nw, nw, nw], null, 0, k, far ? ['ErrorAbsolute', 'Prune'] : ['ErrorAbsolute']); return ix; }); for (const i of done) n += i.length / 3; if (n <= budget) break;
    if (far && e > .03) { // pieces that refuse to melt (loose trims, nested shells) are rebuilt on a grid, the biggest first
      const order = done.map((d, k) => [d.length / 3, k]).filter(([, k]) => parts[k].image !== 'plate' && !parts[k].fixed && (far > 1 || (parts[k].cls !== 'paint' && !parts[k].kind))).sort((a, b) => b[0] - a[0]);
      for (const [c, k] of order) { if (n <= budget) break; const want = Math.max(24, Math.min(c * (far > 1 ? .55 : .3), c - (n - budget))); let d = done[k]; for (let q = .01; q < .3 && d.length / 3 > want; q *= 1.4) d = grid(done[k], parts[k].pos, q); n -= (done[k].length - d.length) / 3; done[k] = d; }
      if (n <= budget * 1.25) break; }
    e *= 1.25; if (e > (far ? .2 : .009)) break; }
  parts = parts.map((m, k) => { if (!far && !m.again) return m; const [q, i] = reshade(m, done[k]); done[k] = i; return q; });
  const P = [], N = [], U = [], I = []; let count = 0;
  parts.forEach((m, k) => { const used = new Map(); for (const id of done[k]) { if (!used.has(id)) { used.set(id, count++); for (let j = 0; j < 3; j++) { P.push(Math.max(-32767, Math.min(32767, Math.round(4000 * m.pos[id * 3 + j])))); N.push(Math.round(127 * m.nor[id * 3 + j])); } N.push(m.kind);
    if (m.kind === -2 || m.kind === 4) U.push(Math.round(65535 * m.uv[id * 2]), Math.round(65535 * m.uv[id * 2 + 1])); // a plate and a tyre carry their own places
    else if (m.kind === -4) U.push(0, 0);
    else if (m.kind === 1) U.push(Math.min(65535, Math.round(spec.w * 32000)), Math.min(65535, Math.round(spec.h * 32000)));
    else if (m.rimPicture) { const i = m.rimPicture - 1; U.push(Math.round((256 + i % 6 * 128 + 1 + 126 * m.uv[id * 2]) * 64), Math.round((288 + Math.floor(i / 6) * 112 + 1 + 110 * m.uv[id * 2 + 1]) * 64)); }
    else if (m.image) { const s = slot(m.image), fit = (v) => v - Math.floor(v - 1e-6), x = m.image === 'plate' ? m.uv[id * 2] : fit(m.uv[id * 2]), y = m.image === 'plate' ? m.uv[id * 2 + 1] : fit(m.uv[id * 2 + 1]); U.push(Math.round((s % 4 * 256 + 2 + 252 * x) * 64) - 0, Math.round((64 + (s >> 2) * 224 + 2 + 220 * y) * 64)); }
    else { const t = tile(m.color, m.cls); U.push((t % 32 * 32 + 16) * 64, ((t >> 5) * 32 + 16) * 64); } } I.push(used.get(id)); } });
  if (count > 65535) throw Error('Too many vertices'); const row = { v: count, i: I.length, o: offset }; append(new Int16Array(P)); append(new Int8Array(N)); append(new Uint16Array(U)); append(new Uint16Array(I)); console.log('  ', far > 1 ? 'mini' : far ? 'far ' : 'near', 'paint', parts.reduce((n, m, k) => n + (m.cls === 'paint' ? done[k].length / 3 : 0), 0), 'wheels', parts.reduce((n, m, k) => n + (m.kind > 2 ? done[k].length / 3 : 0), 0), 'all', I.length / 3, 'triangles', count, 'vertices, tolerance', (e * 1000).toFixed(1), 'mm'); return row;
}

// the wheel of another car, for one whose own does not suit it
let plain; const unpacked = new Map();
function lender(id) { if (unpacked.has(id)) return unpacked.get(id); const r = plain[id], spec = cars[id], W = r.wheels, good = Math.min(...W.map((q) => q.r)); for (const [i, q] of W.entries()) if (q.r > good + .02 || Math.abs(q.c[1] - good) > .03) Object.assign(q, { r: good, z: W[i ^ 2].z, c: [W[i ^ 2].c[0] + (i > 1 ? 1 : -1) * spec.wb, good, W[i ^ 2].c[2]] }); const mid = (W[0].c[0] + W[1].c[0] + W[2].c[0] + W[3].c[0]) / 4; for (const q of W) q.c[0] -= mid;
  for (const p of r.parts) { p.pos = f32(p.pos); for (let k = 0; k < p.pos.length; k += 3) p.pos[k] -= mid; p.nor = f32(p.nor); p.uv = f32(p.uv); p.look = f32(p.look); p.seen = u32(p.seen); } unpacked.set(id, { r, spec, W }); return unpacked.get(id); }
function borrowed(id, to) { const { r, spec, W } = lender(id), inWheel = (P, o) => { const q = W[(P[o] > 0) * 2 + (P[o + 2] > 0)]; for (let j = 0; j < 9; j += 3) if (Math.hypot(P[o + j] - q.c[0], P[o + j + 1] - q.c[1]) > q.r * 1.01 || P[o + j + 2] < q.z[0] - .03 || P[o + j + 2] > q.z[1] + .03) return false; return true; }, side = (m, t) => (m.pos[m.idx[t] * 3] > 0) * 2 + (m.pos[m.idx[t] * 3 + 2] > 0);
  const round = [], count = [0, 0, 0, 0]; for (const p of r.parts) { if (/paint|glass|cabin|clear|lamp|tail|amber/.test(p.cls)) continue; const m = weld(p, 3, inWheel); if (!m.idx.length) continue; round.push(Object.assign(m, { kind: 3, cls: p.cls, color: p.cls === 'tyre' ? '#101112' : p.color })); if (p.cls !== 'tyre') for (let t = 0; t < m.idx.length; t += 3) count[side(m, t)]++; }
  const best = spec.wheel ?? count.indexOf(Math.max(...count)), q = W[best], k = to.r / q.r, had = q.c.slice(); // to the size of the wheel it replaces
  const tag = round.map((m) => { const s = new Uint8Array(m.idx.length / 3); for (let t = 0; t < m.idx.length; t += 3) s[t / 3] = side(m, t); return s; }); round.forEach((m, i) => { m.home = tag[i]; for (let v = 0; v < m.pos.length; v += 3) { m.pos[v] *= k; m.pos[v + 1] *= k; m.pos[v + 2] *= k; } });
  return { round, best, Q: { r: q.r * k, c: had.map((v) => v * k), z: q.z.map((v) => v * k) }, mine: (m, t) => m.home[t / 3] }; }
// a ventilated disc and its caliper, seen between the spokes
function brakes(x, y, z, r, face, n = 28) { const P = [], N = [], I = [], a = r * .34, b = r * .80; for (let i = 0; i < n; i++) { const t = i / n * 6.283185; for (const q of [a, b]) { P.push(x + Math.cos(t) * q, y + Math.sin(t) * q, z); N.push(Math.cos(t) * (q === a ? -.2 : .2), Math.sin(t) * (q === a ? -.2 : .2), face * .97); } const c = i * 2, d = (i + 1) % n * 2; I.push(...(face > 0 ? [c, c + 1, d + 1, c, d + 1, d] : [c, d + 1, c + 1, c, d, d + 1])); }
  const Q = [], M = [], J = []; for (let i = 0; i <= 5; i++) { const t = -.5 + i / 5 + 0; for (const q of [r * .50, r * .90]) { Q.push(x - Math.cos(t) * q, y + Math.sin(t) * q, z + face * .022); M.push(0, 0, face); } if (i < 5) { const c = i * 2; J.push(...(face > 0 ? [c, c + 2, c + 1, c + 1, c + 2, c + 3] : [c, c + 1, c + 2, c + 1, c + 3, c + 2])); } }
  return [{ ...solid(P, N, I, '#8b8f93', 'metal'), whole: true }, { ...solid(Q, M, J, '#3b3d40', 'matte'), whole: true }]; }
// the frame a plate sits in: a black rim two centimetres wide, standing a little proud at its edge
function holder(x, y, z0, w, h, dir, slope) { const P = [], N = [], I = [], at = (u, v, d) => { P.push(x - dir * slope * v + dir * d, y + v, z0 + u); }; const R = [[.5, 0], [.5, .004], [.5 - .010 / w, .005]]; for (const [f, d] of R) for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { at(u * w * f, v * (h / 2 - (.5 - f) * w), d); const o = d > .0045 ? 0 : 1; N.push(dir * (1 - o * .6), v * o * .5, u * o * .5); }
  for (let k = 0; k < 2; k++) for (let i = 0; i < 4; i++) { const a = k * 4 + i, b = k * 4 + (i + 1) % 4; I.push(a, b, b + 4, a, b + 4, a + 4); } I.push(8, 9, 10, 8, 10, 11); return { ...solid(P, N, I, '#0b0c0d', 'matte'), kind: 0, fixed: true }; }
// The cabin: the source's own, or that of a car with the same kind of body, fitted by the windscreen, the rear
// window, the belt line and the roof. Thinned to what is drawn close by only.
function cabinFor(id, spec, own, body, W) {
  const frame = (list, s) => { let a = 9, b = -9; for (const m of list) if (m.kind === 1 || m.cls === 'glass') for (let k = 0; k < m.pos.length; k += 3) if (m.pos[k + 1] > s.belt - .1) { a = Math.min(a, m.pos[k]); b = Math.max(b, m.pos[k]); } return [a, b]; };
  let parts = own.map((m) => ({ ...m }));
  if (spec.cabinFrom) { const L = lender(spec.cabinFrom), s = L.spec, [a, b] = frame(L.r.parts, s), [c, d] = frame(body, spec), fit = (y) => y < s.belt ? .20 + (y - .20) * (spec.belt - .20) / (s.belt - .20) : spec.belt + (y - s.belt) * (spec.h - spec.belt) / (s.h - s.belt);
    parts = L.r.parts.filter((p) => p.cls === 'cabin').map((p) => { const m = weld(p, 0); for (let k = 0; k < m.pos.length; k += 3) { m.pos[k] = c + (m.pos[k] - a) * (d - c) / (b - a); m.pos[k + 1] = fit(m.pos[k + 1]) - (spec.cabinDrop || 0); m.pos[k + 2] *= spec.w / s.w * .955; } // pillars and roof lining belong to the lender's shape
      const keep = []; for (let t = 0; t < m.idx.length; t += 3) { let out = 0; for (let j = 0; j < 3; j++) { const i = m.idx[t + j] * 3; if (m.pos[i + 1] > spec.belt + .03 && (Math.abs(m.pos[i + 2]) > spec.w * .345 || m.pos[i + 1] > spec.h - .13)) out++; } if (!out) keep.push(m.idx[t], m.idx[t + 1], m.idx[t + 2]); } return { ...m, idx: new Uint32Array(keep), kind: 0, cls: 'cabin', color: p.color }; }); }
  parts = parts.filter((m) => m.idx.length).map((m) => placed(m)); const most = spec.cabin || 2500; let cut;
  for (let e = .001; ; e *= 1.2) { cut = parts.map((m) => opt.simplifyWithAttributes(m.idx, m.pos, 3, m.nor, 3, [.02, .02, .02], null, 0, e, ['ErrorAbsolute', 'Prune'])[0]); if (cut.reduce((n, d) => n + d.length / 3, 0) <= most || e > .06) break; }
  return parts.map((m, k) => { const [q, i] = reshade(m, cut[k]); return { ...q, pos: Float32Array.from(q.pos), nor: Float32Array.from(q.nor), uv: Float32Array.from(q.uv), idx: new Uint32Array(i), kind: 0, fixed: true }; }).filter((m) => m.idx.length);
}

const types = { js: 'text/javascript', html: 'text/html', webp: 'image/webp' };
const server = createServer(async (q, r) => { try { const u = decodeURIComponent(q.url.split('?')[0]), f = u === '/' ? 'scripts/car-page.html' : u === '/seats' ? 'scripts/car-seats.webp' : u.startsWith('/three/') && !u.includes('..') ? 'node_modules' + u : /^\/src\/[a-z0-9]+\.glb$/.test(u) ? src + '/' + u.slice(5) : null; if (!f) throw 0; const b = await readFile(f); r.writeHead(200, { 'content-type': types[f.split('.').pop()] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); } });
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
try {
  const open = async () => { const p = await browser.newPage(); p.on('pageerror', (e) => console.error(e)); await p.goto('http://127.0.0.1:' + server.address().port + '/'); await p.waitForFunction('window.ready'); return p; };
  const page = await open(), todo = Object.entries(cars).filter(([id]) => !only || only.includes(id)), found = {}, lend = new Set(todo.flatMap(([, q]) => [q.rims, q.cabinFrom].filter(Boolean))), queue = [...todo, ...Object.entries(cars).filter(([id]) => lend.has(id) && !todo.some((q) => q[0] === id))], converter = await readFile('scripts/car-page.html'); await mkdir('.bench/cars', { recursive: true });
  await Promise.all([0, 1, 2, 3].map(async (k) => { let mine = null; for (let job; (job = queue.shift());) { const [id, { len, w, h, fwd, clip, rules, belt, cut }] = job, want = { len, w, h, fwd, clip, belt, cut: cut?.map(([e, ...x]) => [name(e), ...x]), rules: rules.map(([e, cls, color, mesh]) => [name(e), e.flags || '', cls, color, mesh && name(mesh)]) }, f = '.bench/cars/' + id + '-' + createHash('sha1').update(converter).update(JSON.stringify(want)).digest('hex').slice(0, 10) + '.json';
    try { found[id] = JSON.parse(await readFile(f)); } catch { const t = performance.now(); mine ??= k ? await open() : page; found[id] = await mine.evaluate(([u, s]) => window.convert(u, s), ['/src/' + id + '.glb', want]); await writeFile(f, JSON.stringify(found[id])); console.log(id, 'read in', ((performance.now() - t) / 1000).toFixed(1), 's'); } } if (mine && mine !== page) await mine.close(); }));
  plain = structuredClone(Object.fromEntries([...lend].map((id) => [id, found[id]]))); // lenders, before the loop below unpacks them
  for (const [id, spec] of todo) { const { len, w, h } = spec, r = found[id];
    console.log(id, r.total, 'source triangles, size', r.size.map((v) => v.toFixed(2)).join(' x '), 'axles', r.wheels.map((q) => q.c[0].toFixed(2) + '/' + q.r.toFixed(3)).join(' '));
    const W = r.wheels, good = Math.min(...W.map((q) => q.r));
    // something else in the tyre material: place that wheel from its opposite and the real wheelbase
    for (const [i, q] of W.entries()) if (q.r > good + .02 || Math.abs(q.c[1] - good) > .03) { const other = W[i ^ 2]; console.log('   wheel', i, 'placed by wheelbase'); Object.assign(q, { r: good, z: other.z, c: [other.c[0] + (i > 1 ? 1 : -1) * spec.wb, good, other.c[2]] }); }
    const mid = (W[0].c[0] + W[1].c[0] + W[2].c[0] + W[3].c[0]) / 4; for (const q of W) q.c[0] -= mid;
    const inWheel = (P, o) => { const q = W[(P[o] > 0) * 2 + (P[o + 2] > 0)]; for (let j = 0; j < 9; j += 3) if (Math.hypot(P[o + j] - q.c[0], P[o + j + 1] - q.c[1]) > q.r * 1.01 || P[o + j + 2] < q.z[0] - .03 || P[o + j + 2] > q.z[1] + .03) return false; return true; };
    const parts = [], cabin = [], panes = [];
    for (const p of r.parts) { p.pos = f32(p.pos); for (let k = 0; k < p.pos.length; k += 3) p.pos[k] -= mid; p.nor = f32(p.nor); p.uv = f32(p.uv); p.look = f32(p.look); p.seen = u32(p.seen); if (spec.normals && p.cls === 'paint') resurface(p, spec.normals);
      if (p.cls === 'cabin') { const m = weld(p, 0); if (m.idx.length) cabin.push(Object.assign(m, { kind: 0, cls: 'cabin', color: p.color })); continue; }
      if (p.cls === 'clear') { const m = weld(p, -4, (P, o) => !inWheel(P, o)); if (m.idx.length) panes.push(Object.assign(m, { kind: -4, cls: 'clear', color: '#ffffff' })); continue; }
      const add = (kind, test) => { const m = weld(p, kind, test); if (m.idx.length) parts.push(Object.assign(m, { kind, cls: p.cls.startsWith('tex') ? 'lamp' : p.cls, color: p.cls === 'tyre' ? '#101112' : p.cls === 'paint' ? '#f5f5f5' : p.color, image: p.image })); };
      if (p.cls === 'glass') { add(1, (P, o) => (P[o + 1] + P[o + 4] + P[o + 7]) / 3 > spec.belt - .12 ); continue; }
      const light = { lamp: 2, texlamp: 2, tail: 2, textail: 2, amber: 2 }[p.cls] || 0;
      if (p.cls === 'metal' || p.cls === 'mirror') { const back = (P, o) => { const u = [0, 1, 2].map((k) => P[o + 3 + k] - P[o + k]), v = [0, 1, 2].map((k) => P[o + 6 + k] - P[o + k]), f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; return P[o] > .2 && P[o] < 1.7 && Math.abs(P[o + 2]) > w * .46 && P[o + 1] > spec.belt - .12 && P[o + 1] < spec.belt + .45 && Math.abs(f[0]) > .8 * Math.hypot(...f); }; add(-3, back); add(3, (P, o) => inWheel(P, o)); add(0, (P, o) => !inWheel(P, o) && !back(P, o)); continue; } // what looks back from beside the front windows is mirror glass
      if (p.cls === 'paint' || light) add(light); else { add(3, inWheel); add(0, (P, o) => !inWheel(P, o)); } }
    // join parts that end up with the same surface: seams then simplify together
    const groups = new Map(); for (const m of parts) { const k = m.kind + m.cls + m.color + (m.image || ''); if (!groups.has(k)) { groups.set(k, m); continue; } const g = groups.get(k), n = g.pos.length / 3, cat = (T, a, b) => { const c = new T(a.length + b.length); c.set(a); c.set(b, a.length); return c; }; g.idx = cat(Uint32Array, g.idx, m.idx.map((i) => i + n)); g.pos = cat(Float32Array, g.pos, m.pos); g.nor = cat(Float32Array, g.nor, m.nor); g.uv = cat(Float32Array, g.uv, m.uv); }
    // the best of the four wheels stands in for all of them
    let round = [...groups.values()].filter((m) => m.kind === 3); const count = [0, 0, 0, 0], where = (m, t) => (m.pos[m.idx[t] * 3] > 0) * 2 + (m.pos[m.idx[t] * 3 + 2] > 0);
    for (const m of round) for (let t = 0; t < m.idx.length; t += 3) if (m.cls !== 'tyre') count[where(m, t)]++;
    let best = spec.wheel ?? count.indexOf(Math.max(...count)), Q = W[best], mine = where; if (spec.rims) ({ round, best, Q, mine } = borrowed(spec.rims, W[best], best)); let one = round.map((m) => ({ ...m, idx: m.idx.filter((_, i) => mine(m, i - i % 3) === best) })).filter((m) => m.idx.length).map((m) => placed(m));
    const face = Q.c[2] > 0 ? 1 : -1, rimR = Q.r * .66, back = Math.abs(Q.c[2]) + (Q.z[1] - Q.z[0]) * .12; one.push(disc(Q.c[0], Q.r, back * face, rimR, face)); if (spec.discs !== false) one.push(...brakes(Q.c[0], Q.r, (back + .016) * face, rimR, face));
    one = one.map((m) => { if (m.cls !== 'tyre') return m; const [thin] = opt.simplifyWithAttributes(m.idx, m.pos, 3, m.nor, 3, [.002, .002, .002], null, 0, .0025, ['ErrorAbsolute', 'Prune']); return spec.tyre === 'turned' || thin.length / 3 > 900 ? turnedTyre(Q, face) : m; });
    for (let e = .0006; ; e *= 1.2) { const cut = one.map((m) => m.whole ? m.idx : opt.simplifyWithAttributes(m.idx, m.pos, 3, m.nor, 3, [.004, .004, .004], null, 0, m.turned ? 0 : m.cls === 'tyre' ? Math.min(e, .0025) : e, ['ErrorAbsolute', 'Prune'])[0]); if (cut.reduce((n, d) => n + d.length / 3, 0) <= WHEEL || e > .012) { one = one.map((m, k) => { if (m.turned || m.whole) return m; const [q, i] = reshade(m, cut[k]); return { ...q, idx: i }; }); break; } }
    console.log('   wheel', best, 'of', count.join('/'), 'used', one.reduce((n, m) => n + m.idx.length / 3, 0), 'triangles');
    const body = [...groups.values()].filter((m) => m.kind !== 3); if (spec.lift) for (const m of body) for (let k = 1; k < m.pos.length; k += 3) m.pos[k] += spec.lift;
    const share = spec.rimShare || .72; rims.push(await page.evaluate(([p, ...x]) => window.bakeWheel(p, ...x), [one.map((m) => ({ pos: [...m.pos], nor: [...m.nor], idx: [...m.idx], color: m.color })), Q.c[0], Q.r, Q.c[2], Q.r * share, face])); body.far = farWheels(W, spec, rims.length, share); body.mini = farWheels(W, spec, rims.length, share, 12);
    for (const m of one) if (m.cls === 'tyre') { m.kind = 4; m.uv = new Float32Array(m.pos.length / 3 * 2); for (let i = 0; i < m.pos.length / 3; i++) { m.uv[i * 2] = Math.min(1, Math.max(0, .5 + (m.pos[i * 3] - Q.c[0]) / Q.r / 2 * face)); m.uv[i * 2 + 1] = Math.min(1, Math.max(0, .5 + (m.pos[i * 3 + 1] - Q.r) / Q.r / 2)); } } // places on the side wall, for its lettering
    for (const m of one) { const ids = [...new Set(m.idx)], re = new Map(ids.map((v, i) => [v, i])), n = ids.length, g = { ...m, fixed: true, pos: new Float32Array(n * 12), nor: new Float32Array(n * 12), uv: new Float32Array(n * 8), idx: new Uint32Array(m.idx.length * 4) };
      W.forEach((q, w) => { const flip = (w & 1) === (best & 1) ? 1 : -1, zc = (Math.abs(q.c[2]) - (spec.track || 0)) * (w & 1 ? 1 : -1); ids.forEach((v, i) => { const o = (w * n + i) * 3; g.pos[o] = m.pos[v * 3] - Q.c[0] + q.c[0]; g.pos[o + 1] = m.pos[v * 3 + 1]; g.pos[o + 2] = (m.pos[v * 3 + 2] - Q.c[2]) * flip + zc; g.nor[o] = m.nor[v * 3]; g.nor[o + 1] = m.nor[v * 3 + 1]; g.nor[o + 2] = m.nor[v * 3 + 2] * flip; g.uv[(w * n + i) * 2] = m.uv[v * 2]; g.uv[(w * n + i) * 2 + 1] = m.uv[v * 2 + 1]; }); for (let t = 0; t < m.idx.length; t += 3) { const o = w * m.idx.length + t, a = re.get(m.idx[t]), b = re.get(m.idx[t + 1]), c = re.get(m.idx[t + 2]); g.idx.set((flip > 0 ? [a, b, c] : [a, c, b]).map((x) => x + w * n), o); } }); body.push(g); }
    // plates sit on whatever the bumper does behind them
    spec.plate.forEach((y, i) => { if (i > 1) return; const dir = i ? -1 : 1, side = i ? spec.plate[2] || 0 : 0, at = (y0) => { let x = 0; for (const m of body) for (let k = 0; k < m.pos.length; k += 3) if (Math.abs(m.pos[k + 2] - side) < .27 && Math.abs(m.pos[k + 1] - y0) < .035) x = Math.max(x, dir * m.pos[k]); return x; }, lo = at(y - .04), hi = at(y + .04), sl = Math.max(-.5, Math.min(.5, (lo - hi) / .08)); body.push({ ...quad(dir * ((lo + hi) / 2 + .0190), y, side, .5, .11, dir, sl, 0, 1), kind: -2 }, holder(dir * ((lo + hi) / 2 + .013), y, side, .526, .134, dir, sl)); });
    const near = cabinFor(id, spec, cabin, body, W); const pane = [...body.filter((m) => m.kind === 1), ...panes];
    const variants = [[id, spec.weight, body]]; if (id === 'octavia') { const s = quad(.1, h + .06, 0, .42, .13, 1, .12, .29, .64), b = quad(-.1, h + .06, 0, .42, .13, -1, .12, .29, .64); variants[0][1] -= 4; variants.push(['taxi', 4, Object.assign([...body, s, b, lid(h)], { far: body.far, mini: body.mini })]); }
    for (const [n, weight, m] of variants) { const lod = [pack(m, spec, spec.near || NEAR, false), pack(m, spec, spec.far || FAR, 1), pack(m, spec, MINI, 2)]; const close = { cabin: pack(near, spec, 1e6, false), pane: pack(pane, spec, 5200, false) }; // the middle of the lamps at each end, for the glow they give after dark
      const lamps = [1, -1].map((e) => { const at = [[], [], []]; for (const q of body) if (q.kind === 2) for (let k = 0; k < q.pos.length; k += 3) if (Math.sign(q.pos[k]) === e && q.pos[k + 1] > .5 && Math.abs(q.pos[k + 2]) > .4) [q.pos[k], q.pos[k + 1], Math.abs(q.pos[k + 2])].forEach((v, i) => at[i].push(v)); return at.map((l) => +l.sort((x, y) => x - y)[l.length >> 1].toFixed(2)); });
      models.push({ n, lamps, belt: spec.belt, len, w, h, wb: +(W[2].c[0] + W[3].c[0] - W[0].c[0] - W[1].c[0]).toFixed(4) / 2, weight, lod, ...close }); }
  }
  const url = await page.evaluate(([c, i, r]) => window.paintAtlas(c, i, r), [palette.map((k) => [k.split('|')[0], +k.split('|')[1]]), images, rims]); await writeFile(out + '/cars.webp', Buffer.from(url.split(',')[1], 'base64'));
} finally { await browser.close(); server.close(); }
function lid(h) { const x = .092, z = .21, y = h + .125, x1 = .108, y0 = h - .005; const P = [[x, y, -z], [x, y, z], [-x, y, -z], [-x, y, z], [x1, y0, -z], [x, y, -z], [-x1, y0, -z], [-x, y, -z], [x1, y0, z], [x, y, z], [-x1, y0, z], [-x, y, z]], n = [[0, 1, 0], [0, 0, -1], [0, 0, 1]]; return { pos: new Float32Array(P.flat()), nor: new Float32Array(P.flatMap((_, i) => n[i >> 2])), uv: new Float32Array(24), idx: new Uint32Array([0, 2, 1, 1, 2, 3, 4, 6, 5, 5, 6, 7, 8, 9, 10, 9, 11, 10]), kind: 0, cls: 'matte', color: '#f7c51e' }; }
await writeFile(out + '/cars.bin', Buffer.concat(chunks)); await writeFile(out + '/cars.json', JSON.stringify(models, null, 2) + '\n'); console.log('palette', palette.length, 'textures', images.length, 'rims', rims.length, 'bytes', offset);
