import {poolDetail, poolImage, poolBed} from './pool-optics.mjs?v=143';
// Drawing kit for Habima Square (habima.js): shapes in the square's own frame, and the materials they wear.
// Frame: u runs along the short side of the sunken garden (about east), v along its long side (about north), h up, metres.
// Origin and angle were read from the municipal aerial of 2022: the garden, the pool, the auditorium and the theatre share one grid.
import * as THREE from 'three';
import { LAYER, matU, MAT_GLSL } from './look.js?v=143';

export const O = [-1309.3, -1673.0], ANG = -13.3 * Math.PI / 180, CA = Math.cos(ANG), SA = Math.sin(ANG);
export const toMap = (u, v) => [O[0] + u * CA - v * SA, O[1] + u * SA + v * CA];
export const toSquare = (x, y) => { const a = x - O[0], b = y - O[1]; return [a * CA + b * SA, -a * SA + b * CA]; };
const f4 = (v) => Number(v).toFixed(4);
export const FRAME_GLSL = `vec2 sq(vec3 w){ vec2 d = vec2(w.x - ${f4(O[0])}, -w.z - ${f4(O[1])}); return vec2(d.x * ${f4(CA)} + d.y * ${f4(SA)}, -d.x * ${f4(SA)} + d.y * ${f4(CA)}); }`;
export const rnd = (a, b = 0, c = 0) => { const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return s - Math.floor(s); };
export const inside = (u, v, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [a, b] = p[i], [d, e] = p[j]; if ((b > v) !== (e > v) && u < (d - a) * (v - b) / (e - b) + a) c = !c; } return c; };
const area = (p) => { let s = 0; p.forEach((a, i) => { const b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; }); return s / 2; };

// what a face is made of
export const T = { PLAIN: 0, CLAD: 1, WOOD: 2, ROUGH: 3, STEEL: 4, ROOM: 5, ROOF: 6, SAND: 7, LAWN: 8, SOIL: 9, GLOW: 10, STONE: 11, FABRIC: 12, SIGN: 13, METAL: 14, FELT: 15, SHEET: 16, CARPET: 17, MEADOW: 18, FLAG: 19 };

const col = new THREE.Color();
export class Shape { // triangles with a colour, a kind and a place on the surface in metres
  constructor() { this.P = []; this.N = []; this.C = []; this.Q = []; this.T = []; this.k = [1, 1, 1]; this.t = 0; }
  as(c, t = T.PLAIN) { col.set(c); this.k = [col.r, col.g, col.b]; this.t = t; return this; }
  vert(p, n, q) { this.P.push(p[0], p[1], p[2]); this.N.push(n[0], n[1], n[2]); this.Q.push(q[0], q[1]); this.C.push(...this.k); this.T.push(this.t); }
  tri(a, b, c, qa, qb, qc, n) { if (!n) n = this.normal(a, b, c); this.vert(a, n, qa); this.vert(b, n, qb); this.vert(c, n, qc); }
  normal(a, b, c) { const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], p = c[0] - a[0], q = c[1] - a[1], r = c[2] - a[2], n = [y * r - z * q, z * p - x * r, x * q - y * p], l = Math.hypot(...n) || 1; return [n[0] / l, n[1] / l, n[2] / l]; }
  // a flat four-sided face, counter-clockwise from outside; q: surface coordinates, by default along the wall and up, or the plan
  quad(a, b, c, d, q, n) { const m = n || this.normal(a, b, c); if (!q) { const f = Math.abs(m[2]) > .7 ? (p) => [p[0], p[1]] : (() => { const l = Math.hypot(m[0], m[1]) || 1, tx = -m[1] / l, ty = m[0] / l; return (p) => [p[0] * tx + p[1] * ty, p[2]]; })(); q = [f(a), f(b), f(c), f(d)]; }
    this.tri(a, b, c, q[0], q[1], q[2], m); this.tri(a, c, d, q[0], q[2], q[3], m); return this; }
  flat(p, h, up = true) { const r = area(p) < 0 ? p.slice().reverse() : p; for (const f of THREE.ShapeUtils.triangulateShape(r.map((a) => new THREE.Vector2(a[0], a[1])), [])) { const [a, b, c] = (up ? f : [f[0], f[2], f[1]]).map((i) => [...r[i], h]); this.tri(a, b, c, a, b, c, [0, 0, up ? 1 : -1]); } return this; }
  prism(p, h0, h1, o = {}) { const r = area(p) < 0 ? p.slice().reverse() : p, n = r.length; for (let i = 0; i < n; i++) { if (o.open && o.open.includes(i)) continue; const a = r[i], b = r[(i + 1) % n]; this.quad([...a, h0], [...b, h0], [...b, h1], [...a, h1]); } if (o.top !== false) this.flat(r, h1); if (o.under) this.flat(r, h0, false); return this; }
  box(u0, v0, h0, u1, v1, h1, o = {}) { return this.prism([[u0, v0], [u1, v0], [u1, v1], [u0, v1]], h0, h1, { under: h0 > .3, ...o }); }
  turned(u, v, w, d, a, h0, h1, o = {}) { const c = Math.cos(a), s = Math.sin(a); return this.prism([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([p, q]) => [u + p * c - q * s, v + p * s + q * c]), h0, h1, { under: h0 > .3, ...o }); }
  bar(a, b, w, h) { const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1, d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l]; let s = [-d[1], d[0], 0]; const sl = Math.hypot(...s); s = sl < .01 ? [1, 0, 0] : s.map((v) => v / sl); const t = [d[1] * s[2] - d[2] * s[1], d[2] * s[0] - d[0] * s[2], d[0] * s[1] - d[1] * s[0]], P = (p, i, j) => [0, 1, 2].map((k) => p[k] + s[k] * i * w / 2 + t[k] * j * h / 2);
    for (const [i, j, m, n] of [[-1, 1, 1, 1], [1, -1, -1, -1], [1, 1, 1, -1], [-1, -1, -1, 1]]) this.quad(P(a, i, j), P(a, m, n), P(b, m, n), P(b, i, j), [[i, 0], [m, 0], [m, l], [i, l]].map(([p, q]) => [q, p * w / 2])); this.quad(P(a, -1, -1), P(a, 1, -1), P(a, 1, 1), P(a, -1, 1)); this.quad(P(b, 1, -1), P(b, -1, -1), P(b, -1, 1), P(b, 1, 1)); return this; }
  // a round body or part of one; r1 at the top; o.a0, o.a1 its ends, o.in: seen from inside, h1 may be a function of the angle
  drum(u, v, h0, h1, r0, r1 = r0, o = {}) { const { a0 = 0, a1 = Math.PI * 2, n = 32, top = true, under = false } = o, H = typeof h1 === 'function' ? h1 : () => h1, sl = (r0 - r1) / Math.max(.01, H(a0) - h0), g = Math.hypot(1, sl), s = o.in ? -1 : 1;
    for (let i = 0; i < n; i++) { const a = a0 + (a1 - a0) * i / n, b = a0 + (a1 - a0) * (i + 1) / n, P = (t, r, h) => [u + Math.cos(t) * r, v + Math.sin(t) * r, h], N = (t) => [Math.cos(t) / g * s, Math.sin(t) / g * s, sl / g * s], q = (t, h) => [t * Math.max(r0, r1), h], A = [P(a, r0, h0), P(b, r0, h0), P(b, r1, H(b)), P(a, r1, H(a))], M = [N(a), N(b), N(b), N(a)], K = [q(a, h0), q(b, h0), q(b, H(b)), q(a, H(a))]; for (const [i0, i1, i2] of s > 0 ? [[0, 1, 2], [0, 2, 3]] : [[0, 2, 1], [0, 3, 2]]) { this.vert(A[i0], M[i0], K[i0]); this.vert(A[i1], M[i1], K[i1]); this.vert(A[i2], M[i2], K[i2]); }
      if (top) { const c = [u, v, (H(a) + H(b)) / 2 * .5 + (H(a0) + H(a0 + Math.PI)) / 2 * .5]; if (typeof h1 === 'function') c[2] = (H(0) + H(Math.PI)) / 2; this.tri(c, A[3], A[2], c, A[3], A[2]); } if (under) this.tri([u, v, h0], A[1], A[0], [u, v], A[1], A[0]); } return this; }
  band(u, v, h, r0, r1, o = {}) { const { a0 = 0, a1 = Math.PI * 2, n = 32, up = true } = o; for (let i = 0; i < n; i++) { const a = a0 + (a1 - a0) * i / n, b = a0 + (a1 - a0) * (i + 1) / n, P = (t, r) => [u + Math.cos(t) * r, v + Math.sin(t) * r, h], q = [P(a, r0), P(a, r1), P(b, r1), P(b, r0)]; if (up) this.quad(...q); else this.quad(q[3], q[2], q[1], q[0]); } return this; } // a flat ring
  get size() { return this.T.length; }
  geometry() { const n = this.T.length, P = new Float32Array(n * 3), N = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const u = this.P[i * 3], v = this.P[i * 3 + 1], nu = this.N[i * 3], nv = this.N[i * 3 + 1], [x, y] = toMap(u, v); P[i * 3] = x; P[i * 3 + 1] = this.P[i * 3 + 2]; P[i * 3 + 2] = -y; N[i * 3] = nu * CA - nv * SA; N[i * 3 + 1] = this.N[i * 3 + 2]; N[i * 3 + 2] = -(nu * SA + nv * CA); }
    // positions relative to the square: single precision keeps its millimetres
    for (let i = 0; i < n; i++) { P[i * 3] -= O[0]; P[i * 3 + 2] += O[1]; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3)); g.setAttribute('aQ', new THREE.Float32BufferAttribute(this.Q, 2)); g.setAttribute('aT', new THREE.Float32BufferAttribute(this.T, 1)); g.computeBoundingSphere(); this.P = this.N = this.C = this.Q = this.T = []; return g; }
}

const put = (s, at, add) => { if (!s.includes(at)) return s; return s.replace(at, at + '\n' + add); };
const LINES = `
  float hl(float x, float p, float w){ float a = max(fwidth(x), 1e-5), d = abs(fract(x / p - 0.5) - 0.5) * p; return mix(clamp((w - d) / a + 0.5, 0.0, 1.0), 2.0 * w / p, smoothstep(0.3, 0.9, a / p)); } // a joint of half width w every p metres, never a shimmer
`;
const VARY = (sh) => { sh.vertexShader = 'attribute vec2 aQ; attribute float aT; varying vec2 vQ; flat varying float vT; varying vec3 vHW;\n' + put(sh.vertexShader, '#include <begin_vertex>', 'vQ = aQ; vT = aT; vHW = (modelMatrix * vec4(position, 1.0)).xyz;'); };

export function solidMaterial(ctx, uN) { // everything built: stone, painted concrete, wood, steel, rooms behind glass
  const m = new ctx.Lit({ vertexColors: true, roughness: .8, side: THREE.DoubleSide }); if (!ctx.lowq) m.envMapIntensity = .7;
  m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, matU, { uHN: uN }); VARY(sh);
    let s = `varying vec2 vQ; flat varying float vT; varying vec3 vHW; uniform float uHN; ${MAT_GLSL} ${FRAME_GLSL} ${LINES} float hR = 0.82, hE = 0.0, hM = 0.0; vec3 hB = vec3(0.0);
#ifdef GF_PLACE
      void gfWide(vec3 p, vec3 n, out float sky, out vec3 back){ if (int(vT + 0.5) != 1 || abs(n.y) > 0.5) { gfAt(p, n, sky, back); return; } vec3 b; float z; gfAt(p + n * 0.6, n, sky, b); gfAt(vec3(p.x, max(p.y, 21.0), p.z) + n * 0.6, n, z, back); } // on walls this long the light thrown back breaks off in steps low down (place.js takes the wall itself for one the sun is on): they take the even light of their upper half
#endif\n` + sh.fragmentShader;
    s = s.replace('#include <lights_fragment_end>', '#define gfAt gfWide\n#include <lights_fragment_end>');
    s = put(s, '#include <color_fragment>', `{ int t = int(vT + 0.5); vec3 c = diffuseColor.rgb, det, nr; float dist = length(vHW - hlEye), nr0 = 1.0 - smoothstep(18.0, 70.0, dist);
      if (t == 1) { // the theatre: white cladding in lying boards, a deep joint every 2.6 m
        float row = floor(vQ.y / 2.6), big = hl(vQ.y, 2.6, 0.022), fine = hl(vQ.y, 0.26, 0.004) * nr0, up = hl(vQ.x + row * 3.7, 7.4, 0.010);
        c *= 1.0 + (mH(vec2(row, floor((vQ.x + row * 3.7) / 7.4))) - 0.5) * 0.045 + (mV(vQ * vec2(0.22, 0.6)) - 0.5) * 0.05; c *= 1.0 - 0.34 * big - 0.12 * fine - 0.20 * up; c *= 1.0 - 0.05 * smoothstep(0.55, 0.9, mV(vec2(vQ.x * 1.9, vQ.y * 0.12))); /* rain has run down it */
        mSample(${LAYER.concrete}.0, vQ / 2.4, true, det, nr); c *= mix(vec3(1.0), det, 0.45); hR = 0.78; }
      else if (t == 2) { // decking: boards 14 cm wide, lengths of a few metres, each its own grey-brown
        float b = floor(vQ.y / 0.145), len = 2.4 + 1.6 * mH(vec2(b, 3.0)), sh0 = mH(vec2(b, 7.0)) * len, e = floor((vQ.x + sh0) / len), tone = mH(vec2(b, e)); float g = mV(vec2(vQ.x * 1.3 + tone * 40.0, vQ.y * 46.0)) * 0.6 + mV(vec2(vQ.x * 5.0, vQ.y * 120.0 + tone * 9.0)) * 0.4;
        c *= (0.74 + 0.46 * tone) * (1.0 + (g - 0.5) * 0.42 * nr0); c = mix(c, vec3(dot(c, vec3(0.34))) * vec3(1.03, 1.0, 0.95), 0.35 * mH(vec2(e, b + 5.0))); c *= 1.0 - 0.72 * hl(vQ.y, 0.145, 0.0055); c *= 1.0 - 0.6 * (1.0 - smoothstep(0.0, 0.012, abs(fract((vQ.x + sh0) / len) * len - 0.006))) * nr0; hR = 0.74; }
      else if (t == 3) { mSample(${LAYER.gravel}.0, vQ / 1.1, true, det, nr); c *= mix(vec3(1.0), vec3(dot(det, vec3(0.333))), 0.5); c *= 1.0 - 0.28 * hl(vQ.x, 9.45, 0.012) - 0.10 * smoothstep(0.5, 0.85, mV(vec2(vQ.x * 1.4, vQ.y * 0.3))); hR = 0.9; } // washed concrete
      else if (t == 4) { // weathering steel: runs and blooms of rust
        float a = mV(vQ * vec2(2.3, 0.7)), b = mV(vQ * 7.0 + 3.0), d = mV(vec2(vQ.x * 9.0, vQ.y * 0.8)); c *= 0.62 + 0.55 * a + 0.35 * (b - 0.5); c = mix(c, c * vec3(1.45, 1.05, 0.72), smoothstep(0.5, 0.85, d) * 0.6); mSample(${LAYER.concrete}.0, vQ / 1.7, true, det, nr); c *= mix(vec3(1.0), det, 0.8); hR = 0.68; hM = 0.25; }
      else if (t == 5) { { vec3 gn = normalize(cross(dFdx(vHW), dFdy(vHW))), gv = normalize(hlEye - vHW); float fc = abs(dot(gn, gv)); hB = c * vec3(1.0, 0.80, 0.56) * uHN * 0.72 * (0.30 + 0.70 * fc) * (0.82 + 0.18 * abs(gn.x)) * (0.75 + 0.25 * smoothstep(0.0, 12.0, vHW.y)); vec2 rp = sq(vHW); hB += c * vec3(1.0, 0.94, 0.84) * (1.0 - uHN) * (0.55 + 0.45 * fc) * (rp.x > -47.5 && rp.x < -42.0 && vHW.y > 6.9 && vHW.y < 13.3 && rp.y > 23.0 ? 0.95 : 0.16); /* the lamps of a hall burn by day too */ } { vec3 gd = normalize(cross(dFdx(vHW), dFdy(vHW))); c *= mix(0.62 * (0.72 + 0.28 * abs(gd.y) + 0.16 * abs(gd.x)), 0.25, uHN); } hR = 0.7; } // rooms: dim by day, lit after dark
      else if (t == 6) { c *= 1.0 - 0.22 * hl(vQ.x, 0.6, 0.012); c *= 1.0 + (mV(vQ * 0.4) - 0.5) * 0.16; hR = 0.5; }
      else if (t == 7) { mSample(${LAYER.sand}.0, vQ / 2.2, true, det, nr); c *= det; float f0 = mV(vQ * 3.1), f1 = mV(vQ * 7.7 + 5.0); c *= 1.0 + ((f0 - 0.5) * 0.35 + (f1 - 0.5) * 0.35) * nr0; hR = 0.95; }
      else if (t == 8) { mSample(${LAYER.grass}.0, vQ / 1.7, true, det, nr); c *= det * (0.86 + 0.3 * mV(vQ * 0.9)); c = mix(c, c * vec3(1.35, 1.1, 0.7), 0.5 * smoothstep(0.5, 0.8, mV(vQ * 0.55 + 7.0))); hR = 0.95; }
      else if (t == 9) { mSample(${LAYER.gravel}.0, vQ / 1.3, true, det, nr); c *= det * (0.7 + 0.5 * mV(vQ * 5.0)); hR = 1.0; }
      else if (t == 10) { hB = c * mix(vHW.y > 0.2 && vHW.y < 14.0 ? 0.8 : 0.0, 1.7, uHN); c *= 0.25; }
      else if (t == 11) { mSample(${LAYER.concrete}.0, vQ / 1.6, true, det, nr); c *= mix(vec3(1.0), vec3(dot(det, vec3(0.333))), 0.7); c *= 1.0 - 0.32 * hl(vQ.x, 1.9, 0.006) - 0.10 * smoothstep(0.5, 0.9, mV(vec2(vQ.x * 2.6, vQ.y * 0.25))); hR = 0.85; } // stone facing in upright slabs
      else if (t == 12) { hB = c * uHN * 0.10; hR = 0.9; }
      else if (t == 14) { // sheets of metal roofing: a standing seam every half metre, each length with its own dullness, water marks down the slope
        float r = floor(vQ.x / 0.5), sh0 = mH(vec2(r, 2.0)) * 7.0, e = floor((vQ.y + sh0) / 7.0); c *= 1.0 + (mH(vec2(r, e)) - 0.5) * 0.10 + (mV(vQ * vec2(0.9, 0.10)) - 0.5) * 0.26 + (mV(vQ * 0.21 + 3.0) - 0.5) * 0.16; c *= 1.0 + 0.10 * smoothstep(0.62, 0.9, mV(vQ * vec2(2.3, 0.22) + 9.0)); c *= 1.0 - 0.30 * hl(vQ.x, 0.5, 0.018) - 0.16 * hl(vQ.y + sh0, 7.0, 0.012); hR = 0.46; }
      else if (t == 15) { // felt and washed screed: strips a metre wide, puddles that dried with a dark rim, dust
        float a = mV(vQ * 0.23 + 4.0), b = mV(vQ * 0.9), d = a * 0.7 + b * 0.3; c *= 1.0 + (b - 0.5) * 0.18 + (mV(vQ * 3.7) - 0.5) * 0.10; c *= 1.0 - 0.20 * smoothstep(0.04, 0.0, abs(d - 0.60)) - 0.12 * smoothstep(0.56, 0.66, d); c = mix(c, c * vec3(1.12, 0.98, 0.80), 0.6 * smoothstep(0.55, 0.8, mV(vQ * 0.31 + 11.0))); c *= 1.0 - 0.13 * hl(vQ.x, 1.05, 0.02) * step(0.0, 1.0); hR = 0.92; }
      else if (t == 16) { // white sheeting that rust has run over
        float a = mV(vQ * vec2(0.42, 1.5) + 2.0), b = mV(vQ * vec2(1.3, 5.0)); c *= 0.93 + 0.12 * mV(vQ * 0.6); c = mix(c, vec3(0.40, 0.29, 0.17), 0.75 * smoothstep(0.70, 0.88, a * 0.75 + b * 0.25)); c = mix(c, c * vec3(0.88, 0.80, 0.68), 0.5 * smoothstep(0.42, 0.7, mV(vQ * vec2(0.12, 0.7) + 5.0))); c *= 1.0 - 0.18 * hl(vQ.y, 2.6, 0.02) - 0.10 * hl(vQ.x, 9.45, 0.02); hR = 0.8; }
      else if (t == 17) { // a bed in flower seen from further off: heads in rows over leaves; near the viewer, where the plants themselves stand, it is only soil
        vec2 q = vQ / vec2(0.115, 0.13), g = floor(q); g.x += mod(g.y, 2.0) * 0.5; vec2 f = vec2(fract(q.x + mod(floor(q.y), 2.0) * 0.5), fract(q.y)) - 0.5 + (vec2(mH(g), mH(g + 5.0)) - 0.5) * 0.45; float px = max(fwidth(q.x), fwidth(q.y)), hd = smoothstep(0.40 + px, 0.30 - px * 0.5, length(f)) * step(0.10, mH(g + 9.0)), aa = smoothstep(0.35, 1.2, px); vec3 lf = vec3(0.085, 0.135, 0.045) * (0.6 + 0.8 * mV(vQ * 6.0)), fl = c * c * 1.25 / max(0.12, max(c.r, max(c.g, c.b))) * (0.72 + 0.5 * mH(g + 2.0)); vec3 far = mix(lf, fl, mix(hd, 0.62, aa)) * (0.84 + 0.32 * mV(vQ * 1.7)); far *= 1.0 - 0.25 * hl(vQ.y, 0.39, 0.03) * (1.0 - aa);
        c = mix(vec3(0.060, 0.043, 0.027) * (0.7 + 0.6 * mV(vQ * 7.0)), far, smoothstep(${ctx.lowq ? '10.0, 15.0' : '30.0, 42.0'}, dist)); hR = 1.0; }
      else if (t == 18) { // the wild bed in the same way: grey bushes, green ones, yellow flowers
        float a = mV(vQ * 1.5 + 3.0), b = mV(vQ * 5.5), d = mV(vQ * 13.0); vec3 far = mix(vec3(0.105, 0.145, 0.045), vec3(0.235, 0.255, 0.175), smoothstep(0.45, 0.62, a)) * (0.45 + 1.1 * b); far = mix(far, vec3(0.62, 0.46, 0.05), 0.6 * smoothstep(0.66, 0.80, d) * smoothstep(0.58, 0.40, a)); c = mix(vec3(0.090, 0.066, 0.040) * (0.7 + 0.6 * mV(vQ * 5.0)), far, smoothstep(${ctx.lowq ? '22.0, 34.0' : '55.0, 85.0'}, dist)); hR = 1.0; }
      else if (t == 19) { // the flag: two bars and the star, in woven cloth; vQ: metres from its middle line, and height
        float w = max(fwidth(vQ.x), 1e-4), b = clamp((0.85 - abs(abs(vQ.x) - 3.82)) / w + 0.5, 0.0, 1.0); vec2 p = vec2(vQ.x, vQ.y - 15.8); for (int k = 0; k < 2; k++) { float d = max(p.y, max(-0.5 * p.y + 0.8660 * p.x, -0.5 * p.y - 0.8660 * p.x)) - 1.06; b = max(b, clamp((0.17 - abs(d)) / w + 0.5, 0.0, 1.0)); p.y = -p.y; }
        c = mix(vec3(0.80, 0.79, 0.76), vec3(0.040, 0.150, 0.60), b); c *= 1.0 + (mV(vQ * vec2(60.0, 8.0)) - 0.5) * 0.10 * nr0; c *= 0.96 + 0.08 * mV(vQ * vec2(0.8, 0.2)); hB = c * uHN * 0.12; hR = 0.88; }
      else { mSample(${LAYER.plaster}.0, vQ / 1.6, true, det, nr); c *= mix(vec3(1.0), det, 0.35); hR = 0.6; }
      if (uHN > 0.01) { vec2 p = sq(vHW); float y = vHW.y; // floodlights on the great wall and the tower, the glow of the lines of light on the steps, spots at the foot of the discs, the lit soffits
        if (p.x > -42.6 && p.x < -31.0 && p.y > -5.5 && p.y < 65.0) { if (t == 1) hB += c * vec3(1.0, 0.95, 0.86) * uHN * 0.30 * (1.0 - 0.45 * smoothstep(6.0, 25.0, y)); else if (t == 0) hB += c * vec3(1.0, 0.90, 0.74) * uHN * 0.22; }
        if (y < 0.2 && t != 10 && abs(p.x) < 8.5 && abs(p.y) < 25.0) hB += c * vec3(1.0, 0.74, 0.46) * uHN * (0.20 + 0.45 * exp(-min(8.3 - abs(p.x), 24.8 - abs(p.y)) / 1.6));
        if (t == 4 && y > 0.2) hB += c * vec3(1.0, 0.84, 0.62) * uHN * 0.55 * exp(-y / 9.0);
        if (t == 3 && p.y < 82.0 && y < 11.5) hB += c * vec3(1.0, 0.80, 0.54) * uHN * (y < 4.0 || (y > 9.0 && y < 9.9) ? 0.34 : 0.10);
        if (t == 11 && y > 11.0) hB += c * vec3(1.0, 0.82, 0.58) * uHN * 0.24; }
      diffuseColor.rgb = c; }`);
    s = put(s, '#include <roughnessmap_fragment>', 'roughnessFactor = hR;'); s = put(s, '#include <metalnessmap_fragment>', 'metalnessFactor = hM;'); s = put(s, '#include <emissivemap_fragment>', 'totalEmissiveRadiance += hB;'); sh.fragmentShader = s; };
  m.customProgramCacheKey = () => 'habimaSolid4' + (ctx.lowq ? 'l' : ''); return m;
}

export function glassMaterial(ctx, uN) { // clear panes one can look through; they give back the sky the more the flatter one looks along them
  const m = new ctx.Lit({ vertexColors: true, roughness: .04, transparent: true, side: THREE.DoubleSide, depthWrite: false }); if (!ctx.lowq) m.envMapIntensity = 1.25;
  m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, { uHN: uN }); VARY(sh);
    let s = `varying vec2 vQ; flat varying float vT; varying vec3 vHW; uniform float uHN;\n` + sh.fragmentShader;
    s = put(s, '#include <opaque_fragment>', `{ vec3 fn = normalize(cross(dFdx(vHW), dFdy(vHW))), e = normalize(hlEye - vHW); float f = pow(1.0 - abs(dot(fn, e)), 4.0); float g = vT * (1.0 - 0.6 * uHN), a = clamp(mix(0.30, 0.14, uHN) + 0.14 * g + 0.66 * f, 0.0, 0.95); ${ctx.lowq ? 'vec3 totalDiffuse = outgoingLight, totalSpecular = vec3(0.50, 0.62, 0.74) * (0.03 + 0.5 * f) * (1.0 - 0.9 * uHN);' : ''} gl_FragColor.rgb = totalSpecular / max(a, 0.2) * 0.85 + (totalDiffuse * (0.16 + 0.36 * g) + vColor * (0.012 + 0.065 * g)) * (1.0 - uHN * 0.7); gl_FragColor.a = a; } // what the pane gives back, a breath of its own green (much of it where vT is 1), and the room behind it`); sh.fragmentShader = s; };
  m.customProgramCacheKey = () => 'habimaGlass2'; return m;
}

// The paving: slabs of warm limestone laid on the grid of the square, the pale bands on the column lines, and what is let into it.
export function pavingMaterial(ctx, uN, lights) { // lights: [u, v, reach, strength] of the lamps and lit fronts of the square
  const m = new ctx.Lit({ color: 0xffffff, roughness: .8 }); m.lampOff = 'ground'; if (!ctx.lowq) m.envMapIntensity = .55;
  m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, matU, { uHN: uN, uHL: { value: lights.map((l) => new THREE.Vector4(...l)) } });
    sh.vertexShader = 'varying vec3 vHW;\n' + put(sh.vertexShader, '#include <begin_vertex>', 'vHW = (modelMatrix * vec4(position, 1.0)).xyz;');
    let s = `varying vec3 vHW; uniform float uHN; uniform vec4 uHL[${lights.length}]; ${MAT_GLSL} ${FRAME_GLSL} ${LINES} float hR = 0.8; vec3 hG = vec3(0.0), hNr = vec3(0.0, 0.0, 0.88);
      float sl(vec2 p, vec2 a, vec2 b, float w){ vec2 d = b - a; float t = dot(p - a, d) / dot(d, d), k = abs((p.x - a.x) * d.y - (p.y - a.y) * d.x) / length(d), f = max(fwidth(k), 1e-4); return t < 0.0 || t > 1.0 ? 0.0 : clamp((w - k) / f + 0.5, 0.0, 1.0); }
      float bx(vec2 p, vec2 a, vec2 b){ vec2 c = abs(p - (a + b) * 0.5) - (b - a) * 0.5; float d = max(c.x, c.y); return clamp(0.5 - d / max(fwidth(d), 1e-4), 0.0, 1.0); }\n` + sh.fragmentShader;
    s = put(s, '#include <color_fragment>', `{ vec2 p = sq(vHW); vec3 det; float dist = length(vHW - hlEye), near = 1.0 - smoothstep(12.0, 55.0, dist);
      const vec2 S = vec2(1.35, 0.9); vec2 q = vec2(p.x - 0.2, p.y - 0.4) / S, id = floor(q); float h = mH(id + 0.5), h2 = mH(id.yx + 9.5), aa = 1.0 - smoothstep(0.25, 0.8, max(fwidth(q.x), fwidth(q.y)));
      vec3 warm = vec3(0.432, 0.350, 0.254), pale = vec3(0.485, 0.412, 0.320), ochre = vec3(0.392, 0.296, 0.196), c = mix(warm, pale, smoothstep(0.45, 0.95, h)); c = mix(c, ochre, smoothstep(0.80, 0.98, h2) * 0.75); c = mix(vec3(0.447, 0.358, 0.252), c, 0.25 + 0.75 * aa); c *= 1.0 + (mH(id * 1.7 + 3.0) - 0.5) * 0.15 * aa;
      vec2 o = vec2(h, h2) * 31.0; float cloud = mV(p * 1.1 + o) * 0.55 + mV(p * 3.7 + o) * 0.30 + mV(p * 11.0 + o) * 0.15; c *= 1.0 + (cloud - 0.5) * 0.30 * (0.35 + 0.65 * near); c = mix(c, c * vec3(1.08, 0.96, 0.80), smoothstep(0.45, 0.9, mV(p * vec2(1.7, 5.0) + o)) * 0.5); // the veins and stains of each stone
      c *= 1.0 + (mV(p * 0.09) - 0.5) * 0.12 + (mV(p * 0.34 + 5.0) - 0.5) * 0.08; float gum = smoothstep(0.86, 0.97, mV(p * 9.3 + 17.0)) * near; c *= 1.0 - 0.10 * gum;
      float jn = max(hl(p.x - 0.2, 1.35, 0.0065), hl(p.y - 0.4, 0.9, 0.0065));
      float bd = 0.0; const vec3 V[6] = vec3[6](vec3(-14.3, -36.0, 71.6), vec3(14.3, -46.0, 71.6), vec3(23.8, -52.0, 71.6), vec3(33.0, -55.0, 71.6), vec3(-4.6, 58.6, 71.6), vec3(4.9, 58.6, 71.6)); for (int i = 0; i < 6; i++) bd = max(bd, bx(p, vec2(V[i].x - 0.21, V[i].y), vec2(V[i].x + 0.21, V[i].z)));
      const vec3 H[5] = vec3[5](vec3(26.5, -33.4, 38.0), vec3(32.5, -31.0, 38.0), vec3(49.7, 8.2, 46.0), vec3(-3.3, 8.2, 38.0), vec3(-26.6, -14.3, 46.0)); for (int i = 0; i < 5; i++) bd = max(bd, bx(p, vec2(H[i].y, H[i].x - 0.21), vec2(H[i].z, H[i].x + 0.21)));
      c = mix(c, vec3(0.600, 0.550, 0.460) * (0.94 + 0.12 * cloud), bd * 0.92); c *= 1.0 - 0.46 * jn * (1.0 - 0.3 * bd);
      float br = sl(p, vec2(-27.0, -22.6), vec2(14.6, -38.8), 0.62), gs = sl(p, vec2(-56.0, -20.4), vec2(-23.0, -33.4), 0.85) + sl(p, vec2(-17.5, -35.4), vec2(19.0, -49.8), 0.85); // two strips cross the south of the square: brown stone, and grey setts
      vec2 bq = p / 0.2; float set = max(hl(p.x * 0.93 - p.y * 0.36, 0.2, 0.008), hl(p.x * 0.36 + p.y * 0.93, 0.2, 0.008)); c = mix(c, vec3(0.265, 0.185, 0.130) * (0.8 + 0.4 * cloud) * (1.0 - 0.35 * set), br); c = mix(c, vec3(0.330, 0.310, 0.275) * (0.8 + 0.4 * cloud) * (1.0 - 0.4 * set), min(gs, 1.0));
      float sk = 0.0; if (p.x > -25.2 && p.x < -18.0 && p.y > -23.5 && p.y < 26.0) { float r = p.y - 24.55, k = (fract(r / 3.09 + 0.5) - 0.5) * 3.09; vec2 e = vec2(abs(p.x + 21.55) - 2.95, abs(k) - 0.46); float d = max(e.x, e.y), f = max(fwidth(d), 1e-4); if (r > -48.0 && r < 1.0) { sk = clamp(0.5 - d / f, 0.0, 1.0); float rim = clamp(0.5 - (d + 0.07) / f, 0.0, 1.0); c = mix(c, vec3(0.36, 0.34, 0.31), sk); c = mix(c, vec3(0.085, 0.092, 0.092) * (0.85 + 0.3 * cloud) * (1.0 - 0.45 * hl(p.x, 0.98, 0.012)), rim); sk = rim; } } // sixteen skylights of the car park, level with the stone
      { float k = p.x - 9.7; float w = (fract((p.x + 4.55) / 9.45 + 0.5) - 0.5) * 9.45; float d = max(abs(abs(w) - 0.62) - 0.46, abs(p.y - 69.3) - 0.26); if (p.x > -7.0 && p.x < 27.0) { float g = clamp(0.5 - d / max(fwidth(d), 1e-4), 0.0, 1.0); c = mix(c, vec3(0.05) + 0.05 * hl(p.x, 0.06, 0.012), g); } } // gratings before the auditorium's columns
      c = mix(c, vec3(0.105, 0.105, 0.105) * (0.9 + 0.3 * cloud) * (1.0 - 0.2 * hl(p.y, 0.9, 0.006)), bx(p, vec2(46.4, -64.0), vec2(49.5, 72.0))); // the grey lane along Huberman Street
      float edge = bx(p, vec2(-9.6, -26.1), vec2(9.5, 25.9)); edge = max(edge, bx(p, vec2(-9.3, 39.3), vec2(9.5, 59.9))); c *= 1.0 - 0.05 * edge; // feet and planting leave their mark round the garden and the pool
      mSample(${LAYER.concrete}.0, p / 1.9 + o * 0.13, false, det, hNr); c *= mix(vec3(1.0), det, 0.75); hR = mix(0.74, 0.16, sk); diffuseColor.rgb = c;
      if (uHN > 0.01) { vec3 g = vec3(0.0); for (int i = 0; i < ${lights.length}; i++) { vec2 d = p - uHL[i].xy; float r = dot(d, d) / (uHL[i].z * uHL[i].z); g += vec3(1.0, 0.80, 0.56) * uHL[i].w / (1.0 + r * (1.0 + r)); } g += vec3(1.0, 0.76, 0.48) * (0.34 * exp(-max(0.0, 72.0 - p.y) / 8.5) * smoothstep(-30.0, -12.0, p.x) * (1.0 - smoothstep(42.0, 50.0, p.x))); g += vec3(1.0, 0.84, 0.62) * 0.22 * exp(-max(0.0, p.x + 33.4) / 5.0) * smoothstep(-8.0, 0.0, p.y) * smoothstep(64.0, 54.0, p.y); g += vec3(1.0, 0.86, 0.66) * 0.20 * exp(-abs(length(p - vec2(-63.4, 2.0)) - 18.6) / 4.0); hG = c * g * uHN; } }`);
    s = put(s, '#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(normalize(vec3(hNr.x * 0.5, 1.0, -hNr.y * 0.5)), 0.0)).xyz);'); s = put(s, '#include <roughnessmap_fragment>', 'roughnessFactor = hR;'); s = put(s, '#include <emissivemap_fragment>', 'totalEmissiveRadiance += hG;'); sh.fragmentShader = s; };
  m.customProgramCacheKey = () => 'habimaPaving' + lights.length; return m;
}

// The pool: dark blue water, a hand deep, that mirrors the sky and what stands round it. The theatre, its tower and the auditorium are met by the mirrored ray itself.
export function waterMaterial(ctx, uN, uT, optics) {
  const m = new ctx.Lit({ color: 0x0a1416, roughness: .05 }); m.lampOff = true; if (!ctx.lowq) m.envMapIntensity = 1;
  m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, { ...optics, uHN: uN, uHT: uT, uTop: ctx.sky.uTop, uHor: ctx.sky.uHor }); sh.vertexShader = 'varying vec3 vHW;\n' + put(sh.vertexShader, '#include <begin_vertex>', 'vHW = (modelMatrix * vec4(position, 1.0)).xyz;');
    let s = `varying vec3 vHW; uniform float uHN, uHT; uniform vec3 uTop, uHor; ${FRAME_GLSL} vec3 wN = vec3(0.0, 1.0, 0.0);
      ${poolDetail}\n` + sh.fragmentShader;
    s = put(s, '#include <normal_fragment_maps>', 'wN=surfaceNormal(vHW); normal = normalize((viewMatrix * vec4(wN, 0.0)).xyz);');
    s = put(s, '#include <opaque_fragment>', `{ vec3 e = normalize(vHW - hlEye), r = reflect(e, wN); r.y = max(r.y, 0.004); float f = 0.05 + 0.95 * pow(1.0 - max(0.0, dot(-e, wN)), 4.2); vec2 p = sq(vHW), d = vec2(r.x * ${f4(CA)} - r.z * ${f4(SA)}, -r.x * ${f4(SA)} - r.z * ${f4(CA)});
      vec3 sun = vec3(1.0), sky = vec3(0.5);
      #if NUM_DIR_LIGHTS > 0
        sun = directionalLights[0].color; vec3 sw = (vec4(directionalLights[0].direction, 0.0) * viewMatrix).xyz; vec2 sd = vec2(sw.x * ${f4(CA)} - sw.z * ${f4(SA)}, -sw.x * ${f4(SA)} - sw.z * ${f4(CA)});
      #else
        vec2 sd = vec2(0.0);
      #endif
      vec3 amb = ambientLightColor * 0.32 + vec3(0.10, 0.12, 0.14) * (1.0 - uHN), hit = vec3(-1.0); float best = 1e9;
      if (d.y > 0.01) { float t = (71.8 - p.y) / d.y, u = p.x + d.x * t, h = r.y * t; if (h < 11.3 && u > -83.0 && u < 45.8) { best = t; bool main = u > -14.3; float lit = max(0.0, -sd.y) * 0.32; vec3 st = vec3(0.42, 0.36, 0.27) * (sun * lit + amb), gl = mix(vec3(0.05, 0.055, 0.06), vec3(1.0, 0.72, 0.42) * (h > 4.95 ? 0.16 + 0.26 * smoothstep(7.2, 9.4, h) : 0.22), uHN); hit = h > 9.6 ? st : h > 4.95 ? gl : h > 3.75 ? st : gl * 0.8; if (abs(fract((u + 14.0) / 9.45 + 0.5) - 0.5) * 9.45 < 0.32 && h < 3.75) hit = st; if (!main) hit = h > 9.6 || (h < 4.95 && h > 3.75) ? st : h > 4.95 ? (abs(fract(u / 5.15) - 0.5) < 0.05 ? st : h < 7.2 + 0.9 * sin(u * 0.55) + 0.4 * sin(u * 1.9) ? vec3(0.13, 0.165, 0.080) * (sun * 0.16 + amb) : vec3(-1.0)) : vec3(0.20, 0.18, 0.15) * amb; } }
      if (d.y > 0.01 && hit.x < 0.0) { float t = (95.0 - p.y) / d.y, u = p.x + d.x * t, h = r.y * t; if (h < 19.17-.00251*(u-9.48)*(u-9.48) && u > -19.0 && u < 38.0) { best = t; hit = vec3(0.52, 0.43, 0.32) * (sun * max(0.0, -sd.y) * 0.32 + amb); } }
      if (d.x < -0.01) { float t = (-42.3 - p.x) / d.x, v = p.y + d.y * t, h = r.y * t; if (t < best && h < 25.0 && v < 65.0 && v > -4.6) { best = t; hit = vec3(0.80, 0.79, 0.76) * (sun * max(0.0, sd.x) * 0.32 + amb) + vec3(0.16, 0.14, 0.11) * uHN; if (v > 40.6 && v < 50.1 && (v < 42.4 || v > 48.3)) hit *= vec3(0.12, 0.2, 0.62); if (h < 3.7) hit = mix(vec3(0.05), vec3(0.9, 0.68, 0.42) * 0.6, uHN); }
        vec2 o = p - vec2(-35.5, 61.4); float b = dot(o, normalize(d)), c = dot(o, o) - 8.6, q = b * b - c; if (q > 0.0) { float t2 = (-b - sqrt(q)) / length(d); if (t2 > 0.0 && t2 < best && r.y * t2 < 28.0) { vec2 n = normalize(o + d * t2); hit = vec3(0.80, 0.79, 0.76) * (sun * max(0.0, dot(n, sd)) * 0.32 + amb) + vec3(0.16, 0.14, 0.11) * uHN; } } }
      if (hit.x < 0.0) { hit = mix(uHor, uTop, pow(clamp(r.y, 0.0, 1.0), 0.42)); hit = mix(hit, vec3(0.05, 0.075, 0.04) * (sun * 0.12 + amb), smoothstep(0.075, 0.045, r.y + 0.012 * sin(atan(r.z, r.x) * 37.0) + 0.02 * sin(atan(r.z, r.x) * 9.0)) * (1.0 - uHN * 0.7)); } // the open sky, and low down the trees round the square
      ${ctx.lowq?'':poolImage}
      ${poolBed} }`); sh.fragmentShader = s; };
  m.customProgramCacheKey = () => 'habimaWater3'; return m;
}

// Leaves, petals, chairs, birds: many copies of small things. aT mixes the copy's own colour in (1) or keeps the drawn one (0).
export function plantMaterial(ctx, uT, o = {}) {
  const m = new ctx.Lit({ vertexColors: true, side: THREE.DoubleSide, roughness: o.rough ?? .75 }); if (!ctx.lowq) m.envMapIntensity = .4;
  m.onBeforeCompile = (sh) => { sh.uniforms.uHT = uT; let v = 'attribute float aT; uniform float uHT; varying float vUp;\n' + sh.vertexShader; if (v.includes('#include <color_vertex>')) v = v.replace('#include <color_vertex>', 'vColor = color;\n#ifdef USE_INSTANCING_COLOR\n vColor = mix(color, color * instanceColor, aT);\n#endif\n vUp = position.y;'); if (o.sway) v = put(v, '#include <begin_vertex>', `{ float ph = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 2.3; transformed.x += sin(uHT * 1.6 + ph + position.z * 3.0) * ${f4(o.sway)} * position.y; transformed.z += cos(uHT * 1.3 + ph * 1.3) * ${f4(o.sway)} * position.y; }`); sh.vertexShader = v;
    sh.uniforms.uHN = o.night || { value: 0 }; let s = 'varying float vUp; uniform float uHN;\n' + sh.fragmentShader; s = put(s, '#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.80, 0.55) * uHN * 0.30;'); if (o.leaf) { s = s.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);'); /* leaves are lit as part of their bush, not one by one from behind */ s = put(s, '#include <lights_fragment_end>', `reflectedLight.indirectDiffuse *= 0.55 + 0.45 * smoothstep(0.0, ${f4(o.leaf)}, vUp);\n#if NUM_DIR_LIGHTS > 0\n reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.0, 1.1, 0.45) * directLight.color * 0.10 * pow(max(0.0, dot(normalize(-vViewPosition), directionalLights[0].direction)), 3.0);\n#endif`); } sh.fragmentShader = s; };
  m.customProgramCacheKey = () => 'habimaPlant' + (o.sway || 0) + '_' + (o.leaf || 0); return m;
}
