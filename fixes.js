import {barePaving} from './cycle-siting.mjs?v=143';
import { railShelter } from './rail-shelters.mjs?v=143';
import { fixtureTiles } from './fixture-tiles.mjs?v=143';
// Corrections to the building list, decided by looking at every doubtful footprint in the city's aerial photograph:
// houses that are not there, sun roofs drawn as flats, sheds as tall as the tree beside them, wrong storeys. Data: fixes.json.
import * as THREE from 'three';
const NAME = { canopy: 'Canopy', tent: 'Tent', tank: 'Tank', greenhouse: 'Greenhouse', site: 'Building site', deck: 'Footbridge' };
// call once, right after the buildings are parsed; no record is moved or removed, so every index stays valid
export function applyFixes(D, B) {
  const F = D.fixes, roof = new Uint8Array(D.roofc), kind = new Map(), open = [];
  for (const i of F.drop) kind.set(i, { k: 'drop' });
  for (const [i, k, h, fl, st, o] of F.fix) { const b = B.list[i]; if (!b) continue; b.h = h / 10; b.floors = fl; if (st >= 0) b.style = st; b.fixed = true; const K = F.kinds[k];
    if (o && o.p && o.p.length === b.n * 2) for (let j = 0; j < o.p.length; j++) B.coords[b.off * 2 + j] = Math.round(o.p[j] * 4); // the outline laid on the photographed roof; quarter metres, as in the file
    if (o && o.c) for (let j = 0; j < 4; j++) roof[i * 4 + j] = o.c[j];
    if (NAME[K]) kind.set(i, { k: K, h: b.h, fl, y0: (o && o.y0) || 0 }); }
  // The tiny 2022 register polygon on the Ayalon line is on the highway
  // edge in the aerial. No second ground-level hut occupies the rails.
  kind.set(41452, { k:'drop' });
  for(const i of barePaving)kind.set(i,{k:'drop'});
  for (const i of [77350,78274]) if(B.list[i])kind.set(i,{k:'canopy',h:B.list[i].h,fl:1});
  for (const s of D.shops || []) if (F.shops && F.shops[s[4]] !== undefined) s[4] = F.shops[s[4]]; // a shop on a doubled outline belongs to the house itself
  return { kind, open, counts: { drop: F.drop.length, fix: F.fix.length },
    building(b) { // in the building loop: true = nothing is built here; an open structure keeps its ground but gets no walls
      const q = kind.get(b.i); if (!q) return false; if (q.k === 'drop') return true;
      b.lm = NAME[q.k]; const c = [0, 1, 2].map((j) => roof[b.i * 4 + j]), solid = (y0, y1, tint) => { b.vols = [{ pts: b.pts, y0, y1, variant: 6, tint, wrap: true }]; };
      if (q.k === 'tank') solid(0, q.h, [214, 206, 186]); else if (q.k === 'greenhouse') solid(0, q.h, [120, 132, 122]);
      else if (q.k === 'deck') { solid(q.y0, q.h, [186, 184, 178]); b.h = 4; } // traffic passes below: not a building in its way
      else { b.vols = [];
        if (q.k==='canopy') b.railShelter=railShelter(b);
        open.push({ b, ...q, c }); if (q.k !== 'site') b.h = Math.min(q.h, 4); else b.h = Math.min(4, q.fl) * 3.3; }
      return false; } };
}
export async function buildFixes(ctx, fix) {
  const parts = [], srgb = (r, g, b) => new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
  const add = (g, c) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); parts.push(g); };
  const slab = (p, y, t, c) => { const g = new THREE.ExtrudeGeometry(new THREE.Shape(p.map((q) => new THREE.Vector2(q[0], q[1]))), { depth: t, bevelEnabled: false }); g.rotateX(-Math.PI / 2); g.translate(0, y, 0); add(g, c); };
  const post = (x, y, h, r, c, y0 = 0) => { const g = new THREE.CylinderGeometry(r, r, h, 6); g.translate(x, y0 + h / 2, -y); add(g, c); };
  const steel = srgb(150, 152, 152), concrete = srgb(176, 173, 165), hoard = srgb(206, 208, 206);
  let built = 0;
  for (const o of fix.open) {
    if (++built % 50 === 0) await ctx.yieldBatch();
    const p = o.b.pts, n = p.length; let cx = 0, cy = 0; for (const q of p) { cx += q[0] / n; cy += q[1] / n; } const col = srgb(...o.c.map((v) => Math.max(40, v)));
    const inset = p.map(([x, y]) => { const d = Math.hypot(cx - x, cy - y) || 1, k = Math.min(0.5, d * 0.2) / d; return [x + (cx - x) * k, y + (cy - y) * k]; });
    const along = (gap, f) => { for (let i = 0; i < n; i++) { const a = inset[i], c = inset[(i + 1) % n], L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 0.8 && n > 5 && i % 3) continue; const m = Math.max(1, Math.round(L / gap)); for (let j = 0; j < m; j++) f(a[0] + (c[0] - a[0]) * j / m, a[1] + (c[1] - a[1]) * j / m); } };
    if(o.b.railShelter){
      const {top,posts,beams}=o.b.railShelter;
      slab(p,top-.22,.22,col);
      for (const [x,y] of posts) post(x,y,top-.22,.09,steel);
      for (const [[x,y],[u,v]] of beams) {
        const beam=new THREE.BoxGeometry(Math.hypot(x-u,y-v)+.19,.27,.15);
        beam.rotateY(Math.atan2(v-y,u-x)).translate((x+u)*.5,top-.355,-(y+v)*.5);
        add(beam,steel);
      }
    } else if (o.k === 'canopy') { slab(p, o.h - 0.22, 0.22, col); along(6, (x, y) => { if ((!ctx.gap || ctx.gap(x, y) > 0.3)&&!ctx.onRide?.(x,y,.23)) post(x, y, o.h - 0.2, 0.09, steel); }); } // no post stands on the asphalt
    else if (o.k === 'tent') { const v = []; for (let i = 0; i < n; i++) { const a = p[i], c = p[(i + 1) % n]; v.push(a[0], o.h * 0.5, -a[1], c[0], o.h * 0.5, -c[1], cx, o.h, -cy); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 6), 2)); add(g, col); along(8, (x, y) => post(x, y, o.h * 0.5, 0.07, steel)); }
    else if (o.k === 'site') { const m = o.fl < 2 ? 0 : Math.min(4, o.fl); for (let f = 1; f <= m; f++) slab(inset, f * 3.3 - 0.25, 0.25, concrete); if (m) along(6, (x, y) => post(x, y, m * 3.3 + 0.9, 0.22, concrete)); for (let i = 0; i < n; i++) { const a = p[i], c = p[(i + 1) % n], L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 1) continue; const g = new THREE.BoxGeometry(L, 2, 0.06); g.rotateY(Math.atan2(c[1] - a[1], c[0] - a[0])); g.translate((a[0] + c[0]) / 2, 1, -(a[1] + c[1]) / 2); add(g, hoard); } }
  }
  if (!parts.length) return null;
  const paint = new ctx.Lit({ vertexColors: true, side: THREE.DoubleSide });
  for (const geo of fixtureTiles(parts, ctx.lowq)) {
    const m = new THREE.Mesh(geo, paint);
    m.castShadow = m.receiveShadow = !ctx.lowq;
    m.userData.noPhoto = true;
    ctx.world.add(m);
  }
}
