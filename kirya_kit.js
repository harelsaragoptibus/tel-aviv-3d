import { landmarkArrays } from './mesh-arrays.mjs?v=143';
import { finishBounds } from './geometry-steps.mjs?v=143';
// Small parts kit for kirya.js: a triangle collector that works in map metres (x east, y north, z up) and the street
// furniture photographed in the Landmark and Sarona squares, each piece drawn from simple solids.
import * as THREE from 'three';
export const fr = (x) => x - Math.floor(x), rnd = (n) => fr(Math.sin(n * 127.1 + 11.7) * 43758.5453);
const cache = new Map(), rgb = (h) => { let c = cache.get(h); if (!c) { const k = new THREE.Color(h); cache.set(h, (c = [k.r, k.g, k.b])); } return c; };
export class Bag { // triangles with a colour each
  constructor() { this.p = []; this.c = []; }
  tri(a, b, c, h) { const k = rgb(h); for (const q of [a, b, c]) this.p.push(q[0], q[2], -q[1]); this.c.push(k[0], k[1], k[2]); }
  quad(a, b, c, d, h) { this.tri(a, b, c, h); this.tri(a, c, d, h); }
  hexa(b, t, h, skip = '') { for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad(b[i], b[j], t[j], t[i], h); } if (!skip.includes('t')) this.quad(t[0], t[1], t[2], t[3], h); if (!skip.includes('b')) this.quad(b[3], b[2], b[1], b[0], h); }
  box(x, y, z, w, d, hh, h, yaw = 0, skip = 'b') { const c = Math.cos(yaw), s = Math.sin(yaw), P = (u, v, k) => [x + u * c - v * s, y + u * s + v * c, k], a = w / 2, b = d / 2; this.hexa([P(-a, -b, z), P(a, -b, z), P(a, b, z), P(-a, b, z)], [P(-a, -b, z + hh), P(a, -b, z + hh), P(a, b, z + hh), P(-a, b, z + hh)], h, skip); }
  bar(a, b, w, d, h, out = null) { // a beam between two points in space; out = the direction its depth d looks
    const D = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), O = out ? new THREE.Vector3(...out) : Math.abs(D.z) > .9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1), S = new THREE.Vector3().crossVectors(D, O).normalize(); O.crossVectors(S, D).normalize();
    const P = (q, i, j) => [q[0] + S.x * i * w / 2 + O.x * j * d / 2, q[1] + S.y * i * w / 2 + O.y * j * d / 2, q[2] + S.z * i * w / 2 + O.z * j * d / 2];
    this.hexa([P(a, -1, -1), P(a, 1, -1), P(a, 1, 1), P(a, -1, 1)], [P(b, -1, -1), P(b, 1, -1), P(b, 1, 1), P(b, -1, 1)], h); }
  prism(p, z0, z1, h, top = h) { const n = p.length; for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n]; this.quad([a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1], h); } if (top !== null) this.cap(p, z1, top); }
  cap(p, z, h) { for (const t of THREE.ShapeUtils.triangulateShape(p.map((q) => new THREE.Vector2(q[0], q[1])), [])) this.tri([...p[t[0]], z], [...p[t[1]], z], [...p[t[2]], z], h); }
  cyl(x, y, z0, z1, r0, r1, h, n = 8, top = h) { const P = (i, r, z) => [x + Math.cos(i / n * 6.2832) * r, y + Math.sin(i / n * 6.2832) * r, z]; for (let i = 0; i < n; i++) { this.quad(P(i, r0, z0), P(i + 1, r0, z0), P(i + 1, r1, z1), P(i, r1, z1), h); if (top !== null) this.tri([x, y, z1], P(i, r1, z1), P(i + 1, r1, z1), top); } }
  // Keep one colour per face. Normals and vertex colours only exist
  // while this group is visible to the camera or the shadow pass.
  page(mat, cast, stream, sink, enabled) {
    const p = new THREE.Float32BufferAttribute(this.p, 3);
    const c = new Float32Array(this.c);
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', p);
    shape.computeBoundingSphere();
    shape.computeBoundingBox();
    const m = new THREE.Mesh(undefined, mat);
    // Freestanding fences, stalls, lamps and plants stand on their own
    // plot. They must not inherit the nearest adjoining house elevation.
    m.userData.kind='grounds';
    m.castShadow = cast;
    m.receiveShadow = true;
    m.raycast = () => {};
    const box = shape.boundingBox.clone();
    box.min.y -= 12;
    box.max.y += 8;
    function* finish({ pos, color, normal }) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.BufferAttribute(color, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
      // Reuse the exact unpadded bounds unless the station pass moves a point.
      g.boundingBox = shape.boundingBox.clone();
      const correction = sink(g);
      if (correction?.next && !(yield* correction)) {
        g.boundingSphere = shape.boundingSphere.clone();
        return g;
      }
      return yield* finishBounds(g);
    }
    stream.add(m, box, function* () {
      // Only adjust a copy. A worker already receives its own structured clone.
      return yield* finish(yield* landmarkArrays({ pos:p.array.slice(), c }));
    }, null, enabled, null, { task:'landmark', input:() => ({ pos:p.array, c }), finish });
    return { m, sphere:shape.boundingSphere };
  }
}
export const COL = { steel: 0x2b2f33, wood: 0xa8703f, wood2: 0x96603a, corten: 0x4a2622, corten2: 0x5a2f29, white: 0xe9ebec, stone: 0xcfc6b4, granite: 0x8d9094, soil: 0x4a382a, leafA: 0x4f7236, leafB: 0x688a44, leafC: 0x3d5e2e, black: 0x1d2022 };
// ---- furniture; all take a bag for hard parts (S), one for leaves (L), a place and a yaw (the way the front looks, 0 = east)
export function bench(S, x, y, yaw, len = 1.9, back = true) { // slatted timber on dark steel legs, as beside Landmark's pond
  const c = Math.cos(yaw), s = Math.sin(yaw), P = (f, l) => [x + f * c - l * s, y + f * s + l * c], n = Math.max(2, Math.round(len / 1.5));
  for (let i = 0; i < 5; i++) { const [a, b] = P(.2 - i * .1, 0); S.box(a, b, .43, .085, len, .035, i % 2 ? COL.wood : COL.wood2, yaw); }
  if (back) for (let i = 0; i < 4; i++) { const [a, b] = P(-.25 - i * .025, 0); S.box(a, b, .54 + i * .1, .03, len, .08, i % 2 ? COL.wood : COL.wood2, yaw); }
  for (let i = 0; i < n; i++) { const l = -len / 2 + .22 + (len - .44) * i / (n - 1), [a, b] = P(0, l); S.box(a, b, .38, .46, .05, .05, COL.steel, yaw); for (const f of [.17, -.2]) { const [q, r] = P(f, l); S.box(q, r, 0, .05, .05, .4, COL.steel, yaw); } if (back) { const [q, r] = P(-.28, l); S.box(q, r, .4, .04, .05, .52, COL.steel, yaw); } }
}
export function lounger(S, x, y, yaw) { const c = Math.cos(yaw), s = Math.sin(yaw), P = (f, z) => [x + f * c, y + f * s, z]; for (const [a, b] of [[P(.95, .2), P(-.15, .34)], [P(-.15, .34), P(-.85, .95)]]) S.bar(a, b, .62, .05, COL.wood); S.bar(P(.6, .05), P(-.4, .05), .5, .06, COL.steel); S.box(x, y, 0, .5, .5, .3, COL.steel, yaw); }
export function picnic(S, x, y, yaw) { const c = Math.cos(yaw), s = Math.sin(yaw), P = (f, l) => [x + f * c - l * s, y + f * s + l * c]; for (let i = 0; i < 6; i++) { const [a, b] = P(-.33 + i * .13, 0); S.box(a, b, .72, .115, 1.8, .04, i % 2 ? COL.wood : COL.wood2, yaw); } S.box(x, y, 0, .1, .1, .72, COL.steel); S.box(x, y, 0, .4, .4, .03, COL.steel); let q = P(-.95, 0); bench(S, q[0], q[1], yaw, 1.8, true); q = P(.9, -.5); S.box(q[0], q[1], .42, .4, .6, .05, COL.wood, yaw); S.box(q[0], q[1], 0, .3, .5, .42, COL.steel, yaw); q = P(.9, .5); S.box(q[0], q[1], .42, .4, .6, .05, COL.wood2, yaw); S.box(q[0], q[1], 0, .3, .5, .42, COL.steel, yaw); }
export function lamp(S, G, x, y, h = 4.4) { // Sarona's black post: a glass cone under a flat disc
  S.cyl(x, y, 0, .5, .11, .09, COL.black, 8); S.cyl(x, y, .5, h - .45, .055, .05, COL.black, 7); S.cyl(x, y, h - .5, h - .42, .16, .16, COL.black, 10); G.cyl(x, y, h - .42, h - .06, .1, .2, 0xfff3d8, 10, null); S.cyl(x, y, h - .06, h, .46, .4, COL.black, 14); }
export function bin(S, x, y) { S.cyl(x, y, 0, .85, .24, .26, COL.black, 12); S.cyl(x, y, .85, .9, .27, .24, 0x3a3e42, 12); }
export function bollard(S, x, y) { S.cyl(x, y, 0, .85, .075, .075, COL.steel, 8); S.cyl(x, y, .85, .92, .085, .06, 0x8b9094, 8); }
export function hoop(S, x, y, yaw) { const c = Math.cos(yaw), s = Math.sin(yaw), P = (l, z) => [x + l * c, y + l * s, z], A = [P(-.38, 0), P(-.38, .62), P(-.25, .78), P(.25, .78), P(.38, .62), P(.38, 0)]; for (let i = 0; i < 5; i++) S.bar(A[i], A[i + 1], .05, .05, 0x9aa0a4); }
export function stakes(S, x, y, sd = 0) { for (let i = 0; i < 3; i++) { const a = sd + i * 2.094, b = a + 2.094, p = [x + Math.cos(a) * .42, y + Math.sin(a) * .42], q = [x + Math.cos(b) * .42, y + Math.sin(b) * .42]; S.cyl(p[0], p[1], 0, 1.75, .045, .045, 0xb48a56, 6); S.bar([...p, 1.6], [...q, 1.6], .07, .04, 0xb48a56); } }
export function tuft(L, x, y, z, h, r, sd, hues = [COL.leafA, COL.leafB, COL.leafC], n = 9) { for (let i = 0; i < n; i++) { const a = i * 2.4 + sd, k = .5 + .5 * rnd(sd + i), w = .035 + .02 * k, bx = x + Math.cos(a) * r * .25, by = y + Math.sin(a) * r * .25, dx = Math.cos(a), dy = Math.sin(a), h1 = h * (.7 + .3 * k), c = hues[i % hues.length], m = [bx + dx * r * .45, by + dy * r * .45, z + h1 * .8], t = [bx + dx * r * k, by + dy * r * k, z + h1 * (.72 + .2 * k)]; L.tri([bx - dy * w, by + dx * w, z], [bx + dy * w, by - dx * w, z], m, c); L.tri([m[0] - dy * w, m[1] + dx * w, m[2]], [m[0] + dy * w, m[1] - dx * w, m[2]], t, c); } }
export function shrub(L, x, y, z, r, h, sd, hues = [COL.leafA, COL.leafB, COL.leafC]) { for (let i = 0; i < 46; i++) { const a = rnd(sd + i * 1.7) * 6.283, e = rnd(sd + i * 2.9), q = Math.sqrt(1 - e * e * .8) * r, cx = x + Math.cos(a) * q, cy = y + Math.sin(a) * q, cz = z + .08 + e * h, s = .1 + .07 * rnd(sd + i * 4.1), t = rnd(sd + i * 5.3) * 6.283, u = [Math.cos(t) * s, Math.sin(t) * s, s * (rnd(i + sd) - .3)], v = [-Math.sin(t) * s * .42, Math.cos(t) * s * .42, s * .36]; L.quad([cx - u[0], cy - u[1], cz - u[2]], [cx - v[0], cy - v[1], cz - v[2]], [cx + u[0], cy + u[1], cz + u[2]], [cx + v[0], cy + v[1], cz + v[2]], hues[i % hues.length]); } }
export function hedge(L, a, b, w = .7, h = 1, sd = 1) { // a clipped hedge: a dark core covered in leaves
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < .3) return; const ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len, yaw = Math.atan2(uy, ux); L.box((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0, len, w * .86, h * .94, 0x2f4a22, yaw);
  const n = Math.round(len * (w + 2 * h) * 9); for (let i = 0; i < n; i++) { const t = rnd(sd + i * 1.3) * len, q = rnd(sd + i * 2.7) * (w + 2 * h), side = q < h ? -1 : q > h + w ? 1 : 0, l = side ? side * w / 2 : q - h - w / 2, z = side ? (side < 0 ? q : q - h - w) : h, x = a[0] + ux * t - uy * l, y = a[1] + uy * t + ux * l, s = .11 + .06 * rnd(i + sd), r = rnd(sd + i * 3.9) * 6.28, e = rnd(i * 1.9 + sd) - .5; L.quad([x - Math.cos(r) * s, y - Math.sin(r) * s, z - s * e], [x + ux * s * .5, y + uy * s * .5, z - s * .6], [x + Math.cos(r) * s, y + Math.sin(r) * s, z + s * e], [x - ux * s * .5, y - uy * s * .5, z + s * .7], [COL.leafA, COL.leafC, 0x5d8040][i % 3]); } }
export function planter(S, L, r, h, col, sd, o = {}) { // a raised bed: r = [x0, y0, x1, y1]
  const [x0, y0, x1, y1] = r, t = .06, w = x1 - x0, d = y1 - y0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; if (w < .4 || d < .4) return;
  S.box(cx, y0 + t / 2, 0, w, t, h, col); S.box(cx, y1 - t / 2, 0, w, t, h, col); S.box(x0 + t / 2, cy, 0, t, d - 2 * t, h, col); S.box(x1 - t / 2, cy, 0, t, d - 2 * t, h, col); S.quad([x0 + t, y0 + t, h - .08], [x1 - t, y0 + t, h - .08], [x1 - t, y1 - t, h - .08], [x0 + t, y1 - t, h - .08], COL.soil);
  const n = Math.round(w * d * (o.dense || 1.5)); for (let i = 0; i < n; i++) { const x = x0 + .35 + rnd(sd + i * 1.1) * (w - .7), y = y0 + .35 + rnd(sd + i * 2.3) * (d - .7), k = rnd(sd + i * 3.1); if (k < .42) tuft(L, x, y, h - .1, .5 + k * .5, .42, sd + i); else shrub(L, x, y, h - .1, .3 + .22 * k, .32 + .32 * k, sd + i, k > .88 ? [0x7b5a78, COL.leafA, 0x8d6c86] : k > .7 ? [COL.leafB, 0x86a05c, COL.leafA] : undefined); }
}
export function sail(S, corners, zs, mast, col, dip = .9, n = 8) { // a tensioned cloth over a ring of corners, drawn to its centre
  const cx = corners.reduce((a, q) => a + q[0], 0) / corners.length, cy = corners.reduce((a, q) => a + q[1], 0) / corners.length, zc = mast ?? zs.reduce((a, b) => a + b, 0) / zs.length; const m = corners.length;
  for (let i = 0; i < m; i++) { const a = corners[i], b = corners[(i + 1) % m], za = zs[i % zs.length], zb = zs[(i + 1) % zs.length], E = (t, r) => { const k = 4 * t * (1 - t), ex = a[0] + (b[0] - a[0]) * t, ey = a[1] + (b[1] - a[1]) * t, ix = ex + (cx - ex) * .16 * k, iy = ey + (cy - ey) * .16 * k, z = za + (zb - za) * t; return [ix + (cx - ix) * r, iy + (cy - iy) * r, z + (zc - z) * r - Math.sin(r * Math.PI) * dip * .5]; };
    for (let j = 0; j < n; j++) for (let k = 0; k < 4; k++) S.quad(E(j / n, k / 4), E((j + 1) / n, k / 4), E((j + 1) / n, (k + 1) / 4), E(j / n, (k + 1) / 4), col); } }
