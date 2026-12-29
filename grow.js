import { fitCrown } from './crown-profile.mjs?v=142';
// Trees that grow: for each kind a trunk and a few main limbs set as that kind sets them, then twigs that seek the open places of its crown
// (space colonisation), forking and bending on the way; leaves hang only on the ends of twigs, so that sky shows between the boughs.
// Four forms of each kind; each in three weights (near, middle, far) cut from the same skeleton, so that a tree keeps its shape as one walks up.
// Sizes are those of KIND in trees.js: crown radius R, height H, underside U. No leaf hangs below U away from the trunk.
import * as THREE from 'three';
import { KIND, builder, fans, pinnate, palmTrunk } from './trees.js?v=142';

const fr = (x) => x - Math.floor(x), h3 = (x, y, z) => fr(Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453);
function n3(x, y, z) { const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z); let a = x - ix, b = y - iy, c = z - iz; a *= a * (3 - 2 * a); b *= b * (3 - 2 * b); c *= c * (3 - 2 * c); const L = (p, q, t) => p + (q - p) * t, g = (i, j, k) => h3(ix + i, iy + j, iz + k);
  return L(L(L(g(0, 0, 0), g(1, 0, 0), a), L(g(0, 1, 0), g(1, 1, 0), a), b), L(L(g(0, 0, 1), g(1, 0, 1), a), L(g(0, 1, 1), g(1, 1, 1), a), b), c); }
const rng = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const FORMS = 4;
export const formOf = (x, y) => Math.floor(h3(Math.round(x * 2), Math.round(y * 2), 3.7) * FORMS) % FORMS; // by where a tree stands, never by its place in a list

// tr trunk radius; fork height of the first fork; limbs [least, most], el their steepness (radians), run how far they go before they fork (of R);
// lobes masses of leaf, lr their size (of R), ls their flatness, form dome | ball | flat; wav how much the wood winds; cell picture of a spray,
// card its size in metres, n sprays; lie 0 sprays stand any way, 1 lie flat; hang how far they droop
const G = {
  0: { tr: 0.17, fork: 1.8, limbs: [3, 4], el: 1.0, run: 0.42, lobes: 12, lr: 0.34, ls: 0.8, form: 'ball', wav: 0.22, cell: 15, card: 0.62, n: 1250, lie: 0.45, hang: 0.25, leaf: 0x4b7738, bark: 0x786655 },
  3: { tr: 0.24, flute: 0.35, fork: 0.7, limbs: [3, 4], el: 0.95, run: 0.45, lobes: 11, lr: 0.32, ls: 0.8, form: 'ball', wav: 0.42, cell: 9, card: 0.52, n: 1150, lie: 0.1, hang: 0.1, leaf: 0x7b8b6e, bark: 0x7f7464, twin: 0.5 },
  5: { tr: 0.29, fork: 6.6, limbs: [3, 4], el: 1.05, run: 0.4, lobes: 13, lr: 0.29, ls: 0.62, form: 'ball', wav: 0.34, cell: 9, card: 0.85, n: 1250, lie: 0, hang: 0.8, leaf: 0x6c855c, bark: 0xcfc6b6, U: 5.6 },
  6: { tr: 0.27, flute: 0.28, fork: 1.75, limbs: [4, 6], el: 0.92, run: 0.42, lobes: 17, lr: 0.31, ls: 0.78, form: 'dome', wav: 0.3, cell: 8, card: 0.56, n: 2500, lie: 0.35, hang: 0.2, leaf: 0x3d692c, bark: 0x9a9084, roots: 1, air: 1 },
  7: { tr: 0.19, fork: 2.1, limbs: [2, 4], el: 1.08, run: 0.5, lobes: 13, lr: 0.25, ls: 0.66, form: 'dome', wav: 0.62, cell: 10, card: 0.46, n: 1900, lie: 0.5, hang: 0.3, leaf: 0x506a35, mix: [0x7d773c, 0.1], bark: 0x655849 },
  8: { tr: 0.17, fork: 0.5, limbs: [3, 5], el: 0.95, run: 0.55, lobes: 12, lr: 0.31, ls: 0.7, form: 'ball', wav: 0.5, cell: 3, card: 0.62, n: 1150, lie: 0.1, hang: 0.45, leaf: 0x71845c, bark: 0x6d6054 },
  9: { tr: 0.27, fork: 5.4, limbs: [4, 6], el: 0.72, run: 0.5, lobes: 14, lr: 0.28, ls: 0.6, form: 'flat', wav: 0.25, cell: 3, card: 0.6, n: 1700, lie: 0.3, hang: -0.2, leaf: 0x4f7339, bark: 0x8a6a52, U: 6.4 },
  10: { tr: 0.27, fork: 1.55, limbs: [3, 5], el: 0.92, run: 0.5, lobes: 17, lr: 0.22, ls: 0.42, form: 'flat', wav: 0.55, cell: 10, card: 0.52, n: 2100, lie: 0.8, hang: 0.25, leaf: 0x4d6a34, mix: [0x8b8746, 0.06], bark: 0x9a8f80, pods: 1, roots: 0.6 },
  11: { tr: 0.58, flute: 0.16, fork: 1.15, limbs: [4, 6], el: 0.6, run: 0.62, lobes: 17, lr: 0.29, ls: 0.74, form: 'dome', wav: 0.55, cell: 12, card: 0.72, n: 1700, lie: 0.5, hang: 0.25, leaf: 0x547a3a, bark: 0xb39a74, roots: 0.8 },
  12: { tr: 0.25, fork: 4.2, limbs: [4, 6], el: 0.55, run: 0.45, lobes: 14, lr: 0.27, ls: 0.56, form: 'ball', wav: 0.42, cell: 3, card: 0.68, n: 1300, lie: 0.3, hang: 0, leaf: 0x5c7e43, bark: 0x86705c, leader: 1 },
  13: { tr: 0.29, fork: 2.5, limbs: [3, 5], el: 0.86, run: 0.55, lobes: 18, lr: 0.25, ls: 0.58, form: 'flat', wav: 0.55, cell: 11, card: 0.8, n: 1400, lie: 0.55, hang: 0.55, leaf: 0x547438, bark: 0x5f5044 },
  14: { tr: 0.12, fork: 1.5, limbs: [3, 4], el: 1.0, run: 0.42, lobes: 10, lr: 0.33, ls: 0.76, form: 'ball', wav: 0.35, cell: 12, card: 0.5, n: 850, lie: 0.5, hang: 0.3, leaf: 0x5d8046, mix: [0xd9a3c4, 0.03], bark: 0x7d6e60 },
  15: { tr: 0.19, fork: 2.2, limbs: [3, 5], el: 0.85, run: 0.5, lobes: 13, lr: 0.29, ls: 0.7, form: 'dome', wav: 0.4, cell: 5, card: 0.62, n: 330, lie: 0.2, hang: -0.1, leaf: 0x8d7f69, mix: [0xc4a24a, 0.2], bark: 0x75624f, berries: 0xd2b45c },
  16: { tr: 0.3, fork: 4.3, limbs: [4, 6], el: 0.72, run: 0.5, lobes: 13, lr: 0.28, ls: 0.6, form: 'ball', wav: 0.35, cell: 11, card: 0.62, n: 620, lie: 0.4, hang: 0.3, leaf: 0x6c8a44, mix: [0xb0a558, 0.16], bark: 0x8a8068, bottle: 1, floss: 1 },
  18: { tr: 0.2, fork: 1.1, limbs: [4, 5], el: 0.85, run: 0.45, lobes: 13, lr: 0.34, ls: 0.8, form: 'ball', wav: 0.35, cell: 8, card: 0.55, n: 1500, lie: 0.35, hang: 0.3, leaf: 0x4a7236, bark: 0x6f5e4e },
  19: { tr: 0.19, fork: 2.1, limbs: [3, 5], el: 1.12, run: 0.35, lobes: 12, lr: 0.4, ls: 0.95, form: 'ball', wav: 0.16, cell: 15, card: 0.5, n: 1500, lie: 0.3, hang: 0.45, leaf: 0x4e7a35, bark: 0x7c7461, leader: 1 },
  20: { tr: 0.18, fork: 2.3, limbs: [3, 4], el: 1.08, run: 0.45, lobes: 14, lr: 0.28, ls: 0.76, form: 'ball', wav: 0.45, cell: 11, card: 0.56, n: 950, lie: 0.4, hang: 0.6, leaf: 0x5e8040, mix: [0xa9a550, 0.08], bark: 0x7a6853 },
  21: { tr: 0.17, fork: 2.1, limbs: [3, 5], el: 0.95, run: 0.45, lobes: 14, lr: 0.32, ls: 0.8, form: 'ball', wav: 0.35, cell: 5, card: 0.62, n: 420, lie: 0.1, hang: -0.2, leaf: 0x857a69, mix: [0xa8864e, 0.3], bark: 0x8f8578 },
  22: { tr: 0.34, flute: 0.2, fork: 2.4, limbs: [4, 6], el: 0.95, run: 0.42, lobes: 15, lr: 0.31, ls: 0.8, form: 'ball', wav: 0.35, cell: 12, card: 0.62, n: 1500, lie: 0.3, hang: 0.6, leaf: 0x557e39, bark: 0x9d9284 },
  23: { tr: 0.09, fork: 0.7, limbs: [3, 4], el: 0.95, run: 0.4, lobes: 9, lr: 0.42, ls: 0.86, form: 'ball', wav: 0.14, cell: 8, card: 0.36, n: 1050, lie: 0.3, hang: 0.2, leaf: 0x43752b, bark: 0x75644f, fruit: 0xe08a2c },
  24: { tr: 0.05, fork: 0.12, limbs: [5, 7], el: 0.95, run: 0.5, lobes: 9, lr: 0.42, ls: 0.8, form: 'ball', wav: 0.15, cell: 15, card: 0.32, n: 900, lie: 0.2, hang: 0.1, leaf: 0x527636, bark: 0x6f5f4e, mix: [0xd8a0ae, 0.02] },
  25: { tr: 0.06, fork: 0.2, limbs: [5, 7], el: 0.9, run: 0.6, lobes: 11, lr: 0.34, ls: 0.7, form: 'ball', wav: 0.3, cell: 14, card: 0.42, n: 900, lie: 0.2, hang: 0.55, leaf: 0xc2437f, mix: [0x5a8440, 0.36], bark: 0x6b5a48 },
};
export const grows = (k) => k in G || k === 28 || k === 1 || k === 2 || k === 4;

// ---- the skeleton: points with their parents
function skeleton(k, o, seed) {
  const { R, H } = k, U = o.U ?? k.U, r = rng(seed * 7919 + 13), P = [], PA = [], put = (x, y, z, p) => { P.push(x, y, z); PA.push(p); return PA.length - 1; };
  const lean = (r() - 0.5) * 0.5, la = r() * 6.28, forkY = o.fork * (0.86 + 0.28 * r()), D = Math.max(0.09, R * 0.056);
  // masses of leaf
  const L = [], n = Math.round(o.lobes * (0.88 + 0.24 * r())), turn = r() * 6.28, lr0 = R * o.lr, one = r() * 6.28, lop = 0.1 + 0.16 * r(); // a crown is fuller on one side
  for (let i = 0; i < n; i++) { const lr = lr0 * (0.7 + 0.62 * r()), a = turn + i * 2.39996 + (r() - 0.5) * 0.7; let x, y, z, d; const ry = lr * o.ls;
    if (o.form === 'ball') { const u = 1 - 2 * (i + 0.5) / n, s = Math.sqrt(1 - u * u); d = (R - lr) * (0.72 + 0.3 * r()) * s; y = (U + H) / 2 + u * ((H - U) / 2 - ry) * (0.9 + 0.12 * r()); }
    else { const t = Math.sqrt((i + 0.4) / n); d = (R - lr) * t * (0.86 + 0.18 * r()); const e = o.form === 'flat' ? 2.6 : 2.0, fall = o.form === 'flat' ? 0.72 : 0.96; y = H - ry - (H - U - 2 * ry) * Math.pow(t, e) * fall * (0.85 + 0.25 * r()) - r() * (o.form === 'flat' ? 0.1 : 0.22) * (H - U); }
    d *= 1 - lop * 0.5 + lop * 0.5 * Math.cos(a - one); x = Math.cos(a) * d; z = Math.sin(a) * d; y = Math.max(U + ry * 0.9, Math.min(H - ry, y)); L.push([x, y, z, lr, ry]); }
  // open places to grow into: mostly the upper and outer skin of each mass
  const A = [], per = Math.max(16, Math.round(620 / n)); for (const [x, y, z, lr, ry] of L) for (let i = 0; i < per; i++) { const u = r() * 2 - 1, a = r() * 6.2832, s = Math.sqrt(1 - u * u), q = Math.cbrt(0.12 + 0.88 * r()); const p = [x + Math.cos(a) * s * q * lr, y + (o.form === 'flat' ? u * 0.75 + 0.25 : u) * q * ry, z + Math.sin(a) * s * q * lr]; const lo = Math.hypot(p[0], p[2]) > R * 0.3 ? U + 0.12 : Math.max(U, forkY + 0.5) + 0.3; if (p[1] < lo) p[1] = lo + r() * 0.35; A.push(p); }
  // trunk
  let at = put(0, -0.06, 0, -1); const m = Math.max(3, Math.round(forkY / 0.34)); for (let i = 1; i <= m; i++) { const t = i / m; at = put(Math.cos(la) * lean * t * t, forkY * t, Math.sin(la) * lean * t * t, at); } const top = at, main = [];
  const grow = (from, a, el, run, bend) => { let x = P[from * 3], y = P[from * 3 + 1], z = P[from * 3 + 2], b = from; const st = Math.max(2, Math.round(run / D)); for (let i = 0; i < st; i++) { const t = i / st, e = el + bend * t, an = a + Math.sin(t * 5 + a) * 0.3 * o.wav; x += Math.cos(an) * Math.cos(e) * D; y += Math.sin(e) * D; z += Math.sin(an) * Math.cos(e) * D; if (y > H - 0.4) break; b = put(x, y, z, b); } main.push(b); };
  const nl = o.limbs[0] + Math.floor(r() * (o.limbs[1] - o.limbs[0] + 0.999)), a0 = r() * 6.28; for (let i = 0; i < nl; i++) { let f = top; for (let q = Math.floor(r() * 2.4 * (nl > 3 ? 1 : 0.6)); q > 0 && PA[f] > 1; q--) f = PA[f]; grow(f, a0 + (i + (r() - 0.5) * 0.45) * 6.2832 / nl, o.el * (0.8 + 0.4 * r()), R * o.run * (0.75 + 0.5 * r()), o.form === 'flat' ? -0.55 : 0.1); }
  if (o.leader) grow(top, r() * 6.28, 1.45, (H - forkY) * 0.6, 0);
  // twigs seek the open places
  const first = PA.length > m ? m : 0, near = new Int32Array(A.length);
  const dist = new Float32Array(A.length).fill(1e9), kill = D * 1.7;
  let live = A.length;
  // Keep surviving targets in their original order. A loose squared-distance
  // test leaves even near ties to hypot and the original rounded distance.
  function see(j) {
    const x = P[j * 3], y = P[j * 3 + 1], z = P[j * 3 + 2];
    for (let i = 0; i < live; i++) {
      const a = A[i], best = dist[i];
      const dx = a[0] - x, dy = a[1] - y, dz = a[2] - z;
      if (dx*dx + dy*dy + dz*dz > best*best*1.000001) continue;
      const d = Math.hypot(dx, dy, dz);
      if (d < best) { dist[i] = d < kill ? -1 : d; near[i] = j; }
    }
  }
  for (let j = first; j < PA.length; j++) see(j);
  for (let it = 0; it < 90; it++) {
    const S = new Map();
    let left = 0;
    for (let i = 0; i < live; i++) {
      if (dist[i] < 0) continue;
      const a = A[i], j = near[i], d = dist[i] || 1;
      const q = S.get(j) || S.set(j, [0, 0, 0]).get(j), w = 1 / Math.max(0.4, d);
      q[0] += (a[0] - P[j * 3]) / d * w;
      q[1] += (a[1] - P[j * 3 + 1]) / d * w;
      q[2] += (a[2] - P[j * 3 + 2]) / d * w;
      A[left] = a; near[left] = j; dist[left++] = dist[i];
    }
    live = left;
    if (!live || PA.length > 2400) break;
    for (const [j, q] of S) { const l = Math.hypot(...q) || 1, p = PA[j] < 0 ? j : PA[j], bx = P[j * 3] - P[p * 3], by = P[j * 3 + 1] - P[p * 3 + 1], bz = P[j * 3 + 2] - P[p * 3 + 2], bl = Math.hypot(bx, by, bz) || 1; let x = q[0] / l + bx / bl * 0.45 + (r() - 0.5) * 0.5, y = q[1] / l + by / bl * 0.45 + (r() - 0.5) * 0.4 + 0.06, z = q[2] / l + bz / bl * 0.45 + (r() - 0.5) * 0.5; const e = Math.hypot(x, y, z) || 1; x = P[j * 3] + x / e * D; y = P[j * 3 + 1] + y / e * D; z = P[j * 3 + 2] + z / e * D; see(put(x, Math.min(y, H - 0.05), z, j)); } }
  const N = PA.length, cnt = new Float32Array(N), kid = new Int32Array(N).fill(-1); for (let i = N - 1; i > 0; i--) { if (!cnt[i]) cnt[i] = 1; const p = PA[i]; cnt[p] += cnt[i]; if (kid[p] < 0 || cnt[kid[p]] < cnt[i]) kid[p] = i; }
  for (let pass = 0; pass < 2; pass++) { const Q = P.slice(); for (let i = m + 1; i < N; i++) { const c = kid[i], p = PA[i]; if (c < 0 || p < 0) continue; for (let j = 0; j < 3; j++) P[i * 3 + j] = Q[i * 3 + j] * 0.5 + (Q[c * 3 + j] + Q[p * 3 + j]) * 0.25; } } // no sharp corners
  const w = o.wav * Math.min(1.1, R * 0.26), warp = (x, y, z, s) => { const g = Math.min(1, Math.max(0, (y - 0.4) / (forkY + 0.6))) * w * s, f = 0.62; return [x + (n3(x * f + seed, y * f, z * f + 9) - 0.5) * 2 * g, y + (n3(x * f + 5, y * f + seed, z * f) - 0.5) * 0.9 * g, z + (n3(x * f, y * f + 7, z * f + seed) - 0.5) * 2 * g]; }; for (let i = 1; i < N; i++) { const q = warp(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], 1); P[i * 3] = q[0]; P[i * 3 + 1] = q[1]; P[i * 3 + 2] = q[2]; } // the whole tree winds, leaves and all
  for (const l of L) { const q = warp(l[0], l[1], l[2], 1); l[0] = q[0]; l[1] = q[1]; l[2] = q[2]; }
  const rt = o.tr * (0.85 + 0.3 * r()), Nt = cnt[1] || 1, ex = Math.log(rt / 0.007) / Math.log(Math.max(8, Nt)), rad = new Float32Array(N); for (let i = 0; i < N; i++) rad[i] = rt * Math.pow(cnt[i] / Nt, ex); for (let i = 0; i <= m; i++) rad[i] = rt * (1 - 0.12 * i / m) * (1 + (o.flute ? 0.45 : 0.6) * Math.exp(-Math.max(0, P[i * 3 + 1]) / 0.28));
  for (let i = m + 1; i < N; i++) if (kid[PA[i]] === i && cnt[i] > 6) rad[i] = Math.max(rad[i], rad[PA[i]] * 0.93); // where the trunk forks it narrows by degrees
  // Soften the abrupt step where a leader no longer has enough descendants
  // for the fork collar. Stay on that leader, leave the first joint and tip
  // alone, and use the unfiltered sizes for all mesh and detail decisions.
  const wood = rad.slice(), crown = Math.max(1.1, U - forkY + .32);
  for (let i = m + 1; i < N; i++) {
    const p = PA[i], c = kid[i];
    if (kid[p] !== i || c < 0 || rad[p] < .04) continue;
    const pp = p > m && kid[PA[p]] === p ? PA[p] : p;
    const cc = kid[c] < 0 ? c : kid[c];
    wood[i] = (rad[pp] + 2 * rad[p] + 3 * rad[i] + 2 * rad[c] + rad[cc]) / 9;
    // Fluted leaders shed diameter as they enter the crown. Their side
    // branches still start inside this same ring, including at lower LODs.
    if (o.flute) {
      const t = Math.max(0, Math.min(1, (P[i * 3 + 1] - forkY) / crown));
      const thick = Math.min(1, Math.max(0, (wood[i] - .04) / .078));
      wood[i] *= 1 - .15 * t * t * (3 - 2 * t) * thick;
    }
  }
  return { P, PA, N, cnt, kid, rad, wood, L, m, U, seed, forkY, main };
}

// ---- from skeleton to triangles; corners shared, numbers packed small
function mesher() {
  const P = [], Nn = [], C = [], T = [], I = [], counts = [];
  function shade(n, c, count) {
    counts.push(count);
    Nn.push(n[0], n[1], n[2]);
    C.push(c[0], c[1], c[2]);
  }
  return {
    P, I, T, shade,
    v(p, n, c, u, w) {
      P.push(p[0], p[1], p[2]);
      shade(n, c, 1);
      T.push(u, w);
      return P.length / 3 - 1;
    },
    take(g) {
      const p = g.attributes.position.array, n = g.attributes.normal.array, c = g.attributes.color.array, t = g.attributes.uv.array, b = P.length / 3;
      for (const [a, q] of [[P, p], [Nn, n], [C, c], [T, t]]) for (let i = 0; i < q.length; i++) a.push(q[i]);
      for (let i = 0; i < p.length / 3; i++) { I.push(b + i); counts.push(1); }
    },
    done(R,H,low) {
      const nv=P.length/3;
      fitCrown(P,T,R,H,low);
      const g = new THREE.BufferGeometry(), nn = new Int8Array(nv * 4), cc = new Uint16Array(nv * 4);
      // A spray has six distinct vertices with one normal and one colour.
      for (let i = 0, k = 0, off = 0; i < counts.length; i++, k += 3) {
        const l = Math.hypot(Nn[k], Nn[k+1], Nn[k+2]) || 1, count = counts[i];
        for (let j = 0; j < 3; j++) {
          const n = Math.round(Nn[k+j] / l * 127), col = Math.round(Math.min(1, Math.max(0, C[k+j])) * 65535);
          for (let v = off+j; v < off+4*count; v += 4) { nn[v] = n; cc[v] = col; }
        }
        off += 4*count;
      }
      const ib = (a, s) => { const b = new THREE.InterleavedBuffer(a, 4); return new THREE.InterleavedBufferAttribute(b, 3, 0, true); }; g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', ib(nn)); g.setAttribute('color', ib(cc)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(nv > 65535 ? new THREE.Uint32BufferAttribute(I, 1) : new THREE.Uint16BufferAttribute(I, 1)); g.userData.root = true; return g; } }; }
const A3 = (P, i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// Rings use an orthogonal frame along the centre line. Advancing around
// a ring, then along the wood, gives the outward winding. A reversed face
// also reverses the lighting normal on the two-sided leaf material.
function tube(M, pts, rad, sides, col, flute = 0, bough = null) {
  let s = null, previous;
  const last = pts.length - 1;
  for (let i = 0; i <= last; i++) {
    // A thick fork can bend faster than the spacing of its rings. A
    // wider tangent keeps their inner edges from folding through one another.
    const span = bough && rad[i] > .1 ? 2 : 1;
    const p = pts[i], l = Math.max(0, i - span), h = Math.min(last, i + span);
    const axis = sub(pts[h], pts[l]);
    // Seat the entire root ring below grade even on a leaning trunk.
    const d = bough && !i && p[1] < 0 ? [0, 1, 0] : unit(axis);
    if (!s) s = unit(cross(Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], d));
    const k = s[0] * d[0] + s[1] * d[1] + s[2] * d[2];
    s = unit([s[0] - d[0] * k, s[1] - d[1] * k, s[2] - d[2] * k]);
    const t = cross(d, s);
    if (bough && i === last) {
      // The slender last segment closes at its real end, with one face
      // per side. A flat open cylinder used to show through thin foliage.
      const tip = M.v(p, d, col, -1, -1);
      for (let j = 0; j < sides; j++) M.I.push(previous + j, previous + j + 1, tip);
      break;
    }

    const start = M.P.length / 3;
    const taper = bough ? Math.max(-.6, Math.min(.6, (rad[l] - rad[h]) / Math.max(.01, Math.hypot(...axis)))) : 0;
    for (let j = 0; j <= sides; j++) {
      const a = (j % sides) / sides * 6.2832, c = Math.cos(a), q = Math.sin(a);
      const nx = s[0] * c + t[0] * q, ny = s[1] * c + t[1] * q, nz = s[2] * c + t[2] * q;
      let f = 1, slope = 0;
      if (flute && bough) {
        // Broad, twisting flutes die away up the trunk. Match the normal
        // to the changing radius along and around the stem.
        const strength = flute * Math.min(1, rad[i] / bough.r);
        const u = 3 * a + bough.phase + p[1] * .75, v = 4 * a - bough.phase + p[1] * .31;
        f += strength * (.42 * Math.cos(u) + .18 * Math.cos(v));
        slope = strength * (1.26 * Math.sin(u) + .72 * Math.sin(v)) / f;
      } else if (flute) {
        f += flute * (n3(c * 1.6 + 3, p[1] * 0.35, q * 1.6 + 3) * 2 - 1) * (1 + 1.2 * Math.exp(-Math.max(0, p[1]) / 0.4));
      }
      const normal = [nx, ny, nz];
      if (bough) for (let e = 0; e < 3; e++)
        normal[e] += taper * f * d[e] + slope * (t[e] * c - s[e] * q);
      const R = rad[i] * f, m = .84 + .32 * n3(p[0] * 6 + c * 2, p[1] * 1.7, p[2] * 6 + q * 2);
      M.v([p[0] + nx * R, p[1] + ny * R, p[2] + nz * R], normal, [col[0] * m, col[1] * m, col[2] * m], -1, -1);
    }
    if (i) for (let j = 0; j < sides; j++) {
      const a = previous + j, b = a + 1, c = start + j;
      M.I.push(a, b, c, b, c + 1, c);
    }
    previous = start;
  }
}

// Use the same displacement for parent and child at a joint. A short,
// sinuous olive bole can split earlier or later within its four survey
// forms. Keep the root fixed and ease back to the original crown.
// Buttressed figs and the silk tree have separate woody attachments.
function nearBole(S, o) {
  const phase = h3(S.seed, 41, 5) * Math.PI * 2;
  const bend = o.roots || o.bottle || o.tr < .09 ? 0 : Math.min(.12, o.tr * (.27 + (o.twin || 0)));
  const rise = (o.twin || 0) * h3(S.seed, 33, 4) * .43;
  const top = S.forkY + Math.min(1.12, Math.max(.38, S.U - S.forkY));
  return {phase, r:o.tr, point(i) {
    const p = A3(S.P, i), y = p[1];
    if (bend && y > 0 && y < top) {
      const t = y < S.forkY ? y / S.forkY : (top - y) / (top - S.forkY);
      const w = t * t * (3 - 2 * t), a = phase + y / top * 2.4;
      p[0] += bend * w * Math.cos(a);
      p[2] += bend * w * Math.sin(a);
      p[1] += rise * w;
    }
    return p;
  }};
}
const V = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Zc = new THREE.Vector3();
function spray(M, p, dir, roll, w, h, cell, col, on) { // a picture of a leafy twig, its foot at p, pointing along dir; bent once so that it is never a flat board
  X.set(...dir).normalize(); Y.set(0, 1, 0).cross(X); if (Y.lengthSq() < 0.01) Y.set(1, 0, 0); Y.normalize().applyAxisAngle(X, roll); Zc.crossVectors(X, Y); const u0 = (cell % 4 + 0.006) / 4, v0 = 1 - ((cell >> 2) + 0.994) / 4, du = 0.988 / 4;
  const k = M.P.length / 3;
  M.shade(on, col, 6);
  for (let i = 0; i < 3; i++) {
    const a = i === 2 ? 1 : i ? 0.55 : 0, s = i === 2 ? -0.13 : i ? 0.05 : 0;
    for (let b = -1; b <= 1; b += 2) {
      V.set(p[0], p[1], p[2]).addScaledVector(X, a * w).addScaledVector(Y, b * h * 0.5).addScaledVector(Zc, s * w);
      M.P.push(V.x, V.y, V.z);
      M.T.push(u0 + a * du, v0 + (b * 0.5 + 0.5) * du);
    }
  }
  M.I.push(k, k+2, k+1, k+1, k+2, k+3, k+2, k+4, k+3, k+3, k+4, k+5);
}
const LOD = [{ cards: 1, size: 1, cut: 0.0075, side: 1, step: 1 }, { cards: 0.27, size: 1.72, cut: 0.032, side: 0.5, step: 3 }, { cards: 0.1, size: 2.75, cut: 0.05, side: 0.35, step: 4 }];
function dress(id, o, S, lod) { const k = KIND[id], M = mesher(), D = LOD[lod], c = new THREE.Color(), bark = c.set(o.bark).toArray(), { P, PA, N, cnt, kid, rad, L, U, seed } = S, { R, H } = k;
  // wood: from each fork the thickest child carries on, the others begin a limb of their own
  const heads = [0]; for (let i = 1; i < N; i++) if (PA[i] >= 0 && kid[PA[i]] !== i) heads.push(i);
  const bole = lod === 0 ? nearBole(S, o) : null;
  const at = bole ? bole.point : i => A3(P, i);
  for (const h of heads) {
    if (rad[h] < D.cut) continue;
    const pts = [], rr = [];
    if (h) {
      // Bury the first ring inside the parent even in the grooves of
      // fluted wood. The next ring retains the branch collar.
      pts.push(at(PA[h]));
      rr.push(Math.min(S.wood[PA[h]] * (bole ? .66 : .8), rad[h] * 1.3));
    }
    let i = h, n = 0;
    while (i >= 0) {
      const end = kid[i] < 0 || rad[kid[i]] < D.cut * .8;
      if (n % D.step === 0 || end) { pts.push(at(i)); rr.push(end ? rad[i] * .6 : S.wood[i]); }
      n++;
      if (end) break;
      i = kid[i];
    }
    if (pts.length < 2) continue;
    const q = rr[1];
    const sides = h === 0 ? (o.flute ? 16 : 11) : q > .1 ? 8 : q > .045 ? 6 : q > .018 ? 4 : 3;
    const flute = h === 0 && !o.bottle && lod < 2 ? o.flute || .07 : 0;
    tube(M, pts, rr, Math.max(3, Math.round(sides * D.side)), bark, flute, bole);
  }
  if (lod < 2) { const r = rng(seed + 99); if (o.roots) for (let i = 0, n = Math.round(7 * o.roots); i < n; i++) { const a = i * 6.2832 / n + r() * 0.7, l = o.tr * (.78 + 1.16 * r()), b = r() - 0.5; tube(M, [[Math.cos(a) * o.tr * 0.7, 0.3, Math.sin(a) * o.tr * 0.7], [Math.cos(a) * (o.tr + l * 0.25), 0.07, Math.sin(a) * (o.tr + l * 0.25)], [Math.cos(a + b * 0.4) * (o.tr + l * 0.65), 0.02, Math.sin(a + b * 0.4) * (o.tr + l * 0.65)], [Math.cos(a + b * 0.7) * (o.tr + l), -0.05, Math.sin(a + b * 0.7) * (o.tr + l)]], [o.tr * 0.4, o.tr * 0.27, o.tr * 0.15, 0.02], 5, bark); }
    if (o.air) {
      const q = [0.62, 0.52, 0.42].map((v, i) => v * bark[i] / bark[0] * 0.55);
      for (let i = 0; i < (lod ? 5 : 16); i++) {
        let j = S.main[i % S.main.length];
        for (let b = Math.floor(r() * 5); b > 0 && PA[j] > S.m; b--) j = PA[j];
        const p = at(j), len = Math.min(p[1] - 1.9, .35 + 1.5 * r() * r());
        if (len < .2) continue;
        // Short, uneven strands descend from different sides of the limb.
        // Keep the old random stream so each tree retains its own root set.
        const w = r(), a = seed + i * 2.4, dx = Math.cos(a), dz = Math.sin(a);
        const d = Math.min(.064, S.wood[j] * .54), x = p[0] + dx * d, z = p[2] + dz * d;
        const h = len * (.74 + .26 * w), bend = Math.min(h * .1, .016 + .03 * w);
        const radius = .008 + .005 * h3(i, seed, 9);
        tube(M, [[x,p[1],z], [x + dx * bend,p[1] - h * (.38 + .2 * w),z + dz * bend],
          [x + (dx + dz) * bend * .54,p[1] - h,z + (dz - dx) * bend * .54]],
          [radius, radius * .6, radius * .13], 3, q);
      }
      if (!lod) for (let i = 0; i < 5; i++) {
        // The fig's buttresses merge into the actual leaning trunk.
        const a = r() * 6.28, b = a + .5 + r() * .5, t = o.tr;
        const [x,y,z] = at(S.m), inset = S.wood[S.m] * .42;
        tube(M, [[Math.cos(a) * t * 1.35, -.045, Math.sin(a) * t * 1.35],
          [x * .08 + Math.cos(a) * t * .98, y * .3, z * .08 + Math.sin(a) * t * .98],
          [x * .44 + Math.cos((a + b) / 2) * t * .89, y * .66, z * .44 + Math.sin((a + b) / 2) * t * .89],
          [x + Math.cos(b) * inset, y, z + Math.sin(b) * inset]],
          [t * .26, t * .22, t * .18, t * .09], 5, bark);
      }
    }
  }
  if (o.bottle) { const f = [[0, 0.5], [0.4, 0.46], [1.2, 0.58], [2.1, 0.56], [3.1, 0.4], [S.forkY, 0.3]]; tube(M, f.map(([y]) => [0, y, 0]), f.map((p) => p[1]), lod ? 8 : 13, c.set(0x8f8a70).toArray(), 0.05); if (!lod) for (let i = 0; i < 80; i++) { const y = 0.3 + 3.3 * h3(i, 1, 9), a = h3(i, 2, 9) * 6.28; let r = 0.5; for (let j = 0; j + 1 < f.length; j++) if (y >= f[j][0]) r = f[j][1] + (f[j + 1][1] - f[j][1]) * (y - f[j][0]) / (f[j + 1][0] - f[j][0]); tube(M, [[Math.cos(a) * r * 0.96, y, Math.sin(a) * r * 0.96], [Math.cos(a) * (r + 0.09), y + 0.02, Math.sin(a) * (r + 0.09)]], [0.035, 0.003], 3, [0.16, 0.13, 0.09]); } }
  // leaves: on the last joints of the twigs
  const E = []; for (let i = S.m + 1; i < N; i++) if (cnt[i] <= 2 && (P[i * 3 + 1] > S.forkY + 0.5 || Math.hypot(P[i * 3], P[i * 3 + 2]) > R * 0.22)) E.push(i); const hsl = {}, mx = {}, hue = L.map((_, i) => [h3(seed, i, 1), h3(seed, i, 2), h3(seed, i, 3)]); c.set(o.leaf).getHSL(hsl); if (o.mix) new THREE.Color(o.mix[0]).getHSL(mx);
  const n = Math.round(o.n * D.cards), cy = (U + H) / 2, sy = (H - U) / 2, bare = o.cell === 5;
  for (let i = 0; i < n; i++) { const e = E[Math.floor(h3(i, seed, 11) * E.length)], q = A3(P, e), pa = A3(P, PA[e]), t = h3(i, seed, 12), p = [pa[0] + (q[0] - pa[0]) * t, pa[1] + (q[1] - pa[1]) * t, pa[2] + (q[2] - pa[2]) * t]; let b = 0, bd = 1e9;
    for (let j = 0; j < L.length; j++) {
      const l = L[j], dx = p[0] - l[0], dy = (p[1] - l[1]) * 1.3, dz = p[2] - l[2], reach = bd * l[3];
      if (dx*dx + dy*dy + dz*dz > reach*reach*1.000001) continue;
      const d = Math.hypot(dx, dy, dz) / l[3];
      if (d < bd) { bd = d; b = j; }
    }
    const l = L[b], out = unit([(p[0] - l[0]) / l[3], (p[1] - l[1]) / l[4], (p[2] - l[2]) / l[3]]), tw = unit(sub(q, pa)), a = h3(i, seed, 13) * 6.2832, u = h3(i, seed, 14) * 2 - 1, s = Math.sqrt(1 - u * u), dir = [tw[0] * 0.55 + out[0] * 0.4 + Math.cos(a) * s * 0.75, (tw[1] * 0.55 + out[1] * 0.4 + u * 0.75) * (1 - 0.6 * o.lie) - o.hang, tw[2] * 0.55 + out[2] * 0.4 + Math.sin(a) * s * 0.75], w = o.card * D.size * (0.72 + 0.56 * h3(i, seed, 15));
    const rr = Math.hypot(p[0], p[2]) / R, du = unit(dir), low = p[1] + Math.min(0, du[1]) * w - w * 0.2 * (1 - o.lie); if (low < U && rr > 0.28) { const up = U - low; p[1] += up; } if (p[1] + Math.max(0, du[1]) * w > H + 0.25) p[1] -= p[1] + Math.max(0, du[1]) * w - H - 0.25;
    const cr = unit([p[0] / R, (p[1] - cy) / sy + 0.35, p[2] / R]), on = [out[0] * 0.6 + cr[0] * 0.5 + (h3(i, 5, seed) - 0.5) * 0.5, out[1] * 0.6 + cr[1] * 0.5 + (h3(i, 6, seed) - 0.5) * 0.5 + 0.12, out[2] * 0.6 + cr[2] * 0.5 + (h3(i, 7, seed) - 0.5) * 0.5];
    const deep = Math.min(1, bd * 0.75), top = Math.min(1, Math.max(0, (p[1] - U) / (H - U))), sh = (0.62 + 0.38 * deep) * (0.78 + 0.22 * top), f = hue[b], y = h3(i, seed, 16), young = Math.pow(h3(i, seed, 17), 3) * deep; // new leaves are paler and stand outside
    let hh = hsl.h + (f[0] - 0.5) * 0.04 + (y - 0.5) * 0.035 - young * 0.03, ss = hsl.s * (0.74 + 0.22 * f[1]) * (0.86 + 0.24 * y), ll = hsl.l * (0.84 + 0.34 * f[2]) * (0.86 + 0.28 * y + 0.5 * young) * sh * 1.2; if (o.mix && h3(i, seed, 18) < o.mix[1] * (0.4 + 1.2 * f[1])) { hh = mx.h; ss = mx.s; ll = mx.l * sh * (0.8 + 0.5 * y); } c.setHSL(hh, Math.min(1, ss), Math.min(0.85, ll));
    const flat = (h3(i, seed, 19) - 0.5) * (o.lie > 0.7 ? 1.0 : 3.14 * (1 - o.lie * 0.6)); spray(M, p, dir, flat, w, w * (o.wide || 1), bare && h3(i, seed, 18) >= 0.3 ? 5 : o.cell === 5 ? 15 : o.cell, [c.r, c.g, c.b], on); }
  const ball = (p, r, hex) => { c.set(hex); const O = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [-1, 0, 0], [0, -1, 0], [0, 0, -1]].map((d) => M.v([p[0] + d[0] * r, p[1] + d[1] * r, p[2] + d[2] * r], d, [c.r, c.g, c.b], -1, -1)); for (const [x, y, z] of [[0, 1, 2], [2, 1, 3], [3, 1, 5], [5, 1, 0], [2, 4, 0], [3, 4, 2], [5, 4, 3], [0, 4, 5]]) M.I.push(O[x], O[y], O[z]); };
  if (lod < 2) { const r = rng(seed + 5), any = () => A3(P, E[Math.floor(r() * E.length)]); if (o.berries) for (let i = 0; i < (lod ? 45 : 120); i++) { const p = any(); for (let j = 0; j < (lod ? 1 : 4); j++) ball([p[0] + (r() - 0.5) * 0.16, p[1] - 0.05 - r() * 0.16, p[2] + (r() - 0.5) * 0.16], lod ? 0.07 : 0.022, o.berries); }
    if (o.fruit) for (let i = 0; i < (lod ? 16 : 42); i++) { const p = any(); ball([p[0], Math.max(U + 0.05, p[1] - 0.06), p[2]], lod ? 0.05 : 0.036, o.fruit); } if (o.floss) for (let i = 0; i < 9; i++) { const p = any(); ball([p[0], p[1] - 0.2, p[2]], 0.09, 0xefe9dc); }
    if (o.pods && !lod) for (let i = 0; i < 26; i++) { const p = any(), a = r() * 6.28; p[1] = Math.max(p[1], U + 0.55); tube(M, [p, [p[0] + Math.cos(a) * 0.05, p[1] - 0.24, p[2] + Math.sin(a) * 0.05], [p[0] + Math.cos(a) * 0.02, p[1] - 0.46, p[2]]], [0.02, 0.028, 0.012], 3, [0.07, 0.035, 0.02]); } }
  return M.done(R, H, U); }

// ---- palms and cypress
function palm(id, form, lod) { const k = KIND[id], M = mesher(), r = rng(form * 31 + id * 7 + 1), hi = lod === 0, B = builder([1, 0.3, 0.13][lod]);
  if (id === 28) {
    const x=palmTrunk(B,3.48,.356,.29,0x80654f,(r()-.5)*.18,true,hi?11:7);
    fans(B,x,3.51,[39,22,13][lod],2.05+.25*r(),[0x637a40,0x4c703c,0x6c733d,0x51693d][form],
      [22,11,6][lod],1.15+.39*r());
  }
  else if (id === 1) { const x = palmTrunk(B, 12.6, 0.17, 0.115, 0x94867a, (r() - 0.5) * 0.7, hi, hi ? 10 : 5), skirt = [0.9, 2.6, 0.5, 4.6][form]; fans(B, x, 12.7, [26, 15, 9][lod], 1.5 + 0.25 * r(), 0x64813f, 0); // some are cleaned, some wear years of dead leaves
    fans(B, x, 12.62, 0, 1.35, 0x7d9c50, Math.round([26, 12, 6][lod] * (0.5 + skirt * 0.45)), skirt); }
  else { const x = palmTrunk(B, 7.7, 0.244, 0.189, 0x7d6b57, (r() - 0.5) * 0.5, hi, hi ? 11 : 6); pinnate(B, x, 7.75, [58, 26, 14][lod], 4.0 + 0.4 * r(), [0x536c48, 0x626f4c, 0x526640, 0x636e51][form], { seg: hi ? 8 : 4, dead: 0.86 + 0.1 * r(), wide: hi ? 0.79 : 1.23, curl: 0.19 + 0.1 * r() }); if (hi) { for (let i = 0; i < 5; i++) { const a = r() * 6.28; B.tube([[x, 7.6, 0], [x + Math.cos(a) * 0.55, 7.75, Math.sin(a) * 0.55], [x + Math.cos(a) * 0.85, 7.1, Math.sin(a) * 0.85]], [0.03, 0.04, 0.09], 0xa8803e, 5); } } }
  const g = B.done(); if (id === 1) { const p = g.attributes.position.array; for (let i = 1; i < p.length; i += 3) if (p[i] > 10.5) { const d = p[i] - 12.7; p[i] = 12.7 + d * (d > 0 ? 1.75 : 1.25); } } /* the surveyed palms are shorter and wider than the model: so that their heads are round, not flat */ M.take(g); return M.done(k.R,k.H,k.U); }
function cypress(form, lod) { const k = KIND[4], M = mesher(), r = rng(form * 17 + 3), c = new THREE.Color(), fat = 0.85 + 0.25 * r(), tip = 0.55 + 0.4 * r(); const wid = (t) => (Math.pow(Math.sin(Math.min(1, 0.16 + t * 0.8) * Math.PI), tip) * 0.86 + 0.04) * fat, sides = [9, 6, 5][lod], bump = (a, y) => 0.7 + 0.6 * n3(Math.cos(a) * 1.5 + form * 5, y * 0.75, Math.sin(a) * 1.5);
  tube(M, [[0, -0.05, 0], [0, 1.1, 0]], [0.17, 0.13], 7, c.set(0x6a5848).toArray()); const rows = []; for (let i = 0; i <= 9; i++) { const t = i / 9, y = 0.65 + t * 9.0, row = []; for (let j = 0; j <= sides; j++) { const a = (j % sides) / sides * 6.2832, q = wid(t) * 0.62 * bump(a, y); row.push(M.v([Math.cos(a) * q, y, Math.sin(a) * q], [Math.cos(a), 0.2, Math.sin(a)], [0.012, 0.022, 0.011], -1, -1)); } rows.push(row); } for (let i = 0; i < 9; i++) for (let j = 0; j < sides; j++) M.I.push(rows[i][j], rows[i + 1][j], rows[i][j + 1], rows[i][j + 1], rows[i + 1][j], rows[i + 1][j + 1]);
  const n = [760, 260, 90][lod], sz = [0.42, 0.7, 1.15][lod]; for (let i = 0; i < n; i++) { const t = Math.pow((i + 0.5) / n, 0.92), a = i * 2.39996, y = 0.6 + t * 8.9, q = wid(t) * bump(a, y) * (0.62 + 0.3 * h3(i, 1, form)), x = Math.cos(a), z = Math.sin(a), s = sz * (0.7 + 0.6 * h3(i, 2, form)), m = 0.6 + 0.65 * h3(i, 6, form) * bump(a, y); c.set(0x46663b).multiplyScalar(m); spray(M, [x * q, y, z * q], [x * 0.42 + (h3(i, 3, form) - 0.5) * 0.3, 1, z * 0.42 + (h3(i, 4, form) - 0.5) * 0.3], a + 1.57 + (h3(i, 5, form) - 0.5) * 1.6, s, s * 0.62, 13, [c.r, c.g, c.b], [x * 0.9, 0.3, z * 0.9]); }
  return M.done(k.R,k.H,k.U); }

export function* growTree(id, form) { // the three weights of one form; it pauses between them, so that the caller can spread the work
  const out = [], S = id === 1 || id === 2 || id === 4 || id === 28 ? null : skeleton(KIND[id], G[id], id * 41 + form * 7.13 + 1.5); if (S) yield;
  for (let l = 0; l < 3; l++) { out.push(S ? dress(id, G[id], S, l) : id === 4 ? cypress(form, l) : palm(id, form, l)); if (l < 2) yield; }
  return out; }

// ---- hedges, shrubs and bedding: a skin of small leaves (cell 6) over a solid inside, with leafy tips standing out of it on all sides, so that
// neither the faces nor the edges are flat. A hedge is a metre long, high and nearly so deep; a shrub fits a ball of that size. few: for the distance
function face3(d, n) { // the turn about d that lays a twig's flat side against a face with normal n
  X.set(...d).normalize(); Y.set(0, 1, 0).cross(X); if (Y.lengthSq() < 0.01) Y.set(1, 0, 0); Y.normalize(); Zc.crossVectors(X, Y); return Math.atan2(-(n[0] * Y.x + n[1] * Y.y + n[2] * Y.z), n[0] * Zc.x + n[1] * Zc.y + n[2] * Zc.z); }
// Each side, end and the crown use the same rounded profile. At their
// common edge position, colour and normal agree even across a UV seam.
// Keep the middle of the ends full so adjacent metre sections overlap.
function hedgeSurface(x, h, z) {
  const a = x ** 4, b = z ** 4, top = h ** 6;
  const wave = n3(2.1 * x + 3, 3 * h, 1.9 * z + 5) - .5;
  const w = .504 - a * (.044 * b + .012 * top);
  // Tuck the clipped face in at the roots, where low shoots still trail
  // out over the soil. Adjacent sections keep full width at their ends.
  const foot = (1 - h) ** 2;
  const depth = .34 + .053 * Math.sin(2.9*h) - .044 * top - .06*a + .046*wave
    - foot * (.043 - .068*wave - .012*x*z);
  const height = h * (.953 + .057 * wave - top * (.083 * b + .047 * a));
  const p = [x * w, height, z * depth];
  return [p, unit([a * x, .11 + 1.12 * top, b * z])];
}
function hedgeSkin(few, face) {
  const length = few ? 2 : 4, depth = few ? 2 : 3, rows = few ? 2 : 3;
  const up = v => v + .48 * v * (1 - v);
  for (const s of [-1, 1]) {
    face(length, rows, (u, v) => [...hedgeSurface(s * (2*u - 1), up(v), s), u, up(v)]);
    face(depth, rows, (u, v) => [...hedgeSurface(s, up(v), s * (1 - 2*u)), u, up(v)]);
  }
  face(length, depth, (u, v) => [...hedgeSurface(2*u - 1, 1, 1 - 2*v), u, v]);
}
function hedgeTwigs(few, tip, random, positions) {
  const first = positions.length;
  const grid = (across, rows, at) => {
    for (let i = 0; i < across; i++) for (let j = 0; j < rows; j++) {
      const u = (i + .08 + .84 * random()) / across;
      const v = (j + .08 + .84 * random()) / rows;
      const [x, h, z, axis] = at(2*u - 1, v);
      const [p, n] = hedgeSurface(x, h, z);
      // Keep the little stems lying against the face, easing the leaf
      // normals around the corners where they overlap the next face.
      tip(p, axis.map((v, k) => .78 * v + .22 * n[k]), i * 7 + j);
    }
  };
  for (const s of [-1, 1]) {
    grid(few ? 2 : 6, few ? 2 : 6, (x, h) => [x, .045 + .94*h, s, [0, 0, s]]);
    grid(few ? 1 : 3, few ? 1 : 4, (z, h) => [s, .045 + .94*h, z, [s, 0, 0]]);
  }
  grid(few ? 2 : 6, few ? 1 : 5, (x, v) => [x, 1, 2*v - 1, [0, 1, 0]]);

  // Pull only the protruding ends in, preserving the rounded edge of
  // the sprays instead of slicing a new flat face through the leaves.
  function fringe(x, limit, extra) {
    const d = Math.abs(x) - limit;
    return d <= 0 ? x : Math.sign(x) * (limit + extra * d / (extra + d));
  }
  for (let i = first; i < positions.length; i += 3) {
    positions[i] = fringe(positions[i], .485, .095);
    const h = positions[i + 1];
    positions[i + 1] = h < .05 ? .05 / (2 - h / .05) : fringe(h, 1, .077);
    positions[i + 2] = fringe(positions[i + 2], .395, .108);
  }
}
function clipped(round, few, o = {}) { const M = mesher(), c = new THREE.Color(), leaf = {}, r = rng(round ? 71 : 23), W = round ? 0.98 : 1.02, D = round ? 0.98 : 0.9, tall = round ? 1 : 1.4; /* a hedge is mostly set 1.2 to 1.7 m high: its twigs are made that much flatter, so that they do not hang like tassels */ new THREE.Color(o.leaf || 0x4b6f35).getHSL(leaf);
  const skin = (u, v) => [(2.02 + 0.96 * u) / 4, 1 - (1.98 - 0.96 * v) / 4], wob = (x, y, z) => 0.93 + 0.14 * n3(x * 4 + 3, y * 4, z * 4 + 5);
  const low = y => 1 - (round ? .4 : .316) * (1 - Math.min(1, y * 1.15)); // darker towards the ground
  const face = (nu, nv, at) => { const id = []; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const [p, n, u, v] = at(i / nu, j / nv), m = (round ? .95 : 1.13 * wob(...p)) * low(p[1]); c.setHSL(leaf.h, leaf.s * 0.9, leaf.l * 1.32); id.push(M.v(p, n, [c.r * m, c.g * m, c.b * m], ...skin(u, v))); } for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; M.I.push(id[a], id[b], id[a + 1], id[a + 1], id[b], id[b + 1]); } };
  if (round) face(few ? 7 : 10, few ? 4 : 6, (u, v) => { const a = u * 6.2832, e = -0.5 + v * 2.07, k = 0.86 * wob(Math.cos(a), e, Math.sin(a)), n = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)]; return [[n[0] * W / 2 * k, 0.45 + n[1] * 0.45 * k, n[2] * D / 2 * k], n, u < 0.5 ? u * 2 : 2 - u * 2, v]; });
  else hedgeSkin(few, face);
  const tip = (p, n, i) => { const w = (few ? 0.42 : 0.25) * (0.75 + 0.5 * r()) * (o.size || 1), a = r() * 6.2832, e = Math.cos(a), q = Math.sin(a), d = [n[0] * 0.5 + (Math.abs(n[0]) > 0.7 ? 0 : e), n[1] * 0.5 + 0.18 + (Math.abs(n[1]) > 0.7 ? 0 : q), n[2] * 0.5 + (Math.abs(n[0]) > 0.7 ? e : Math.abs(n[1]) > 0.7 ? q : 0)], y = r(), t = r(), m = low(p[1]) * (0.78 + 0.5 * y); let h = leaf.h + (t - 0.5) * 0.05, s = leaf.s * (0.78 + 0.3 * t), l = leaf.l * 1.36, cell = i % 3 ? 8 : 15; if (o.mix && r() < o.mix[1]) { const q = c.set(o.mix[0]).getHSL({}); h = q.h; s = q.s; l = q.l * 1.2; cell = 14; }
    c.setHSL(h, Math.min(1, s), Math.min(0.9, l)); const f = Math.max(0.02, p[1] * tall), b0 = M.P.length; spray(M, [p[0] - n[0] * w * 0.1 - d[0] * w * 0.4, Math.max(0.03, f - n[1] * w * 0.1 - d[1] * w * 0.4), p[2] - n[2] * w * 0.1 - d[2] * w * 0.4], d, face3(d, n) + (r() - 0.5) * (round ? 1.5 : .9), w, w, cell, [c.r * m, c.g * m, c.b * m], [n[0] * 0.8 + (r() - 0.5) * 0.7, n[1] * 0.8 + 0.25 + (r() - 0.5) * 0.4, n[2] * 0.8 + (r() - 0.5) * 0.7]); for (let q = b0 + 1; q < M.P.length; q += 3) M.P[q] /= tall; };
  if (round) { const n = few ? 16 : 74; for (let i = 0; i < n; i++) { const a = i * 2.39996 + r(), y = -0.35 + 1.33 * (i + 0.5) / n, s = Math.sqrt(1 - Math.min(1, y * y)), k = 0.86 + 0.14 * r(); tip([Math.cos(a) * s * W / 2 * k, 0.45 + y * 0.45 * k, Math.sin(a) * s * D / 2 * k], [Math.cos(a) * s, y, Math.sin(a) * s], i); } }
  else hedgeTwigs(few, tip, r, M.P);
  return M.done(); }
// Rosemary-like sprays rise from a shared woody base. A second form
// trails over the surface in short radial stems, with a few tiny florets.
// Reuse the scanned sheet and its depth shader, no extra texture fetch.
export function herbForm(trailing=false) {
  const M=mesher(),r=rng(trailing?195:276),n=trailing?10:13;
  for(let j=0;j<n;j++){
    const a=2.39996*j+.32*r(),x=Math.cos(a),y=Math.sin(a),s=.58+.42*r();
    const wide=(trailing?.434:.286)*s*(1-.54*(j%5===0));
    const top=(trailing?.197:.8)*(.63+r()*.34)*(j%5===0?1.12:.93);
    const A=[x*wide*.09,0,y*wide*.09],B=[x*wide*.41,top*.44,y*wide*.41];
    const normal=[x*.71,.75,y*.71];
    const k=M.v([A[0]-.011*y,-.012,A[2]+.011*x],normal,[.061,.081,.02],-1,-1);
    M.v([A[0]+.011*y,-.012,A[2]-.011*x],normal,[.067,.082,.029],-1,-1);
    M.v(B,normal,[.093,.116,.054],-1,-1);
    M.I.push(k,k+1,k+2);
    const leaf=[.065+.074*r(),.142+.109*r(),.043+.045*r()];
    for(let side=0;side<2;side++){
      const start=side?B:A,reach=side?.65:.55;
      const dest=[x*wide*(side?1:.52),top*(side?1:.55),y*wide*(side?1:.52)];
      const dir=dest.map((v,i)=>v-start[i]),length=Math.hypot(...dir);
      spray(M,start,dir,a+.76*r()+side,length*1.23,(trailing?.206:.181)*(.78+reach*r()),trailing?8:15,
        leaf,normal);
    }
    if(trailing&&j%4===2)spray(M,[x*wide*.87,top*.78,y*wide*.87],[x*.2,1,y*.2],
      a,.085,.095,14,[.54,.305,.095],normal);
  }
  for(let i=0;i<M.P.length;i+=3){
    const r=Math.hypot(M.P[i],M.P[i+2]);
    if(r>.507){M.P[i]*=.507/r;M.P[i+2]*=.507/r;}
    M.P[i+1]=Math.max(-.012,M.P[i+1]*(trailing?3.4:1.04));
  }
  return M.done();
}
function blades() { // a clump of narrow arching leaves, as of dietes and lomandra; coloured by the copy
  const P = [], N = [], C = [], r = rng(5); for (let i = 0; i < 30; i++) { const a = i * 2.39996, c = Math.cos(a), s = Math.sin(a), lean = 0.12 + 0.62 * r() * (i / 30 + 0.3), z = 0.95 - 0.45 * lean * r(), w = 0.011 + 0.008 * r(), b = 0.1 * r(), v = 0.6 + 0.5 * r(), at = (t, q) => { const d = b + lean * t * t, y = z * (t * 1.5 - 0.62 * t * t * (0.6 + lean)); return [c * d - s * w * q, Math.max(0, y), s * d + c * w * q]; };
    for (const [t0, t1] of [[0, 0.5], [0.5, 0.85], [0.85, 1]]) { const k = (t) => (t === 1 ? 0 : 1), A = at(t0, k(t0)), B = at(t0, -k(t0)), D = at(t1, k(t1)), E = at(t1, -k(t1)); for (const [p, t] of t1 === 1 ? [[A, t0], [B, t0], [D, t1]] : [[A, t0], [B, t0], [D, t1], [D, t1], [B, t0], [E, t1]]) { const m = v * (0.4 + 0.75 * t); P.push(...p); N.push(c * 0.45, 0.85, s * 0.45); C.push(m, m, m); } } }
  const g = new THREE.BufferGeometry(); for (const [k, a] of [['position', P], ['normal', N], ['color', C]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3)); return g; }
export const plants = () => ({ rosemary:herbForm(false), mat:herbForm(true), low: clipped(1, 1, { leaf: 0x4a6a34, size: 0.8 }), blades: blades(), hedge: clipped(0, 0), hedgeFar: clipped(0, 1), shrub: clipped(1, 0), shrubFar: clipped(1, 1), flower: (hex) => clipped(1, 0, { leaf: 0x55793b, mix: [hex, 0.34], size: 0.8 }) });

// ---- the pictures of leafy twigs, cells 8 to 15 of the leaf sheet (rows 3 and 4). im: scanned leaves, 15 side by side, stalk down
export function sprayCells(x, S, im) { const R = (i, k) => h3(i, k, 8.1), T = [0.52, 0.68, 0.84, 1, 1.16].map((t) => { const c = document.createElement('canvas'); c.width = 1920; c.height = 256; const g = c.getContext('2d'); g.drawImage(im, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = t < 1 ? `rgba(16,20,14,${1 - t})` : `rgba(255,255,236,${t - 1})`; if (t !== 1) g.fillRect(0, 0, 1920, 256); return c; });
  const cell = (c, fn) => { x.save(); x.beginPath(); x.rect((c % 4) * S + 3, (c >> 2) * S + 3, S - 6, S - 6); x.clip(); x.translate((c % 4) * S, (c >> 2) * S); x.lineCap = 'round'; fn(); x.restore(); };
  const leaf = (px, py, a, l, w, id) => { const k = Math.floor(R(id, 41) * 14.99); x.save(); x.translate(px, py); x.rotate(a + Math.PI / 2); x.drawImage(T[Math.min(4, Math.floor(R(id, 42) * 5))], k * 128, 0, 128, 256, -l * w / 2, -l, l * w, l); x.restore(); };
  const line = (a, b, c, d, w, s) => { x.strokeStyle = s; x.lineWidth = w; x.beginPath(); x.moveTo(a, b); x.lineTo(c, d); x.stroke(); };
  // a twig from the left edge with side twigs, leaves turn about it. l leaf length, w its width to length, gap between leaves (all of S)
  const twig = (c, l, w, gap, arms, seed, o = {}) => cell(c, () => { const L = [], go = (px, py, a, len, th, d, id) => { const n = Math.max(3, Math.round(len / gap)); let cx = px, cy = py; for (let i = 1; i <= n; i++) { a += (R(id + i, 1 + seed) - 0.5) * 0.24; const nx = cx + Math.cos(a) * len / n, ny = cy + Math.sin(a) * len / n; line(cx * S, cy * S, nx * S, ny * S, Math.max(1.3, S * th * (1 - 0.6 * i / n)), 'rgb(104,94,72)'); cx = nx; cy = ny; const s = i % 2 ? 1 : -1;
        if (d < 1 && i < n && i % Math.max(1, Math.round(n / arms)) === 0) go(cx, cy, a + s * (0.6 + 0.35 * R(id + i, 2)), len * (0.5 + 0.12 * R(id + i, 3)) * (1 - 0.4 * i / n), th * 0.6, 1, id * 7 + i * 13); if (d || i > n * 0.15) for (const q of i === n ? [0, 0.75, -0.75] : o.pair ? [1, -1] : [s]) L.push([cx, cy, a + q * (0.62 + 0.55 * R(id + i, 5)), l * (0.72 + 0.5 * R(id + i, 6 + q)), id * 31 + i * 5 + q]); } };
    go(0.01, 0.5, 0, 0.84, 0.011, 0, 1); go(0.03, 0.5, 0.5, 0.5, 0.007, 1, 60); go(0.03, 0.5, -0.5, 0.5, 0.007, 1, 90); L.sort((a, b) => R(a[4], 9) - R(b[4], 9)); for (const [px, py, a, le, id] of L) { const ex = px + Math.cos(a) * le, ey = py + Math.sin(a) * le; if (ex > 0.985 || ey < 0.015 || ey > 0.985) continue; leaf(px * S, py * S, a, le * S, w * (0.5 + 0.5 * R(id, 7)), id); } });
  twig(8, 0.125, 0.5, 0.05, 6, 1); twig(9, 0.135, 0.2, 0.034, 6, 2, { pair: 1 }); twig(12, 0.2, 0.84, 0.1, 5, 3); twig(15, 0.15, 0.58, 0.062, 5, 4);
  const stroke = (px, py, a, l, w, t) => { x.save(); x.translate(px, py); x.rotate(a); const v = 84 + 100 * t; x.fillStyle = `rgb(${v * 0.97 | 0},${v | 0},${v * 0.92 | 0})`; x.beginPath(); x.ellipse(l / 2, 0, l / 2, w / 2, 0, 0, 6.2832); x.fill(); x.restore(); };
  cell(10, () => { for (const [k, a0, len, y0] of [[1, -0.74, 0.68, 0.49], [2, 0.7, 0.66, 0.51], [3, -0.27, 0.84, 0.5], [4, 0.2, 0.92, 0.5]]) { let px = 0.01, py = y0, a = a0; const n = 15; for (let i = 1; i <= n; i++) { const q = i / n; a += (a0 > 0 ? -1 : 1) * 0.012; const nx = px + Math.cos(a) * len / n, ny = py + Math.sin(a) * len / n; line(px * S, py * S, nx * S, ny * S, S * 0.006 * (1.2 - q), 'rgb(168,164,110)'); px = nx; py = ny; if (q < 0.2) continue; const pl = 0.118 * Math.sin((0.2 + 0.74 * q) * Math.PI); // feathers of feathers
        for (const s of [-1, 1]) { const b = a + s * (1.12 - 0.3 * q), t = 0.35 + 0.6 * R(k * 40 + i, 11 + s), m = Math.round(pl / 0.0135); line(px * S, py * S, (px + Math.cos(b) * pl) * S, (py + Math.sin(b) * pl) * S, 1.3, 'rgb(150,150,96)'); for (let j = 1; j <= m; j++) for (const e of [-1, 1]) stroke((px + Math.cos(b) * pl * j / m) * S, (py + Math.sin(b) * pl * j / m) * S, b + e * 1.05, S * 0.0165, S * 0.0062, Math.min(1, t + 0.12 * e * s)); } } } });
  cell(11, () => { for (const [k, a0, len] of [[1, -0.8, 0.58], [2, 0.78, 0.58], [3, -0.4, 0.74], [4, 0.38, 0.76], [5, 0, 0.88]]) { let px = 0.01, py = 0.5, a = a0; const n = 10; for (let i = 1; i <= n; i++) { a += (R(k, i) - 0.5) * 0.1; const nx = px + Math.cos(a) * len / n, ny = py + Math.sin(a) * len / n; line(px * S, py * S, nx * S, ny * S, S * 0.005, 'rgb(150,140,96)'); px = nx; py = ny; if (i < 3) continue; for (const s of i === n ? [-0.5, 0.5, 0] : [-1, 1]) leaf(px * S, py * S, a + s * (1.0 + 0.25 * R(k * 9 + i, s + 4)), S * (0.088 + 0.03 * R(k + i, 5)), 0.5 * (0.6 + 0.4 * R(i, k)), k * 50 + i * 4 + s); } } }); // feather leaves with oval leaflets
  cell(13, () => { const go = (px, py, a, len, d, id) => { const n = Math.max(4, Math.round(len / 0.03)); for (let i = 1; i <= n; i++) { px += Math.cos(a) * len / n; py += Math.sin(a) * len / n; a += (R(id + i, 3) - 0.5) * 0.14; stroke((px - 0.02) * S, py * S, a, S * 0.05, S * (0.026 - 0.006 * d), 0.25 + 0.65 * R(id + i, 7)); if (d < 2) for (const s of [-1, 1]) if (R(id + i, 5 + s) < (d ? 0.6 : 0.95)) go(px, py, a + s * (0.42 + 0.2 * R(id + i, 8)), len * 0.4 * (1 - 0.55 * i / n), d + 1, id * 5 + i * 3 + s); } }; go(0.01, 0.5, 0, 0.92, 0, 1); }); // scale-leaved sprays of cypress
  twig(14, 0.105, 0.8, 0.04, 6, 6);
  x.save(); x.beginPath(); x.rect(2 * S, S, S, S); x.clip(); x.fillStyle = 'rgb(48,52,40)'; x.fillRect(2 * S, S, S, S); x.translate(2 * S, S); for (let i = 0; i < 1500; i++) { const k = i / 1500, px = R(i, 51), py = R(i, 52); x.globalAlpha = 1; leaf(px * S, py * S, R(i, 53) * 6.2832, S * (0.045 + 0.03 * R(i, 54)), 0.62 * (0.5 + 0.5 * R(i, 55)), i + 900); if (i % 300 === 299 && k < 0.85) { x.fillStyle = 'rgba(20,24,16,0.34)'; x.fillRect(0, 0, S, S); } } x.restore(); } // cell 6: the closed face of a clipped hedge, deeper leaves darker
