// Landmarks by night: a wash of warm light from lamps at their feet, dials that glow, lit crowns and rails. The places are those of the
// landmarks themselves; how each is lit is typical. Every material made from Lit asks for the few nearest of them (light.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { level } from './level.js?v=141';
import { SCANS } from './surf.js?v=141';
const N = 6, WARM = [1, .74, .46], GOLD = [1, .68, .38], WHITE = [.95, .88, .74], COOL = [.62, .78, 1];
export const floodU = { uFlA: { value: Array.from({ length: N }, () => new THREE.Vector4()) }, uFlB: { value: Array.from({ length: N }, () => new THREE.Vector4()) }, uFlC: { value: Array.from({ length: N }, () => new THREE.Vector3()) }, uFlK: { value: 0 } };
const HEAD = `uniform vec4 uFlA[${N}], uFlB[${N}]; uniform vec3 uFlC[${N}]; uniform float uFlK;\n`;
// phones keep their short shaders: there only what shines itself is lit
export function floodPatch(sh) { const f = sh.fragmentShader; if (!SCANS || sh.uniforms.uFlA || !f.includes('#include <lights_fragment_begin>') || !/vViewPosition|lights_(physical|phong|lambert)_pars/.test(f)) return; Object.assign(sh.uniforms, floodU);
  sh.fragmentShader = HEAD + f.replace('#include <lights_fragment_begin>', `if (uFlK > 0.02) { vec3 fW = cameraPosition - vViewPosition * mat3(viewMatrix), fN = inverseTransformDirection(normal, viewMatrix); for (int i = 0; i < ${N}; i++) { vec4 a = uFlA[i], b = uFlB[i]; vec2 q = fW.xz - a.xy; float d = length(q); if (d < a.z && fW.y < b.y && fW.y > b.x - 1.0) { float h = clamp((fW.y - b.x) / (b.y - b.x), 0.0, 1.0), e = max(0.0, 0.16 + 0.95 * dot(fN, vec3(q.x / max(d, 0.01), -0.75, q.y / max(d, 0.01)) * 0.8)); totalEmissiveRadiance += diffuseColor.rgb * uFlC[i] * (a.w * uFlK * e * mix(1.0, b.z, sqrt(h)) * (1.0 - smoothstep(a.z * 0.93, a.z, d))); } } }
    #include <lights_fragment_begin>`); }

// x, y, reach, foot, top, strength, what is left of it at the top, colour. By number: the building of that number gives place, reach and height
const PLACES = [
  [-3511, -3600.5, 6.2, 0, 30, 1.0, .40, WARM], // Jaffa clock tower
  { id: 5041, k: 1.0, up: .5, c: GOLD, more: 20, wide: 9 }, // St Peter's church and its bell tower
  [-3919.4, -3641.6, 3.4, 12, 40, 1.0, .7, GOLD],
  [-2837, -2350, 27, 0, 34, 1.1, .7, WARM], // Hassan Bek mosque
  { id: 5397, k: .95, up: .5, c: GOLD, more: 14 }, // Mahmoudiya mosque
  { id: 3042, k: 1.2, up: .8, c: GOLD, more: 14 }, // the Sea Mosque
  { id: 35023, k: .9, up: .35, c: GOLD, more: 1 }, // the sea front of Old Jaffa
  [-4059.8, -3761.4, 6, 4, 19, 1.0, .8, WHITE], // the old lighthouse
  [-3486.3, -3574, 13, 0, 14, 1.1, .6, WARM], // the columns of the New Saraya
  { lm: 'Etzel Museum', k: 1.0, up: .5, c: WARM, more: 1 },
  { id: 44381, k: .75, up: .30, c: WHITE, more: 2 }, // City Hall
  { id: 8913, k: .9, up: .5, c: WARM, more: 14 }, // the Great Synagogue
  { id: 17776, k: 1.0, up: .5, c: WARM, more: 3 }, // Beit Ha'ir
  { id: 12409, k: .55, up: .22, c: COOL, more: 1 }, { id: 12742, k: .55, up: .22, c: COOL, more: 1 }, { id: 12744, k: .55, up: .22, c: COOL, more: 1 }, // the three towers of Azrieli
  { lm: 'Reading chimney', k: 1.6, up: .45, c: WHITE, more: 2 },
  { lm: 'Shalom Meir Tower', k: .4, up: .15, c: WHITE, more: 1 },
];
export function createFloodlights({ world, list, roads, street, river, edges, lowq }) {
  const L = [], byId = new Map(); for (const b of list) if (b.pts) byId.set(b.i, b);
  for (const p of PLACES) { if (Array.isArray(p)) { L.push(p); continue; } const b = p.id !== undefined ? byId.get(p.id) : list.find((q) => q.lm === p.lm && q.pts); if (!b) continue; const r = Math.max(...b.pts.map((q) => Math.hypot(q[0] - b.cx, q[1] - b.cy))) + 1.5 + (p.wide || 0), f = level(b.cx, b.cy); L.push([b.cx, b.cy, r, f, f + b.h + p.more, p.k, p.up, p.c]); }
  // ---- things that shine themselves
  const G = [], put = (g, c) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); g.deleteAttribute('normal'); const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); G.push(g); }, bar = (a, b, h, w, t, c) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < .05) return; const g = new THREE.BoxGeometry(l, t, w); g.rotateY(Math.atan2(b[1] - a[1], b[0] - a[0])); g.translate((a[0] + b[0]) / 2, h, -(a[1] + b[1]) / 2); put(g, c); };
  for (let k = 0; k < 4; k++) { const t = .30 + k * Math.PI / 2, g = new THREE.CircleGeometry(.84, 24); g.rotateY(t); const d = 5.15 / 2 + .14; g.translate(-3511 + Math.sin(t) * d, 20.95, 3600.5 + Math.cos(t) * d); put(g, [1.5, 1.15, .66]); } // the four dials of the clock
  for (const id of [12409, 12742, 12744]) { const b = byId.get(id); if (!b) continue; const n = b.pts.length, out = b.pts.map(([x, y]) => { const d = Math.hypot(x - b.cx, y - b.cy) || 1; return [x + (x - b.cx) / d * .45, y + (y - b.cy) / d * .45]; }); for (let i = 0; i < n; i++) for (const h of [b.h - .8, b.h - 4.6]) bar(out[i], out[(i + 1) % n], h, .12, .32, [.75, .95, 1.25]); } // crowns
  { const c = list.find((q) => q.lm === 'Reading chimney' && q.pts); if (c) for (const h of [c.h - 2, c.h * .55]) for (let k = 0; k < 4; k++) { const g = new THREE.SphereGeometry(.55, 6, 4), r = 4.4 - 1.2 * h / c.h; g.translate(c.cx + Math.cos(k * 1.571) * r, h, -c.cy + Math.sin(k * 1.571) * r); put(g, [2.2, .08, .03]); } } // red lamps for the aircraft
  const rail = (p, off, step, h, c) => { let left = 0; for (let i = 0; i + 1 < p.length; i++) { const [a, b] = p[i], [d, e] = p[i + 1], l = Math.hypot(d - a, e - b); if (l < .01) continue; const nx = -(e - b) / l, ny = (d - a) / l; for (let s = left; s < l; s += step) { const x = a + (d - a) * s / l, y = b + (e - b) * s / l, q = [x + nx * off, y + ny * off]; bar(q, [q[0] + (d - a) / l * .5, q[1] + (e - b) / l * .5], h(x, y), .06, .08, c); } left = (Math.ceil((l - left) / step) * step + left) - l; } };
  let bridges = 0; if (river) for (const r of roads) { if (!r.pts || !(r.layer > 0) || !street(r)) continue; const p = r.pts; if (!p.some((q) => river.at(q[0], q[1]) > 3)) continue; bridges++; for (const s of [-1, 1]) rail(p, s * ((r.w || 7) / 2 + .35), 2.2, (x, y) => level(x, y) + .55, [1.3, .86, .46]); } // the bridges of the Yarkon: a row of small lamps along both rails
  for (const s of [-2.6, 2.6]) rail([[-1613.5, 1590.2], [-1515.5, 1664.2]], s, 1.6, () => .42, [1.3, .92, .55]); // and the old bridge at its mouth
  if (!lowq) for (const e of edges || []) rail(e, .5, 7, () => .32, [1.2, .82, .44]); // the promenade: lamps in the kerb above the sand
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }), m = new THREE.Mesh(mergeGeometries(G), mat); m.visible = false; m.raycast = () => {}; m.userData.noPhoto = true; m.renderOrder = 5; world.add(m);
  let lx = 1e9, ly = 1e9; return { places: L, bridges, tick(x, y, k) { floodU.uFlK.value = k;
    // The shader never samples the arrays in daylight. Preserve their
    // last valid values until they can contribute to a night frame.
    floodU.uFlA.needsUpdate=floodU.uFlB.needsUpdate=floodU.uFlC.needsUpdate=k>.02;
    m.visible = k > .05; mat.opacity = Math.min(1, k); if (k < .02 || Math.hypot(x - lx, y - ly) < 15) return; lx = x; ly = y; const near = L.map((p) => [Math.max(0, Math.hypot(p[0] - x, p[1] - y) - p[2]) / (20 + p[4]), p]).sort((a, b) => a[0] - b[0]).slice(0, N); near.forEach(([, p], i) => { floodU.uFlA.value[i].set(p[0], -p[1], p[2], p[5]); floodU.uFlB.value[i].set(p[3], p[4], p[6], 0); floodU.uFlC.value[i].set(...p[7]); }); } };
}
