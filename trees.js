import { uploadInstances } from './dynamic-buffers.mjs?v=1';
// The city's trees: one table of what is drawn for each kind, the light shapes used far away and the full models near the viewer.
// Kinds come from the municipal tree survey (layer 628, 733 names mapped to these); see scripts/trees/.
// Season: late December. Hackberry, tabor oak, chinaberry and plumeria stand bare or nearly so, ceiba and sissoo are thin, the rest are in leaf.
import * as THREE from 'three';
import { mergeGeometries as mergeG, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

// R crown radius, H height, U underside of the crown (0 = clear of a bus roof, no rule), up: a shade tree pruned high rather than shrunk beside a road,
// far: shape used in the distance, c: its colour there
export const KIND = [
  { n: 'Broadleaf street tree', R: 2.8, H: 6.6, U: 2.3, up: 1, far: 'round', c: 0x64874a },
  { n: 'Washingtonia fan palm', R: 1.9, H: 14, U: 0, up: 0, far: 'fan', c: 0x7a9a55 },
  { n: 'Date palm', R: 3.9, H: 10, U: 0, up: 0, far: 'date', c: 0x748f58 },
  { n: 'Olive', R: 2.3, H: 4.6, U: 1.3, up: 0, far: 'round', c: 0x8b9a7c },
  { n: 'Italian cypress', R: 1.0, H: 10, U: 0.7, up: 0, far: 'cone', c: 0x3f5c38 },
  { n: 'Eucalyptus', R: 4.4, H: 16, U: 0, up: 0, far: 'tall', c: 0x7f9570 },
  { n: 'Ficus', R: 4.6, H: 8.8, U: 3.0, up: 1, far: 'round', c: 0x4c723f },
  { n: 'Jacaranda', R: 3.8, H: 8.2, U: 3.2, up: 1, far: 'round', c: 0x7f9a55 },
  { n: 'Acacia / tamarisk', R: 2.7, H: 4.8, U: 0.6, up: 0, far: 'bush', c: 0x84926c },
  { n: 'Stone pine', R: 4.2, H: 9.6, U: 0, up: 0, far: 'umbrella', c: 0x55753f },
  { n: 'Royal poinciana', R: 4.6, H: 6.8, U: 3.1, up: 1, far: 'umbrella', c: 0x76964c },
  { n: 'Sycamore fig', R: 5.6, H: 8.8, U: 2.5, up: 1, far: 'round', c: 0x6d8a4c },
  { n: 'Aleppo pine', R: 3.4, H: 11, U: 4.0, up: 1, far: 'round', c: 0x5d7a48 },
  { n: 'Tipuana', R: 5.0, H: 9.6, U: 3.7, up: 1, far: 'umbrella', c: 0x7c9c4c },
  { n: 'Bauhinia', R: 2.4, H: 5.4, U: 2.0, up: 1, far: 'round', c: 0x7d9a62 },
  { n: 'Chinaberry', R: 3.2, H: 7.5, U: 3.0, up: 1, far: 'round', c: 0xa89a68 },
  { n: 'Ceiba (floss silk tree)', R: 3.4, H: 10, U: 4.2, up: 1, far: 'tall', c: 0x92a362 },
  { n: 'Plumeria', R: 1.6, H: 3.4, U: 1.4, up: 0, far: 'round', c: 0x9a9280 },
  { n: 'Carob / pepper tree', R: 2.8, H: 5.4, U: 1.6, up: 0, far: 'round', c: 0x557845 },
  { n: 'Brachychiton', R: 2.2, H: 8.2, U: 2.7, up: 1, far: 'round', c: 0x65893f },
  { n: 'Indian rosewood (sissoo)', R: 3.1, H: 9.0, U: 3.4, up: 1, far: 'round', c: 0x7a9650 },
  { n: 'Hackberry / oak', R: 3.0, H: 7.4, U: 2.9, up: 1, far: 'round', c: 0x998d72 },
  { n: 'Sacred fig', R: 4.4, H: 10, U: 3.4, up: 1, far: 'round', c: 0x71934c },
  { n: 'Citrus', R: 1.6, H: 3.3, U: 0.9, up: 0, far: 'round', c: 0x48702f },
  { n: 'Shrub', R: 1.4, H: 2.2, U: 0.2, up: 0, far: 'bush', c: 0x6b8a4c },
  { n: 'Bougainvillea', R: 1.6, H: 2.8, U: 0.2, up: 0, far: 'bush', c: 0xb0477e },
  { n: 'Cycad / low palm', R: 1.3, H: 2.4, U: 0.5, up: 0, far: 'date', c: 0x5f8145 },
  { n: 'Norfolk pine', R: 2.6, H: 15, U: 2.4, up: 0, far: 'cone', c: 0x456a45 },
];
export const CROWN_R = KIND.map((k) => k.R), SPECIES_LABEL = KIND.map((k) => k.n);
export const CANOPY = Object.fromEntries(KIND.map((k, i) => [i, [k.R, k.U, k.up]]).filter((e) => e[1][1] > 0));

const fr = (x) => x - Math.floor(x);
const h3 = (x, y, z) => fr(Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453);
function n3(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z); let fx = x - ix, fy = y - iy, fz = z - iz;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  const L = (a, b, t) => a + (b - a) * t, c = (i, j, k) => h3(ix + i, iy + j, iz + k);
  return L(L(L(c(0, 0, 0), c(1, 0, 0), fx), L(c(0, 1, 0), c(1, 1, 0), fx), fy), L(L(c(0, 0, 1), c(1, 0, 1), fx), L(c(0, 1, 1), c(1, 1, 1), fx), fy), fz);
}
const paintAll = (g, r, gr, b) => { const a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = r; a[i + 1] = gr; a[i + 2] = b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };

// ------------------------------------------------------------------ far shapes: unit radius, unit height, white crown (the tree's own colour is per instance)
export function farShapes(rough) { // rough: fewer triangles, for tiles further away
  const W = [1.9, 0.62, 1.3], /* times a green gives a brown */ parts = (l) => mergeG(l.map((g) => { g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; }));
  const stem = (h, r, y0 = 0, n = rough ? 3 : 5) => { const g = new THREE.CylinderGeometry(r * 0.75, r, h, n, 1, true); g.translate(0, y0 + h / 2, 0); return paintAll(g, ...W); };
  const ball = (r, ry, y, seed = 1, shade = 1) => { const g = new THREE.IcosahedronGeometry(1, rough ? 0 : 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), yy = p.getY(i), z = p.getZ(i), k = rough ? 1 : 0.86 + 0.26 * n3(x * 2.1 + seed, yy * 2.1 + seed, z * 2.1); p.setXYZ(i, x * r * k, y + yy * ry * k, z * r * k); g.attributes.normal.setXYZ(i, x, yy, z); }
    paintAll(g, 1, 1, 1); const c = g.attributes.color; for (let i = 0; i < p.count; i++) { const s = shade * (0.62 + 0.38 * Math.min(1, Math.max(0, (p.getY(i) - y + ry) / (1.5 * ry)))); c.setXYZ(i, s, s, s); } return g; };
  const clump = (R, ry, y) => { if (rough) return ball(R, ry, y); const L = []; for (let i = 0; i < 5; i++) { const a = i * 1.571 + 0.4, o = i === 4; L.push(((g) => { const p = g.attributes.position, n = g.attributes.normal; for (let j = 0; j < p.count; j++) { const x = p.getX(j), yy = p.getY(j), z = p.getZ(j), r = o ? 0.66 : 0.56, X = x * r * R + (o ? 0 : Math.cos(a) * 0.44 * R), Y = y + yy * ry * (o ? 0.8 : 0.72) + (o ? ry * 0.2 : ry * (i % 2 ? -0.2 : 0)), Z = z * r * R + (o ? 0 : Math.sin(a) * 0.44 * R); p.setXYZ(j, X, Y, Z); n.setXYZ(j, x * 0.6 + X / R * 0.4, yy * 0.6 + (Y - y) / ry * 0.4, z * 0.6 + Z / R * 0.4); }
    paintAll(g, 1, 1, 1); const c = g.attributes.color; for (let j = 0; j < p.count; j++) { const s = 0.55 + 0.45 * Math.min(1, Math.max(0, (p.getY(j) - y + ry) / (1.6 * ry))); c.setXYZ(j, s, s, s); } return g; })(new THREE.IcosahedronGeometry(1, 0))); } return mergeG(L.map((g) => { g.deleteAttribute('uv'); return g; })); }; // five overlapping masses: a broken outline for the price of one ball
  const fronds = (n, y, len, rise, droop, wd) => { const pos = [], col = []; for (let k = 0; k < n; k++) { const a = k / n * 6.2832 + (k % 2) * 0.3, c = Math.cos(a), s = Math.sin(a), up = rise * (k % 3 - 0.6), mx = len * 0.55, my = y + up + rise * 0.6, ex = len, ey = y + up - droop, px = -s * wd, pz = c * wd;
    for (const v of [[0, y, 0], [c * mx + px, my, s * mx + pz], [c * mx - px, my, s * mx - pz], [c * mx + px, my, s * mx + pz], [c * ex, ey, s * ex], [c * mx - px, my, s * mx - pz]]) { pos.push(...v); const t = k % 3 ? 1 : 0.75; col.push(t, t, t); } const q = pos.length - 18, w = pos.slice(q); for (const t of [0, 2, 1, 3, 5, 4]) { pos.push(w[t * 3], w[t * 3 + 1], w[t * 3 + 2]); col.push(0.7, 0.7, 0.7); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 0.9 : pos[i] * 0.4)), 3)); return g; };
  const cone = () => { const g = new THREE.ConeGeometry(1, 0.94, rough ? 4 : 7, 1, true); g.translate(0, 0.53, 0); return paintAll(g, 0.9, 0.9, 0.9); };
  return {
    round: parts([stem(0.45, 0.07), clump(0.98, 0.34, 0.66)]),
    umbrella: parts([stem(0.66, 0.06), clump(1, 0.21, 0.79)]),
    tall: parts([stem(0.7, 0.07), clump(0.98, 0.2, 0.8), ball(0.72, 0.18, 0.55, 5, 0.85)]),
    bush: parts([clump(1, 0.5, 0.46)]),
    cone: parts([stem(0.1, 0.12), cone()]),
    fan: parts([stem(0.93, 0.13), ball(0.42, 0.045, 0.875, 3, 0.62), fronds(rough ? 7 : 13, 0.93, 1, 0.045, 0.03, 0.36)]),
    date: parts([stem(0.8, 0.075), fronds(rough ? 8 : 16, 0.8, 1, 0.12, 0.16, 0.17)]),
  };
}

// ------------------------------------------------------------------ the leaf sheet, 4 by 2: broad, small, palm leaflets, needles / fan leaf, bare twigs, feathery, big round leaves
export function leafSheet() {
  const S = 512, cv = document.createElement('canvas'); cv.width = S * 4; cv.height = S * 2; const x = cv.getContext('2d'), R = (i, k) => h3(i, k, 5.5);
  const tone = (t, L, W) => { const g = x.createLinearGradient(0, -W, 0, W), v = 150 + 90 * t; const c = (k, b) => `rgb(${v * k | 0},${v * k | 0},${v * b | 0})`; g.addColorStop(0, c(1, 0.86)); g.addColorStop(0.5, c(0.82, 0.66)); g.addColorStop(1, c(0.93, 0.76)); return g; };
  const leaf = (cx, cy, a, L, W, t, round = 0) => { x.save(); x.translate(cx, cy); x.rotate(a); x.fillStyle = tone(t, L, W); x.beginPath(); x.moveTo(0, 0);
    if (round) { x.bezierCurveTo(-L * 0.12, -W * 1.2, L * 0.62, -W * 1.25, L, 0); x.bezierCurveTo(L * 0.62, W * 1.25, -L * 0.12, W * 1.2, 0, 0); } else { x.bezierCurveTo(L * 0.25, -W, L * 0.7, -W * 0.9, L, 0); x.bezierCurveTo(L * 0.7, W * 0.9, L * 0.25, W, 0, 0); }
    x.fill(); x.strokeStyle = 'rgba(235,235,200,.35)'; x.lineWidth = Math.max(1, W * 0.09); x.beginPath(); x.moveTo(0, 0); x.lineTo(L * 0.95, 0); x.stroke(); x.restore(); };
  const cell = (c, fn) => { x.save(); x.beginPath(); x.rect((c % 4) * S + 3, (c >> 2) * S + 3, S - 6, S - 6); x.clip(); x.translate((c % 4) * S, (c >> 2) * S); fn(); x.restore(); };
  const twigs = (seed, n, w, dark) => { x.strokeStyle = dark || 'rgb(96,84,66)'; for (let i = 0; i < n; i++) { const a = i * 0.7 + R(i, seed), r = S * 0.42; x.lineWidth = w; x.beginPath(); x.moveTo(S / 2, S / 2); x.quadraticCurveTo(S / 2 + Math.cos(a) * r * 0.5, S / 2 + Math.sin(a) * r * 0.4, S / 2 + Math.cos(a + 0.2) * r, S / 2 + Math.sin(a + 0.2) * r); x.stroke(); } };
  const spray = (c, n, L, W, round = 0) => cell(c, () => { twigs(c, 9, 4); for (let i = 0; i < n; i++) { const a = R(i, 1 + c) * 6.283, d = Math.sqrt(R(i, 2 + c)) * S * 0.4, l = L * (0.7 + 0.6 * R(i, 3)); leaf(S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d, a + (R(i, 4) - 0.5) * 2.2, l, W * (0.7 + 0.6 * R(i, 6)), i / n * 0.7 + 0.3 * R(i, 7), round); } });
  spray(0, 430, 40, 14); spray(1, 620, 27, 7); spray(3, 620, 62, 3.4); spray(7, 210, 48, 22, 1);
  cell(2, () => { for (let i = 0; i < 74; i++) for (const s of [-1, 1]) leaf(8 + i * (S - 16) / 74, S / 2, s * (1.05 - 0.35 * i / 74), S * 0.5, 3.5, 0.25 + 0.6 * R(i, s + 3)); x.fillStyle = 'rgb(180,170,110)'; x.fillRect(4, S / 2 - 4, S - 8, 8); });
  cell(4, () => { // a fan leaf seen flat: the stalk comes in at the middle of the left edge, the segments spread from a hub
    x.fillStyle = 'rgb(190,180,120)'; x.fillRect(0, S / 2 - 6, S * 0.3, 12); const hx = S * 0.28, n = 46; for (let i = 0; i < n; i++) { const a = (i / (n - 1) - 0.5) * 4.5, L = S * (0.69 - 0.24 * Math.abs(a) / 2.25) * (0.94 + 0.1 * R(i, 2)); leaf(hx, S / 2, a, L, 13, 0.25 + 0.6 * R(i, 9)); } });
  cell(5, () => { // bare twigs, forking three times, with a few leaves left
    const go = (px, py, a, L, w, d, id) => { const ex = px + Math.cos(a) * L, ey = py + Math.sin(a) * L; x.strokeStyle = `rgb(${200 - d * 12},${188 - d * 12},${165 - d * 10})`; x.lineWidth = w; x.beginPath(); x.moveTo(px, py); x.lineTo(ex, ey); x.stroke(); if (d < 4) for (let k = 0; k < (d < 2 ? 3 : 2); k++) go(ex, ey, a + (k - (d < 2 ? 1 : 0.5)) * 0.62 + (R(id, k) - 0.5) * 0.4, L * (0.6 + 0.2 * R(id, k + 5)), w * 0.62, d + 1, id * 3 + k + 1); };
    for (let k = 0; k < 6; k++) go(S / 2, S / 2, k * 1.047 + R(k, 1) * 0.5, S * 0.13, 9, 0, k + 1); for (let i = 0; i < 26; i++) { const a = R(i, 21) * 6.28, d = S * (0.2 + 0.2 * R(i, 22)); leaf(S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d, R(i, 23) * 6.28, 30, 9, 0.6); } });
  cell(6, () => { for (let k = 0; k < 80; k++) { const a = k * 2.4 + R(k, 31), d = Math.sqrt(k / 80) * S * 0.33, cx = S / 2 + Math.cos(a) * d, cy = S / 2 + Math.sin(a) * d, L = S * (0.12 + 0.04 * R(k, 32)), t = 0.3 + 0.6 * R(k, 33), co = Math.cos(a), si = Math.sin(a); x.strokeStyle = 'rgb(150,140,90)'; x.lineWidth = 3; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + co * L, cy + si * L); x.stroke();
    for (let i = 1; i < 12; i++) for (const s of [-1, 1]) { const q = i / 12; leaf(cx + co * L * q, cy + si * L * q, a + s * 1.15, L * 0.27 * Math.sin((0.15 + 0.8 * q) * Math.PI), 3.2, t + 0.1 * s); } } });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; return t;
}

// ------------------------------------------------------------------ near models
// a builder collects wood (uv -1) and leaf cards (uv into the sheet) into one geometry
function builder(density) {
  const P = [], N = [], C = [], T = []; const col = new THREE.Color(), hsl = {}, v = new THREE.Vector3(), e = new THREE.Euler(), q = new THREE.Quaternion();
  const push = (p, n, c, u, w) => { P.push(p[0], p[1], p[2]); N.push(n[0], n[1], n[2]); C.push(c[0], c[1], c[2]); T.push(u, w); };
  const push2 = (p, n, c, u, w) => push(p, n, c, u, w);
  const B = {
    raw: push2,
    // a tapering tube through points; bark tone varies along it
    tube(pts, radii, hex, n = 6, flute = 0) { col.set(hex); const rings = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), s = new THREE.Vector3(1, 0, 0.13).cross(d).normalize(), t = d.clone().cross(s); if (s.lengthSq() < 0.1) s.set(0, 0, 1);
      return Array.from({ length: n + 1 }, (_, k) => { const an = k / n * 6.2832, c = Math.cos(an), si = Math.sin(an), r = radii[i] * (1 + flute * Math.cos(an * 4 + 1)), nx = s.x * c + t.x * si, ny = s.y * c + t.y * si, nz = s.z * c + t.z * si, m = 0.8 + 0.28 * n3(p[0] * 7 + c * 2, p[1] * 1.7, p[2] * 7 + si * 2); return [[p[0] + nx * r, p[1] + ny * r, p[2] + nz * r], [nx, ny, nz], [col.r * m, col.g * m, col.b * m]]; }); });
      for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < n; k++) { const a = rings[i][k], b = rings[i][k + 1], c = rings[i + 1][k], d = rings[i + 1][k + 1]; for (const w of [a, b, c, b, d, c]) push(...w, -1, -1); } return B; },
    limb(a, b, r0, r1, hex, n = 5, sag = 0.18) { const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), m = (t, k) => [a[0] + (b[0] - a[0]) * t + (h3(b[0], k, 1) - 0.5) * L * 0.1, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * L * sag, a[2] + (b[2] - a[2]) * t + (h3(b[2], k, 2) - 0.5) * L * 0.1]; return B.tube([a, m(0.36, 1), m(0.7, 2), b], [r0, r0 * 0.72, (r0 * 0.4 + r1 * 0.6), r1], hex, n); },
    mesh(g, fn) { const p = g.attributes.position, n = g.attributes.normal, ix = g.index; const M = ix ? ix.count : p.count; for (let k = 0; k < M; k++) { const i = ix ? ix.getX(k) : k; const a = [p.getX(i), p.getY(i), p.getZ(i)]; push(a, [n.getX(i), n.getY(i), n.getZ(i)], fn(a[0], a[1], a[2]), -1, -1); } return B; },
    // the dark inside of a leafy mass
    core(x, y, z, r, sy, hex, k = 0.34) { col.set(hex).getHSL(hsl); const g0 = new THREE.IcosahedronGeometry(1, density > 0.6 ? 1 : 0); g0.deleteAttribute('uv'); g0.deleteAttribute('normal'); const g = mergeVertices(g0, 1e-3), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getY(i), c = p.getZ(i), m = 0.8 + 0.4 * n3(a * 1.9 + x, b * 1.9 + z, c * 1.9); p.setXYZ(i, x + a * r * m, y + b * r * sy * m, z + c * r * m); } g.computeVertexNormals();
      return B.mesh(g, (px, py) => { col.setHSL(hsl.h, hsl.s * 0.8, hsl.l * k * (0.75 + 0.5 * (py - y + r) / (2 * r))); return [Math.min(col.r, col.g), col.g, col.b]; }); },
    card(p, eu, w, h, cell, c, on, pivot = 0) { q.setFromEuler(eu); const u0 = (cell % 4 + 0.008) / 4, v0 = 1 - ((cell >> 2) + 0.992) / 2; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { v.set((a + pivot) * w, b * h, 0).applyQuaternion(q); push([p[0] + v.x, p[1] + v.y, p[2] + v.z], on, c, u0 + (a * 0.5 + 0.5) * 0.246, v0 + (b * 0.5 + 0.5) * 0.492); } },
    // leaves over a mass: cards a little inside and outside of its surface, lit as part of the whole crown (centre cy, radius R)
    leaves(x, y, z, r, sy, o) { col.set(o.leaf).getHSL(hsl); const H = { ...hsl }, m = Math.max(3, Math.round((o.n || 34) * 1.12 * density * (r / 1.2 + 0.35))), k = Math.sqrt(density), sz0 = (o.size || 1) * Math.min(1.3, 0.55 + r * 0.24) / k;
      for (let i = 0; i < m; i++) { const id = i + x * 13.7 + z * 7.1 + y * 3.3, u = h3(id, 11, 1) * 2 - 1, a = h3(id, 12, 1) * 6.2832, s = Math.sqrt(1 - u * u), rr = r * (0.6 + 0.42 * h3(id, 13, 1)), n = [s * Math.cos(a), u, s * Math.sin(a)], p = [x + n[0] * rr, y + n[1] * rr * sy, z + n[2] * rr], sz = sz0 * (0.52 + 0.33 * h3(id, 14, 1));
        const inner = Math.min(1, Math.hypot(p[0], (p[1] - o.cy) / o.sy, p[2]) / o.R), top = Math.max(-1, Math.min(1, (p[1] - o.cy) / (o.R * o.sy))), sh = (0.42 + 0.62 * inner * inner) * (0.72 + 0.34 * (top * 0.5 + 0.5)); let h = H.h + (h3(id, 18, 1) - 0.5) * (o.hv || 0.045), S = H.s * (0.68 + 0.26 * h3(id, 19, 1)), l = H.l * sh * 1.7;
        if (o.mix && h3(id, 20, 1) < o.mix[1]) { col.set(o.mix[0]).getHSL(hsl); h = hsl.h; S = hsl.s; l = hsl.l * sh * 1.5; } col.setHSL(h, Math.min(1, S), Math.min(0.9, l));
        v.set(p[0], (p[1] - o.cy) / o.sy + o.R * 0.25, p[2]).normalize(); const on = [v.x * 0.55 + n[0] * 0.45, v.y * 0.55 + n[1] * 0.45, v.z * 0.55 + n[2] * 0.45]; e.set(h3(id, 15, 1) * 6.28, h3(id, 16, 1) * 6.28, h3(id, 17, 1) * 6.28); if (o.flat) e.set(-1.57 + (h3(id, 15, 1) - 0.5) * 1.3, (h3(id, 16, 1) - 0.5) * 1.0, h3(id, 17, 1) * 6.28);
        B.card(p, e, sz, sz * (o.asp || 1), o.cell || 0, [col.r, col.g, col.b], on); } return B; },
    done(R, H) { const g = new THREE.BufferGeometry(); if (R) { let mx = 0, top = 0; const d = []; for (let i = 0; i < P.length; i += 3) { d.push(Math.hypot(P[i], P[i + 2])); top = Math.max(top, P[i + 1]); } d.sort((a, b) => a - b); mx = d[Math.floor(d.length * 0.985)]; const kx = R / mx, ky = H / top; for (let i = 0; i < P.length; i += 3) { P[i] *= kx; P[i + 1] *= ky; P[i + 2] *= kx; } }
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); return g; },
  };
  return B;
}
// masses of leaf arranged as a ball, a dome (flat below) or a flat umbrella, each on its own limb from the fork
function shade(B, k, o) {
  const { R, H, U } = { ...k, U: o.U ?? k.U }, sy = o.sy ?? Math.min(1, (H - U) / (2 * R)), n = o.lobes || 8, lr = R * (o.lr || 0.42), ls = o.ls ?? 0.8, fork = o.fork ?? U * 0.8, cy = (U + H) / 2, L = [];
  const bark = o.bark || 0x786655, tr = o.tr || 0.2, lean = o.lean ?? 0.12, fx = lean * Math.sin(o.seed), fz = lean * Math.cos(o.seed * 1.7);
  if (o.stem !== false) B.tube([[0, -0.05, 0], [fx * 0.2, fork * 0.12, 0], [fx * 0.6, fork * 0.5, fz * 0.5], [fx, fork, fz]], [tr * 1.3, tr * 1.02, tr * 0.9, tr * 0.84], bark, o.round || 8, o.flute || 0);
  for (let i = 0; i < n; i++) { const j = (a) => h3(o.seed, i, a); let x, y, z;
    if (o.form === 'ball') { const u = 1 - 2 * (i + 0.5) / n, a = i * 2.39996 + j(1) * 0.5, s = Math.sqrt(1 - u * u), d = (R - lr) * (0.92 + 0.1 * j(2)); x = Math.cos(a) * s * d; z = Math.sin(a) * s * d; y = cy + u * ((H - U) / 2 - lr * ls); }
    else { const t = Math.sqrt((i + 0.5) / n), a = i * 2.39996 + j(1) * 0.6, d = (R - lr) * t * (0.94 + 0.12 * j(2)); x = Math.cos(a) * d; z = Math.sin(a) * d; y = U + lr * ls + (H - U - 2 * lr * ls) * (1 - Math.pow(t, 2.2)) + (j(3) - 0.5) * 0.25; }
    L.push([x, y, z, lr * (0.88 + 0.26 * j(4))]); }
  for (const [x, y, z, r] of L) { B.limb([fx * 0.9, fork * (0.86 + 0.14 * h3(x, 1, 1)), fz * 0.9], [x * 0.92, y - r * ls * 0.25, z * 0.92], tr * (o.lim || 0.5), tr * 0.13, bark, 5, o.sag ?? 0.14);
    if (o.bare) for (let q = 0; q < 4; q++) { const a = q * 1.7 + x, d = r * 0.95; B.limb([x * 0.92, y - r * ls * 0.25, z * 0.92], [x + Math.cos(a) * d * 0.8, y + r * ls * (0.2 + 0.7 * h3(q, x, 3)), z + Math.sin(a) * d * 0.8], tr * 0.13, tr * 0.04, bark, 3, 0.05); }
    if (!o.bare && !o.thin) B.core(x, y, z, r * 0.52, ls, o.leaf, (o.dark || 0.27) * 1.25);
    B.leaves(x, y, z, r, ls, { ...o, cy: cy - (o.form === 'ball' ? 0 : (H - U) * 0.2), sy: Math.max(0.35, sy), R }); }
  return L;
}
const fruit = (B, L, n, hex, r, drop = 0) => { const c = new THREE.Color(hex); let id = 0; for (const [x, y, z, lr] of L) for (let i = 0; i < n; i++, id++) { const a = h3(id, 3, 7) * 6.28, u = h3(id, 4, 7) * 1.4 - 0.9, s = Math.sqrt(1 - Math.min(1, u * u)), g = new THREE.OctahedronGeometry(r, 0); g.translate(x + Math.cos(a) * s * lr, y + u * lr * 0.8 - drop, z + Math.sin(a) * s * lr); B.mesh(g, () => [c.r, c.g, c.b]); } };
function pinnate(B, x0, h, n, len, hex, o = {}) { // arched feather fronds, each a shallow V, with a rib
  const col = new THREE.Color(), base = new THREE.Color(hex), S = o.seg || 6; for (let k = 0; k < n; k++) { const f = k / n, a = k * 2.39996, lift = 1.25 - 1.75 * f, L = len * (0.86 + 0.2 * h3(k, 1, 2)), tone = 1.05 - 0.35 * f, ca = Math.cos(a), sa = Math.sin(a), ring = []; let px = 0, py = h, ang = lift;
    for (let i = 0; i <= S; i++) { const t = i / S, w = (Math.pow(Math.sin(Math.min(1, t * 1.04 + 0.06) * Math.PI), 0.6) * 0.115 + 0.015) * L * (o.wide || 1); ring.push([px, py, w, t]); ang -= (o.curl || 0.34) * (6 / S) * (0.5 + t); px += Math.cos(ang) * L / S; py += Math.sin(ang) * L / S; }
    const at = (i, s) => { const [r, y, w] = ring[i], sx = -sa * w * s, sz = ca * w * s; return [x0 + ca * r + sx, y + (s ? w * 0.42 : 0), sa * r + sz]; }, uv = (i, s) => [(2 + 0.01 + ring[i][3] * 0.98) / 4, 0.5 + (s * 0.49 + 0.5) * 0.5];
    for (let i = 0; i < S; i++) for (const s of [-1, 1]) { const q = [[i, 0], [i + 1, 0], [i, s], [i, s], [i + 1, 0], [i + 1, s]]; const nrm = [ca * 0.3 - sa * s * -0.4, 0.85, sa * 0.3 + ca * s * -0.4]; for (const [j, w] of q) { const m = tone * (0.62 + 0.45 * ring[j][3]) * (w ? 1 : 0.85); col.copy(base).multiplyScalar(m); if (o.dead && f > o.dead) col.setRGB(0.42 * m, 0.33 * m, 0.2 * m); B.raw(at(j, w), nrm, [col.r, col.g, col.b], ...uv(j, w)); } } }
}
function fans(B, x0, h, n, len, hex, dead) { // fan leaves on stalks, live ones in a ball, dead ones hanging against the trunk
  const live = new THREE.Color(hex), brown = new THREE.Color(0x9c8258); for (let k = 0; k < n + dead; k++) { const d = k >= n, f = d ? (k - n) / dead : k / n, a = k * 2.39996, el = d ? -1.25 - 0.15 * h3(k, 1, 1) : 1.25 - 1.95 * f, ca = Math.cos(a), sa = Math.sin(a), y0 = d ? h - 0.25 - f * 0.9 : h, L = len * (d ? 0.8 : 0.9 + 0.2 * h3(k, 2, 2)), c = d ? brown : live, W = L * 0.42, ring = [];
    let ang = el, px = 0, py = y0; const S = 3; for (let i = 0; i <= S; i++) { ring.push([px, py]); ang -= d ? 0.05 : 0.22; px += Math.cos(ang) * L / S; py += Math.sin(ang) * L / S; }
    for (let i = 0; i < S; i++) for (const s of [-1, 1]) for (const [j, w] of [[i, 0], [i + 1, 0], [i, s], [i, s], [i + 1, 0], [i + 1, s]]) { const [r, y] = ring[j], t = j / S, m = (d ? 0.75 : 0.72 + 0.35 * (1 - f)) * (0.75 + 0.3 * t); B.raw([x0 + ca * r - sa * W * w, y - Math.abs(w) * W * (d ? 0 : 0.3) * t, sa * r + ca * W * w], [ca * 0.55, 0.75 - f * 0.4, sa * 0.55], [c.r * m, c.g * m, c.b * m], (0.012 + t * 0.976) / 4, 0.004 + (w * 0.5 + 0.5) * 0.492); } }
}
function palmTrunk(B, h, r0, r1, hex, bend, ringy, n) { const N = ringy ? 13 : 7, p = [], r = []; for (let i = 0; i <= N; i++) { const t = i / N; p.push([Math.sin(t * 2.0) * bend, h * t, 0]); r.push((r0 + (r1 - r0) * Math.min(1, t * 1.6)) * (1 + 0.4 * Math.pow(1 - t, 12)) * (ringy ? 1 + 0.09 * (i % 2) : 1)); } B.tube(p, r, hex, n); return Math.sin(2.0) * bend; }

function near1(id, density) {
  const k = KIND[id], B = builder(density), hi = density > 0.6;
  switch (id) {
    case 1: { const x = palmTrunk(B, 12.7, 0.2, 0.14, 0x9b8a76, 0.22, false, hi ? 8 : 5); fans(B, x, 12.75, hi ? 30 : 15, 1.75, 0x86a75a, hi ? 14 : 6); return B.done(k.R, k.H); }
    case 2: { const x = palmTrunk(B, 7.9, 0.27, 0.23, 0x84705a, 0.2, hi, hi ? 9 : 6); pinnate(B, x, 7.9, hi ? 40 : 18, 4.3, 0x86a068, { seg: hi ? 7 : 4, dead: 0.93, wide: hi ? 1 : 1.35 }); return B.done(k.R, k.H); }
    case 26: B.tube([[0, 0, 0], [0, 0.7, 0]], [0.24, 0.2], 0x6f5d49, 7); pinnate(B, 0, 0.7, hi ? 26 : 14, 1.6, 0x5f8a45, { seg: 4, curl: 0.3 }); return B.done(k.R, k.H);
    case 4: { const wid = (t) => 0.98 * Math.pow(Math.sin(Math.min(1, 0.2 + t * 0.77) * Math.PI), 0.7) + 0.05, g = new THREE.CylinderGeometry(1, 1, 1, hi ? 9 : 6, 10, true), p = g.attributes.position, c = new THREE.Color(0x4a6b40); // a dark spindle under a skin of sprays that point up
      for (let i = 0; i < p.count; i++) { const t = p.getY(i) + 0.5, r = wid(t) * 0.8 * (0.9 + 0.2 * h3(p.getX(i) * 5, t * 9, p.getZ(i))); p.setXYZ(i, p.getX(i) * r, 0.5 + t * 9.2, p.getZ(i) * r); } B.mesh(g, (x, y) => { const m = 0.22 + 0.2 * n3(x * 3, y * 2, 1); return [c.r * m * 0.95, c.g * m, c.b * m]; });
      const n = Math.round(420 * density), col = new THREE.Color(), e = new THREE.Euler(); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, a = i * 2.39996, r = wid(t) * (0.8 + 0.14 * h3(i, 1, 2)), x = Math.cos(a), z = Math.sin(a), sz = (0.3 + 0.12 * h3(i, 2, 2)) / Math.sqrt(Math.sqrt(density)); e.set((h3(i, 3, 2) - 0.5) * 0.5, Math.PI / 2 - a + (h3(i, 4, 2) - 0.5) * 1.2, (h3(i, 5, 2) - 0.5) * 0.7, 'YXZ'); const m = 0.7 + 0.5 * h3(i, 6, 2); col.set(0x4f7044).multiplyScalar(m); B.card([x * r, 0.55 + t * 9.15, z * r], e, sz * 0.8, sz * 1.6, 3, [col.r, col.g, col.b], [x * 0.9, 0.35, z * 0.9]); }
      B.tube([[0, 0, 0], [0, 0.9, 0]], [0.16, 0.13], 0x6a5848, 6); return B.done(k.R, k.H); }
    case 27: { B.tube([[0, 0, 0], [0, 5, 0], [0, 10, 0], [0, 14.6, 0]], [0.32, 0.22, 0.13, 0.03], 0x6e5c4c, 7); const T = hi ? 17 : 9; for (let t = 0; t < T; t++) { const y = 1.9 + 12.4 * t / (T - 1), L = 2.6 * Math.pow(1 - t / T, 0.75) + 0.15, n = 6; for (let i = 0; i < n; i++) { const a = (i + t * 0.37) / n * 6.2832, ca = Math.cos(a), sa = Math.sin(a); B.tube([[0, y, 0], [ca * L * 0.9, y + L * 0.1, sa * L * 0.9]], [0.05, 0.015], 0x6e5c4c, 3); // flat tiers of branches
        for (const [q, w] of [[0.62, 0.42]]) { const m = 0.55 + 0.3 * t / T; const c = [0.26 * m, 0.42 * m, 0.2 * m], tx = -sa * L * 0.24, tz = ca * L * 0.24, y1 = y + L * 0.02, y2 = y + L * 0.17; const V = [[0.1, 0], [1, 0], [0.1, 1], [0.1, 1], [1, 0], [1, 1]]; for (const [u, s] of V) B.raw([ca * L * u * (q + 0.38) + tx * (s * 2 - 1), u > 0.5 ? y2 : y1, sa * L * u * (q + 0.38) + tz * (s * 2 - 1)], [ca * 0.2, 0.95, sa * 0.2], c, (2.01 + u * 0.98) / 4, 0.505 + s * 0.49); } } } return B.done(k.R, k.H); }
    case 5: { const bark = 0xcdc4b4, o = { bark, tr: 0.36, leaf: 0x93aa80, cell: 1, n: 30, size: 1.05, seed: 3.1, form: 'ball', lobes: 7, lr: 0.42, ls: 0.75, U: 8.6, fork: 7.2, lean: 0.35, lim: 0.5, R: 3.9 }; shade(B, { ...k, R: 4.2 }, o); shade(B, { ...k, R: 3.4, H: 10.4 }, { ...o, U: 5.6, fork: 5.2, seed: 7.3, lobes: 4, stem: false, lr: 0.46 }); return B.done(k.R, k.H); }
    case 6: { const L = shade(B, k, { bark: 0x8d8276, tr: 0.2, flute: 0.13, round: hi ? 12 : 7, leaf: 0x43702f, cell: 0, n: 38, seed: 4.6, lobes: 10, lr: 0.4, ls: 0.86, fork: 1.9, lim: 0.62, dark: 0.22, lean: 0.1 }); // several stems grown together, roots hanging from the limbs
      if (hi) { for (let i = 0; i < 5; i++) { const a = i * 1.26 + 0.4; B.tube([[Math.cos(a) * 0.32, -0.02, Math.sin(a) * 0.32], [Math.cos(a) * 0.2, 0.5, Math.sin(a) * 0.2], [Math.cos(a + 0.5) * 0.19, 2.1, Math.sin(a + 0.5) * 0.19]], [0.08, 0.09, 0.08], 0x867b6f, 5); }
        for (let i = 0; i < 16; i++) { const [x, y, z] = L[i % L.length], t = 0.3 + 0.35 * h3(i, 5, 5), l = 0.5 + 1.1 * h3(i, 6, 6), yy = 1.9 + (y - 1.9) * t - 0.1; B.tube([[x * t, yy, z * t], [x * t + 0.03, yy - l, z * t]], [0.014, 0.006], 0x7f6d59, 3); } } return B.done(k.R, k.H); }
    case 11: shade(B, k, { bark: 0xb59a72, tr: 0.62, round: hi ? 11 : 7, flute: 0.1, leaf: 0x739647, cell: 7, n: 36, seed: 2.2, lobes: 12, lr: 0.36, ls: 0.85, fork: 1.3, lim: 0.58, sag: 0.1, lean: 0.25, dark: 0.26 }); return B.done(k.R, k.H);
    case 22: shade(B, k, { bark: 0x9d9284, tr: 0.34, flute: 0.13, round: hi ? 10 : 7, leaf: 0x789c4a, cell: 7, n: 32, seed: 5.1, form: 'ball', lobes: 11, lr: 0.42, ls: 0.9, fork: 2.6, lim: 0.55, dark: 0.3 }); return B.done(k.R, k.H);
    case 7: shade(B, k, { bark: 0x8c7c68, tr: 0.18, leaf: 0x8aa353, cell: 6, n: 26, size: 1.1, seed: 5.2, lobes: 9, lr: 0.38, ls: 0.68, fork: 2.1, lim: 0.6, thin: 1, sag: 0.05, mix: [0xa9a855, 0.12] }); return B.done(k.R, k.H);
    case 10: { const L = shade(B, k, { bark: 0x9a8b78, tr: 0.3, leaf: 0x7fa247, cell: 6, n: 30, size: 1.15, seed: 8.8, lobes: 11, lr: 0.34, ls: 0.5, fork: 1.9, lim: 0.62, thin: 1, sag: 0.2, flat: 1, mix: [0x9b9a50, 0.08] }); if (hi) { const c = 0x4a3524; for (const [x, y, z, r] of L) for (let i = 0; i < 2; i++) { const a = x + i * 2; B.tube([[x + Math.cos(a) * r * 0.5, y - r * 0.35, z + Math.sin(a) * r * 0.5], [x + Math.cos(a) * r * 0.55, y - r * 0.35 - 0.45, z + Math.sin(a) * r * 0.55]], [0.03, 0.02], c, 3); } } return B.done(k.R, k.H); } // long brown pods
    case 13: shade(B, k, { bark: 0x6d5b4b, tr: 0.28, leaf: 0x7fa043, cell: 6, n: 34, seed: 7.7, lobes: 12, lr: 0.34, ls: 0.62, fork: 2.6, lim: 0.6, sag: 0.1, dark: 0.3, flat: 1 }); return B.done(k.R, k.H);
    case 14: shade(B, k, { bark: 0x7d6e60, tr: 0.13, leaf: 0x88a263, cell: 7, n: 30, size: 0.9, seed: 6.4, form: 'ball', lobes: 7, lr: 0.46, ls: 0.85, fork: 1.7, thin: 1, mix: [0xd9a3c4, 0.05] }); return B.done(k.R, k.H);
    case 15: { const L = shade(B, k, { bark: 0x75624f, tr: 0.2, leaf: 0x8d7f69, cell: 5, n: 15, size: 1.35, seed: 9.3, lobes: 9, lr: 0.4, ls: 0.8, fork: 2.3, bare: 1, lim: 0.55, mix: [0xc4a24a, 0.18] }); fruit(B, L, hi ? 14 : 4, 0xd2b45c, hi ? 0.06 : 0.11); return B.done(k.R, k.H); } // bare, hung with yellow berries
    case 21: shade(B, k, { bark: 0x8f8578, tr: 0.17, leaf: 0x857a69, cell: 5, n: 17, size: 1.35, seed: 1.9, form: 'ball', lobes: 10, lr: 0.42, ls: 0.85, fork: 2.3, bare: 1, lim: 0.55, mix: [0xa8984e, 0.2] }); return B.done(k.R, k.H);
    case 16: { // a green-grey bottle set with thorns, thin crown
      const prof = [[0, 0.52], [0.5, 0.5], [1.3, 0.62], [2.2, 0.6], [3.2, 0.42], [4.4, 0.3]]; B.tube(prof.map(([y]) => [0, y, 0]), prof.map((p) => p[1]), 0x8f8a70, hi ? 12 : 8);
      if (hi) for (let i = 0; i < 90; i++) { const y = 0.3 + 3.7 * h3(i, 1, 9), a = h3(i, 2, 9) * 6.28; let r = 0.5; for (let j = 0; j + 1 < prof.length; j++) if (y >= prof[j][0]) r = prof[j][1] + (prof[j + 1][1] - prof[j][1]) * (y - prof[j][0]) / (prof[j + 1][0] - prof[j][0]); B.tube([[Math.cos(a) * r * 0.96, y, Math.sin(a) * r * 0.96], [Math.cos(a) * (r + 0.09), y + 0.02, Math.sin(a) * (r + 0.09)]], [0.04, 0.003], 0x6d6250, 3); }
      const L = shade(B, k, { stem: false, bark: 0x8a8068, tr: 0.32, leaf: 0x8ea257, cell: 6, n: 20, size: 1.1, seed: 2.9, form: 'ball', lobes: 9, lr: 0.4, ls: 0.8, fork: 4.4, lim: 0.6, thin: 1, mix: [0xb0a558, 0.14], lean: 0 }); fruit(B, L, 1, 0xefe9dc, 0.13, 0.2); return B.done(k.R, k.H); } // white floss from open pods
    case 17: { const go = (p, a, el, L, r, d) => { const q = [p[0] + Math.cos(a) * Math.cos(el) * L, p[1] + Math.sin(el) * L, p[2] + Math.sin(a) * Math.cos(el) * L]; B.tube([p, q], [r, r * 0.85], 0x9d9486, 5); if (d < 3) for (let i = 0; i < 3; i++) go(q, a + i * 2.1 + 0.5, 0.75 - d * 0.05, L * 0.72, r * 0.78, d + 1); else if (h3(q[0], q[2], 1) < 0.75) B.leaves(...q, 0.24, 0.8, { leaf: 0x6f9447, cell: 0, n: 6 / Math.max(0.5, density), size: 0.62, cy: 2.2, sy: 0.7, R: 1.6 }); }; go([0, 0, 0], 0.3, 1.5, 0.9, 0.13, 0); return B.done(k.R, k.H); }
    case 3: shade(B, k, { bark: 0x7f7262, tr: 0.21, flute: 0.22, round: 8, leaf: 0x93a285, cell: 1, n: 34, seed: 2.7, form: 'ball', lobes: 8, lr: 0.44, ls: 0.82, fork: 1.0, lim: 0.5, lean: 0.3, dark: 0.34 }); return B.done(k.R, k.H);
    case 23: { const L = shade(B, k, { bark: 0x75644f, tr: 0.1, leaf: 0x45782c, cell: 0, n: 40, size: 0.72, seed: 3.4, form: 'ball', lobes: 7, lr: 0.52, ls: 0.9, fork: 0.8, dark: 0.24 }); fruit(B, L, hi ? 7 : 3, 0xe08a2c, hi ? 0.038 : 0.06); return B.done(k.R, k.H); }
    case 18: shade(B, k, { bark: 0x6f5e4e, tr: 0.19, leaf: 0x4d7638, cell: 0, n: 38, size: 0.9, seed: 1.2, form: 'ball', lobes: 9, lr: 0.46, ls: 0.86, fork: 1.3, dark: 0.22 }); return B.done(k.R, k.H);
    case 19: shade(B, k, { bark: 0x7c7461, tr: 0.2, leaf: 0x6a9440, cell: 0, n: 32, size: 0.85, seed: 4.1, form: 'ball', lobes: 10, lr: 0.52, ls: 1.1, fork: 2.4, lim: 0.4, dark: 0.27, hv: 0.06 }); return B.done(k.R, k.H);
    case 20: shade(B, k, { bark: 0x7a6853, tr: 0.17, leaf: 0x84a04f, cell: 1, n: 28, size: 1.05, seed: 6.6, form: 'ball', lobes: 9, lr: 0.42, ls: 0.95, fork: 2.5, lim: 0.6, thin: 1, mix: [0xa9a550, 0.05] }); return B.done(k.R, k.H);
    case 12: shade(B, k, { bark: 0x86705c, tr: 0.26, leaf: 0x65874a, cell: 3, n: 32, size: 1.05, seed: 7.2, form: 'ball', lobes: 11, lr: 0.36, ls: 0.6, fork: 4.2, lim: 0.42, lean: 0.5, dark: 0.34 }); return B.done(k.R, k.H);
    case 9: shade(B, k, { bark: 0x8a6a52, tr: 0.3, leaf: 0x567a40, cell: 3, n: 40, seed: 7.7, lobes: 11, lr: 0.34, ls: 0.62, U: 6.6, fork: 5.4, lim: 0.5, sag: 0.02, dark: 0.3 }); return B.done(k.R, k.H);
    case 8: shade(B, k, { bark: 0x74675a, tr: 0.2, leaf: 0x8b9a72, cell: 3, n: 46, size: 0.8, seed: 6.1, form: 'ball', lobes: 8, lr: 0.46, ls: 0.8, fork: 0.5, lim: 0.6, lean: 0.4, dark: 0.32 }); return B.done(k.R, k.H);
    case 24: shade(B, k, { bark: 0x6f5f4e, tr: 0.06, leaf: 0x6d9148, cell: 0, n: 34, size: 0.62, seed: 1.8, form: 'ball', lobes: 6, lr: 0.52, ls: 0.8, fork: 0.25, dark: 0.26, mix: [0xd8a0ae, 0.03] }); return B.done(k.R, k.H);
    case 25: shade(B, k, { bark: 0x6b5a48, tr: 0.07, leaf: 0xc24a8c, cell: 0, n: 40, size: 0.6, seed: 2.5, form: 'ball', lobes: 7, lr: 0.5, ls: 0.85, fork: 0.3, dark: 0.2, mix: [0x5f8a45, 0.34] }); return B.done(k.R, k.H);
    default: shade(B, k, { bark: 0x786655, tr: 0.17, leaf: 0x67904a, cell: 0, n: 34, size: 0.95, seed: 1.3, form: 'ball', lobes: 9, lr: 0.44, ls: 0.84, fork: 1.9, dark: 0.26 }); return B.done(k.R, k.H);
  }
}
export async function nearModels(density, yieldBatch) {
  const models = [];
  for (let i = 0; i < KIND.length; ++i) {
    if (i % 4 === 0) await yieldBatch();
    models.push(near1(i, density));
  }
  return models;
}

// ------------------------------------------------------------------ hedges, small shrubs, flower beds and grass around the viewer
// D: { hedges: [x, y, angle, length, height], beds: [x, y, r, tone] } in metres. Grass grows inside mapped green areas, off the paths
const GREEN = new Set(['park', 'garden', 'garden_tlv', 'grass', 'village_green', 'recreation_ground', 'grassland', 'cemetery']), BARE = new Set(['plaza', 'parking', 'playground', 'pitch', 'water', 'construction', 'sand', 'dog_park', 'beach', 'swimming_pool', 'track', 'brownfield']);
function lawnTest(areas, paths) { // built on first use: area outlines and footpaths in 32 m cells
  const C = 32, ga = new Map(), gp = new Map(), add = (g, k, v) => { const a = g.get(k); if (a) a.push(v); else g.set(k, [v]); };
  for (const a of areas) { const on = GREEN.has(a.k); if (!on && !BARE.has(a.k)) continue; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; const r = a.r[0]; for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); y0 = Math.min(y0, r[i + 1]); y1 = Math.max(y1, r[i + 1]); } const P = { on, r: a.r }; for (let i = Math.floor(x0 / C); i <= Math.floor(x1 / C); i++) for (let j = Math.floor(y0 / C); j <= Math.floor(y1 / C); j++) add(ga, i * 100003 + j, P); }
  for (const p of paths) { const h = p.w / 2 + 0.55; for (let i = 0; i + 1 < p.pts.length; i++) { const [ax, ay] = p.pts[i], [bx, by] = p.pts[i + 1], s = [ax, ay, bx - ax, by - ay, h]; for (let u = Math.floor((Math.min(ax, bx) - h) / C); u <= Math.floor((Math.max(ax, bx) + h) / C); u++) for (let v = Math.floor((Math.min(ay, by) - h) / C); v <= Math.floor((Math.max(ay, by) + h) / C); v++) add(gp, u * 100003 + v, s); } }
  const inR = (r, x, y) => { let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > y) !== (r[j + 1] > y) && x < (r[j] - r[i]) * (y - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) c = !c; return c; };
  return (x, y) => { const k = Math.floor(x / C) * 100003 + Math.floor(y / C); let on = false;
    for (const P of ga.get(k) || []) { if (P.on && on) continue; if (!inR(P.r[0], x, y)) continue; let hole = false; for (let i = 1; i < P.r.length; i++) if (inR(P.r[i], x, y)) hole = true; if (hole) continue; if (!P.on) return false; on = true; } if (!on) return false;
    for (const [ax, ay, dx, dy, h] of gp.get(k) || []) { const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1e-6))); if (Math.hypot(x - ax - dx * t, y - ay - dy * t) < h) return false; } return true; };
}
export function createPlanting({ world, leafMat, lowq, D, free, areas, paths, grassy = () => true }) {
  let lawn = null;
  const RS = lowq ? 60 : 190, RG = lowq ? 0 : 34, CELL = 32, dm = new THREE.Object3D(), tint = new THREE.Color();
  const grid = (list) => { const g = new Map(); for (const e of list) { const k = Math.floor(e[0] / CELL) * 100003 + Math.floor(e[1] / CELL); (g.get(k) || g.set(k, []).get(k)).push(e); } return g; };
  const around = function* (g, x, y, r) { for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((y - r) / CELL); j <= Math.floor((y + r) / CELL); j++) for (const e of g.get(i * 100003 + j) || []) if (Math.hypot(e[0] - x, e[1] - y) < r) yield e; };
  const d = lowq ? 0.3 : 0.7;
  const hedge = () => { const B = builder(d); for (let i = 0; i < 2; i++) { B.core(-0.27 + i * 0.54, 0.5, 0, 0.36, 1.2, 0x55793c, 0.3); B.leaves(-0.27 + i * 0.54, 0.52, 0, 0.42, 1.1, { leaf: 0x5d8440, n: 46, size: 0.42, cell: 0, cy: 0.4, sy: 1, R: 0.7 }); } return B.done(); };
  const flower = (hex) => { const B = builder(d); for (let i = 0; i < 5; i++) { const a = i * 1.26, q = i ? 0.3 : 0; B.leaves(Math.cos(a) * q, 0.17, Math.sin(a) * q, 0.24, 0.6, { leaf: 0x68924a, n: 14, size: 0.36, cell: 0, cy: 0.05, sy: 0.6, R: 0.5, mix: [hex, 0.4] }); } return B.done(); };
  const grass = () => { const p = [], n = [], c = [], u = []; for (let i = 0; i < 120; i++) { const a = h3(i, 1, 3) * 6.28, x = h3(i, 2, 3) - 0.5, z = h3(i, 3, 3) - 0.5, h = 0.03 + 0.055 * h3(i, 4, 3), w = 0.006, l = 0.045 * h3(i, 5, 3), t = 0.75 + 0.4 * h3(i, 6, 3); for (const [q, y, m] of [[-w, 0, 0.8], [w, 0, 0.8], [0, h, 1.1]]) { p.push(x + Math.cos(a) * q + (y ? l : 0), y, z + Math.sin(a) * q); n.push(0, 1, 0); c.push(0.3 * t * m, 0.4 * t * m, 0.15 * t * m); u.push(-1, -1); } }
    const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', p, 3], ['normal', n, 3], ['color', c, 3], ['uv', u, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); return g; };
  const inst = (g, cap, shadow = true) => { const m = new THREE.InstancedMesh(g, leafMat, cap); m.count = 0; m.frustumCulled = false; m.castShadow = shadow && !lowq; m.receiveShadow = true; m.userData.kind = 'planting'; world.add(m); return m; };
  const HL = (D.hedges || []).slice(), BL = []; // mapped beds and shrubberies are filled a metre apart
  for (const [shrub, tone, r] of D.beds || []) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); y0 = Math.min(y0, r[i + 1]); y1 = Math.max(y1, r[i + 1]); } const st = shrub ? 1.15 : 0.95;
    for (let x = x0 + st / 2; x < x1; x += st) for (let y = y0 + st / 2; y < y1; y += st) { const px = x + (h3(x, y, 1) - 0.5) * 0.4, py = y + (h3(x, y, 2) - 0.5) * 0.4; let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > py) !== (r[j + 1] > py) && px < (r[j] - r[i]) * (py - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) c = !c;
      if (c) shrub ? HL.push([px, py, h3(x, y, 3) * 3.14, 1.25, 0.7 + 0.5 * h3(x, y, 4)]) : BL.push([px, py, 0.95 + 0.3 * h3(x, y, 3), h3(x, y, 4) < 0.75 ? tone : (tone + 1) % 4]); } }
  const HG = grid(HL), BG = grid(BL), mH = inst(hedge(), lowq ? 200 : 900), mB = [0xd9486a, 0xe8c33a, 0x8a5cc0, 0xf2efe6].map((h) => inst(flower(h), lowq ? 60 : 260, false)), mG = RG ? inst(grass(), 2600, false) : null;
  let fx = 1e9, fy = 1e9, was = null, gx = 1e9, gy = 1e9;
  const flush = (m) => { uploadInstances(m); m.visible = m.count > 0; };
  return { counts: () => ({ hedges: mH.count, beds: mB.reduce((a, m) => a + m.count, 0), grass: mG ? mG.count : 0 }),
    tick(x, y, show, close) {
      if (!(show === was && Math.hypot(x - fx, y - fy) < 9)) { fx = x; fy = y; was = show; mH.count = 0; for (const m of mB) m.count = 0;
        if (show) { for (const e of around(HG, x, y, RS)) { if (mH.count >= mH.instanceMatrix.count) break; dm.position.set(e[0], 0, -e[1]); dm.rotation.set(0, e[2], 0); dm.scale.set(e[3], e[4] || 1, 1); dm.updateMatrix(); mH.setMatrixAt(mH.count++, dm.matrix); }
          for (const e of around(BG, x, y, RS * 0.6)) { const m = mB[e[3] % 4]; if (m.count >= m.instanceMatrix.count) continue; dm.position.set(e[0], 0, -e[1]); dm.rotation.set(0, e[0] * 7, 0); dm.scale.setScalar(e[2]); dm.updateMatrix(); m.setMatrixAt(m.count++, dm.matrix); } }
        flush(mH); mB.forEach(flush); }
      if (mG) { const on = show && close; if (!on) { if (mG.count) { mG.count = 0; mG.visible = false; gx = 1e9; } } else if (Math.hypot(x - gx, y - gy) > 4) { gx = x; gy = y; mG.count = 0; lawn = lawn || lawnTest(areas, paths); // one tuft patch per metre of lawn
        for (let i = Math.floor(x - RG); i <= x + RG; i++) for (let j = Math.floor(y - RG); j <= y + RG; j++) { if (mG.count >= 2600) break; const q = Math.hypot(i - x, j - y); if (q > RG) continue; const a = h3(i, j, 1), px = i + a * 0.4, py = j + h3(i, j, 2) * 0.4; if (!lawn(px, py) || !free(px, py) || !grassy(px, py)) continue; dm.position.set(px, 0.02, -py); dm.rotation.set(0, a * 6.28, 0); const s = q > RG * 0.7 ? 1.05 : 1.25; dm.scale.set(s, (0.7 + 0.8 * n3(i * 0.13, j * 0.13, 1)) * Math.min(1, (RG - q) / 6 + 0.15), s); dm.updateMatrix(); mG.setMatrixAt(mG.count++, dm.matrix); }
        flush(mG); if (!mG.count) gx = 1e9; } }
    } };
}
