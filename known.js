// Openings, lettering and paving of known places that stood blank: the hangars of the old port, the wall of Azrieli Mall, the walk
// along the museum, the court between the opera and the Cameri. Lettering only where the name really stands on the building.
import * as THREE from 'three';
import { courtClay, courtShrub } from './arts-court.mjs?v=142';
import { AZRIELI } from './kirya_data.js?v=142';
const area = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], c = p[(i + 1) % p.length]; s += a[0] * c[1] - c[0] * a[1]; } return s / 2; };
const hs = (i, k = 0) => { const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s); };
// walls whose stuff is known: the museum's cast panels, the pale stone of the opera, the cut stone of the synagogue and the mosques, the panels of the mall
export function dressKnown(list, tab, CLAD) {
  const golda = list[18048];
  // The Cameri doorway has a custom threshold on the court. Keep the address
  // and its use in house-level estimation, suppress just its generic steps.
  for (const d of golda?.doors || []) if (d.e === 108 && d.c === 7) d.plazaEntry = true;
  // The simplified east office wing cuts across the arch. Trim its one inner
  // corner to the stone return, preserving both the survey ring and all heights.
  const east = golda?.vols?.[1];
  const corner = east?.pts?.length === 14 ? east.pts.findIndex(([x, y]) => Math.hypot(x + 768.89, y + 1253.67) < .25) : -1;
  if (corner >= 0) {
    east.pts = east.pts.slice();
    east.pts[corner] = [-766.96, -1253.54];
  }
  const M = [[41416, CLAD.PANEL, [201, 194, 180]], [18048, CLAD.STONE, null], [8913, CLAD.STONE, null], [12750, CLAD.STONE, null], [5397, CLAD.STONE, null]]; for (const b of list) if (b.lm === 'Azrieli Mall') M.push([b.i, CLAD.PANEL, null]);
  for (const [i, k, tone] of M) { const b = list[i]; if (!b || !b.vols) continue; for (const v of b.vols) { if (v.variant === 11) { const o = tab.rows[v.sk]; if (!o || !(o.m & 128 || o.p > .6)) continue; v.tint = tone || [1, 3, 5].map((j) => Math.round(parseInt(o.w.slice(j, j + 2), 16) * .5 + [226, 219, 205][(j - 1) / 2] * .5)); v.sk = null; v.skE = undefined; } else if (v.variant !== 6) continue; else if (tone) v.tint = tone; v.variant = k; } }
  { const b = list[16551]; for (const v of b?.vols || []) if (v.variant === 11 && tab.rows[v.sk]) { const k = tab.get('', { ...tab.rows[v.sk], w: '#bdb7aa' }); v.sk = k; v.skE = undefined; v.tint = [k & 255, k >> 8, v.tint[2]]; } } } // Beit Ariela: bare grey concrete
// the hangars: a glazed row of doors between posts on the long sides, profiled sheet above and at the ends
export function dressHangars(list, tab, CLAD) {
  const SKIN = 11;
  for (const b of list) { if (b.lm !== 'Port hangar' || !b.vols || !b.vols.length) continue; if (area(b.pts) < 0) b.pts.reverse(); const P = b.pts, H = b.vols[0].y1, t = b.vols[0].tint, g = Math.min(H - .5, H > 6 ? 4.2 : 3.1);
    const W = ['#e6e4dd', '#d9d8d2', '#c6cac9', '#b9bdb9'][Math.floor(hs(b.i, 3) * 4)], tone = [1, 3, 5].map((i) => parseInt(W.slice(i, i + 2), 16)); void t;
    const shop = tab.get('', { g: '#34424a', w: W, a: ['#5b4a3a', '#3b4245', '#7a6a55'][Math.floor(hs(b.i, 5) * 3)], f: 5.1, c: 4.8, p: .10, s: .03, t: 0, u: 3, l: 0, q: .35, m: 1 }), wall = tab.get('', { m: 128, g: W, w: W, a: W, f: 5.1, c: 9, p: 1, s: .7, t: .7, u: 1, l: 0, q: 0 });
    const L = P.map((a, i) => { const c = P[(i + 1) % P.length]; return Math.hypot(c[0] - a[0], c[1] - a[1]); }), max = Math.max(...L), k = (s) => [s & 255, s >> 8, Math.floor(hs(b.i) * 255)];
    b.vols = [{ pts: P, y0: 0, y1: g, variant: SKIN, tint: k(wall), sk: wall, skE: L.map((l, i) => (l > Math.max(7, max * .45) || l > 12 && hs(b.i, i + 9) < .6 ? shop : wall)), wrap: false, ry: g }, { pts: P, y0: g, y1: H, variant: CLAD.SHEET, tint: tone, wrap: true }]; } }

export function buildKnown(ctx) { // ctx: world, Lit, surface (2 pavers, 7 slabs), flat, lowq, canvasTex, planting, list
  const { world, Lit } = ctx, night = [], tr = (cx, cy, w) => (p) => p.map(([a, b]) => [cx + (a - 320) * w / 640, cy - (b - 320) * w / 640]);
  // ---- the court of the opera: red-brown clay pavers (aerial of 2022), low planters with real shrubs, seats
  { const T = tr(-775, -1215, 100), R = T([[283, 332], [425, 285], [492, 272], [500, 303], [534, 352], [548, 402], [572, 468], [556, 500], [430, 556], [385, 578], [350, 566], [326, 520], [300, 440], [272, 362]]), g2 = tr(-775, -1200, 170)([[405, 592], [505, 560], [530, 572], [470, 604], [330, 620]]);
    const mat = ctx.surface(new Lit({ color: new THREE.Color().setRGB(.27, .140, .108, THREE.LinearSRGBColorSpace), side: THREE.DoubleSide }), 2, courtClay), edge = ctx.surface(new Lit({ color: new THREE.Color().setRGB(.42, .38, .32, THREE.LinearSRGBColorSpace), side: THREE.DoubleSide }), 7);
    const lay = (ring, y, m) => { const g = new THREE.ShapeGeometry(new THREE.Shape(ring.map((q) => new THREE.Vector2(q[0], q[1])))); g.rotateX(-Math.PI / 2); g.translate(0, y, 0); const o = new THREE.Mesh(g, m); o.receiveShadow = true; ctx.flat(o, y); o.raycast = () => {}; world.add(o); };
    const grow = (r, d) => { const c = r.reduce((a, q) => [a[0] + q[0] / r.length, a[1] + q[1] / r.length], [0, 0]); return r.map((q) => { const l = Math.hypot(q[0] - c[0], q[1] - c[1]); return [c[0] + (q[0] - c[0]) * (1 + d / l), c[1] + (q[1] - c[1]) * (1 + d / l)]; }); };
    lay(grow(R, .45), .121, edge); lay(R, .122, mat); lay(g2, .122, mat); }
  // ---- the tall blank slab at the corner of the mall, over the junction: joints of its panels and the mall's name on the two sides seen from the street
  { const P = area(AZRIELI.cube) < 0 ? AZRIELI.cube.slice().reverse() : AZRIELI.cube, V = [], N = [], E = P.map((a, i) => { const c = P[(i + 1) % P.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]); return { a, l, ux: (c[0] - a[0]) / l, uy: (c[1] - a[1]) / l, nx: (c[1] - a[1]) / l, ny: -(c[0] - a[0]) / l, d: Math.hypot((a[0] + c[0]) / 2 + 262, (a[1] + c[1]) / 2 + 1500) }; });
    const strip = (e, s0, s1, z0, z1) => { const q = (s, z) => [e.a[0] + e.ux * s + e.nx * .03, z, -(e.a[1] + e.uy * s + e.ny * .03)], A = q(s0, z0), B = q(s1, z0), C = q(s1, z1), D = q(s0, z1); V.push(...A, ...B, ...C, ...A, ...C, ...D); for (let k = 0; k < 6; k++) N.push(e.nx, 0, -e.ny); };
    for (const e of E) { for (let z = 1.8; z < 21; z += 1.8) strip(e, 0, e.l, z, z + .025); const n = Math.max(1, Math.round(e.l / 3.2)); for (let k = 1; k < n; k++) strip(e, e.l * k / n - .012, e.l * k / n + .012, 0, 21.2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); const o = new THREE.Mesh(g, new Lit({ color: 0x8c8f8c })); o.receiveShadow = true; o.raycast = () => {}; world.add(o);
    if (!ctx.lowq) { const tex = ctx.canvasTex(1024, 256, (x) => { x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '700 118px Arial, sans-serif'; x.direction = 'rtl'; x.fillText('קניון עזריאלי', 512, 74, 1000); x.direction = 'ltr'; x.font = '700 88px Arial, sans-serif'; x.fillText('AZRIELI MALL', 512, 190, 1000); });
      const sm = new Lit({ map: tex, color: 0x1d3f63, emissiveMap: tex, emissive: 0xdfe9f2, emissiveIntensity: 0, transparent: true, alphaTest: .3 }); night.push([sm, .8]);
      for (const e of E.sort((p, q) => p.d - q.d).slice(0, 2)) { const w = Math.min(14, e.l - 2.5); if (w < 5) continue; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4), sm); m.position.set(e.a[0] + e.ux * e.l / 2 + e.nx * .12, 17.2, -(e.a[1] + e.uy * e.l / 2 + e.ny * .12)); m.rotation.y = Math.atan2(e.nx, -e.ny); m.raycast = () => {}; world.add(m); } } }
  // ---- shrubs of terraces and planters: real leaves near the viewer, a light form farther off
  const groups = []; if (ctx.potted.length && (ctx.plants || ctx.lowq)) {
    const models = ctx.lowq ? [courtShrub()] : [ctx.plants.shrub, ctx.plants.shrubFar];
    const cells = new Map(), d = new THREE.Object3D(), t = new THREE.Color(); for (const q of ctx.potted) { const k = Math.floor(q[0] / 120) + '_' + Math.floor(q[1] / 120); (cells.get(k) || cells.set(k, []).get(k)).push(q); }
    for (const L of cells.values()) { const x = L.reduce((a, q) => a + q[0], 0) / L.length, y = L.reduce((a, q) => a + q[1], 0) / L.length, g = { x, y, m: [] }; for (const [i, geo] of models.entries()) { const m = new THREE.InstancedMesh(geo, ctx.leafMat, L.length); m.customDepthMaterial = ctx.leafDepth; m.castShadow = i === 0; m.receiveShadow = true; m.raycast = () => {}; m.visible = false; L.forEach(([px, py, z, r, n, lift], j) => { d.position.set(px, z - .06, -py); d.rotation.set(0, hs(n, j) * 6.28, 0); d.scale.set(r * 1.7, r * (1.35 + .4 * hs(n, 2)), r * 1.7); d.updateMatrix(); m.setMatrixAt(j, d.matrix); if (lift) m.instanceMatrix.array[16*j + 3] = lift * 1e-6; const a = .84 + .3 * hs(j, 5), w = hs(j, 6) * .16 - .08; m.setColorAt(j, t.setRGB(a * (1 + w), a, a * (1 - w))); }); m.computeBoundingSphere(); world.add(m); g.m.push(m); } groups.push(g); } }
  return { night(v) { for (const [m, k] of night) m.emissiveIntensity = v * v * v * k; }, tick(x, y, show) { for (const g of groups) { const r = Math.hypot(g.x - x, g.y - y); g.m[0].visible = show && r < (ctx.lowq ? 320 : 170); if (g.m[1]) g.m[1].visible = !g.m[0].visible && r < 1500; } } };
}
