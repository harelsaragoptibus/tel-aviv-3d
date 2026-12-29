// The water: one small picture of waves, worked out at load, gives the ripples of the sea, the river and the film on the wet sand, the
// net of foam and the light on the sea bed. What water mirrors is the same everywhere: the sky, the sun on the slopes, and beside the
// Yarkon the row of trees on its banks. coast.js says where the shore is and where the swell breaks.
import * as THREE from 'three';
const fr = (v) => v - Math.floor(v), rnd = (n) => fr(Math.sin(n * 127.1 + 311.7) * 43758.5453);

// 256 x 256, seamless: red and green the slope to the east and to the north, blue the height, alpha a net of bubbles
let shared = null;
export function waveTexture() {
  if (shared) return shared; const S = 256, n = S * S, sx = new Float32Array(n), sy = new Float32Array(n), hh = new Float32Array(n), T = new Float32Array(S), px = new Uint8Array(n * 4); for (let i = 0; i < S; i++) T[i] = Math.sin(i / S * 6.283185307);
  for (let w = 0; w < 46; w++) { // waves of whole numbers across the picture, most of them running one way, short ones low
    const k = 2 + 26 * Math.pow(rnd(w + .1), 1.8), a = 0.5 + (rnd(w + .37) + rnd(w + .71) - 1) * 1.9, kx = Math.round(k * Math.cos(a)), ky = Math.round(k * Math.sin(a)), l = Math.hypot(kx, ky); if (l < 1.5) continue; const A = Math.pow(l, -1.45), ph = Math.floor(rnd(w + .53) * S);
    for (let j = 0, q = 0; j < S; j++) for (let i = 0; i < S; i++, q++) { const p = kx * i + ky * j + ph, c = T[(p + 64) & 255] * A; hh[q] += T[p & 255] * A; sx[q] += c * kx; sy[q] += c * ky; } }
  const rms = (a) => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / n), r = Math.max(rms(sx), rms(sy)), rh = rms(hh);
  const G = 15, C = Array.from({ length: G * G }, (_, i) => [rnd(i * 3.1), rnd(i * 5.7 + .3)]); // cells of unlike size: the walls between them are the foam
  for (let j = 0, q = 0; j < S; j++) for (let i = 0; i < S; i++, q++) { const x = i / S * G + hh[q] / rh * .13, y = j / S * G + sx[q] / r * .10, u = Math.floor(x), v = Math.floor(y); let a = 9, b = 9; for (let m = -1; m <= 1; m++) for (let o = -1; o <= 1; o++) { const c = C[((v + o + G) % G) * G + (u + m + G) % G], d = Math.hypot(u + m + c[0] - x, v + o + c[1] - y); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
    px[q * 4] = Math.max(0, Math.min(255, 128 + sx[q] / r * 42)); px[q * 4 + 1] = Math.max(0, Math.min(255, 128 + sy[q] / r * 42)); px[q * 4 + 2] = Math.max(0, Math.min(255, 128 + hh[q] / rh * 42)); px[q * 4 + 3] = 255 * Math.pow(Math.max(0, 1 - (b - a) * 1.35), 1.6); }
  const t = new THREE.DataTexture(px, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; return (shared = t);
}

// p: metres east and north. slope: of the water at p; rough: the square of all slopes too fine to be seen from here
export const waterGLSL = (lowq) => `
  uniform sampler2D uWaves;
  vec2 wL(vec2 p, float len, float c, float s, vec2 go, float amp, inout float h){ vec4 t = texture2D(uWaves, vec2(c * p.x + s * p.y, c * p.y - s * p.x) / len + go * uT); vec2 q = (t.rg * 2.0 - 1.0) * (amp * 3.0); h += (t.b - 0.5) * amp; return vec2(c * q.x - s * q.y, s * q.x + c * q.y); }
  vec2 seaSlope(vec2 p, float px, out float h, out float rough){ h = 0.0; vec2 s = wL(p, 67.0, 0.92, 0.39, vec2(-0.0380, -0.0062), 0.062, h) + wL(p, 16.9, 0.99, -0.14, vec2(-0.0940, 0.0244), 0.060, h);
    ${lowq ? '' : 's += wL(p, 21.3, 0.56, -0.83, vec2(-0.0452, -0.0610), 0.046, h) + wL(p, 4.31, 0.95, 0.31, vec2(-0.2142, 0.0530), 0.062, h) + wL(p, 1.27, 0.64, 0.77, vec2(-0.3310, -0.1220), 0.046, h);'}
    rough = 0.0009 + 0.0038 * smoothstep(0.004, 0.10, px) + 0.0070 * smoothstep(0.05, 0.6, px) + 0.0130 * smoothstep(0.3, 5.0, px); return s; }
  vec3 mirroredSky(vec3 r, vec3 hor, vec3 top){ float h = clamp(r.y, 0.0, 1.0); vec3 c = mix(hor, top, pow(h, 0.42));
    ${lowq ? '' : 'float cl = texture2D(uWaves, r.xz / (r.y + 0.12) * 0.043 + uT * 0.0006).b; c = mix(c, hor * 1.06, smoothstep(0.50, 0.72, cl) * smoothstep(0.04, 0.22, r.y) * 0.55);'} return c; }
  // the sun on slopes as steep as it takes to throw it into the eye: s the slope that is seen, rough what is too fine
  float sunOn(vec3 v, vec3 sun, vec2 s, float rough){ vec3 H = normalize(v + sun); vec2 e = vec2(-H.x, H.z) / max(H.y, 0.05) - s; float c = 1.0 - max(dot(v, H), 0.0), F = 0.02 + 0.98 * c * c * c * c * c; return min(9.0, F * exp(-dot(e, e) / (2.0 * rough)) / (6.2832 * rough) / (4.0 * max(v.y, 0.07) * pow(max(H.y, 0.2), 4.0))); }
  float schlick(vec3 n, vec3 v, float rough){ float c = 1.0 - sqrt(clamp(dot(n, v) * dot(n, v) + rough * 0.9, 0.0, 1.0)); return 0.02 + 0.98 * c * c * c * c * c; }
  float netAt(vec2 p, vec2 go){ return texture2D(uWaves, p / 9.7 + go).a; }
  // white where f says there is foam: a whole sheet at 1, a net with holes below, single threads when little is left
  float foamOf(float f, vec2 p, float px){ vec4 w = textureLod(uWaves, p / 7.3 + uT * 0.002, 4.5); p += (w.rg - 0.5) * 1.3; f *= 0.62 + 0.76 * w.b; float n = 0.62 * netAt(p, vec2(0.004, 0.0021) * uT) + ${lowq ? '0.38 * netAt(p.yx * 0.43, vec2(0.0))' : '0.38 * netAt(p.yx * 2.6 + 3.3, vec2(-0.006, 0.0034) * uT)'}; float k = smoothstep(1.02 - f * 1.12, 1.30 - f * 1.12, n + 0.16); return mix(k, f * 0.80, smoothstep(0.12, 0.9, px)); }
  // light gathered by the ripples on a shallow bed
  float gathered(vec2 p){ float a = netAt(p * 1.9, vec2(0.0140, 0.0082) * uT), b = netAt(p.yx * 1.55 + 1.7, vec2(-0.0104, 0.0128) * uT); return min(a, b); }`;

// ---- sand that has been walked on: heaps, heels and toes, some fresh and some blown half shut (metres per tile below)
export const sandU = { uSd: { value: null }, uSdOn: { value: 0 } }; export const SAND_TILE = 6.4;
export function troddenSand(S = 1024) {
  const H = new Float32Array(S * S), m = S / SAND_TILE, W = (v) => ((v % S) + S) % S, soft = (g, seed) => { const a = Float32Array.from({ length: g * g }, (_, i) => rnd(i * 1.37 + seed)); return (x, y) => { const u = x / S * g, v = y / S * g, i = Math.floor(u), j = Math.floor(v), f = u - i, e = v - j, s = f * f * (3 - 2 * f), t = e * e * (3 - 2 * e), q = (k, l) => a[(l % g) * g + k % g]; return (q(i, j) * (1 - s) + q(i + 1, j) * s) * (1 - t) + (q(i, j + 1) * (1 - s) + q(i + 1, j + 1) * s) * t; }; };
  const n = [[7, .050], [17, .040], [43, .016], [110, .006], [256, .0024]].map(([g, a], i) => [soft(g, i * 77.7), a]); for (let y = 0, q = 0; y < S; y++) for (let x = 0; x < S; x++, q++) { let h = 0; for (const [f, a] of n) h += (f(x, y) - .5) * a; H[q] = h; }
  const dent = (cx, cy, a, l, w, d) => { const c = Math.cos(a), s = Math.sin(a), R = Math.ceil(l * m * 1.1); for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const u = (i * c + j * s) / m / (l / 2), v = (j * c - i * s) / m / (w / 2 * (1 + .22 * u)), r = Math.sqrt(u * u + v * v); if (r > 1.6) continue; const q = W(Math.round(cy * m) + j) * S + W(Math.round(cx * m) + i); H[q] += r < 1 ? -d * (1 - r ** 3) * (.75 + .25 * Math.abs(u)) : d * .25 * Math.exp(-(((r - 1.12) * 7) ** 2)); } };
  for (let k = 0; k < 420; k++) { const a = rnd(k + .13) * 6.283, l = .16 + .22 * rnd(k + .27), b = l * (.45 + .4 * rnd(k + .41)), d = .007 + .026 * rnd(k + .59) ** 2, cx = rnd(k + .71) * 6.4, cy = rnd(k + .83) * 6.4, c = Math.cos(a), s = Math.sin(a), R = Math.ceil(l * m * 1.1); for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const u = (i * c + j * s) / m / (l / 2), v = (j * c - i * s) / m / (b / 2), r2 = u * u + v * v; if (r2 < 4.8) H[W(Math.round(cy * m) + j) * S + W(Math.round(cx * m) + i)] -= d * (Math.exp(-r2 * 1.5) - .30 * Math.exp(-((Math.sqrt(r2) - 1.55) ** 2) * 5)); } } // old steps, half filled again
  for (let k = 0; k < 5; k++) { let x = rnd(k + .2) * 6.4, y = rnd(k + .4) * 6.4, a = rnd(k + .6) * 6.283; for (let q = 0; q < 8; q++) { const s = q % 2 ? 1 : -1; dent(x - Math.sin(a) * .08 * s, y + Math.cos(a) * .08 * s, a + s * .12, .24, .095, .012 + .014 * rnd(k * 11 + q)); x += Math.cos(a) * .62; y += Math.sin(a) * .62; a += (rnd(k * 7 + q) - .5) * .35; } } // and a few of this morning
  const px = new Uint8Array(S * S * 4), e = m / 2; for (let y = 0, q = 0; y < S; y++) for (let x = 0; x < S; x++, q++) { const dx = (H[y * S + W(x + 1)] - H[y * S + W(x - 1)]) * e, dy = (H[W(y + 1) * S + x] - H[W(y - 1) * S + x]) * e, B = 9, hollow = (H[W(y - B) * S + x] + H[W(y + B) * S + x] + H[y * S + W(x - B)] + H[y * S + W(x + B)]) / 4 - H[q]; px[q * 4] = Math.max(0, Math.min(255, 128 - dx * 110)); px[q * 4 + 1] = Math.max(0, Math.min(255, 128 - dy * 110)); px[q * 4 + 2] = Math.max(0, Math.min(255, 128 + H[q] * 1700)); px[q * 4 + 3] = Math.max(0, Math.min(255, 255 - Math.max(0, hollow) * 9000)); }
  const t = new THREE.DataTexture(px, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; sandU.uSd.value = t; sandU.uSdOn.value = 1;
}
// p: the ground, x and z of the world. Two copies, turned, change places over a few metres, so that no print comes back in a row
export const SAND_GLSL = `uniform sampler2D uSd; uniform float uSdOn;
  void sandAt(vec2 p, inout vec3 col, inout vec3 nr){ if (uSdOn < 0.5) return; float k = smoothstep(0.40, 0.60, sN(p * 0.33 + 40.0)); vec2 q = vec2(0.788 * p.x + 0.616 * p.y, 0.788 * p.y - 0.616 * p.x); vec4 a = texture2D(uSd, p / ${SAND_TILE.toFixed(1)}), b = texture2D(uSd, q / ${(SAND_TILE * 1.21).toFixed(2)} + 0.37); vec2 na = (a.xy * 2.0 - 1.0) * 1.16, nb = (b.xy * 2.0 - 1.0) * 1.16; nb = vec2(0.788 * nb.x - 0.616 * nb.y, 0.616 * nb.x + 0.788 * nb.y);
    vec2 n = mix(na, nb, k); float h = mix(a.b, b.b, k), ao = mix(a.a, b.a, k), use = 0.55 + 0.45 * smoothstep(0.32, 0.62, sN(p * 0.055 + 9.0)); // some ground is trodden more than other
    nr.xy = nr.xy * 0.6 + vec2(n.x, -n.y) * use; nr.z = 0.94; col *= mix(1.0, ao, 0.75 * use) * (1.0 + (h - 0.5) * 0.22 * use); }`;
