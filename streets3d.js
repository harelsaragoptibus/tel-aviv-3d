import { uploadInstances } from './dynamic-buffers.mjs?v=1';
import { StreetSolids } from './street-solids.mjs?v=4';
// Solid things that make particular streets themselves: tram stops, station entrances, market stalls, works on Allenby,
// fences round building sites, and (only near the viewer) tree pits, covers in the road and low planting in beds.
import * as THREE from 'three';
import { createParks } from './streets_parks.js?v=3';
import { createMarkets } from './streets_market.js?v=2';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const h = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7 + 7.3) * 43758.5453; return s - Math.floor(s); };

export async function createStreets3d(ctx) { // { world, Lit, lowq, data, R, rcls, gap, inside, railGap, trees(x, y, r), cls(x, y), line }
  const D = ctx.data, log = {}, groups = []; const C = (c) => new THREE.Color(c);
  // a bucket of boxes, slopes and panels with their own colours, drawn as one mesh
  const faces = new Map();
  class Bin extends StreetSolids {
    constructor(reach = 900) { super(); this.g = []; this.reach = reach; }
    lump(x, z, y, r, col) { const P = [[x + r, z, -y], [x, z, -(y + r)], [x - r, z, -y], [x, z, -(y - r)]], T = [x, z + r * 0.95, -y]; for (let i = 0; i < 4; i++) this.tri(P[i], P[(i + 1) % 4], T, col); }
    glass(x, y, z0, z1, len, a) { const ca = Math.cos(a) * len / 2, sa = Math.sin(a) * len / 2; this.g.push([x - ca, y - sa, x + ca, y + sa, z0, z1]); }
    done(shadow = true) {
      const r = [];
      if (this.triangles) {
        const m = new THREE.Mesh(this.seal(), solid);
        m.castShadow = shadow;
        m.receiveShadow = true;
        faces.set(m, { source:this, enabled:true });
        r.push(m);
      }
      if (this.g.length) { const p = [], n = [], ix = []; for (const [x0, y0, x1, y1, a, b] of this.g) { const k = p.length / 3, l = Math.hypot(x1 - x0, y1 - y0) || 1; p.push(x0, a, -y0, x1, a, -y1, x1, b, -y1, x0, b, -y0); for (let i = 0; i < 4; i++) n.push(-(y1 - y0) / l, 0, -(x1 - x0) / l); ix.push(k, k + 1, k + 2, k, k + 2, k + 3); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(ix); g.computeBoundingSphere(); const m = new THREE.Mesh(g, glassM); r.push(m); }
      for (const m of r) { m.raycast = () => {}; m.userData.noPhoto = false; ctx.world.add(m); groups.push([m, this.reach, this.when]); } return r; } }
  const solid = new ctx.Lit({ vertexColors: true, side: THREE.DoubleSide }), glassM = new ctx.Lit({ color: 0x9fc4bd, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false, ...(ctx.lowq ? {} : { roughness: 0.12 }) });
  const free = (x, y, a, len, wid, road = 0.15) => { const c = Math.cos(a), s = Math.sin(a); for (const u of [-1, -0.33, 0.33, 1]) for (const v of [-1, 0, 1]) { const px = x + c * u * len / 2 - s * v * wid / 2, py = y + s * u * len / 2 + c * v * wid / 2; if (ctx.inside(px, py) || ctx.gap(px, py) < road) return false; } return true; };
  const pairs = (f) => { const o = []; for (let i = 0; i < f.length; i += 2) o.push([f[i], f[i + 1]]); return o; };
  const walk = (p, step, fn) => { let left = step / 2, run = 0; for (let i = 1; i < p.length; i++) { const dx = p[i][0] - p[i - 1][0], dy = p[i][1] - p[i - 1][1], L = Math.hypot(dx, dy); if (L < 1e-3) continue; let s = left; for (; s < L; s += step) fn(p[i - 1][0] + dx * s / L, p[i - 1][1] + dy * s / L, Math.atan2(dy, dx), run + s); left = s - L; run += L; } return run; };
  const text = (lines, w, hh, bg, fg) => { const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * hh / w); const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height); x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; lines.forEach(([t, k, y]) => { x.font = `700 ${Math.round(c.height * k)}px Arial, sans-serif`; x.fillText(t, c.width / 2, c.height * y, c.width * 0.94); }); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return new ctx.Lit({ map: t, side: THREE.DoubleSide }); };

  // ---- the hours of the markets, by Israel's clock and calendar. Nahalat Binyamin: Tuesday and Friday; Carmel: closed from Friday afternoon to Sunday and at night
  let clock = { t: -1e9, d: 0 }, fixed = null; const time = () => { if (fixed) return fixed; const n = Date.now(); if (n - clock.t > 6e4) clock = { t: n, d: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(new Date(n).toLocaleDateString('en-US', { timeZone: 'Asia/Jerusalem', weekday: 'short' })) }; return { d: clock.d, h: ctx.hour() }; };
  const fair = () => { const { d, h: t } = time(); return (d === 2 && t >= 9.5 && t < 17) || (d === 5 && t >= 9.5 && t < 16.5); }, market = () => { const { d, h: t } = time(); return d < 5 ? t >= 7 && t < 21 : d === 5 && t >= 7 && t < 16; };

  // ---- Red Line stops at street level: a low paved platform, dark slatted roofs on dark columns, dotted glass, a steel ticket cabinet, a navy name board
  for (const s of D.tram) { const p = pairs(s.l), B = new Bin(1100); if (p[0][0] < -4300) continue; let mx = 0, my = 0; for (const q of p) { mx += q[0] / p.length; my += q[1] / p.length; }
    const w = s.w || Math.max(2.4, Math.min(6.4, 2 * (ctx.railGap(mx, my) - 1.42))), wide = w > 4; const len = walk(p, 4, (x, y, a) => { B.box(x, y, 0, 0.3, 4.04, w, a, C(0x7f7d79).multiplyScalar(0.9 + 0.14 * h(x))); for (const sd of [1, -1]) { const nx = -Math.sin(a) * sd, ny = Math.cos(a) * sd; B.box(x + nx * (w / 2 - 0.16), y + ny * (w / 2 - 0.16), 0.3, 0.315, 4.04, 0.3, a, 0xb9b6ae); if (wide) B.box(x + nx * (w / 2 - 0.62), y + ny * (w / 2 - 0.62), 0.3, 0.312, 4.04, 0.42, a, 0xcbb668); } });
    const mat = text([[s.n, 0.36, 0.3], [s.en || '', 0.24, 0.62], [s.ar || '', 0.2, 0.86]], 2.6, 0.8, '#1b2644', '#f4f5f7'), at = []; walk(p, len / 4, (x, y, a) => at.push([x, y, a]));
    at.slice(0, 4).forEach(([x, y, a], i) => { const c = Math.cos(a), sn = Math.sin(a), rw = Math.min(2.9, w - 0.5), Z = 0.3; B.box(x, y, Z + 2.62, Z + 2.74, 8.6, rw, a, 0x33383e); for (let k = -10; k <= 10; k++) B.box(x + c * k * 0.41, y + sn * k * 0.41, Z + 2.54, Z + 2.62, 0.07, rw, a, 0x4a5057); for (const u of [-3.1, 0, 3.1]) B.box(x + c * u, y + sn * u, Z, Z + 2.62, 0.26, 0.26, a, 0x262a31);
      B.glass(x + c * 1.55, y + sn * 1.55, Z + 0.35, Z + 2.2, 2.7, a); B.box(x + c * 1.55 - sn * 0.35, y + sn * 1.55 + c * 0.35, Z + 0.42, Z + 0.47, 2.3, 0.42, a, 0xb4b8bb); for (const u of [0.6, 2.5]) B.box(x + c * u - sn * 0.35, y + sn * u + c * 0.35, Z, Z + 0.42, 0.06, 0.36, a, 0x9a9ea1);
      if (i === 1 || i === 2) { B.box(x - c * 1.55, y - sn * 1.55, Z, Z + 2.15, 1.9, 0.62, a, 0x9da1a2); B.box(x - c * 1.1, y - sn * 1.1, Z + 0.7, Z + 1.9, 0.8, 0.66, a, 0x1f2d4d); B.box(x - c * 2.05, y - sn * 2.05, Z + 0.6, Z + 1.95, 0.8, 0.66, a, 0xd9ddd6); } else B.glass(x - c * 1.55, y - sn * 1.55, Z + 0.35, Z + 2.2, 2.7, a);
      const g = new THREE.PlaneGeometry(2.6, 0.8), m = new THREE.Mesh(g, mat); m.position.set(x + c * 1.55, Z + 2.12, -(y + sn * 1.55)); m.rotation.y = a; m.raycast = () => {}; ctx.world.add(m); groups.push([m, 260]); });
    B.done(); log.tram = (log.tram || 0) + 1; }

  await ctx.yieldBatch();
  // ---- the ways down to the underground stops: granite walls with green glass on them, stairs, and a leaning white ribbed portal
  for (const [x0, y0] of D.entr) { let best = null; const q = ctx.line(x0, y0, 60); const base = q ? Math.atan2(q.dy, q.dx) : 0; for (const [len, wid] of [[12, 5.4], [9, 4.4], [7.5, 3.6]]) { for (let k = 0; k < 40 && !best; k++) { const a = base + [0, Math.PI, Math.PI / 2, -Math.PI / 2][k % 4], r = Math.floor(k / 4) * 1.3, t = k * 2.4, x = x0 + Math.cos(t) * r, y = y0 + Math.sin(t) * r; if (free(x, y, a, len + 1.6, wid + 0.8, 0.6) && ctx.trees(x, y, len / 2).every((q) => Math.hypot(q[0] - x, q[1] - y) > wid / 2 + 0.4)) best = [x, y, a, len, wid]; } if (best) break; }
    if (!best) { log.entranceSkipped = (log.entranceSkipped || 0) + 1; continue; } const [x, y, a, len, wid] = best, B = new Bin(700), c = Math.cos(a), s = Math.sin(a), at = (u, v) => [x + c * u - s * v, y + s * u + c * v], gr = C(0x9b9c9b);
    for (const sd of [1, -1]) { const [px, py] = at(0, sd * wid / 2); B.box(px, py, 0, 0.62, len, 0.34, a, gr); B.glass(px, py, 0.62, 1.32, len - 0.2, a); } { const [px, py] = at(-len / 2, 0); B.box(px, py, 0, 0.62, 0.34, wid + 0.34, a, gr); B.glass(px, py, 0.62, 1.32, wid, a + Math.PI / 2); }
    const n = 16; for (let i = 0; i < n; i++) { const [px, py] = at(len / 2 - (i + 0.5) * (len - 0.6) / n, 0); B.box(px, py, 0.012, 0.03, (len - 0.6) / n - 0.05, wid - 0.4, a, C(0xa2a19c).multiplyScalar(Math.max(0.035, Math.pow(1 - i / n, 2.2)))); } // seen from above the flight darkens downwards
    const P = (u, v, z) => { const [px, py] = at(u, v); return [px, z, -py]; }, wh = C(0xe9e8e2), W = wid / 2 + 0.17; for (let i = 0; i < 12; i++) { const v0 = -W + i * 2 * W / 12, v1 = v0 + 2 * W / 12 * 0.72, u0 = -len / 2 + 0.2, u1 = u0 + 3.1; B.quad(P(u0, v0, 0.62), P(u0, v1, 0.62), P(u1, v1, 3.3), P(u1, v0, 3.3), wh); B.quad(P(u0 + 0.2, v0, 0.55), P(u1 + 0.2, v0, 3.2), P(u1, v0, 3.3), P(u0, v0, 0.62), wh); } B.box(...at(-len / 2 + 3.3, 0), 3.14, 3.34, 0.5, wid + 0.4, a, wh); for (const sd of [1, -1]) { B.quad(P(-len / 2 + 0.2, sd * W, 0.5), P(-len / 2 + 0.75, sd * W, 0.5), P(-len / 2 + 3.6, sd * W, 3.2), P(-len / 2 + 3.1, sd * W, 3.3), wh); }
    const [tx, ty] = at(len / 2 + 0.2, wid / 2 + 0.1); B.box(tx, ty, 0, 3.4, 0.5, 0.22, a, 0x22315a); B.box(tx, ty, 2.5, 3.1, 0.52, 0.24, a, 0xd23a35); B.done(); log.entrances = (log.entrances || 0) + 1; }

  await ctx.yieldBatch();
  // ---- fences: printed or white hoardings round private sites, grey corrugated sheet round the light-rail works
  function fence(B, x, y, a, len, kind, id) { if (!free(x, y, a, len, 0.3, 0.35)) return 0; const grey = kind === 'g', col = kind === 'e' ? C(0x2f7a55) : grey ? C(0x9aa0a3) : C([0xdedcd5, 0xe4e2dc, 0xcfd3d2, 0x3f5a4a, 0xd9dcdc][Math.floor(h(id) * 5)]); if (grey) for (let k = 0; k < 6; k++) B.box(x + Math.cos(a) * ((k + 0.5) / 6 - 0.5) * len, y + Math.sin(a) * ((k + 0.5) / 6 - 0.5) * len, 0.08, 2.05, len / 6 * 0.98, k % 2 ? 0.05 : 0.11, a, C(0x9aa0a3).multiplyScalar(k % 2 ? 0.8 : 1)); else B.box(x, y, 0.06, 2.25, len, 0.06, a, col); B.box(x + Math.cos(a) * len / 2, y + Math.sin(a) * len / 2, 0, 2.15, 0.09, 0.12, a, 0x6c6f70); return 1; }
  {
    const by = new Map();
    let fences = 0;
    for (const [k, f] of D.fence) {
      if (++fences % 16 === 0) await ctx.yieldBatch();
      const p = pairs(f), key = Math.floor(p[0][0] / 700) + '_' + Math.floor(p[0][1] / 700); let B = by.get(key); if (!B) by.set(key, (B = new Bin(900))); if (k !== 'e' && Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) > 0.5) p.push(p[0]); walk(p, 2.4, (x, y, a) => { log.fence = (log.fence || 0) + fence(B, x, y, a, 2.4, k, p[0][0]); }); }
    await ctx.yieldBatch();
    for (const B of by.values()) B.done();
  }
  await ctx.yieldBatch();

  // ---- Allenby: closed for the Purple Line; a new track slab in the middle, dug ground beside it, corrugated fences along both pavements
  const named = (n, cl) => ctx.R.list.filter((r) => ctx.names[r.name - 1] === n && cl.includes(ctx.rcls(r)) && r.pts && !(r.flags & 4));
  const meets = []; { const A = new Set(); for (const r of ctx.R.list) if (ctx.names[r.name - 1] === 'אלנבי' && r.pts) for (const p of r.pts) A.add(p[0] + '_' + p[1]); for (const r of ctx.R.list) if (r.pts && r.name && ctx.names[r.name - 1] !== 'אלנבי') for (const p of [r.pts[0], r.pts[r.pts.length - 1]]) if (A.has(p[0] + '_' + p[1])) meets.push(p); } const open = (x, y) => meets.some((p) => Math.hypot(p[0] - x, p[1] - y) < 13); // people cross the works where a street meets Allenby
  { const B = new Bin(1100), slab = C(0xb9b6ae); for (const r of named('אלנבי', ['pedestrian'])) { const L = walk(r.pts, 3, (x, y, a, s) => { const nx = -Math.sin(a), ny = Math.cos(a); if (ctx.gap(x, y) < 1.5 || ctx.inside(x, y)) return; B.box(x, y, 0.02, 0.12, 3.02, 5.6, a, C(slab).multiplyScalar(0.94 + 0.1 * h(x))); for (const g of [-2.12, -0.72, 0.72, 2.12]) B.box(x + nx * g, y + ny * g, 0.121, 0.127, 3.02, 0.13, a, 0x3c3b39);
        for (const sd of [1, -1]) { let o = 4.9; while (o > 3.1 && (!free(x + nx * o * sd, y + ny * o * sd, a, 3, 1.2, 0.5) || [1, 1.7, 2.4].some((q) => ctx.inside(x + nx * (o + q) * sd, y + ny * (o + q) * sd)))) o -= 0.3; if (o > 3.1 && !open(x, y)) { log.allenby = (log.allenby || 0) + fence(B, x + nx * o * sd, y + ny * o * sd, a, 3, 'g', 1); if (h(x, sd) > 0.62 && o > 4) { const q = 3.5, w = 0.7 + h(y) * 0.6; B.box(x + nx * q * sd, y + ny * q * sd, 0, 0.1 + 0.35 * h(x, 3), 1.4 + h(x, 4), w, a + h(y, 5) - 0.5, [0xa6825a, 0x9c9789, 0xb08d63][Math.floor(h(x, 6) * 3)], 0.12); } } } }); } B.done(); }

  await ctx.yieldBatch();
  // ---- the Carmel Market: two rows of stalls under a patchwork of canopies, a lane between them
  const FRUIT = [0xd9772a, 0xb8322a, 0x6f9a3a, 0xd9b23a, 0x7a2f4a, 0x9bb84a, 0xe0a04a, 0x8a3a2a, 0x4f7a34], CLOTH = [0x3a5a9a, 0xb23a48, 0xd9d2c4, 0x2e2e34, 0xd98a3a, 0x3f8a7a, 0xc85a8a], TARP = [0xd9d8d2, 0xcfcdc4, 0xe6e4dc, 0xb9b8b1, 0x3f6fa8, 0xc7c9c8, 0xa83a34, 0xd2d0c8];
  // round fruit, drawn as instances and only close by
  const fruitG = (() => { const g = new THREE.SphereGeometry(1, 7, 4, 0, 6.2832, 0, 1.75); return g; })(), fruitM = new ctx.Lit({ color: 0xffffff });
  class Balls { constructor() { this.a = []; } add(x, z, y, r, c) { if (!ctx.lowq) this.a.push([x, z, y, r, c]); } done(when) { if (!this.a.length) return; const m = new THREE.InstancedMesh(fruitG, fruitM, this.a.length), M = new THREE.Matrix4(); this.a.forEach(([x, z, y, r, c], i) => { M.makeScale(r, r, r); M.setPosition(x, z, -y); m.setMatrixAt(i, M); m.setColorAt(i, c); }); this.a = null; m.computeBoundingSphere(); m.raycast = () => {}; m.userData.noPhoto = true; m.receiveShadow = true; ctx.world.add(m); groups.push([m, ctx.lowq ? 0 : 75, when]); } }
  const SHIRT = [0xf1eee6, 0x24262b, 0x3a5a9a, 0xb23a48, 0xd9c23e, 0x3f8a7a, 0xc85a8a, 0x7a7d82, 0xe08a4a, 0x8fb0c9];
  function stall(B, G, Z, F, x, y, a, sd, id, o) { const nx = -Math.sin(a) * sd, ny = Math.cos(a) * sd, c = Math.cos(a), s = Math.sin(a), food = h(id, 1) > 0.4, L = o.len, at = (u, v) => [x + c * u + nx * v, y + s * u + ny * v]; B.box(x, y, 0, 0.72, L, 1.15, a, [0x4f7f86, 0x3f6a9a, 0x6f7376, 0x8a6a4a, 0x7f9a4a][Math.floor(h(id, 2) * 5)]); // the locked boxes they stand on
    Z.box(x, y, 0.72, 1.0 + 0.3 * h(id, 21), L * 0.96, 1.08, a, C([0x3f5f86, 0x55595c, 0x6b7a6a, 0x9a958a][Math.floor(h(id, 22) * 4)]), 0.1); // shut: the goods gone or tied up under a tarpaulin
    if (food) for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) { const u = ((i + 0.5) / 5 - 0.5) * L * 0.96, v = (j - 0.5) * 0.52, k = C(FRUIT[Math.floor(h(id, i * 7 + j) * FRUIT.length)]), z = 0.8 + j * 0.1, [px, py] = at(u, v), w = L / 5 * 0.9; G.box(px, py, 0.72, z, w, 0.49, a, 0x5a4636); G.box(px, py, z, z + 0.05, w * 0.92, 0.42, a, C(k).multiplyScalar(0.7)); const R = 0.05 + 0.022 * h(id, i + j * 3), nu = Math.floor(w * 0.94 / (2 * R)), nv = Math.floor(0.44 / (2 * R)); for (let l = 0; l < 2; l++) for (let p = 0; p < nu - l; p++) for (let q = 0; q < nv - l; q++) { const [fx, fy] = at(u + (p - (nu - l - 1) / 2) * 2 * R, v + (q - (nv - l - 1) / 2) * 2 * R); F.add(fx, z + 0.05 + R * (0.6 + l * 1.45), fy, R, C(k).multiplyScalar(0.82 + 0.34 * h(p * 3 + q, id + i + l))); } }
    else { for (let i = 0; i < 9; i++) for (let j = 0; j < 2; j++) { const [px, py] = at(((i + 0.5) / 9 - 0.5) * L * 0.96, (j - 0.5) * 0.52); for (let q = 0, n = 2 + Math.floor(h(id, i + j * 9) * 5); q < n; q++) G.box(px, py, 0.72 + q * 0.028, 0.72 + q * 0.028 + 0.024, L / 9 * 0.86, 0.36 + 0.05 * h(q, i), a + (h(q, id + i) - 0.5) * 0.1, SHIRT[Math.floor(h(id, i * 5 + j * 3 + q * 7) * 10)]); }
      for (const v of [0.5, -0.62]) { const [rx, ry] = at(0, v), z = v > 0 ? 2.02 : 1.98; G.box(rx, ry, z, z + 0.025, L, 0.025, a, 0x9a9ea1); for (let i = 0, n = v > 0 ? 18 : 7; i < n; i++) { if (h(id, i + v * 31) < 0.12) continue; const u = ((i + 0.5) / n - 0.5) * L * 0.95, col = C(SHIRT[Math.floor(h(id, i + v * 17) * 10)]), [px, py] = at(u, v), t = v > 0 ? 1.571 : 0, w = 0.4, H1 = 0.55 + 0.15 * h(i, id); G.box(px, py, z - 0.05 - H1, z - 0.05, w * 0.72, 0.014, a + t, col); G.box(px, py, z - 0.27, z - 0.05, w * 1.12, 0.012, a + t, col); } } } // folded piles, and shirts on hangers: across the rail at the back, face on in front
    for (const u of [-L / 2 + 0.06, L / 2 - 0.06]) B.box(x + c * u - nx * 0.5, y + s * u - ny * 0.5, 0, o.z, 0.05, 0.05, a, 0x55585a); // low sheets, each at its own height, that reach over the lane and nearly meet
    for (const [k, w, dz] of [[0, o.cover, 0], [1, o.cover * 0.7, 0.17]]) { const t = TARP[Math.floor(h(id, 9 + k * 4) * TARP.length)], v = -(w - 1.3) / 2, [px, py] = at((h(id, 13 + k) - 0.5) * 0.7, v + k * 0.5), z = o.z + dz + 0.1 * h(id, 15 + k), sl = 0.32 * sd; if (!k && h(id, 11) > 0.75) for (let q = 0; q < 8; q++) { const [sx, sy] = at(((q + 0.5) / 8 - 0.5) * L, v); B.box(sx, sy, z, z + 0.02, L / 8, w, a, q % 2 ? 0xe6e2d8 : 0xa8322c, sl, sl); } else B.box(px, py, z, z + 0.02, L * (1.02 + 0.2 * h(id, 17 + k)), w, a + (h(id, 19 + k) - 0.5) * 0.06, t, sl, sl); } }
  { const mk = () => [new Bin(420), Object.assign(new Bin(420), { when: market }), Object.assign(new Bin(420), { when: () => !market() }), new Balls()], end = (Q) => Q.forEach((b) => b.done(b instanceof Balls ? market : true)); let B = mk(), n = 0; for (const r of named('הכרמל', ['pedestrian'])) {
    await ctx.yieldBatch();
    walk(r.pts, 2.55, (x, y, a, s) => { for (const sd of [1, -1]) { let o = 3.4; const nx = -Math.sin(a) * sd, ny = Math.cos(a) * sd; while (o > 1.9 && !free(x + nx * o, y + ny * o, a, 2.4, 1.2, 1.0)) o -= 0.25; if (o <= 1.9 || h(x, sd) > 0.94) continue; stall(...B, x + nx * o, y + ny * o, a, sd, x * 3.1 + sd, { len: 2.45, z: 2.08 + 0.12 * h(y, sd), cover: Math.min(4.4, o + 0.3 + 0.5 * h(x, 5)) }); n++; if (n % 40 === 0) { end(B); B = mk(); } } });
  } end(B); log.carmel = n; }

  await ctx.yieldBatch();
  // ---- Nahalat Binyamin: the craft fair's tables under square canopies, two rows down the pedestrian street
  { const B = new Bin(420), top = [0xf0eee8, 0x2f8a5a, 0xc23a3c, 0xf0eee8, 0x3a6fb0, 0xe8e4d8]; let n = 0; for (const r of named('נחלת בנימין', ['pedestrian'])) walk(r.pts, 4.6, (x, y, a) => { for (const sd of [1, -1]) { const o = 2.5, px = x - Math.sin(a) * o * sd, py = y + Math.cos(a) * o * sd, id = px * 1.7 + py; if (h(id) > 0.72 || !free(px, py, a, 2.6, 2.3, 1.2) || ctx.trees(px, py, 1.5).length) continue; const c = Math.cos(a), s = Math.sin(a), k = C(top[Math.floor(h(id, 2) * top.length)]);
        B.box(px, py, 0, 0.76, 2.0, 0.8, a, CLOTH[Math.floor(h(id, 3) * CLOTH.length)]); for (let i = 0; i < 9; i++) B.box(px + c * (i / 8 - 0.5) * 1.8, py + s * (i / 8 - 0.5) * 1.8, 0.76, 0.8 + 0.22 * h(id, i), 0.12, 0.3 + 0.2 * h(i, id), a, [0xb5803c, 0xd8d2c0, 0x3a7a8a, 0xa83a50, 0x7a8a3a][Math.floor(h(id, i + 9) * 5)]);
        for (const [u, v] of [[-1.15, -1.05], [1.15, -1.05], [1.15, 1.05], [-1.15, 1.05]]) B.box(px + c * u - s * v, py + s * u + c * v, 0, 2.15, 0.045, 0.045, a, 0xb9bcbd); const P = (u, v, z) => [px + c * u - s * v, z, -(py + s * u + c * v)], e = 1.25, A = [P(-e, -e, 2.15), P(e, -e, 2.15), P(e, e, 2.15), P(-e, e, 2.15)], T = P(0, 0, 2.95); for (let i = 0; i < 4; i++) B.tri(A[i], A[(i + 1) % 4], T, k); for (let i = 0; i < 4; i++) { const p0 = A[i], p1 = A[(i + 1) % 4]; B.quad([p0[0], 1.95, p0[2]], [p1[0], 1.95, p1[2]], p1, p0, k); } n++; } }); B.when = fair; B.done(); log.craft = n; }

  // ---- Jaffa flea market: the shade sails the aerial shows over the lane
  { const B = new Bin(600); for (const [x, y, l, w] of [[-3485.5, -3648.3, 9, 7.6], [-3475.5, -3648.3, 9, 7.6], [-3454, -3648.6, 9.2, 7]]) { B.box(x, y, 5.6, 5.64, l, w, 0, 0xc9bca4, 0.5, 0.5); } B.done(); log.sails = 3; }
  await ctx.yieldBatch();
  // ---- HaMesila Park: the rails of the Jaffa to Jerusalem railway, kept flush in the path
  { const B = new Bin(500); for (const f of D.old) walk(pairs(f), 2, (x, y, a) => { if (ctx.gap(x, y) < 0.3 || ctx.inside(x, y)) return; for (const g of [-0.52, 0.52]) B.box(x - Math.sin(a) * g, y + Math.cos(a) * g, 0.02, 0.045, 2.03, 0.075, a, 0x57493f); }); B.done(false); }

  await ctx.yieldBatch();
  await createMarkets({ Bin, C, h, free, ctx, log, walk, time, groups });
  await ctx.yieldBatch();
  await createParks({ Bin, C, h, free, ctx, log, mids: ctx.mids, clear: ctx.clear, hour: () => time().h });

  // ---- only near the viewer
  const cap = ctx.lowq ? [50, 24, 0] : [170, 80, 1500], many = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, Math.max(1, n)); m.count = 0; m.frustumCulled = false; m.receiveShadow = true; m.raycast = () => {}; m.userData.noPhoto = true; ctx.world.add(m); return m; };
  const tint = (g, f) => { const G = g.index ? g.toNonIndexed() : g, p = G.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const k = C(f(p.getX(i), p.getY(i), p.getZ(i), i)); c.set([k.r, k.g, k.b], i * 3); } G.setAttribute('color', new THREE.BufferAttribute(c, 3)); G.deleteAttribute('uv'); return G; };
  const flat = (w, l, y, c) => tint(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2).translate(0, y, 0), () => c);
  const pitGeo = (() => { const g = [flat(1.24, 1.24, 0.012, 0x6d5138)]; for (const [x, z, w, l] of [[0, -0.66, 1.44, 0.1], [0, 0.66, 1.44, 0.1], [-0.66, 0, 0.1, 1.24], [0.66, 0, 0.1, 1.24]]) g.push(tint(new THREE.BoxGeometry(w, 0.05, l).translate(x, 0.02, z), () => 0x9a978f)); return mergeGeometries(g); })();
  const grateGeo = (() => { const g = [flat(1.24, 1.24, 0.012, 0x2a2623)]; for (let i = 0; i < 9; i++) { const z = (i - 4) * 0.14; if (Math.abs(z) < 0.2) { for (const s of [-1, 1]) g.push(flat(0.4, 0.075, 0.02, 0x55565a).translate(s * 0.42, 0, z)); } else g.push(flat(1.24, 0.075, 0.02, 0x55565a).translate(0, 0, z)); } for (const s of [-0.63, 0.63]) { g.push(flat(0.05, 1.3, 0.022, 0x6b6c70).translate(s, 0, 0)); g.push(flat(1.3, 0.05, 0.022, 0x6b6c70).translate(0, 0, s)); } return mergeGeometries(g); })();
  const lidGeo = (() => { const g = []; const d = (r, y, c) => g.push(tint(new THREE.CircleGeometry(r, 20).rotateX(-Math.PI / 2).translate(0, y, 0), () => c)); d(0.38, 0.008, 0x6f6e6b); d(0.33, 0.011, 0x3d3c3b); for (let i = 0; i < 5; i++) g.push(flat(0.44 - Math.abs(i - 2) * 0.09, 0.035, 0.014, 0x565553).translate(0, 0, (i - 2) * 0.1)); return mergeGeometries(g); })();
  const boxLidGeo = mergeGeometries([flat(0.98, 0.68, 0.008, 0x6a6863), flat(0.88, 0.58, 0.011, 0x8a8780), flat(0.012, 0.58, 0.014, 0x55534f)]);
  const bushGeo = (() => { const g = []; for (let i = 0; i < 15; i++) { const a = h(i, 1) * 6.28, r = 0.16 * h(i, 2), t = 0.25 + 0.5 * h(i, 3), z = 0.55 + 0.45 * h(i, 4), c = Math.cos(a), s = Math.sin(a), w = 0.075, b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute([c * r - s * w, 0, s * r + c * w, c * r + s * w, 0, s * r - c * w, c * (r + t * 0.6) + s * w * 1.5, z * 0.75, s * (r + t * 0.6) - c * w * 1.5, c * r - s * w, 0, s * r + c * w, c * (r + t * 0.6) + s * w * 1.5, z * 0.75, s * (r + t * 0.6) - c * w * 1.5, c * (r + t * 0.75) - s * w, z, s * (r + t * 0.75) + c * w], 3)); b.setAttribute('normal', new THREE.Float32BufferAttribute(Array(6).fill([c * 0.4, 0.9, s * 0.4]).flat(), 3)); const k = new Float32Array(18); for (let q = 0; q < 6; q++) { const v = (q < 2 || q === 3 ? 0.42 : 1) * (0.75 + 0.4 * h(i, 5)); k.set([v, v, v], q * 3); } b.setAttribute('color', new THREE.BufferAttribute(k, 3)); g.push(b); } return mergeGeometries(g); })();
  const vm = new ctx.Lit({ vertexColors: true }), gm = new ctx.Lit({ vertexColors: true, side: THREE.DoubleSide }), pits = many(pitGeo, vm, cap[0]), grates = many(grateGeo, vm, cap[0]), lids = many(lidGeo, vm, cap[1]), boxes = many(boxLidGeo, vm, cap[1]), bush = cap[2] ? many(bushGeo, gm, cap[2]) : null;
  if (bush) bush.userData.compact = true;
  const o = new THREE.Object3D(); let lx = 1e9, ly = 1e9, was = false;
  const put = (m, x, y, rot, s = 1, sy = s, col = null) => { if (m.count >= m.instanceMatrix.count) return; o.position.set(x, 0, -y); o.rotation.set(0, rot, 0); o.scale.set(s, sy, s); o.updateMatrix(); m.setMatrixAt(m.count, o.matrix); if (col) m.setColorAt(m.count, col); m.count++; };
  const GREEN = [0x4f7a34, 0x5f8a3c, 0x3f6a34, 0x7a8a44, 0x6a7f5a, 0x86964a].map(C);
  function near(x, y) { for (const m of [pits, grates, lids, boxes, bush]) if (m) m.count = 0; const R = ctx.lowq ? 40 : 70;
    for (const t of ctx.trees(x, y, R)) { const k = ctx.cls(t[0], t[1]); if (k < 1 || (k > 5 && k !== 9) || ctx.gap(t[0], t[1]) < 0.75 || ctx.inside(t[0], t[1])) continue; const q = ctx.line(t[0], t[1], 14); put(h(t[0], t[1]) > 0.72 && q ? grates : pits, t[0], t[1], q ? Math.atan2(q.dy, q.dx) : 0); }
    for (const r of ctx.roadsNear(x, y, R)) { const L = r.ln.L; for (let s = 9 + h(r.i) * 12; s < L - 4; s += 21 + 16 * h(r.i, s)) { const p = r.ln.at(s); if (Math.hypot(p.x - x, p.y - y) > R) continue; const v = (h(s, r.i) - 0.5) * r.w * 0.6; put(lids, p.x + p.nx * v, p.y + p.ny * v, h(s) * 6); const sd = h(s, 2) > 0.5 ? 1 : -1, e = (r.edge(s, sd) || r.w / 2 + 0.2) + 1.5 + h(s, 3) * 0.8, bx = p.x + p.nx * e * sd, by = p.y + p.ny * e * sd, k = ctx.cls(bx, by); if (k > 1 && k < 6 && !ctx.inside(bx, by) && ctx.gap(bx, by) > 0.8) put(boxes, bx, by, Math.atan2(p.dy, p.dx)); } }
    if (bush) { const G = 0.62, Rb = 26, i0 = Math.floor((x - Rb) / G), j0 = Math.floor((y - Rb) / G), N = Math.ceil(Rb * 2 / G); const cand = []; for (let i = i0; i < i0 + N; i++) for (let j = j0; j < j0 + N; j++) { const px = (i + 0.2 + 0.6 * h(i, j)) * G, py = (j + 0.2 + 0.6 * h(j, i)) * G, d = Math.hypot(px - x, py - y); if (d > Rb || h(Math.floor(px / 3.1), Math.floor(py / 2.7)) < 0.3 || ctx.cls(px, py) !== 7) continue; cand.push([d, px, py, i, j]); } cand.sort((a, b) => a[0] - b[0]);
      for (const [, px, py, i, j] of cand.slice(0, cap[2])) { if (ctx.inside(px, py) || ctx.gap(px, py) < 0.4) continue; const z = 0.35 + 0.55 * h(i, j + 3) * (0.5 + h(Math.floor(px / 4), Math.floor(py / 4))); put(bush, px, py, h(i, j) * 6.28, 0.5 + z * 0.6, z, GREEN[Math.floor(h(Math.floor(px / 3.1) + 5, Math.floor(py / 2.7)) * GREEN.length)]); } }
    for (const m of [pits, grates, lids, boxes, bush]) if (m) { uploadInstances(m); m.visible = m.count > 0; } }
  // Sink station vertices first. Keep those final positions and the original
  // per-face attributes, including normals computed before the adjustment.
  function streamFaces(stream) {
    for (const [mesh, face] of faces) {
      const g = mesh.geometry;
      if (!g.boundingBox) g.computeBoundingBox();
      face.sphere = g.boundingSphere;
      stream.add(mesh, g.boundingBox, () => face.source.expand(face.sphere), null, () => face.enabled, null, {
        task:'street', input:() => face.source.input(), finish:data => face.source.finish(data, face.sphere)
      });
      mesh.geometry = null;
    }
  }

  function tick(x, y, on, cam) {
    for (const [m, r, w] of groups) {
      const face = faces.get(m);
      const s = face?.sphere || m.boundingSphere || m.geometry.boundingSphere || (m.geometry.computeBoundingSphere(), m.geometry.boundingSphere);
      const visible = (!w || w()) && Math.hypot(m.position.x + s.center.x - cam.x, m.position.z + s.center.z - cam.z) - s.radius < r && cam.y < r * 1.6;
      if (face) face.enabled = visible;
      else m.visible = visible;
    }
    if (!on) { if (was) for (const m of [pits, grates, lids, boxes, bush]) if (m) m.visible = false; was = false; lx = 1e9; return; } if (was && Math.hypot(x - lx, y - ly) < 5) return; was = true; lx = x; ly = y; near(x, y); }
  return { tick, log, streamFaces, setTime(d, t) { fixed = d == null ? null : { d, h: t }; }, open: () => ({ ...time(), fair: fair(), carmel: market() }), reset() { lx = 1e9; }, near: () => ({ pits: pits.count, grates: grates.count, lids: lids.count, boxes: boxes.count, bush: bush ? bush.count : 0 }), pits: [pits, grates] };
}
