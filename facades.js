import {downpipeBase, displayFits} from './front-clearance.mjs?v=141';
import { uploadInstances } from './dynamic-buffers.mjs?v=141';
import { turns } from './turns.mjs?v=141';
// Real depth on the houses around the viewer: balconies with parapets or railings, window frames and sills, roller
// shutter boxes, air conditioners, shop awnings, planters and drainpipes. The wall shader decides where the openings
// are; this puts solid things exactly on them. Built per building once, drawn only near the viewer.
import { shadowShape } from './casters.mjs?v=141';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { openAt, edgeOf, skH } from './skin.js?v=141';
import { balconyKits, weather, glassMat } from './balconies.js?v=141'; // slabs, railings and what stands on balconies
import { bayOf } from './fronts.js?v=141';
import { laundryGeometry, lampGlow, FACT } from './entrances.js?v=141';

const fr = (x) => x - Math.floor(x), h1 = (n) => fr(Math.sin(n) * 43758.5453123);
const box = (w, h, d, x, y, z, c) => { const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(); g.translate(x, y, z); return tone(g, c); };
const tone = (g, c) => { g.deleteAttribute('uv'); if (g.index) g = g.toNonIndexed(); const k = new THREE.Color(c), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = k.r; a[i + 1] = k.g; a[i + 2] = k.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const PAL = { 0: [[.90, .875, .82], [.80, .78, .73]], 1: [[.87, .77, .60], [.80, .67, .50]], 2: [[.96, .93, .87], [.91, .84, .73]], 3: [[.91, .86, .76], [.83, .76, .65]], 4: [[.89, .81, .68], [.80, .74, .65]], 5: [[.95, .93, .89], [.85, .83, .79]] };
export function wallColour(st, s, paint) { // the same colour the wall shader gives this building
  if (paint) return paint.map((v) => (v / 255 * .88 + .9 * .12) * (.97 + .06 * s)); // a listed or renewed house with a colour of its own
  let c = mix(...(PAL[st] || PAL[0]), s); const hj = h1(s * 7.3), hk = h1(s * 13.7); c = [c[0] * (1 + .035 * (hj - .4)), c[1] * (1 + .015 * (hk - .5)), c[2] * (1 - .07 * hj * hk)]; if (hk > .8 && st !== 2) c = mix(c, hj < .3 ? [.94, .83, .58] : hj < .55 ? [.90, .72, .62] : hj < .75 ? [.83, .64, .42] : hj < .9 ? [.79, .84, .70] : [.74, .82, .86], .34); return c; }
const CELL = { 0: 3.4, 1: 3.0, 2: 4.4, 3: 3.4, 4: 3.4, 5: 3.9 };
const OPEN = { 0: [.22, .78, .32, .78], 1: [.3, .7, .22, .82], 2: [.16, .84, .42, .82], 3: [.2, .8, .3, .8], 4: [.18, .82, .28, .8], 5: [.08, .92, .12, .92] };

const openOf = (st, seed) => { const r = OPEN[st]; if (st === 1 || st === 2) return r; const a = h1(seed * 41.3) - .5, b = h1(seed * 67.7) - .5; return [r[0] - .10 * a, r[1] + .10 * a, r[2] + .14 * b, r[3] + .05 * b]; }; // the same spread of windows as in the wall shader

// every kit piece is one metre wide in x and stands on the wall face (z = 0 is the wall, +z is outwards)
function kits() {
  const W = 0xffffff, bars = [], n = 11; for (let i = 0; i <= n; i++) bars.push(box(.012, .86, .02, -.485 + .97 * i / n, .55, 1.13, 0x3b3f44));
  const side = []; for (const s of [-1, 1]) for (let i = 1; i < 7; i++) side.push(box(.006, .86, .02, s * .485, .55, 1.13 * i / 7, 0x3b3f44));
  const slab = (d) => [box(1, .17, d, 0, 0, d / 2, W), box(1.004, .05, .05, 0, -.03, d - .03, 0xd8d8d8)];
  const louv = []; for (let i = 0; i < 8; i++) louv.push(box(.8, .012, .012, 0, .1 + i * .045, .315, 0x9a9d9e));
  const fan = tone(new THREE.TorusGeometry(.17, .012, 5, 18).translate(.13, .27, .315), 0x6d7072), hub = tone(new THREE.CircleGeometry(.16, 18).translate(.13, .27, .312), 0x2b2d2f);
  const leaf = []; for (let i = 0; i < 26; i++) { const a = i * 2.4, r = .1 + .2 * h1(i + .3), g = new THREE.PlaneGeometry(.07, .3); g.rotateX(-.5 - .5 * h1(i)); g.rotateY(a); g.translate(Math.cos(a) * r * 1.2, .34 + .2 * h1(i * 3.1), Math.sin(a) * r * .6); leaf.push(tone(g, [0x4f7a35, 0x6b8f45, 0x3d6130][i % 3])); }
  const aw = new THREE.BufferGeometry(); { const P = [], N = 12, c = [], a = new THREE.Color(0xffffff), b = new THREE.Color(0xe4ddd0); for (let i = 0; i < N; i++) { const x0 = -.5 + i / N, x1 = x0 + 1 / N, q = [[x0, 0, 0], [x0, -.45, 1.15], [x1, -.45, 1.15], [x1, 0, 0]], d = [[x0, -.45, 1.15], [x0, -.66, 1.17], [x1, -.66, 1.17], [x1, -.45, 1.15]]; for (const f of [q, d]) for (const k of [0, 1, 2, 0, 2, 3]) { P.push(...f[k]); const t = i % 2 ? a : b; c.push(t.r, t.g, t.b); } } aw.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); aw.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); aw.computeVertexNormals(); }
  // louvred plastic shutters that close a balcony: two leaves per metre, slats tilted, a rail at mid height
  const sl = []; { const P = [], C = [], a = new THREE.Color(0xffffff), b = new THREE.Color(0x8d8d88); for (let j = 0; j < 14; j++) { const y0 = .03 + j * .069, y1 = y0 + .066; for (const [x0, x1] of [[-.48, -.02], [.02, .48]]) { const q = [[x0, y0, .03], [x1, y0, .03], [x1, y1, 0], [x0, y1, 0]]; for (const k of [0, 1, 2, 0, 2, 3]) { P.push(...q[k]); const t = k === 2 || k === 3 ? b : a; C.push(t.r, t.g, t.b); } } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.computeVertexNormals(); sl.push(g, ...[-.49, 0, .49].map((x) => box(.035, 1, .05, x, .5, .01, W)), box(1, .035, .05, 0, .5, .012, W), box(1, .03, .05, 0, .985, .012, W), box(1, .03, .05, 0, .015, .012, W)); }
  const cap = (sg) => { const s = new THREE.Shape(), n = 7, o = [], i = []; for (let k = 0; k <= n; k++) { const a = Math.PI / 2 * k / n; o.push([1.2 * Math.sin(a), 1.2 * Math.cos(a)]); i.push([1.08 * Math.sin(a), 1.08 * Math.cos(a)]); } const ext = (pts, h, y) => { const q = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(sg * x, -z))); const g = new THREE.ExtrudeGeometry(q, { depth: h, bevelEnabled: false }); g.rotateX(-Math.PI / 2); g.translate(0, y, 0); return tone(g, W); }; void s; return mergeGeometries([ext([...o, [0, 0]], .17, -.085), ext([...o, ...i.slice().reverse()], .92, .08)]); }; // a rounded balcony end, radius 1.2 m
  const blocks = []; for (let i = 0; i <= 7; i++) blocks.push(box(.05, 1, .1, -.5 + i / 7, .5, .05, W)); for (let j = 0; j <= 7; j++) blocks.push(box(1, .035, .1, 0, j / 7, .05, W));
  const wood = []; for (const s of [-1, 1]) { wood.push(box(.05, 1, .045, s * .03, .5, .03, W), box(.05, 1, .045, s * .43, .5, .03, W), box(.45, .05, .045, s * .23, .02, .03, W), box(.45, .05, .045, s * .23, .98, .03, W), box(.45, .05, .045, s * .23, .5, .03, W), box(.36, .92, .012, s * .23, .5, .010, 0x6a6a68)); { const P = [], C = [], n = 20; for (let j = 0; j < n; j++) { const y0 = .05 + j * .9 / n; if (Math.abs(y0 + .022 - .5) < .04) continue; const q = [[s * .23 - .18, y0, .042], [s * .23 + .18, y0, .042], [s * .23 + .18, y0 + .042, .020], [s * .23 - .18, y0 + .042, .020]]; for (const k of [0, 1, 2, 0, 2, 3]) { P.push(...q[k]); const t = k === 2 || k === 3 ? .50 : 1; C.push(t, t, t); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.computeVertexNormals(); wood.push(g); } } // a solid leaf: frame, back, slats tilted to shed the rain
  const bar = []; for (let j = 0; j < 2; j++) bar.push(box(1, .03, .07, 0, .25 + j * .5, .02, 0x4a4e50)); bar.push(box(.05, 1, .1, -.5, .5, .04, W), box(.05, 1, .1, .5, .5, .04, W), box(.025, 1, .06, -.17, .5, .02, 0x4a4e50), box(.025, 1, .06, .17, .5, .02, 0x4a4e50));
  return {
    louvre: mergeGeometries(sl), louvreFar: box(1, 1, .04, 0, .5, .005, 0xd2d2cc), capR: cap(1), capL: cap(-1), mid: mergeGeometries([...slab(1.2), box(1, .92, .12, 0, .54, 1.14, W)]), screen: mergeGeometries(blocks), leafs: mergeGeometries(wood), strip: mergeGeometries(bar), laundry: laundryGeometry(),
    solid: mergeGeometries([...slab(1.2), box(1, .9, .12, 0, .53, 1.14, W), box(.035, .9, 1.1, -.4825, .53, .55, W), box(.035, .9, 1.1, .4825, .53, .55, W), box(1.012, .05, .2, 0, 1.0, 1.14, 0xe9e9e6)]),
    rail: mergeGeometries([...slab(1.2), box(1, .045, .06, 0, 1.0, 1.13, 0x35393d), box(1, .03, .03, 0, .13, 1.13, 0x35393d), box(.012, .045, 1.13, -.485, 1.0, .56, 0x35393d), box(.012, .045, 1.13, .485, 1.0, .56, 0x35393d), ...bars, ...side]),
    pane: mergeGeometries([...slab(1.3), box(1, .05, .05, 0, 1.04, 1.24, 0xb9bec2), box(1, .92, .015, 0, .56, 1.24, 0x9fc0c4), box(.006, .92, 1.2, -.49, .56, .62, 0x9fc0c4), box(.006, .92, 1.2, .49, .56, .62, 0x9fc0c4)]),
    frame: mergeGeometries([box(1.06, .035, .1, 0, 0, .05, W), box(1.0, .03, .05, 0, 1, .025, W), box(.025, 1, .05, -.5, .5, .025, W), box(.025, 1, .05, .5, .5, .025, W)]), // sill, head and jambs of a 1 x 1 opening
    shutter: mergeGeometries([box(1, .24, .14, 0, 0, .07, W), box(.02, .05, .15, -.49, -.1, .07, 0xb0b0ac), box(.02, .05, .15, .49, -.1, .07, 0xb0b0ac)]),
    ac: mergeGeometries([box(.84, .54, .3, 0, .27, .16, 0xeceae4), box(.03, .03, .34, -.3, -.02, .17, 0x7d8082), box(.03, .03, .34, .3, -.02, .17, 0x7d8082), ...louv, hub, fan]),
    awning: aw, plant: mergeGeometries([box(.7, .2, .2, 0, .1, 0, 0x8a5a40), ...leaf]),
    // outside the shops: stepped crates of fruit, a rail of clothes on wheels
    crates: (() => { const G = [box(2, .30, .9, 0, .15, -.02, 0x6b553d)], F = [0xd9772a, 0xb8322a, 0x7f9a3a, 0xd9b23a, 0x6a2a44, 0x9bb84a, 0xe0a04a, 0x4f7a34]; for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) { const x = -.75 + i * .5, y = .34 + r * .26, z = .2 - r * .42; G.push(box(.46, .16, .4, x, y, z, 0xa98a5e), box(.40, .05, .34, x, y + .09, z, new THREE.Color(F[(i * 3 + r * 5) % 8]).multiplyScalar(.7))); for (let q = 0; q < 12; q++) G.push(tone(new THREE.OctahedronGeometry(.062, 0).translate(x - .15 + (q % 4) * .1, y + .13 + .03 * h1(q + i * 7 + r), z - .1 + Math.floor(q / 4) * .1), new THREE.Color(F[(i * 3 + r * 5) % 8]).multiplyScalar(.75 + .4 * h1(q * 3.1 + i)))); } return mergeGeometries(G); })(),
    rack: (() => { const G = [box(1.5, .03, .03, 0, 1.55, 0, 0x8f9496), ...[-.74, .74].flatMap((x) => [box(.03, 1.5, .03, x, .8, 0, 0x8f9496), box(.04, .04, .5, x, .06, 0, 0x55595b)])], F = [0x2c3140, 0xd9d2c4, 0x8a3a3a, 0x4a6a8a, 0x1d1d20, 0xb98a4a, 0x6a7a5a]; for (let i = 0; i < 17; i++) { const l = .55 + .4 * h1(Math.floor(i / 3) * 3.7); G.push(box(.045, l, .40, -.66 + i * .082, 1.5 - l / 2, 0, new THREE.Color(F[Math.floor(h1(Math.floor(i / 3) * 1.9) * 7)]).multiplyScalar(.8 + .3 * h1(i)))); } return mergeGeometries(G); })(),
    pipe: mergeGeometries([
      tone(new THREE.CylinderGeometry(.045,.045,1,7).translate(0,.5,.07),W),
      ...[.004,.5,.99].map(t=>box(.094,.003,.123,0,t,.056,0x89867c))
    ]),
  };
}
import { frontRange } from './local-optics.mjs?v=141';
export function createFacades(ctx) { // ctx: world, Lit, grain(mat), cells(x, y, r) -> buildings, street(x, y) -> asphalt nearby, blocked(x, y) -> cannot stand there, lowq
  const R = ctx.lowq ? 55 : 150, CAP = ctx.lowq ? { mid: 200, capR: 160, capL: 160, louvreFar: 200, solid: 260, rail: 260, pane: 200, frame: 0, shutter: 500, ac: 260, awning: 80, crates: 20, rack: 12, plant: 120, pipe: 160 } : { mid: 1500, capR: 900, capL: 900, louvre: 900, louvreFar: 2600, screen: 420, leafs: 1500, strip: 700, laundry: 240, solid: 10, rail: 900, pane: 10, sill: 6000, shutter: 3000, slab: 3600, para: 5200, low: 1800, bars: 5200, tubes: 2600, gpane: 3600, ghold: 3600, glaz: 1500, glazf: 1500, closet: 260, chair: 420, dryer: 200, shade: 260, ac: 2600, awning: 700, crates: 150, rack: 90, plant: 1500, pipe: 1400 };
  const mat = weather(lampGlow(ctx.grain(new ctx.Lit({ vertexColors: true }))), ctx.lowq), glass = ctx.lowq ? null : glassMat(ctx.Lit), cloth = lampGlow(new ctx.Lit({ vertexColors: true, side: THREE.DoubleSide })), K = { ...kits(), ...(ctx.lowq ? {} : balconyKits()) }, M = {}; if (!ctx.lowq) delete K.frame;
  // The shade of a compressor comes from the steel case, not the fan,
  // its grille or feet. Keep the little details in the colour pass.
  const body = (w,h,d,y,z) => new THREE.BoxGeometry(w,h,d).translate(0,y,z);
  const silhouettes = {
    ac: body(.84,.54,.30,.27,.16), shutter: body(1,.24,.14,0,.07),
    closet: body(.72,1.62,.42,.83,0), slab: body(1,.15,.99,0,.495),
    low: body(1,.36,.10,.26,0), para: body(1,.96,.10,.56,0),
    crates: body(2,.44,.9,.22,-.02), rack: body(1.45,1.19,.48,.93,0)
  };
  const farShade = {
    rail: body(1,.17,1.20,0,.60), pane: body(1,.17,1.30,0,.65),
    solid: K.mid, ...silhouettes
  };
  for (const k in K) { if (!CAP[k]) continue; const m = new THREE.InstancedMesh(K[k], k === 'awning' || k === 'plant' || k === 'laundry' || k === 'louvre' || k === 'shade' || k === 'dryer' ? cloth : (k === 'gpane' || k === 'glaz') && glass ? glass : mat, CAP[k]); m.count = 0; m.castShadow = !/frame|pipe|strip|screen|leafs|louvre$|laundry|plant|gpane|glaz$|ghold|dryer|sill|bars|tubes|chair/.test(k); m.receiveShadow = true; m.frustumCulled = false; m.userData.compact = true; m.userData.mirrored = /^(slab|para|low|mid|capR|capL|awning|shutter|louvreFar|glazf|bars|shade|ac)$/.test(k) ? 1 : -1; /* what of it shows in the glass opposite: mirror.js */ m.raycast = () => {}; m.setColorAt(0, new THREE.Color(1, 1, 1)); ctx.world.add(m); M[k] = m;
    if (!ctx.lowq && farShade[k]) shadowShape(m, pass => pass === 'near' ? silhouettes[k] : farShade[k]); }
  const FAR = { sill: 70, bars: 85, tubes: 95, ghold: 80, closet: 60, chair: 50, dryer: 60 }, cache = new Map(), o = new THREE.Object3D(), C = new THREE.Color(), srgb = (c) => { C.setRGB(c[0], c[1], c[2]); return [C.r, C.g, C.b]; };
  const distantKeys=new Set(['slab','mid','rail','pane','solid','capR','capL','ac','shade','awning','low','bars','tubes','ghold','gpane','para','louvre','glaz','glazf','plant']);
  function build(b, sky=false) {
    const out = [], st = b.style, seed = b.seed / 255, add = (k, x, y, z, yaw, sx, sy, c, sz = 1) => { if(sky&&!distantKeys.has(k))return; o.position.set(x, y, z); o.rotation.set(0, yaw, 0); o.scale.set(sx, sy, sz); o.updateMatrix(); const e = new Float32Array(o.matrix.elements); if (b.hl && k !== 'rack' && k !== 'crates') e[3] = b.hl * 1e-6; /* on the hill of Jaffa: the lift of its house (hill.js) */ out.push([k, x, -z, e, c]); };
    if (b.vols && !b.split || b.lm || !(st in CELL) || b.pts.length > 90) return out;
    const H = b.split ? b.split.y0 : Math.max(2.2, b.h), F = b.split ? 1 : Math.max(1, b.floors), fh = Math.min(4.8, Math.max(2.6, H / F)), P = b.pts, r0 = openOf(st, seed), wc = srgb(wallColour(st, seed, b.paint).map((v) => v * v)), pil = b.flags % 2 === 1 && !b.fr, redone = !!((b.facts || 0) & FACT.renewed) || st === 2 && !!b.listed, doors = b.doors || [], stairs = st !== 1 && st < 5 && F >= 3, sk = h1(seed * 19), s9 = Math.floor(seed * 9), alu = [[.93, .93, .92], [.62, .60, .57], [.30, .27, .25], [.80, .80, .79]][Math.floor(h1(seed * 31) * 4)].map((v) => v * v);
    const railKind = st === 5 ? (h1(seed * 17) < .6 ? 'pane' : 'rail') : st === 2 ? 'solid' : redone ? 'pane' : h1(seed * 17) < .58 ? 'solid' : 'rail';
    const lay = !ctx.lowq, q7 = h1(seed * 17), young = b.year >= 1995, kindB = redone || st === 5 ? (q7 < (young || redone ? .62 : .25) ? 'glass' : q7 < .82 ? 'bars' : 'para') : q7 < .44 ? 'para' : q7 < .62 ? 'low' : q7 < .84 ? 'bars' : 'tubes', metal = [[.045, .048, .052], [.60, .60, .58], [.16, .12, .09], [.10, .16, .14]][Math.floor(h1(seed * 23) * 4)];
    // one side of a balcony, l metres long, its middle at u, d metres out, turned by t
    const side = (at, u, d, y, yaw, t, l, kind, c) => { const [x, z] = at(u, d), m = Math.max(1, Math.round(l / 1.05)), dx = Math.cos(yaw + t), dz = -Math.sin(yaw + t); if (kind === 'para') { add('para', x, y, z, yaw + t, l, 1, c); return; } if (kind === 'low') add('low', x, y, z, yaw + t, l, 1, c); for (let j = 0; j < m; j++) { const o1 = ((j + .5) / m - .5) * l, px = x + dx * o1, pz = z + dz * o1; if (kind === 'glass') { add('gpane', px, y, pz, yaw + t, l / m, 1, [1, 1, 1]); add('ghold', px, y, pz, yaw + t, l / m, 1, metal); } else add(kind === 'low' ? 'tubes' : kind, px, y + (kind === 'low' ? .30 : 0), pz, yaw + t, l / m, kind === 'low' ? .68 : 1, metal); } };
    for (let i = 0; i < P.length; i++) {
      const a = P[i], c = P[(i + 1) % P.length], dx = c[0] - a[0], dy = c[1] - a[1], L = Math.hypot(dx, dy); if (L < 1.6 && !(st === 2 && b.curved && b.curved.has(i))) continue;
      const tx = dx / L, ty = dy / L, nx = ty, ny = -tx, mx = (a[0] + c[0]) / 2, my = (a[1] + c[1]) / 2; if (ctx.inside(mx + nx * .9, my + ny * .9)) continue; // a party wall
      const yaw = Math.atan2(nx, -ny), n = Math.max(1, Math.floor(L / CELL[st] + .35)), cu = L / n, eg = edgeOf(a, c), at = (u, d = 0) => [a[0] + tx * u + nx * d, -(a[1] + ty * u + ny * d)];
      const here = doors.filter((d) => (d.e0 ?? d.e) === i).slice(0, 3).map((d) => Math.min(n - 1, d.c0 ?? d.c)), curved = st === 2 && b.curved && b.curved.has(i), front = here.length > 0; if (L < 1.6 && !curved || b.listed && b.listed.plain && b.listed.plain.includes(i)) continue;
      if (!sky && F >= 2 && L > 5) {
        const [x,z]=at(.35), base=downpipeBase(b,x,-z,nx,ny,fh,ctx.openPaving);
        if (base < H-.38) add('pipe',x,base,z,yaw,1,H-.3-base,wc.map(v=>v*.9));
      }
      const ribbon = (k) => curved || !(stairs && here.includes(k)) && (k + s9) % (front ? 4 : 3) < (front ? 2.5 : 1); // International Style balconies run over neighbouring bays; the shader has the same rule
      if (stairs) for (const k of here) { const uc = (k + .5) * cu, [x, z] = at(uc); // the stair wall over the door
        if (st === 2) { const hw = Math.min(.8, cu * .3), y0 = fh + .25, y1 = H - 1.35, m = Math.max(1, Math.round((y1 - y0) / 1.04)); if (y1 - y0 > 1.5) for (let j = 0; j < m; j++) add('strip', x, y0 + (y1 - y0) * j / m, z, yaw, hw * 2, (y1 - y0) / m, wc); }
        else if (sk < .45) for (let f = 1; f < F; f++) { if ((f + 1) * fh > H + .4) break; add('screen', x, f * fh + .22 * fh, z, yaw, Math.min(1, cu * .32) * 2, .66 * fh, wc); }
        else for (let f = 1; f < F; f++) { const y = (f + .5 + .34) * fh - fh * .5 + fh * .5; if (y + .34 * fh > H - .45 * fh || y < fh * 1.2) continue; add('frame', x, y - 0, z, yaw, Math.min(.62, cu * .24) * 2, .34 * fh, alu); } }
      for (let f = 0; f < F; f++) { const y0 = f * fh; if (y0 + fh > H + .4) break;
        for (let k = 0; k < n; k++) { const r = openAt(st, b.seed, eg, k, cu, fh, r0); const blind = F < 1.5 && L < 5.2 && skH(b.seed, eg[0], eg[1], k, 5) > .35, id = b.seed * 7.13 + i * 3.7 + f * 1.91 + k * .77, hh = h1(id), uc = (k + .5) * cu;
          if (stairs && f > 0 && here.includes(k) || f === 0 && here.includes(k)) continue; // the door below, the stairs above
          if (f === 0 && b.arc) continue; const bay = f === 0 ? bayOf(b, i, k) : 0, trade = bay & 15; if (trade === 1) continue;
          if (f === 0 && (pil || bay)) { if (!(bay & 80) && (trade === 4 || trade === 13 || trade === 5 && hh < .3) && (trade === 13 || h1(id * 17) < .55)) { const uu = uc + (bay & 32 ? cu * .55 : 0), [qx, qz] = at(uu, .55), [q2, w2] = at(uu, 1.5); if (!sky && !ctx.blocked(qx, -qz) && !ctx.blocked(q2, -w2) && displayFits(at,uu,Math.min(1.1,cu*.3)*(trade===5?.75:1),ctx.blocked,ctx.openPaving)) add(trade === 5 ? 'rack' : 'crates', qx, 0, qz, yaw, Math.min(1.1, cu * .3), 1, [1, 1, 1]); } if (bay && trade !== 12 && !(bay & 80) && hh > (trade === 13 ? .3 : trade <= 4 ? .5 : .74)) { const [x, z] = at(uc, .02), [tx1, tz1] = at(uc, 1.6); if (!ctx.blocked(tx1, -tz1)) { const pc = [[.55, .12, .10], [.10, .24, .17], [.85, .80, .70], [.12, .18, .34], [.62, .42, .16]][Math.floor(h1(id * 3) * 5)]; const [ax, az] = at(uc + (bay & 32 ? cu * .5 : 0), .02); add('awning', ax, y0 + Math.min(fh * .77, 2.95) + .06, az, yaw, cu * (bay & 32 ? 1.92 : .94), 1, srgb(pc.map((v) => Math.min(1, v * 1.25)))); } } continue; }
          const bal = f > 0 && (st === 2 ? ribbon(k) : st === 1 ? !(b.listed && b.listed.nobal) && (here.includes(k) || front && h1(b.i * 3.3 + k) < .3) : st === 5 ? k % 2 === 0 : F >= 3 && (k + s9) % 3 === 0);
          if (bal && st === 2) { // a run of bays under one parapet, its free ends rounded
            const L0 = k > 0 && ribbon(k - 1), R1 = k < n - 1 && ribbon(k + 1), [x, z] = at(uc), wide = curved ? L * 1.0 + 1.2 * .52 * Math.min(1, L / 2) : cu; if ([at(uc, 1.5), at(uc - cu / 2, 1.4), at(uc + cu / 2, 1.4)].some(([px, pz]) => ctx.blocked(px, -pz))) continue;
            const rl = !curved && !L0 && k * cu >= 0 && cu > 2.7, rr = !curved && !R1 && cu > 2.7, x0 = uc - wide / 2 + (rl ? 1.2 : 0), x1 = uc + wide / 2 - (rr ? 1.2 : 0), [mx1, mz1] = at((x0 + x1) / 2); add('mid', mx1, y0 + .02, mz1, yaw, Math.max(.05, x1 - x0), 1, wc); if (rl) { const [q, w] = at(x0); add('capL', q, y0 + .02, w, yaw, 1, 1, wc); } if (rr) { const [q, w] = at(x1); add('capR', q, y0 + .02, w, yaw, 1, 1, wc); }
            let ks = k; while (ks > 0 && ribbon(ks - 1)) ks--; if (!redone && !curved && h1(b.seed * 1.7 + i + ks * 3.1 + f) < .24 && x1 - x0 > .3) { const lt = [.80, .79, .74]; if (lay) for (const s of [-1, 1]) if (s < 0 ? rl : rr) for (const g of [15, 45, 75]) { const t = g * Math.PI / 180, [q, w] = at((s < 0 ? x0 : x1) + s * 1.12 * Math.sin(t), 1.12 * Math.cos(t)); add('louvre', q, y0 + 1.0, w, yaw + s * t, .59, fh - 1.12, lt); } // the run is closed in as a whole, round its ends too
              const m = Math.max(1, Math.round((x1 - x0) / 1.1)); for (let j = 0; j < m; j++) { const [q, w] = at(x0 + (x1 - x0) * (j + .5) / m, 1.12); add('louvre', q, y0 + 1.0, w, yaw, (x1 - x0) / m, fh - 1.12, [.80, .79, .74]); } }
            else if (hh > .62) { const [px, pz] = at(uc + (hh - .8) * 2, 1.0); add('plant', px, y0 + .1, pz, yaw, 1, .8 + hh * .6, [1, 1, 1]); }
            continue; }
          if (bal && st === 1) { const wd = Math.min(1.9, cu * .7), [x, z] = at(uc); if (!ctx.blocked(...((q) => [q[0], -q[1]])(at(uc, 1.2)))) add('rail', x, y0 + .02, z, yaw, wd, 1, wc.map((v) => v * 1.05), .72); } // a small iron balcony; its window stays
          if (bal && st !== 1 && lay) { const wd = cu * .92, tips = [at(uc, 1.5), at(uc - wd / 2, 1.4), at(uc + wd / 2, 1.4)], out = tips.some(([px, pz]) => ctx.blocked(px, -pz)) ? 0 : st === 5 ? 1.45 : 1.15; // no room to stand out: a railing across the recess
            const [x, z] = at(uc, 0), y1 = y0 + .02; if (out) add('slab', x, y1, z, yaw, wd + .04, 1, wc, out + .07); side(at, uc, out ? out : .05, y1, yaw, 0, wd, kindB, wc); if (out) for (const s of [-1, 1]) side(at, uc + s * (wd / 2 - (kindB === 'para' ? .055 : .03)), out / 2, y1, yaw, s * Math.PI / 2, out - .05, kindB, wc); if (!out) continue;
            const shut = st !== 5 && !redone && h1(id * 11) < (st === 3 ? .46 : .36); if (shut) { const top = fh - 1.1, glazed = h1(id * 21) < .5, m = Math.max(2, Math.round(wd / 1.1)), tn = [[.80, .79, .74], [.72, .70, .64], [.62, .66, .66]][Math.floor(h1(seed * 53) * 3)], put = (px, pz, t, w) => { if (glazed) { add('glaz', px, y0 + 1.0, pz, yaw + t, w, top, [1, 1, 1]); add('glazf', px, y0 + 1.0, pz, yaw + t, w, top, alu); } else add('louvre', px, y0 + 1.0, pz, yaw + t, w, top, tn); }; // closed in with plastic louvres or aluminium windows
              for (let j = 0; j < m; j++) { const [q, w] = at(uc - wd / 2 + wd * (j + .5) / m, out - .02); put(q, w, 0, wd / m); } for (const s of [-1, 1]) { const [q, w] = at(uc + s * (wd / 2 - .03), out / 2); put(q, w, s * Math.PI / 2, out - .04); } if (y0 + 2 * fh > H + .4) add('slab', x, y0 + fh, z, yaw, wd + .1, .7, wc, out + .12); continue; }
            const lot = h1(id * 19), [px, pz] = at(uc + (hh - .5) * wd * .5, out * .5), inX = (e) => at(uc + e * (wd / 2 - .5), out * .42);
            if (hh > .5) { const [qx, qz] = at(uc + (hh - .75) * wd, out - .16); add('plant', qx, y0 + .1, qz, yaw, 1, .8 + hh * .6, [1, 1, 1]); if (hh > .8) { const [ux, uz] = at(uc - (hh - .75) * wd, out - .2); add('plant', ux, y0 + .1, uz, yaw + 1, .8, 1.5, [1, 1, 1]); } }
            if (lot < .16) { const [qx, qz] = inX(hh < .5 ? 1 : -1); add('closet', qx, y0 + .1, qz, yaw + (hh < .5 ? -1 : 1) * Math.PI / 2, 1, 1, [1, 1, 1]); } else if (lot < .42) { add('chair', px, y0 + .1, pz, yaw + lot * 9, 1, 1, lot < .3 ? [.75, .75, .73] : [.10, .16, .13]); if (lot < .34) { const [qx, qz] = at(uc - (hh - .5) * wd * .5, out * .55); add('chair', qx, y0 + .1, qz, yaw + 2.6, 1, 1, lot < .3 ? [.75, .75, .73] : [.10, .16, .13]); } } else if (lot < .52 && !b.nohome) add('dryer', px, y0 + .1, pz, yaw, 1, 1, [1, 1, 1]);
            if (!redone && st !== 5 && h1(id * 23) < .10) add('shade', ...((q) => [q[0], y0 + fh - .25, q[1]])(at(uc, .02)), yaw, wd * .96, 1, [[.62, .30, .20], [.20, .34, .24], [.68, .62, .48], [.18, .28, .42]][Math.floor(h1(seed * 71) * 4)]);
            if (h1(id * 5) > .7) { const [ax, az] = at(uc + wd * .34, .02); add('ac', ax, y0 + 1.75, az, yaw, 1, 1, [1, 1, 1]); } continue; }
          if (bal && st !== 1) { const wd = cu * (st === 2 ? 1.0 : .92), [x, z] = at(uc), tips = [at(uc, 1.5), at(uc - wd / 2, 1.4), at(uc + wd / 2, 1.4)];
            if (!tips.some(([px, pz]) => ctx.blocked(px, -pz))) { add(railKind, x, y0 + .02, z, yaw, wd, 1, wc); const shutq = st !== 5 && !redone && h1(id * 11) < (st === 3 ? .5 : .4); if (shutq) { const m = Math.max(2, Math.round(wd / 1.1)), tn = [[.80, .79, .74], [.72, .70, .64], [.62, .66, .66]][Math.floor(h1(seed * 53) * 3)]; for (let j = 0; j < m; j++) { const [q, w] = at(uc - wd / 2 + wd * (j + .5) / m, 1.12); add('louvre', q, y0 + 1.0, w, yaw, wd / m, fh - 1.1, tn); } for (const s of [-1, 1]) { const [q, w] = at(uc + s * (wd / 2 - .03), .57); add('louvre', q, y0 + 1.0, w, yaw + s * Math.PI / 2, 1.08, fh - 1.1, tn); } continue; }
              if (hh > .55) { const [px, pz] = at(uc + (hh - .77) * wd, 1.0); add('plant', px, y0 + .1, pz, yaw, 1, .8 + hh * .6, [1, 1, 1]); }
              if (h1(id * 5) > .7) { const [ax, az] = at(uc + wd * .3, .05); add('ac', ax, y0 + 1.75, az, yaw, 1, 1, [1, 1, 1]); } continue; } }
          const w = (r[1] - r[0]) * cu; if (w < .05 || blind) continue; const h = (r[3] - r[2]) * fh, [x, z] = at(a, 0) && at((k + (r[0] + r[1]) / 2) * cu);
          if (lay) { if (st !== 5 || h1(seed * 5) < .5) add('sill', x, y0 + r[2] * fh, z, yaw, w + .12, 1, st === 5 || h1(seed * 37) < .4 ? wc.map((v) => v * .95) : [.52, .50, .46]); } else add('frame', x, y0 + r[2] * fh, z, yaw, w, h, alu);
          if (st === 1 && f < 6 && !(b.listed && b.listed.noleaf)) { const lc = [[.12, .22, .17], [.16, .26, .30], [.26, .15, .09], [.42, .40, .34]][Math.floor(h1(seed * 47) * 4)]; const lz = h1(id * 29); for (const s of [-1, 1]) { const shutL = f > 0 && !ctx.lowq && (lz < .20 || lz < .36 && (s > 0) === (lz < .28)), [q, v] = at((k + (r[0] + r[1]) / 2) * cu + s * (shutL ? w * .25 : w / 2 + w * .25), shutL ? .03 : .01); add('leafs', q, y0 + r[2] * fh, v, yaw, w * .5, h, lc); } } // wooden leaves: most folded back on both sides, some drawn over the window
          if (!front && !b.listed && !b.nohome && f > 0 && st >= 1 && st <= 4 && !redone && h1(id * 13) < .05) { const [q, v] = at((k + (r[0] + r[1]) / 2) * cu, .06); add('laundry', q, y0 + r[2] * fh - .06, v, yaw, 1, 1, [1, 1, 1]); }
          if (st !== 5 && st !== 1 && w > .8 && h1(seed * 43) < (st === 2 ? .18 : .30) && !(f === 0 && b.fr)) add('shutter', x, y0 + r[3] * fh + .1, z, yaw, w + .06, 1, st === 2 ? wc : alu);
          if (st >= 2 && st <= 4 && h1(id * 9) > (b.nohome ? .9 : .66) || st === 0 && hh > .8) { if (f === 0 && (b.fr || front || ctx.street(mx + nx * 5, my + ny * 5))) continue; /* nobody hangs one over a pavement at eye height */ const [ax, az] = at((k + r[1]) * cu - .5); add('ac', ax, y0 + Math.max(.12, r[2] * fh - .72), az, yaw, 1, 1, [1, 1, 1]); }
        } }
    }
    return out;
  }
  const T = turns(), made = T.limited(cache, (b) => { const it = build(b); cache.set(b, it); return it; }, () => []); let short = false; // what a visit has no time for comes with the next one
  const reach = [0, 0, 0], HOLD = /^(slab|para|mid|gpane|bars|solid|rail|pane)$/; let fx = 1e9, fy = 1e9, was = true; const col = new THREE.Color();
  let lastRange=R;
  function refresh(x, y, show, extent) {
    reach[0] = x; reach[1] = y; reach[2] = show ? extent : 0; // how far out the solid balconies really stand: relief.js takes over from there
    for (const k in M) M[k].count = 0;
    if (show) { const L = ctx.cells(x, y, extent); L.sort((p, q) => Math.hypot(p.cx - x, p.cy - y) - Math.hypot(q.cx - x, q.cy - y));
      for (const b of L) { const it = made(b);
        for (const item of it) {
          let k = item[0];
          const dx = item[1] - x, dy = item[2] - y;
          const d2 = dx * dx + dy * dy;
          if (k === 'louvre' && (!M.louvre || d2 > 62 * 62 || M.louvre.count >= CAP.louvre)) k = 'louvreFar';
          const t = M[k], radius = Math.min(extent, (k === 'frame' || k === 'ac') ? R * .75 : FAR[k] || R);
          if (t && t.count >= CAP[k] && HOLD.test(k) && d2 < reach[2] * reach[2]) reach[2] = Math.sqrt(d2);
          if (!t || t.count >= CAP[k] || d2 > radius * radius) continue;
          t.instanceMatrix.array.set(item[3], t.count * 16);
          const c = item[4];
          col.setRGB(c[0], c[1], c[2], THREE.LinearSRGBColorSpace);
          col.toArray(t.instanceColor.array, t.count * 3);
          t.count++;
        }
      }
      if (cache.size > 1500) cache.clear(); }
    for (const k in M) uploadInstances(M[k]);
  }
  return { reach, skyline: b=>build(b,true), counts: () => Object.fromEntries(Object.entries(M).map(([k, m]) => [k, m.count])), items: (b) => build(b), reset() { fx = 1e9; }, tick(x, y, show) {
    const eye=ctx.camera?.position;
    const [cx,cy,extent]=frontRange(x,y,ctx.camera,eye ? ctx.ground(eye.x,-eye.z) : 0,R);
    show=!!(show && extent);
    const far = Math.hypot(cx - fx, cy - fy);
    if(show===was && !short && (!show || far<14 && extent===lastRange))return;
    fx=cx;fy=cy;was=show;lastRange=extent;
    short=!T.visit(4,()=>refresh(cx,cy,show,extent));
  } };
}
