import { passViewer } from './viewer-space.mjs?v=142';
// Who walks by: the wardrobe that makes many people out of eight, arms that push, carry and hold a lead, and the order in which
// people keep to their side of the pavement, let each other pass and turn round. streetlife.js finds where a pavement is free; this
// file fills it. Nobody here ever leaves the free strip of a walk.
import * as THREE from 'three';
const fr = (x) => x - Math.floor(x), h = (a, b = 0, c = 0) => fr(Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453), sst = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---- clothes. Every person carries one number: trousers + 12 * (hair + 6 * (skin + 5 * pattern of the shirt))
const SHIRT = [[0.441, 0.27, 0.5], [0.081, 0.27, 0.5], [0.202, 0.27, 0.5], [0.256, 0.27, 0.5], [0.378, 0.43, 0.6], [0.019, 0.43, 0.6], [0.087, 0.43, 0.6], [0.13, 0.43, 0.86]]; // brightness of the original cloth, and the band of the texture its sleeves lie in
const TROUSER = [0.028, 0.008, 0.045, 0.18, 0.25, 0.14, 0.11, 0.17], HAIR = [0.030, 0.008, 0.022, 0.30, 0.028, 0.010, 0.30, 0.040]; // the same for trousers and hair
const CLOTH = [null, null, [.78, .78, .75], [.74, .73, .69], [.80, .80, .79], [.025, .025, .028], [.025, .025, .028], [.10, .105, .11], [.22, .23, .24], [.03, .05, .13], [.05, .09, .22], [.25, .40, .58], [.52, .44, .32], [.60, .53, .40], [.13, .15, .08], [.20, .24, .13], [.26, .04, .05], [.42, .07, .05], [.55, .33, .06], [.62, .50, .16], [.50, .25, .26], [.60, .40, .42], [.06, .20, .22], [.10, .30, .24], [.24, .16, .32], [.33, .20, .11]];
export const cloth = (u, C) => { const q = CLOTH[Math.floor(fr(u) * CLOTH.length)]; return q ? C.setRGB(q[0], q[1], q[2]) : C.setRGB(-1, 1, 1); };
// what a seed wears; old people are grey, and the model with its own light hair keeps it now and then
export const wear = (u, old = false) => { const a = h(u, 1.7), b = h(u, 2.9), c = h(u, 4.3), d = h(u, 6.1); const t = a < .2 ? 0 : 1 + Math.floor((a - .2) / .8 * 10.99), hair = old ? (b < .6 ? 3 : 4) : b < .22 ? 0 : b < .62 ? 1 : b < .88 ? 2 : b < .95 ? 3 : 5, skin = c < .30 ? 0 : c < .66 ? 1 : c < .88 ? 2 : c < .96 ? 3 : 4, pat = d < .76 ? 0 : d < .88 ? 1 : d < .95 ? 2 : 3; return t + 12 * (hair + 6 * (skin + 5 * pat)); };
// WEAR: the GLSL expression that holds the number, one per person
export function dress(sh, i, WEAR) {
  // Per-material data, like the pose atlas. The shader is identical for
  // all eight models, even when shadows and the reflection change draw order.
  const [ref, lo, hi] = SHIRT[i];
  sh.uniforms.uClothRef = { value:new THREE.Vector4(ref, TROUSER[i], HAIR[i], i) };
  sh.uniforms.uSleeve = { value:new THREE.Vector2(lo, hi) };
  sh.vertexShader = 'varying float vWear;\n' + sh.vertexShader.replace('#include <color_vertex>', `vWear = ${WEAR || '0.0'};\n#ifdef USE_INSTANCING_COLOR\n vColor = instanceColor;\n#endif`);
  sh.fragmentShader = `varying float vWear;
    uniform vec4 uClothRef;
    uniform vec2 uSleeve;
    const vec3 kTr[12] = vec3[12](vec3(0.0), vec3(.035,.055,.11), vec3(.075,.12,.21), vec3(.20,.28,.38), vec3(.018,.018,.02), vec3(.03,.032,.036), vec3(.12,.125,.13), vec3(.38,.31,.20), vec3(.17,.145,.10), vec3(.62,.60,.55), vec3(.085,.10,.055), vec3(.045,.05,.075));
    const vec3 kHa[6] = vec3[6](vec3(0.0), vec3(.012,.0095,.008), vec3(.045,.024,.013), vec3(.14,.135,.13), vec3(.36,.355,.345), vec3(.20,.10,.04));
    const vec3 kSk[5] = vec3[5](vec3(1.0), vec3(.86,.76,.68), vec3(.66,.52,.43), vec3(.42,.30,.235), vec3(.22,.145,.105));\n` + sh.fragmentShader.replace('#include <color_fragment>', `
    { float code = floor(vWear + 0.5), nt = mod(code, 12.0), nh = mod(floor(code / 12.0), 6.0), ns = mod(floor(code / 72.0), 5.0), np = floor(code / 360.0);
      vec3 s = pow(max(diffuseColor.rgb, 0.0), vec3(0.4545)); vec2 b = vMapUv * 2.0; float lum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)), side = min(b.x, 1.0 - b.x);
      float skin = smoothstep(0.1, 0.17, s.r - s.b) * smoothstep(0.25, 0.4, s.r);
      if (vMapUv.x < 0.5 && vMapUv.y < 0.5) {
        float in1 = max(step(0.325, b.x) * step(b.x, 0.675) * step(b.y, 0.9), step(uSleeve.x, b.y) * step(b.y, uSleeve.y)), sk = uClothRef.w == 1.0 ? 1.0 - smoothstep(0.04, 0.12, s.b - s.g) : smoothstep(0.1, 0.17, s.r - s.b);
        float leg = step(side, 0.33) * (uClothRef.w > 3.0 ? step(b.y, 0.425) : step(0.535, b.y));
        if (vColor.r >= 0.0) { vec3 dye = vColor; if (np > 0.5 && in1 > 0.5) { float st = np < 1.5 ? smoothstep(0.35, 0.5, abs(fract(b.y * 26.0) - 0.5) * 2.0) : np < 2.5 ? step(0.62, fract(sin(dot(floor(b * 34.0), vec2(12.9, 78.2))) * 43758.5)) : step(abs(b.x - 0.5), 0.07) * step(0.55, b.y); dye = mix(dye, dot(dye, vec3(0.33)) > 0.3 ? dye * 0.28 : dye * 0.5 + vec3(0.36, 0.35, 0.33), st * (np < 1.5 ? 0.85 : 0.6)); }
          diffuseColor.rgb = mix(diffuseColor.rgb, dye * min(lum / uClothRef.x, 1.5), in1 * (1.0 - sk)); }
        if (nt > 0.5) diffuseColor.rgb = mix(diffuseColor.rgb, kTr[int(nt)] * clamp(lum / uClothRef.y, 0.35, 1.7), leg * (1.0 - skin));
        diffuseColor.rgb *= mix(vec3(1.0), kSk[int(ns)], skin * (1.0 - in1 * (1.0 - sk)) * (1.0 - leg * (1.0 - skin)));
      } else if (vMapUv.x < 1.0) { bool card = vMapUv.y >= 0.5; float hr = card ? 1.0 : (uClothRef.w == 3.0 || uClothRef.w == 6.0) ? smoothstep(0.92, 1.12, length((vec2(vMapUv.x * 2.0 - 1.0, b.y) - vec2(0.5, 0.40)) / vec2(0.235, 0.235))) * smoothstep(0.62, 0.52, b.y) : (1.0 - smoothstep(0.26, 0.50, s.r)) * smoothstep(0.70, 0.60, b.y);
        vec3 skn = diffuseColor.rgb * mix(vec3(1.0), kSk[int(ns)], card ? 0.0 : smoothstep(0.06, 0.13, s.r - s.b)); diffuseColor.rgb = nh > 0.5 ? mix(skn, kHa[int(nh)] * clamp(lum / uClothRef.z, 0.45, 1.9), hr) : mix(skn, diffuseColor.rgb, hr); }
    }`); }

// ---- arms. The recorded walk swings both; who pushes, carries or phones holds one or both still, bent at shoulder and elbow
export const ACT = { none: 0, push: 1, phone: 2, lead: 3, call: 4, pull: 5, bags: 6, cup: 7 };
const D = Math.PI / 180, BEND = [[0, 0, 0, 0], [16, 44, 16, 44], [0, 0, 20, 76], [0, 0, 10, 38], [0, 0, 44, 128], [0, 0, -24, 4], [3, 7, 3, 7], [0, 0, 16, 84]].map((q) => q.map((v) => v * D)); // left shoulder, left elbow, right shoulder, right elbow
const HOLDS = [[0, 0], [1, 1], [0, 1], [0, 1], [0, 1], [0, 1], [1, 1], [0, 1]];
export const ARM_VERT = `attribute vec3 aArm; uniform vec3 uPiv[4]; uniform float uF0;
  const vec4 kBend[8] = vec4[8](${BEND.map((q) => `vec4(${q.map((v) => v.toFixed(4)).join(',')})`).join(',')}); const vec2 kHold[8] = vec2[8](${HOLDS.map((q) => `vec2(${q[0]}.0,${q[1]}.0)`).join(',')});
  vec3 aRot(vec3 p, vec3 c, float a){ float s = sin(a), k = cos(a); p -= c; return vec3(p.x, k * p.y + s * p.z, k * p.z - s * p.y) + c; }
  vec3 armed(vec3 walk, vec3 still, float act, bool dir){ int i = int(act + 0.5); bool L = aArm.z > 0.0; float on = L ? kHold[i].x : kHold[i].y; if (on < 0.5 || aArm.x <= 0.0) return walk; vec2 q = L ? kBend[i].xy : kBend[i].zw; vec3 s = dir ? vec3(0.0) : uPiv[L ? 0 : 1], e = dir ? vec3(0.0) : uPiv[L ? 2 : 3];
    vec3 p = aRot(still, e, q.y * aArm.y); p = aRot(p, s, q.x * aArm.x); return mix(walk, p, smoothstep(0.0, 0.35, aArm.x)); }
  vec3 child(vec3 p, float k){ return k < 0.5 ? p : p + (p - vec3(0.0, 1.50, 0.02)) * 0.34 * smoothstep(1.44, 1.56, p.y); }\n`;
// d: positions of 16 frames, uv: texture places; what the shader and the things in people's hands need to know of a body
export function armature(d, n, uv, male) {
  const aArm = new Float32Array(n * 3), at = (f, k) => { const q = (f * n + k) * 4; return [d[q], d[q + 1], d[q + 2]]; }, F = 16, hands = [[], []], head = []; let low = 9, f0 = 0;
  for (let k = 0; k < n; k++) { const u = uv[k * 2] / 65535 * 2, v = uv[k * 2 + 1] / 65535 * 2, y = d[k * 4 + 1]; if (y > 1.62) head.push(k); if (u > 1 || v > 1) continue; const s = Math.min(u, 1 - u); let w = 0, e = 0, hand = false; if (y > .5) { if (male) { if (v > .42 && s < .345) { w = sst(.42, .53, v); e = sst(.60, .70, v); hand = v > .86; } } else if (v < .27) { if (s < .33 && Math.abs(d[k * 4]) > .12 && y < 1.15) { w = e = 1; hand = true; } } else if (v < .535 && s < .36) { w = sst(.36, .27, s); e = sst(.20, .13, s); } } const L = d[k * 4] > 0 ? 1 : -1; aArm.set([w, e, L], k * 3); if (hand) hands[L > 0 ? 0 : 1].push(k); }
  const mean = (f, l) => { const a = [0, 0, 0]; for (const k of l) { const p = at(f, k); for (let i = 0; i < 3; i++) a[i] += p[i] / l.length; } return a; }, H = hands.map((l) => Array.from({ length: F }, (_, f) => (l.length ? mean(f, l) : [0, .85, 0]))), top = Array.from({ length: F }, (_, f) => { const a = mean(f, head); let y = 0; for (const k of head) y = Math.max(y, at(f, k)[1]); return [a[0], y, a[2]]; });
  for (let f = 0; f < F; f++) { const g = Math.abs(H[0][f][2] - H[1][f][2]); if (g < low) { low = g; f0 = f; } }
  const pick = (L, i, a, b) => { const l = []; for (let k = 0; k < n; k++) if (aArm[k * 3 + 2] === L && aArm[k * 3 + i] > a && aArm[k * 3 + i] < b) l.push(k); return l.length ? mean(f0, l) : [L * .18, i ? 1.1 : 1.4, 0]; }, piv = [pick(1, 0, .02, .5), pick(-1, 0, .02, .5), pick(1, 1, .2, .8), pick(-1, 1, .2, .8)]; piv[0][1] += .03; piv[1][1] += .03;
  const turn = (p, c, a) => { const s = Math.sin(a), k = Math.cos(a), y = p[1] - c[1], z = p[2] - c[2]; return [p[0], c[1] + k * y + s * z, c[2] + k * z - s * y]; }, held = BEND.map((q, i) => [0, 1].map((s) => (HOLDS[i][s] ? turn(turn(H[s][f0], piv[2 + s], q[s * 2 + 1]), piv[s], q[s * 2]) : null)));
  let back = 0; for (let k = 0; k < n; k++) { const p = at(f0, k); if (p[1] > 1.12 && p[1] < 1.36 && Math.abs(p[0]) < .1) back = Math.min(back, p[2]); }
  return { aArm, piv: piv.map((p) => new THREE.Vector3(...p)), f0, H, top, held, back, neutral: f0 / F }; }

// ---- the order on the pavement. A run is a stretch of free pavement: p (points), p.dist, p.lo, p.hi (free width on either side)
export const PERSON = .52; // room one body takes, shoulder to shoulder
export function parties(run, npeople) {
  const P = run.p, L = run.L, id = run.id, prams = L > 22 && h(id, 91) < .45, pad = prams ? .95 : .12; /* a pram swings out where its walker turns */ let W = 9; for (let i = 0; i < P.length; i++) W = Math.min(W, P.lo[i] + P.hi[i]); const out = [], who = (k, j = 0) => Math.floor(h(id, k * 1.31 + j, 9) * npeople) % npeople;
  const make = (k, slot, s0, S0, S1, a, sp, extra) => { const q = h(id, k, 17), dog = q < .085 && !run.market, pram = !dog && q < (run.aisle?.045:.23) && prams, old = !dog && !pram && q > .87, kid = q > .55 && q < .60, w = { p: P, L, run, u0: s0, S0, S1, a, slot, sp: old ? sp : sp, who: who(k, slot), late: h(id, k, 5), busy: h(id, k, 13), ph: h(id, k, slot + 23), id: id + k * 3.71 + slot * .77, lag: 0, v: 1, wait: 0, side: 0, old, blk: run.blk, r: q, ...extra };
    w.sz = (old ? .95 : .955) + h(w.id, 3) * .095; w.fat = .93 + .2 * h(w.id, 8) ** 1.6; if(run.aisle && !extra && W>=PERSON && !pram) w.spread=.34*h(id,k,43);
    w.sh = fr(h(id, k, 21) + slot * .381); w.code = wear(w.id, old); w.act = 0; w.has = '';
    if (slot === 0 || !extra) { const c = h(w.id, 31); if (dog) { w.act = ACT.lead; w.has = 'dog'; } else if (pram) { w.act = ACT.push; w.has = 'pram'; } else if (old && c < .55) { w.act = ACT.pull; w.has = 'trolley'; } else if (c < (run.market ? .45 : .13)) { w.act = ACT.bags; w.has = 'bags'; } else if (c < .52) w.has = c < .34 ? 'pack' : 'tote'; else if (c < .64) { w.act = ACT.phone; w.has = 'phone'; } else if (c < .68) w.act = ACT.call; else if (c < .74) { w.act = ACT.cup; w.has = 'cup'; } } else w.has = h(w.id, 31) < .3 ? 'pack' : h(w.id, 31) < .55 ? 'tote' : '';
    const t = h(w.id, 37); w.hat = t < .1 ? 'cap' : t < .15 || old && t < .3 ? 'sun' : ''; if (kid && slot > 0) { w.kid = 1; w.sz = .62 + .1 * h(w.id, 3); w.has = h(w.id, 4) < .6 ? 'pack' : ''; w.act = 0; w.hat = ''; } out.push(w); return w; };
  const want = run.n; if (!want || L < 7) return out; run.W = W;
  if (W < PERSON) { // room for one: everybody has a stretch of the walk to himself
    const m = Math.max(1, Math.min(want, Math.floor(L / 17))), l = L / m; for (let k = 0; k < m; k++) { const S0 = k * l + (k ? .6 : .32) + pad, S1 = (k + 1) * l - (k < m - 1 ? .6 : .32) - pad, sp = 1 + h(id, k, 6) * .35; make(k, 0, h(id, k, 4) * 2 * (S1 - S0), S0, S1, .07, sp); } run.big = .16;
    return out; }
  const slots = Math.max(1, Math.min(3, Math.floor(W / 2 / PERSON))), a0 = Math.max(PERSON / 2, Math.min(.42, W / 2 / slots / 2)), sp = (run.aisle?.85:1) + h(id, 6) * .32, big = a0 + (slots - 1) * PERSON, S0 = big + .1 + pad, S1 = L - big - .1 - pad;
  // The turn follows the group. Measuring all strides along the outer
  // arc used to bunch two people on the inner arc almost on top of each
  // other. Retain the full turning envelope for companions on the outside.
  run.big = big;
  run.turnRadius = .66 * big + .34 * a0;
  const round = 2 * (S1 - S0 + Math.PI * run.turnRadius);
  // Arc distance at a 43 cm chord, plus braking distance at walking speed.
  run.queue = Math.max(1.3, 2 * run.turnRadius * Math.asin(.215 / a0) + .27); if (S1 - S0 < 3) return out;
  const most = Math.floor(round / (run.aisle?2.64:3.5)); let left = want, k = 0; const G = []; while (left > 0 && k < most) { const g = Math.min(left, slots > 1 && h(id, k, 21) < .42 ? (slots > 2 && h(id, k, 22) < .25 ? 3 : 2) : 1); G.push(g); left -= g; k++; }
  for (let i = 0; i < k; i++) { const s = (i + .5 + (h(id, i, 4) - .5) * Math.max(0, 1 - (run.aisle?2.07:3.4) * k / round)) * round / k, first = Math.floor(h(id, i, 25) * (slots - G[i] + 1)); for (let j = 0; j < G[i]; j++) make(i, first + j, s, S0, S1, a0, sp, j || G[i] > 1 ? { mate: j, ab: first } : undefined); }
  return out; }
// where on its run a walker is after going u metres: writes x, y, heading into o. ahead: a point that far in front (a dog)
export function locate(w, u, o, inner = 0) {
  const P = w.p, dist = P.dist, S = w.S1 - w.S0, a = w.run.turnRadius || w.run.big || w.a, A = Math.PI * a, R = 2 * (S + A); u = ((u % R) + R) % R; const lat = w.a + (w.slot || 0) * PERSON - inner; let s, side, turn = 0;
  if (u < S) { s = w.S0 + u; side = 1; } else if (u < S + A) { turn = (u - S) / a; s = w.S1 + lat * Math.sin(turn); side = Math.cos(turn); } else if (u < 2 * S + A) { s = w.S1 - (u - S - A); side = -1; turn = Math.PI; } else { turn = Math.PI + (u - 2 * S - A) / a; s = w.S0 + lat * Math.sin(turn); side = Math.cos(turn); }
  let i = 0, end = dist.length - 1; while (end - i > 1) { const mid = (i + end) >> 1; if (dist[mid] <= s) i = mid; else end = mid; }
  const f = Math.max(0, Math.min(1, (s - dist[i]) / (dist[i + 1] - dist[i] || 1))), p = P[i], q = P[i + 1], T = P.tan, tx = T[i * 2] + (T[i * 2 + 2] - T[i * 2]) * f, ty = T[i * 2 + 1] + (T[i * 2 + 3] - T[i * 2 + 1]) * f, l = Math.hypot(tx, ty) || 1, ex = tx / l, ey = ty / l, lo = P.lo[i] + (P.lo[i + 1] - P.lo[i]) * f, hi = P.hi[i] + (P.hi[i + 1] - P.hi[i]) * f, centre=(hi-lo)/2;
  // Single shoppers drift into the available space, easing back to
  // their line before a bend, a turn-around or a narrower section.
  const room=w.spread?Math.max(0,Math.min(w.spread,(hi+lo)/2-lat-.05)):0;
  const drift=room ? room*(.69+.31*Math.sin(.64*s+w.id))*Math.max(0,Math.min(1,(s-w.S0)*.7,(w.S1-s)*.7)):0;
  const off=centre+side*(lat+drift);
  o.x = p[0] + (q[0] - p[0]) * f + ey * off; o.y = p[1] + (q[1] - p[1]) * f - ex * off; const c = Math.cos(turn), n = Math.sin(turn); o.dx = ex * c - ey * n; o.dy = ey * c + ex * n; o.i = i; return o; }
export function tangents(P) { const n = P.length, T = (P.tan = new Float32Array(n * 2)); for (let i = 0; i < n; i++) { const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; T[i * 2] = (b[0] - a[0]) / l; T[i * 2 + 1] = (b[1] - a[1]) / l; } }

// people of different walks meet at corners: the one with the higher number waits until the other has passed
export class Manners {
  constructor() { this.g = new Map(); this.t = null; }
  step(list, t, fixed, eye) { const dt = this.t == null ? 0 : Math.max(0, Math.min(.1, t - this.t)); this.t = t; const G = this.g; G.clear(); const K = (x, y) => Math.floor(x / 2.4) * 100003 + Math.floor(y / 2.4);
    if (eye && eye.y < 2.4 && eye.y > -.3) for (const w of list) passViewer(w,eye,list,fixed,dt);
    for (const w of list) { const k = K(w.x, w.y), a = G.get(k); if (a) a.push(w); else G.set(k, [w]); } for (const w of fixed) { const k = K(w.x, w.y), a = G.get(k); if (a) a.push(w); else G.set(k, [w]); }
    for (const w of list) { let stop = false, hold = false; { const i = Math.floor(w.x / 2.4), j = Math.floor(w.y / 2.4), vx = w.dx * w.sp, vy = w.dy * w.sp, reach = w.has === 'dog' ? 1.15 : w.has === 'pram' ? .9 : 0; for (let p = -1; p <= 1 && !stop; p++) for (let q = -1; q <= 1 && !stop; q++) { const c = G.get((i + p) * 100003 + j + q); if (!c) continue; for (const o of c) { if (o.run === w.run) {
          // The spatial bin includes the walker itself. After braking it
          // must never become its own queue, even when in a group.
          if ((o.lead||o)===(w.lead||w) || (o.lead||o).v>.8 ||
              o.S0!==w.S0 || o.slot!==w.slot) continue;
          const R=2*(w.S1-w.S0+Math.PI*(w.run.turnRadius||w.run.big||w.a));
          const ahead=(((o.u-w.u)%R)+R)%R;
          if (ahead<(w.run.queue||1.3)) {stop=hold=true;break;}
          continue;
        } /* nobody walks into the back of somebody who waits */ if (w.go > t || (o.num != null && w.num < o.num && o.v > .3)) continue; const rx = o.x - w.x, ry = o.y - w.y, d2 = rx * rx + ry * ry; if (d2 > 9 || rx * w.dx + ry * w.dy < -.1) continue; const ox = o.v ? o.dx * o.sp * o.v : 0, oy = o.v ? o.dy * o.sp * o.v : 0; for (const T of [.35, .7, 1.05, 1.4]) { const bx = rx + (ox - vx) * T, by = ry + (oy - vy) * T; for (const f of reach ? [0, reach] : [0]) for (const g of o.has === 'dog' || o.has === 'pram' ? [0, 1.1] : [0]) { const ax = bx - w.dx * f + o.dx * g, ay = by - w.dy * f + o.dy * g; if (ax * ax + ay * ay < .36) stop = true; } if (stop) break; } if (stop) break; } } }
      if (w.mate) { if (stop && w.lead) w.lead.pause = t; continue; } if (w.pause > t - .12) stop = true; /* friends stop together */
      if (stop) { w.wait += dt; if (w.wait > 5 && !hold) { w.go = t + 2.2; w.wait = 0; } } else w.wait = Math.max(0, w.wait - dt * .5); w.v += ((stop ? 0 : 1) - w.v) * Math.min(1, dt * 6); if (w.v < .02) w.v = 0; w.lag += (1 - w.v) * w.sp * dt; } } }
