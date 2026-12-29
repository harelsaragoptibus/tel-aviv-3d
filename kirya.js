// Landmark TLV and its square, Sarona, and the Azrieli side of the Ayalon: the places people arrive at on foot, built
// from photographs and the municipal aerial. Three steps, called by app.js: shapeKirya changes the volumes of the
// buildings here before the city is raised, plantKirya replaces survey trees where the ground has been rebuilt since,
// createKirya adds everything that is not an extrusion. Sources and measurements: README.md, "Landmark and Sarona".
import { lampHalo } from './night.js?v=142';
import * as THREE from 'three';
import { Bag, COL, rnd, bench, lounger, picnic, lamp, bin, bollard, hoop, stakes, tuft, shrub, hedge, planter, sail } from './kirya_kit.js?v=142';
import { A as LA, TREES, CLEAR, SARONA, HOUSES } from './kirya_data.js?v=142';
import { shapeSarona, buildSarona } from './kirya_sarona.js?v=142';
import { shapeTowers, buildTowers, COURT, ccw, edges } from './kirya_towers.js?v=142';
import { shapeStreet, buildStreet, laneMid } from './kirya_street.js?v=142';
import { shapeAzrieli, buildAzrieli } from './kirya_azrieli.js?v=142';

// ---- Landmark tower A in its own frame: s runs north to south along the long side, t west to east, z up
const FA = (() => { const [NE, NW, SW, SE] = LA.corners, m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], n = m(NE, NW), s = m(SE, SW), c = m(n, s), hl = Math.hypot(s[0] - n[0], s[1] - n[1]) / 2, ux = (s[0] - n[0]) / hl / 2, uy = (s[1] - n[1]) / hl / 2, wx = -uy, wy = ux, hw = Math.hypot(NE[0] - NW[0], NE[1] - NW[1]) / 2;
  return { hl, hw, at: (a, b) => [c[0] + ux * a + wx * b, c[1] + uy * a + wy * b], S: [ux, uy, 0], E: [wx, wy, 0], yaw: Math.atan2(wy, wx) }; })();
const P3 = (s, t, z) => { const q = FA.at(s, t); return [q[0], q[1], z]; };
const AT = LA.atrium / 2; // half the width of the atrium

export function shapeKirya({ B, VAR, log, roofC }) {
  const L = B.list, set = (i, name, vols, o = {}) => { const b = L[i]; if (!b || !b.pts) return null; b.vols = vols(b); if (name) { b.lm = name; log.push({ name, h: Math.round(b.h), x: Math.round(b.cx), y: Math.round(b.cy), vols: b.vols.length }); } return Object.assign(b, o); };
  const ring = (a) => a.map((q) => FA.at(q[0], q[1]));
  set(LA.id, 'Landmark TLV', () => { const wing = (s0, s1) => ({ pts: ring([[s0, FA.hw], [s0, -FA.hw], [s1, -FA.hw], [s1, FA.hw]]), y0: 12.4, y1: LA.h, variant: VAR.GLASS, tint: LA.glass, wrap: false }); return [wing(-FA.hl, -AT), wing(AT, FA.hl)]; });
  { const b = L[LA.id], a = FA.at(-AT, FA.hw - .9), c = FA.at(AT, FA.hw - .9), d = FA.at(AT, -FA.hw + .9), e = FA.at(-AT, -FA.hw + .9); if (b) b.signFaces = [{ a: c, q: a, len: 16.4, w: 14, up: 3 }, { a: e, q: d, len: 16.4, w: 14, up: 3 }]; } // the letters hang on the pale panel between the wings
  set(LA.b.id, 'Landmark TLV B', (b) => [{ pts: LA.b.base, y0: 0, y1: LA.b.podium, variant: VAR.GLASS, tint: [112, 128, 132], wrap: false }, { pts: LA.b.tower, y0: LA.b.podium, y1: b.h, variant: VAR.GLASS, tint: LA.glass, wrap: false }]);
  for (const i of LA.kiosks) set(i, null, () => [], { h: 5.7 }); // drawn panel by panel below
  shapeSarona({ B, VAR, roofC, log }); shapeAzrieli({ B, VAR, roofC, log }); shapeTowers({ B, VAR, roofC, log }); shapeStreet({ B, VAR, roofC, log });
}
export async function plantKirya(tiles, getTile, tick) { // ground rebuilt after the tree survey: its trees go, the ones in the photographs come
  const inR = (x, y, r) => x > r[0] && x < r[2] && y > r[1] && y < r[3]; let out = 0;
  // Only a small part of the city intersects the rebuilt district.
  const bounds = rects => [Math.min(...rects.map(r => r[0])), Math.min(...rects.map(r => r[1])),
    Math.max(...rects.map(r => r[2])), Math.max(...rects.map(r => r[3]))];
  const cleared = bounds(CLEAR), [west, south, east, north] = bounds(SARONA.lanes);
  for (const t of tiles.values()) { const n = t.trees.length; if (!n) continue; t.trees = t.trees.filter((q) => !inR(q[0], q[1], cleared) || !CLEAR.some((r) => inR(q[0], q[1], r))); out += n - t.trees.length; }
  for (const t of tiles.values()) for (const q of t.trees) if (q[0] > -1017 && q[0] < -832) { const m = laneMid(q[0]); if (q[1] > m + 2 && q[1] < m + 8.2) q[1] = m + 8.4 + (Math.abs(q[0]) % 1) * .5; } // the trees of HaArba'a Street stand behind the cycle lane
  let batch = 0;
  for (const t of tiles.values()) {
    if (++batch % 100 === 0) await tick();
    for (const q of t.trees) {
      if (q[0] <= west - .5 || q[0] >= east + .5 || q[1] <= south - .5 || q[1] >= north + .5) continue;
      for (const [x0, y0, x1, y1] of SARONA.lanes) {
        if (!(q[0] > x0 - .5 && q[0] < x1 + .5 && q[1] > y0 - .5 && q[1] < y1 + .5)) continue;
        if (x1 - x0 < y1 - y0) q[0] = q[0] < (x0 + x1) / 2 ? x0 - 1.1 : x1 + 1.1; else q[1] = q[1] < (y0 + y1) / 2 ? y0 - 1.1 : y1 + 1.1;
      } // the lanes of Sarona are clear paving, their trees stand in the beds beside them
    }
  }
  for (const [x, y, sp] of [...TREES, ...COURT.map(([a, b]) => [a, b, 0])]) getTile(x, y).trees.push([x, y, sp, 1]); return { out, in: TREES.length };
}

const hit = (r, x, y) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [a, b] = r[i], [d, e] = r[j]; if ((b > y) !== (e > y) && x < ((d - a) * (y - b)) / (e - b) + a) c = !c; } return c; };
export async function createKirya(ctx) { // { world, Lit, grain, LAYER, surface, flatLayer, lowq, glow }
  const meshes = [], root = ctx.world, world = { add: (m) => { meshes.push(m); root.add(m); } }; ctx = { ...ctx, world };
  const { Lit, lowq } = ctx, D = THREE.DoubleSide, lin = (r, g, b) => new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace), P = (o) => (lowq ? {} : o);
  const M = {
    hard: new Lit({ vertexColors: true, side: D, ...P({ roughness: .62 }) }), stone: ctx.grain(new Lit({ vertexColors: true, side: D }), ctx.LAYER.plaster, 1.8, .8), leaf: new Lit({ vertexColors: true, side: D, ...P({ roughness: .8, envMapIntensity: .4 }) }),
    inside: new Lit({ vertexColors: true, side: D, emissive: 0xffc98a, emissiveIntensity: 0, ...P({ roughness: .5 }) }), glow: new Lit({ vertexColors: true, side: D, emissive: 0xffe2b0, emissiveIntensity: 0 }),
    pane: new Lit({ color: 0x9fbfca, side: D, transparent: true, opacity: lowq ? .3 : .26, depthWrite: false, ...P({ roughness: .05, envMapIntensity: 1.6 }) }), dark: new Lit({ color: lin(.035, .075, .09), side: D, ...P({ roughness: .06, envMapIntensity: 1.5 }) }), win: new Lit({ color: lin(.035, .075, .09), side: D, emissive: 0xffc27a, emissiveIntensity: 0, ...P({ roughness: .06, envMapIntensity: 1.5 }) }), shop: new Lit({ color: lin(.05, .08, .085), side: D, transparent: true, opacity: .5, depthWrite: false, ...P({ roughness: .05, envMapIntensity: 1.6 }) }),
    violet: new Lit({ vertexColors: true, side: D, emissive: 0x8a2cff, emissiveIntensity: 0 }), // the station's space frame, lit violet at night
    tile: ctx.grain(new Lit({ vertexColors: true, side: D }), ctx.LAYER.tiles, 2.6, .9), silver: new Lit({ vertexColors: true, side: D, ...P({ roughness: .2, metalness: .45, envMapIntensity: 1.25 }) }), silverLit: new Lit({ vertexColors: true, side: D, emissive: 0xfff0da, emissiveIntensity: 0, ...P({ roughness: .2, metalness: .45, envMapIntensity: 1.25 }) }), gate: new Lit({ vertexColors: true, side: D, emissive: 0xfff0dc, emissiveIntensity: 0 }), pale: new Lit({ color: lin(.30, .45, .42), side: D, ...P({ roughness: .18, envMapIntensity: 1.1 }) }), cloth: new Lit({ vertexColors: true, side: D }), water: new Lit({ color: lin(.012, .022, .018), side: D, ...P({ roughness: .05, envMapIntensity: 1.3 }) }),
  };
  // the ground: drawn flat like the streets, with a pattern of its own (irregular flagstones, long granite slabs, deck boards)
  const patt = (hex, body) => { const m = new Lit({ color: hex, side: D }); m.onBeforeCompile = (sh) => { sh.vertexShader = 'varying vec3 vKW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vKW = (modelMatrix * vec4(transformed, 1.0)).xyz;'); sh.fragmentShader = `varying vec3 vKW; float kH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } vec2 kP(vec2 i){ return vec2(kH(i), kH(i + 17.3)) * .72 + .14; } float kN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(kH(i), kH(i + vec2(1., 0.)), f.x), mix(kH(i + vec2(0., 1.)), kH(i + 1.), f.x), f.y); }\n` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n { vec2 p = vKW.xz; float fwp = max(fwidth(p.x), fwidth(p.y)); ${body} diffuseColor.rgb *= .93 + .1 * kN(p * .4) + .05 * kN(p * 7.0); }`); }; m.customProgramCacheKey = () => 'kir' + body.length + body.slice(0, 40); return m; };
  const G = {
    crazy: patt(0xcbbfab, `vec2 g = p / .95, i = floor(g), f = fract(g), mb = vec2(0.), mr = vec2(0.); float md = 9.0; for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) { vec2 o = vec2(float(a), float(b)), r = o + kP(i + o) - f; float d = dot(r, r); if (d < md) { md = d; mr = r; mb = i + o; } } float e = 9.0; for (int a = -2; a <= 2; a++) for (int b = -2; b <= 2; b++) { vec2 o = vec2(float(a), float(b)), r = o + kP(i + o) - f; if (dot(mr - r, mr - r) > 1e-4) e = min(e, dot(.5 * (mr + r), normalize(r - mr))); } float j = 1.0 - smoothstep(.012, .03 + fwp, e); diffuseColor.rgb *= .88 + .2 * kH(mb) - j * .42 * (1.0 - smoothstep(.15, .5, fwp));`),
    film: patt(0xd6cbb6, `vec2 g = vec2(p.y/.33,p.x/1.22);
      g.y+=.5*mod(floor(g.x),2.);
      vec2 i=floor(g), f=fract(g);
      float stone=kH(i), j=min(min(f.x,1.-f.x)*.33,min(f.y,1.-f.y)*1.22);
      float seam=1.-smoothstep(.002,.009+fwp*.32,j);
      float tone=stone<.21?.41:stone<.5?.67:.97;
      diffuseColor.rgb*=mix(vec3(.74),mix(vec3(1.,1.,1.),vec3(.94,.98,1.1),1.-tone)*(tone-.21*seam),1.-smoothstep(.09,.27,fwp));`),
    granite: patt(0x8b8d90, `vec2 g = vec2(p.y / .3, p.x / .9); g.y += .5 * mod(floor(g.x), 2.0); vec2 f = fract(g), i = floor(g); float j = 1.0 - smoothstep(.0, .03, min(f.x, 1.0 - f.x) * .3) * smoothstep(.0, .03, min(f.y, 1.0 - f.y) * .9); diffuseColor.rgb *= .87 + .24 * kH(i) - j * .3 * (1.0 - smoothstep(.08, .3, fwp));`),
    deck: patt(0x9a7660, `float g = p.y / .14, j = smoothstep(.9, .97, fract(g)); float b = floor(p.x / 2.4 + .5 * mod(floor(g), 2.0)); diffuseColor.rgb *= .8 + .32 * kH(vec2(floor(g), b)) + .08 * kN(vec2(p.x * 1.5, p.y * 40.0)) - j * .5 * (1.0 - smoothstep(.04, .14, fwp));`),
    cyc: patt(0x2f8a55, 'diffuseColor.rgb *= .86 + .22 * kN(p * 1.3);'), paint: patt(0xe9ebe6, 'diffuseColor.rgb *= .9 + .12 * kN(p * 9.0);'), band: patt(0x3c3f42, ''), lawn: ctx.surface(new Lit({ color: lowq ? 0x86ad5c : lin(.13, .22, .05), side: D }), 4), soil: patt(0x5a4634, 'diffuseColor.rgb *= .8 + .4 * kN(p * 5.0);'), pale: patt(0xcfc8ba, `vec2 f = fract(p / .8); float j = 1.0 - smoothstep(.0, .02, min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y))); diffuseColor.rgb *= .95 + .1 * kH(floor(p / .8)) - j * .25 * (1.0 - smoothstep(.1, .4, fwp));`), gravel: ctx.surface(new Lit({ color: 0xc2ae90, side: D }), 10),
  };
  const flats = new Map(), flat = (kind, y, ...rings) => { const k = kind + '|' + y; if (!flats.has(k)) flats.set(k, { kind, y, p: [] }); const a = flats.get(k).p; for (const r of rings) for (const t of THREE.ShapeUtils.triangulateShape(r.map((q) => new THREE.Vector2(q[0], q[1])), [])) for (const i of t) a.push(r[i][0], 0, -r[i][1]); };
  const R = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], solid = []; // solid: what walkers must go round
  const zones = [];
  function put(bag, mat, o = {}) {
    if (!bag.p.length) return null;
    if (o.cells) {
      const byCell = new Map();
      for (let i = 0; i < bag.p.length; i += 9) {
        const k = Math.floor(bag.p[i]/o.cells) + '_' + Math.floor(bag.p[i+2]/o.cells);
        let q = byCell.get(k);
        if (!q) byCell.set(k, q = new Bag());
        for (let j = 0; j < 9; j++) q.p.push(bag.p[i+j]);
        for (let j = 0; j < 3; j++) q.c.push(bag.c[i/3+j]);
      }
      bag.p.length = bag.c.length = 0;
      for (const q of byCell.values()) put(q, mat, { ...o, cells:0 });
      return null;
    }
    const zone = o.near ? { enabled:false, d:o.near } : null;
    const { m, sphere } = bag.page(mat, o.cast ?? true, ctx.stream, ctx.sink, zone && (() => zone.enabled));
    bag.p.length = bag.c.length = 0;
    if (o.photo !== false) m.userData.noPhoto = false;
    world.add(m);
    if (zone) zones.push(Object.assign(zone, { m, x:sphere.center.x, y:-sphere.center.z, r:sphere.radius }));
    return m;
  }
  const lampsAt = [];

  await ctx.yieldBatch();
  // ================= Landmark tower A
  {
    const S = new Bag(), GT = new Bag(), I = new Bag(), dk = new Bag(), pn = new Bag(), sh = new Bag(), pl = new Bag(), W = 0xe8eaeb, hw = FA.hw, hl = FA.hl;
    const beam = (a, b, out, w = 1.0, d = .8) => S.bar(a, b, w, d, W, out);
    const grid = (f, q, out, z0, half, K) => { for (const s of [q, 3 * q]) { for (let k = 0; k < K; k++) for (const e of [-1, 1]) { const za = z0 + half * k, zb = za + half; k % 2 ? beam(f(s + e * q, za), f(s, zb), out) : beam(f(s, za), f(s + e * q, zb), out); } for (const e of [-1, 1]) beam(f(s, z0), f(s + e * q * z0 / half, 0), out); } };
    const o = .42, q = (hl - AT) / 4, qe = hw / 2;
    for (const [s0, sg] of [[-hl, 1], [AT, 1]]) for (const e of [-1, 1]) grid((s, z) => P3(s0 + s, e * (hw + o), z), q, FA.E, LA.z0, LA.half, 10);
    for (const e of [-1, 1]) grid((s, z) => P3(e * (hl + o), -hw + s, z), qe, FA.S, LA.z0, LA.half, 10);
    // between the wings: the glazed atrium, seen through from side to side, with a bridge and a flight of stairs on every floor
    const z1 = 151.5, gt = hw - 3.5; for (const e of [-1, 1]) {
      const ap = LA.z0 + 2 * LA.half, zn = LA.z0 + LA.half; for (const g of [-1, 1]) beam(P3(0, e * (hw + o), ap), P3(g * AT, e * (hw + o), zn), FA.E); // the great inverted V in front of it
      pn.quad(P3(-AT, e * gt, 12.5), P3(AT, e * gt, 12.5), P3(AT, e * gt, z1), P3(-AT, e * gt, z1), W); pl.quad(P3(-AT, e * (hw - .9), z1), P3(AT, e * (hw - .9), z1), P3(AT, e * (hw - .9), 160.7), P3(-AT, e * (hw - .9), 160.7), W); S.quad(P3(-AT, e * (hw - .9), z1), P3(AT, e * (hw - .9), z1), P3(AT, e * gt, z1), P3(-AT, e * gt, z1), 0xc9d4d4);
      for (let i = 1; i < 8; i++) S.bar(P3(-AT + i * AT / 4, e * gt, 12.5), P3(-AT + i * AT / 4, e * gt, z1), .05, .09, 0x59646a, FA.E); for (let z = 12.5; z < z1; z += 3.7) S.bar(P3(-AT, e * gt, z), P3(AT, e * gt, z), .06, .1, 0x59646a, FA.E);
      for (const g of [-1, 1]) { for (const s of [AT - .7, AT - 2.6]) I.bar(P3(g * s, e * (gt - 1.2), 0), P3(g * s, e * (gt - 1.2), z1), .3, .3, W, FA.E); for (let z = 5; z < z1; z += 3.7) I.bar(P3(g * (AT - .7), e * (gt - 1.2), z), P3(g * (AT - 2.6), e * (gt - 1.2), z), .3, .3, W); } } // the lift shafts' white steel
    S.quad(P3(-AT, -hw + .9, 160.7), P3(AT, -hw + .9, 160.7), P3(AT, hw - .9, 160.7), P3(-AT, hw - .9, 160.7), 0xaab4b6);
    for (let k = 0; k < 37; k++) { const z = 12.4 + 3.7 * k; if (k) { const c = FA.at(0, 0); I.box(c[0], c[1], z - 1.05, 7.4, 2 * AT, 1.1, 0xf1efea, FA.yaw, ''); I.box(c[0], c[1], z - 1.09, 6.6, 2 * AT, .04, 0xffd9a0, FA.yaw, ''); } const d = k % 2 ? 1 : -1; if (k && k < 36) for (const e of [-1, 1]) I.bar(P3(-d * 5.2, e * 4.9, z), P3(d * 5.2, e * 4.9, z + 3.7), 1.7, 1.25, 0xf4f2ee); }
    // the base of the two wings: shop glass under a thin canopy, a glazed first floor, two ribbed white bands
    const inr = (a, b) => { const c = FA.at(a, b); return [c[0], c[1]]; };
    const front = (f, L, out, door) => { // f(l, d, z): along the wall, metres in front of it, height
      const n = Math.max(1, Math.round(L / 2.95)), w = L / n; sh.quad(f(0, -1, 0), f(L, -1, 0), f(L, -1, 4.1), f(0, -1, 4.1), W); dk.quad(f(0, -.12, 4.9), f(L, -.12, 4.9), f(L, -.12, 11), f(0, -.12, 11), W); I.quad(f(0, -6, 0), f(L, -6, 0), f(L, -6, 4.1), f(0, -6, 4.1), 0x8a7a66); I.quad(f(0, -6, 4.05), f(L, -6, 4.05), f(L, -1, 4.05), f(0, -1, 4.05), 0xd8d2c6); I.quad(f(0, -6, .03), f(L, -6, .03), f(L, -1, .03), f(0, -1, .03), 0x77706a);
      for (const [za, zb, d] of [[4.42, 4.95, .14], [11, 12.4, .16]]) { S.hexa([f(0, -.2, za), f(L, -.2, za), f(L, d, za), f(0, d, za)], [f(0, -.2, zb), f(L, -.2, zb), f(L, d, zb), f(0, d, zb)], W); const m = Math.round((zb - za) / .14); for (let i = 1; i < m; i++) S.bar(f(0, d + .01, za + i * .14), f(L, d + .01, za + i * .14), .03, .02, 0xa9adb0, out); }
      S.hexa([f(0, -1.1, 4.12), f(L, -1.1, 4.12), f(L, 2.6, 4.12), f(0, 2.6, 4.12)], [f(0, -1.1, 4.32), f(L, -1.1, 4.32), f(L, 2.6, 4.38), f(0, 2.6, 4.38)], W); for (let i = 0; i < 16; i++) S.bar(f(.2, -.9 + i * .22, 4.09), f(L - .2, -.9 + i * .22, 4.09), .09, .06, 0xc6cacc);
      for (let i = 0; i <= n; i++) { const l = i * w; S.bar(f(l, -1, 0), f(l, -1, 4.1), .08, .14, 0xb9bfc2, out); S.bar(f(l, -.08, 4.9), f(l, -.08, 11), .07, .12, 0x9aa6ab, out); if (i % 2) S.bar(f(l, 2.45, 4.36), f(l, 0, 6.5), .05, .05, 0xc9cdd0); }
      for (let i = 0; i < n; i++) if (door(i, n)) { const l = (i + .5) * w; for (const e of [-1.05, 0, 1.05]) S.bar(f(l + e, -.95, 0), f(l + e, -.95, 2.7), .1, .1, 0xeef0f1, out); S.bar(f(l - 1.1, -.95, 2.72), f(l + 1.1, -.95, 2.72), .12, .1, 0xeef0f1, out); for (const e of [-.18, .18]) S.bar(f(l + e, -.86, .8), f(l + e, -.86, 1.6), .035, .035, 0x8f979b); }
      const mid = f(L / 2, -1, 0); };
    const LB = AT + 2.4; for (const e of [-1, 1]) { front((l, d, z) => P3(-hl + l, e * (hw + d), z), hl - LB, FA.E, (i, n) => i % 4 === 1); front((l, d, z) => P3(LB + l, e * (hw + d), z), hl - LB, FA.E, (i, n) => i % 4 === 2); front((l, d, z) => P3(e * (hl + d), -hw + l, z), 2 * hw, FA.S, (i, n) => i % 4 === 1); }
    for (const [a, b] of [[-hl, -AT], [AT, hl]]) S.quad(P3(a, -hw, 12.4), P3(b, -hw, 12.4), P3(b, hw, 12.4), P3(a, hw, 12.4), 0x9da3a6);
    // the entrance hall: a glass box in the gap, and on each side a folded white gate in the shape of the façade's V
    for (const e of [-1, 1]) { const tf = hw + 1.3, tg = hw + 4.9, z = 12.5;
      pn.quad(P3(-LB, e * tf, 0), P3(LB, e * tf, 0), P3(LB, e * tf, z), P3(-LB, e * tf, z), W); for (const g of [-1, 1]) pn.quad(P3(g * LB, e * tf, 0), P3(g * LB, e * (hw - 1), 0), P3(g * LB, e * (hw - 1), z), P3(g * LB, e * tf, z), W); pn.quad(P3(-LB, e * tf, z), P3(LB, e * tf, z), P3(LB, e * gt, z), P3(-LB, e * gt, z), W);
      for (let i = 0; i <= 10; i++) { const s = -LB + i * LB / 5; S.bar(P3(s, e * tf, 0), P3(s, e * tf, z), .06, .16, 0xc3cacd, FA.E); I.bar(P3(s, e * tf, z - .2), P3(s, e * gt, z - .2), .16, .36, W); } for (const zz of [4.3, 8.4, 12.5]) S.bar(P3(-LB, e * tf, zz), P3(LB, e * tf, zz), .08, .16, 0xc3cacd, FA.E); I.bar(P3(-LB, e * gt, 11.9), P3(LB, e * gt, 11.9), .5, .9, W);
      const fo = [[-7.9, 0], [0, 13.8], [7.9, 0]], fi = [[-6.9, 0], [0, 12.05], [6.9, 0]], ri = [[-5.3, 0], [0, 9.5], [5.3, 0]], at = (a, t) => P3(a[0], e * t, a[1]);
      for (const k of [0, 1]) { GT.quad(at(fo[k], tg), at(fo[k + 1], tg), at(fi[k + 1], tg), at(fi[k], tg), 0xf0f1f2); GT.quad(at(fi[k], tg), at(fi[k + 1], tg), at(ri[k + 1], tf + .1), at(ri[k], tf + .1), 0xdcdfe1); GT.quad(at(fo[k], tg), at(fo[k + 1], tg), at([fo[k + 1][0] * .9, fo[k + 1][1] * .92], tf), at([fo[k][0] * .9, 0], tf), W); I.bar(at([ri[k][0] * .97, ri[k][1]], tf - 1.2), at([ri[k + 1][0], ri[k + 1][1] + 2.2], tf - 1.2), .9, .9, W, FA.E); }
      // the revolving door between two glazed swing doors
      const c = FA.at(0, e * (tf + .2)); S.cyl(c[0], c[1], 3.4, 3.75, 1.75, 1.75, 0x8f979b, 20); S.cyl(c[0], c[1], .02, .06, 1.75, 1.75, 0x55595c, 20); for (let i = 0; i < 14; i++) { const a = i / 14 * 6.2832; if (Math.abs(Math.sin(a - FA.yaw)) > .45) { const b = a + .4488; pn.quad([c[0] + Math.cos(a) * 1.7, c[1] + Math.sin(a) * 1.7, 0], [c[0] + Math.cos(b) * 1.7, c[1] + Math.sin(b) * 1.7, 0], [c[0] + Math.cos(b) * 1.7, c[1] + Math.sin(b) * 1.7, 3.4], [c[0] + Math.cos(a) * 1.7, c[1] + Math.sin(a) * 1.7, 3.4], W); S.cyl(c[0] + Math.cos(a) * 1.72, c[1] + Math.sin(a) * 1.72, 0, 3.4, .035, .035, 0x8f979b, 5, null); } }
      S.cyl(c[0], c[1], 0, 3.4, .05, .05, 0x8f979b, 6); for (let i = 0; i < 4; i++) { const a = .5 + i * 1.5708; S.bar([c[0], c[1], 1.05], [c[0] + Math.cos(a) * 1.6, c[1] + Math.sin(a) * 1.6, 1.05], .05, .05, 0x8f979b); S.bar([c[0], c[1], 3.3], [c[0] + Math.cos(a) * 1.6, c[1] + Math.sin(a) * 1.6, 3.3], .06, .08, 0x8f979b); S.bar([c[0] + Math.cos(a) * 1.6, c[1] + Math.sin(a) * 1.6, 0], [c[0] + Math.cos(a) * 1.6, c[1] + Math.sin(a) * 1.6, 3.3], .05, .05, 0x8f979b); }
      for (const g of [-1, 1]) { for (const s of [2.35, 3.2, 4.05]) S.bar(P3(g * s, e * (tf + .06), 0), P3(g * s, e * (tf + .06), 2.6), .09, .09, 0x6d757a, FA.E); S.bar(P3(g * 2.3, e * (tf + .06), 2.62), P3(g * 4.1, e * (tf + .06), 2.62), .12, .1, 0x6d757a, FA.E); } }
    { // inside: marble floor, timber walls with the lift doors, a gallery, two pairs of escalators to the west, the marble desk
      I.quad(P3(-AT, -hw - 1.3, .04), P3(AT, -hw - 1.3, .04), P3(AT, hw + 1.3, .04), P3(-AT, hw + 1.3, .04), 0xe9e5dd); for (const g of [-1, 1]) { const w = g * (AT - .1); I.quad(P3(w, -hw + 1, 0), P3(w, hw - 1, 0), P3(w, hw - 1, 12.4), P3(w, -hw + 1, 12.4), 0x9a6b3f); for (const z of [0, 5.1]) for (let i = 0; i < 7; i++) { const t = -9 + i * 3; I.bar(P3(g * (AT - .16), t, z), P3(g * (AT - .16), t, z + 2.7), 1.25, .06, 0x191a1c, FA.S); }
        const c = FA.at(g * (AT - 1.2), 0); I.box(c[0], c[1], 4.1, 2 * gt - 3, 2.2, .95, 0xf2f1ee, FA.yaw, ''); pn.quad(P3(g * (AT - 2.25), -gt + 1.5, 5.05), P3(g * (AT - 2.25), gt - 1.5, 5.05), P3(g * (AT - 2.25), gt - 1.5, 6.1), P3(g * (AT - 2.25), -gt + 1.5, 6.1), W);
        for (const d of [3.9, 5.1]) { I.bar(P3(g * d, 0, .1), P3(g * d, -9.6, 4.95), .95, .35, 0x2a2c2f); for (const h of [-.52, .52]) I.bar(P3(g * d + h, .2, .75), P3(g * d + h, -9.8, 5.75), .06, 1.0, 0xdfe2e4); }
        for (let i = 0; i < 6; i++) { const q0 = FA.at(g * 6.4, 1.6 + i * 1.1); I.box(q0[0], q0[1], 0, .22, 1.2 * .2, 1.05, 0xf3f3f1, FA.yaw); } }
      const c = FA.at(3.9, 9.5); I.box(c[0], c[1], 0, 6.2, 1.1, 1.12, 0xe3dccf, FA.yaw); I.box(c[0], c[1], 1.12, 6.3, 1.2, .05, 0xf1ece2, FA.yaw); }
    { // the low terrace block against the north side
      const a = -hl - LA.north, ring = [FA.at(a, hw), FA.at(a, -hw), FA.at(-hl, -hw), FA.at(-hl, hw)]; S.prism(ring, 0, 4.9, 0xb9bdbe, 0x4b4e51); S.prism([FA.at(a - .15, hw + .15), FA.at(a - .15, -hw - .15), FA.at(-hl, -hw - .15), FA.at(-hl, hw + .15)], 4.2, 5.2, W, null); solid.push(ring); }
    { // Gold's Gym letters on the first floor of the south-west corner, as photographed: plain yellow capitals
      const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 128; const x = cv.getContext('2d'); x.font = '700 96px Rockwell, "Roboto Slab", Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#e8b81e'; x.fillText("GOLD'S GYM", 512, 68, 1000); const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8;
      const sm = new Lit({ map: tx, transparent: true, alphaTest: .3, emissive: 0xffd050, emissiveMap: tx, emissiveIntensity: .05 }); M.gym = sm; for (const [q0, n] of [[P3(hl + .3, 0, 9.2), FA.S], [P3((AT + hl) / 2, -hw - .3, 9.2), [-FA.E[0], -FA.E[1]]]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 1.2), sm); m.position.set(q0[0], q0[2], -q0[1]); m.rotation.y = Math.atan2(n[0], -n[1]); m.raycast = () => {}; world.add(m); } }
    put(S, M.hard); put(GT, M.gate); put(I, M.inside, { cast: false }); put(dk, M.dark, { cast: false }); put(pl, M.pale); for (const [b, m] of [[pn, M.pane], [sh, M.shop]]) { const o3 = put(b, m, { cast: false }); if (o3) o3.renderOrder = 2; }
  }
  await ctx.yieldBatch();
  // ================= tower B: the same skin over a glazed base, larger diamonds
  {
    const S = new Bag(), T = LA.b.tower, z0 = LA.b.podium, H = 160, K = 9, half = (H - 1 - z0) / K; for (let i = 0; i < 4; i++) { const a = T[i], b = T[(i + 1) % 4], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, n = [-uy, ux, 0], f = (s, z) => [a[0] + ux * s + n[0] * .42 * LA.b.side, a[1] + uy * s + n[1] * .42 * LA.b.side, z], q = L / 4; for (const s of [q, 3 * q]) for (let k = 0; k < K; k++) for (const e of [-1, 1]) k % 2 ? S.bar(f(s, z0 + half * k), f(s + e * q, z0 + half * (k + 1)), 1, .8, 0xe8eaeb, n) : S.bar(f(s + e * q, z0 + half * k), f(s, z0 + half * (k + 1)), 1, .8, 0xe8eaeb, n); }
    S.prism(LA.b.base.map((q) => q), z0 - .9, z0 + .1, 0xe4e6e7, 0x9a9c9c); S.prism(LA.b.base, 4.3, 4.9, 0xe4e6e7, null); put(S, M.hard);
  }
  // ================= the square between the towers, and the corner of HaArba'a Street
  {
    const S = new Bag(), L = new Bag(), gl = new Bag(), W = new Bag(), Q = LA.square;
    for (const [k, y, ...r] of Q.ground) flat(k, y, ...r.map((q) => (q.length === 4 && typeof q[0] === 'number' ? R(...q) : q)));
    let sd = 1; for (const r of Q.planters) { planter(S, L, r, .62, sd % 2 ? COL.corten : COL.corten2, sd++ * 7.3); solid.push(R(...r)); } for (const r of Q.beds) { planter(S, L, r, .45, 0xb9b4a8, sd++ * 5.1, { dense: 1.7 }); solid.push(R(...r)); }
    for (const [x0, y0, x1, y1] of Q.grasses) { const n = (x1 - x0) * (y1 - y0) * 1.9; for (let i = 0; i < n; i++) tuft(L, x0 + rnd(i + x0) * (x1 - x0), y0 + rnd(i * 2.1 + y0) * (y1 - y0), 0, .75 + .4 * rnd(i), .55, i, [0x5f8438, 0x7a9c48, 0x4c7030], 12); solid.push(R(x0, y0, x1, y1)); }
    for (const [x, y, a, l] of Q.benches) bench(S, x, y, a, l); for (const [x, y, a] of Q.loungers) lounger(S, x, y, a); for (const [x, y, a] of Q.tables) picnic(S, x, y, a); for (const [x, y] of Q.lamps) { lamp(S, gl, x, y); lampsAt.push([x, y, 4.2]); } for (const [x, y] of Q.bins) bin(S, x, y); for (const [x, y, a] of Q.hoops) hoop(S, x, y, a); for (const [x, y] of Q.bollards) bollard(S, x, y);
    for (const [a, b, h] of Q.hedges) hedge(L, a, b, .75, h, a[0]);
    { const [x0, y0, x1, y1] = Q.pond, h = .5; S.prism(R(x0, y0, x1, y1), 0, h - .1, COL.corten2, null); for (const r of [[x0 - .1, y0 - .1, x1 + .1, y0 + .4], [x0 - .1, y1 - .4, x1 + .1, y1 + .1], [x0 - .1, y0, x0 + .4, y1], [x1 - .4, y0, x1 + .1, y1]]) S.box((r[0] + r[2]) / 2, (r[1] + r[3]) / 2, h - .1, r[2] - r[0], r[3] - r[1], .1, 0xddd6c8, 0, ''); W.cap(R(x0 + .3, y0 + .3, x1 - .3, y1 - .3), h - .16, 0xffffff); solid.push(R(x0, y0, x1, y1));
      for (let i = 0; i < 230; i++) { const u = rnd(i * 1.7), v = rnd(i * 2.9 + 3), x = x0 + .7 + u * (x1 - x0 - 1.4), y = y0 + .7 + v * (y1 - y0 - 1.4); if (rnd(Math.floor(x / 2.2) * 3.1 + Math.floor(y / 2.2) * 7.7) < .42) continue; const r = .14 + .16 * rnd(i), a0 = rnd(i + 5) * 6.28, z = h - .145 + (i % 6) * .002; for (let k = 0; k < 8; k++) { const a = a0 + k * .72, b = a + .72; L.tri([x, y, z], [x + Math.cos(a) * r, y + Math.sin(a) * r, z], [x + Math.cos(b) * r, y + Math.sin(b) * r, z], [0x4d7a38, 0x5f8c42, 0x6f8f3e, 0x8a7a48][i % 4]); } if (i % 13 === 0) shrub(L, x, y, z - .05, .1, .12, i, [0xf0c6d8, 0xe890b0, 0xf6e6ee]); }
      for (let i = 0; i < 40; i++) tuft(L, x1 - .5 - rnd(i) * 1.2, y0 + .6 + rnd(i * 3.3) * (y1 - y0 - 1.2), h - .2, 1.1 + .5 * rnd(i + 2), .4, i, [0x587f36, 0x6d9440, 0x44682b], 8); }
    for (const [x, y] of Q.staked) stakes(S, x, y, rnd(x)); for (const [x, y] of Q.rounds) for (let i = 0; i < 16; i++) tuft(L, x + Math.cos(i * 2.4) * .28 * Math.sqrt(i), y + Math.sin(i * 2.4) * .28 * Math.sqrt(i), 0, .55 + .2 * rnd(i + x), .4, i + x, [0x5f8438, 0x7a9c48, 0x4c7030], 10);
    for (const [x, y] of Q.rounds) { const c = []; for (let i = 0; i < 14; i++) c.push([x + Math.cos(i / 14 * 6.283) * 1.25, y + Math.sin(i / 14 * 6.283) * 1.25]); flat('soil', .118, c); }
    // the two glazed pavilions: a white serving canopy, the counter opening and the round timber porthole
    const pv = new Bag(); for (const id of LA.kiosks) { const p0 = ctx.list[id]?.pts; if (!p0) continue; const p = ccw(p0), H = 5.7; pv.cap(p, H - .1, 0xc9cecd); S.prism(p, 0, .14, 0x55595c, null); edges(p, (P, l, n, i) => { const m = Math.max(1, Math.round(l / 1.35)), w = l / m; for (let c = 0; c < m; c++) for (const [a, b] of [[.14, 3.1], [3.1, H - .3]]) { const slat = id === 40791 && c === m - 1 && n[0] < -.5 && a < 1, tone = [0xc2d2d2, 0xb7c9ca, 0xccd9d8][Math.floor(rnd(id + i * 7 + c * 3 + a) * 3)]; pv.quad(P(c * w, 0, a), P((c + 1) * w, 0, a), P((c + 1) * w, 0, b), P(c * w, 0, b), slat ? 0x8b9496 : tone); if (slat) for (let z = .3; z < 3; z += .12) S.bar(P(c * w + .08, .03, z), P((c + 1) * w - .08, .03, z), .05, .05, 0xaab2b3, n); }
      for (let c = 0; c <= m; c++) S.bar(P(c * w, .005, .14), P(c * w, .005, H - .3), .028, .02, 0x59666a, n); S.bar(P(0, .005, 3.1), P(l, .005, 3.1), .035, .02, 0x59666a, n); S.hexa([P(-.12, -.3, H - .32), P(l + .12, -.3, H - .32), P(l + .12, .14, H - .32), P(-.12, .14, H - .32)], [P(-.12, -.3, H + .04), P(l + .12, -.3, H + .04), P(l + .12, .14, H + .04), P(-.12, .14, H + .04)], 0xf1f3f2, ''); }); } put(pv, M.silver);
    for (const k of Q.pavilions) { const [x, y, a, w] = k.counter, c = Math.cos(a), s = Math.sin(a), PT = (f, l, z) => [x + f * c - l * s, y + f * s + l * c, z]; S.hexa([PT(-.3, -w / 2 - .8, 3.05), PT(-.3, w / 2 + .8, 3.05), PT(2.3, w / 2 + .5, 2.95), PT(2.3, -w / 2 - .5, 2.95)], [PT(-.3, -w / 2 - .8, 3.2), PT(-.3, w / 2 + .8, 3.2), PT(2.3, w / 2 + .5, 3.02), PT(2.3, -w / 2 - .5, 3.02)], 0xf4f4f2); S.bar(PT(2.1, -w / 2, 3.05), PT(.05, -w / 2, 4.4), .04, .04, COL.steel); S.bar(PT(2.1, w / 2, 3.05), PT(.05, w / 2, 4.4), .04, .04, COL.steel);
      if (k.open) { gl.quad(PT(.04, -w / 2, 1.05), PT(.04, w / 2, 1.05), PT(.04, w / 2, 2.8), PT(.04, -w / 2, 2.8), 0xf1e6cf); S.hexa([PT(0, -w / 2, .95), PT(0, w / 2, .95), PT(.5, w / 2, .95), PT(.5, -w / 2, .95)], [PT(0, -w / 2, 1.05), PT(0, w / 2, 1.05), PT(.5, w / 2, 1.05), PT(.5, -w / 2, 1.05)], 0xf4f4f2); for (let i = 0; i < 5; i++) S.bar(PT(.07, -w / 2 + .5 + i * w / 5, 1.1), PT(.07, -w / 2 + .5 + i * w / 5, 1.75), .5, .05, [0xe07a2a, 0xe9e9e4, 0x7fb23c][i % 3], [c, s, 0]); }
      if (k.hole) { const [hx, hy, ha] = k.hole, u = [-Math.sin(ha), Math.cos(ha)], n = [Math.cos(ha) * .05, Math.sin(ha) * .05], q = (r, i, d) => [hx + n[0] * d + u[0] * Math.cos(i / 20 * 6.2832) * r, hy + n[1] * d + u[1] * Math.cos(i / 20 * 6.2832) * r, 1.45 + Math.sin(i / 20 * 6.2832) * r]; for (let i = 0; i < 20; i++) { S.quad(q(.62, i, 1), q(.62, i + 1, 1), q(.46, i + 1, 2), q(.46, i, 2), 0xb98a52); S.tri(q(0, 0, 1), q(.47, i, 1), q(.47, i + 1, 1), 0x4a3a2a); } } }
    put(S, M.hard, { near: 420 }); put(L, M.leaf, { near: lowq ? 120 : 320, cast: !lowq }); put(gl, M.glow, { near: 420, cast: false }); put(W, M.water, { cast: false });
  }
  ctx.solidAt = (x, y) => solid.some((r) => hit(r, x, y));
  await ctx.yieldBatch();
  await buildSarona({ ctx, M, flat, R, put, solid, lampsAt });
  await ctx.yieldBatch();
  buildAzrieli({ ctx, M, flat, R, put, solid });
  await ctx.yieldBatch();
  await buildTowers({ ctx, M, flat, R, put, solid, lampsAt });
  await ctx.yieldBatch();
  await buildStreet({ ctx, M, flat, R, put, solid, lampsAt });
  await ctx.yieldBatch();
  // Sarona at eye level: planted beds behind low stone walls on the sides that look onto a lane, and the warm floodlights on the house walls
  let wash = null; { const S = new Bag(), L = new Bag(), q = [], u = [], lanes = SARONA.lanes, nearLane = (x, y) => Math.min(...lanes.map(([x0, y0, x1, y1]) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1))));
    for (const id of Object.keys(HOUSES)) { const p = ctx.list[id]?.pts; if (!p) continue; const top = Math.min(6.2, (HOUSES[id].e || 5) * .92); edges(p, (P, l, n, i) => { if (l < 2.6) return; const m = P(l / 2, 1.4, 0); if (ctx.inside(m[0], m[1])) return; const k = Math.max(1, Math.round(l / 4.2)); for (let c = 0; c < k; c++) { const a = P(l * c / k, .1, .25), b = P(l * (c + 1) / k, .1, .25), g = (e, z) => [e[0], z, -e[1]]; q.push(...g(a, .25), ...g(b, .25), ...g(b, top), ...g(a, .25), ...g(b, top), ...g(a, top)); u.push(.1, .5, .9, .5, .9, .86, .1, .5, .9, .86, .1, .86); }
        if (l < 6 || nearLane(m[0], m[1]) > 7) return; for (const [a, b] of [[.3, l / 2 - 1.5], [l / 2 + 1.5, l - .3]]) { if (b - a < 1.4) continue; const c = [P(a, .15, 0), P(b, .15, 0), P(b, 1.35, 0), P(a, 1.35, 0)].map((e) => e.slice(0, 2)); if (c.some(([x, y]) => ctx.solidAt(x, y) || ctx.roadGap(x, y) < .5 || nearLane(x, y) < .15)) continue; for (const [e, f] of [[[a, 1.35], [b, 1.35]], [[a, .15], [a, 1.35]], [[b, .15], [b, 1.35]]]) S.bar(P(e[0], e[1], .22), P(f[0], f[1], .22), .44, .2, 0xc9b994, n); S.bar(P(a - .1, 1.35, .47), P(b + .1, 1.35, .47), .28, .06, 0xdccfae, [0, 0, 1]); S.cap(c, .36, COL.soil); for (let s = a + .4, j = 0; s < b - .2; s += .62, j++) { const g = P(s, .72, 0), h = rnd(j * 3.1 + +id); shrub(L, g[0], g[1], .34, .34, .4 + h * .35, j + +id, h > .72 ? [0xe07aa0, 0x5f8438, 0xf0c457] : h > .5 ? [0xd8d2e8, 0x6a8a48, 0x4c7030] : undefined); } solid.push(c); } }); }
    put(S, M.hard, { near: 420, cells: 90 }); put(L, M.leaf, { near: lowq ? 110 : 280, cells: 90, cast: false }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(q, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); wash = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: ctx.glow, color: 0xffc98c, transparent: true, blending: THREE.AdditiveBlending, opacity: 0, side: D, depthWrite: false })); wash.visible = false; wash.raycast = () => {}; world.add(wash); }
  for (const { kind, y, p } of flats.values()) { const g = new THREE.BufferGeometry(), n = new Float32Array(p.length); for (let i = 1; i < n.length; i += 3) n[i] = 1; g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); const mt = G[kind].clone(); mt.onBeforeCompile = G[kind].onBeforeCompile; mt.customProgramCacheKey = G[kind].customProgramCacheKey; const m = new THREE.Mesh(g, mt); m.receiveShadow = true; m.userData.kind = 'area'; m.raycast = () => {}; ctx.flatLayer(m, y); world.add(m); }
  let halo = null, pool = null; if (lampsAt.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(lampsAt.flatMap(([x, y, z]) => [x, z, -y]), 3)); halo = new THREE.Points(g, new THREE.PointsMaterial({ map: ctx.glow, size: 3.2, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 })); lampHalo(halo.material); halo.raycast = () => {}; world.add(halo);
    const q = [], u = [], r = 8.5; for (const [x, y] of lampsAt) { q.push(x - r, 0, -(y - r), x + r, 0, -(y - r), x + r, 0, -(y + r), x - r, 0, -(y - r), x + r, 0, -(y + r), x - r, 0, -(y + r)); u.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1); } const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(q, 3)); pg.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); pool = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ map: ctx.glow, transparent: true, blending: THREE.AdditiveBlending, opacity: 0, side: D, depthWrite: false })); pool.position.y = .06; pool.raycast = () => {}; world.add(pool); }
  const cells = new Map(); for (const r of solid) { const xs = r.map((q) => q[0]), ys = r.map((q) => q[1]); for (let i = Math.floor(Math.min(...xs) / 20); i <= Math.floor(Math.max(...xs) / 20); i++) for (let j = Math.floor(Math.min(...ys) / 20); j <= Math.floor(Math.max(...ys) / 20); j++) { const k = i * 100003 + j; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(r); } }
  return {
    zones, meshes, solids: solid.length, solid(x, y) { for (const r of cells.get(Math.floor(x / 20) * 100003 + Math.floor(y / 20)) || []) if (hit(r, x, y)) return true; return false; },
    tick(x, y, h, on) { for (const z of zones) z.enabled = on && Math.hypot(z.x - x, z.y - y, h * .6) < z.d + z.r; },
    night(v) { M.violet.emissiveIntensity = v * .5; if (wash) { wash.visible = v > .05; wash.material.opacity = v * .42; } M.inside.emissiveIntensity = v * .3; M.gate.emissiveIntensity = v * .16; M.silverLit.emissiveIntensity = v * .5; for (const m of M.signs || []) m.emissiveIntensity = .02 + v * .5; M.glow.emissiveIntensity = v * 1.4; if (M.gym) M.gym.emissiveIntensity = .05 + v * .9; if (halo) { halo.material.opacity = v * .8; halo.visible = pool.visible = v > .05; pool.material.opacity = v * .62; } M.win.emissiveIntensity = v * .75; },
  };
}
