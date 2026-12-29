import {treeWells,wellGeometry} from './tree-wells.mjs?v=143';
import {craftFair} from './artisans.mjs?v=143';
import {fairOpen} from './fair-layout.mjs?v=143';
import {understory} from './bed-planting.mjs?v=143';
import { uploadInstances } from './dynamic-buffers.mjs?v=143';
import { StreetSolids } from './street-solids.mjs?v=143';
import { tramIsland, tramStation } from './tram-platform.mjs?v=143';
// Solid things that make particular streets themselves: tram stops, station entrances, market stalls, works on Allenby,
// fences round building sites, and (only near the viewer) tree pits, covers in the road and low planting in beds.
import {coveredPermit} from './eshkol-plan.mjs?v=143';
import {oldBarrier} from './rabin-plan.mjs?v=143';
import * as THREE from 'three';
import { level } from './level.js?v=143';
import { createParks } from './streets_parks.js?v=143';
import { createMarkets } from './streets_market.js?v=143';
import { weather } from './typical.js?v=143';
import { createCarmel } from './carmel.js?v=143';
import { createAllenby } from './allenby.js?v=143';
import {allenbySite,panelSpace,walkPanels as walk} from './allenby-site.mjs?v=143';
export {allenbySite};
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const h = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7 + 7.3) * 43758.5453; return s - Math.floor(s); };

export async function createStreets3d(ctx) { // { world, Lit, lowq, data, R, rcls, gap, inside, railGap, trees(x, y, r), cls(x, y), line }
  const D = ctx.data, log = {}, groups = []; const C = (c) => new THREE.Color(c);
  // a bucket of boxes, slopes and panels with their own colours, drawn as one mesh
  const faces = new Map();
  class Bin extends StreetSolids {
    constructor(reach = 900) { super(); this.g = []; this.reach = reach; }
    lump(x, z, y, r, col) { const P = [[x + r, z, -y], [x, z, -(y + r)], [x - r, z, -y], [x, z, -(y - r)]], T = [x, z + r * 0.95, -y]; for (let i = 0; i < 4; i++) this.tri(P[i], P[(i + 1) % 4], T, col); }
    glass(x, y, z0, z1, len, a) { const ca = Math.cos(a) * len / 2, sa = Math.sin(a) * len / 2; this.g.push([x - ca, y - sa, x + ca, y + sa, z0, z1]); }
    done(shadow = true) {
      const r = [];
      if (this.triangles) {
        const m = new THREE.Mesh(this.seal(), solid);
        m.castShadow = shadow;
        m.receiveShadow = true;
        faces.set(m, { source:this, enabled:true });
        r.push(m);
      }
      if (this.g.length) { const p = [], n = [], ix = []; for (const [x0, y0, x1, y1, a, b] of this.g) { const k = p.length / 3, l = Math.hypot(x1 - x0, y1 - y0) || 1; p.push(x0, a, -y0, x1, a, -y1, x1, b, -y1, x0, b, -y0); for (let i = 0; i < 4; i++) n.push((y1 - y0) / l, 0, (x1 - x0) / l); ix.push(k, k + 1, k + 2, k, k + 2, k + 3); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(ix); g.computeBoundingSphere(); const m = new THREE.Mesh(g, glassM); r.push(m); }
      for (const m of r) { m.raycast = () => {}; m.userData.noPhoto = false; m.userData.kind='furniture'; ctx.world.add(m); groups.push([m, this.reach, this.when]); } return r; } }
  const solid = ctx.lowq ? new ctx.Lit({ vertexColors: true, side: THREE.DoubleSide }) : weather(new ctx.Lit({ vertexColors: true, side: THREE.DoubleSide }), true), glassM = new ctx.Lit({ color: 0x9fc4bd, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false, ...(ctx.lowq ? {} : { roughness: 0.12 }) });
  const free=(x,y,a,len,wid,road)=>panelSpace(ctx,x,y,a,len,wid,road);
  // where low solid things stand, in squares of 40 cm: people walk round them (streetlife.js)
  const SQ = .4, stand = new Set(), solidAt = (x, y, a, l, w) => { if (ctx.lowq) return; const c = Math.cos(a), s = Math.sin(a), n = Math.max(1, Math.ceil(l / .3)), m = Math.max(1, Math.ceil(w / .3)); for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const u = (i / n - .5) * l, v = (j / m - .5) * w; stand.add(Math.floor((x + c * u - s * v) / SQ) * 100003 + Math.floor((y + s * u + c * v) / SQ)); } }, standing = (x, y, r = .2) => { for (const [a, b] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) if (stand.has(Math.floor((x + a) / SQ) * 100003 + Math.floor((y + b) / SQ))) return true; return false; };
  { const box = Bin.prototype.box; Bin.prototype.box = function (x, y, z0, z1, l, w, a, c, slope = 0, lift = 0) { if (!this.temporary && z1 > .28 && z0 < 1.3 && z1 - z0 > .05 && l * w < 60) solidAt(x, y, a, l, w); return box.call(this, x, y, z0, z1, l, w, a, c, slope, lift); }; }
  const pairs = (f) => { const o = []; for (let i = 0; i < f.length; i += 2) o.push([f[i], f[i + 1]]); return o; };

  const text = (lines, w, hh, bg, fg) => { const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * hh / w); const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height); x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; lines.forEach(([t, k, y]) => { x.font = `700 ${Math.round(c.height * k)}px Arial, sans-serif`; x.fillText(t, c.width / 2, c.height * y, c.width * 0.94); }); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return new ctx.Lit({ map: t, side: THREE.DoubleSide }); };

  // ---- the hours of the markets, by Israel's clock and calendar. Nahalat Binyamin: Tuesday and Friday; Carmel: closed from Friday afternoon to Sunday and at night
  let clock = { t: -1e9, d: 0 }, fixed = null; const time = () => { if (fixed) return fixed; const n = Date.now(); if (n - clock.t > 6e4) clock = { t: n, d: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(new Date(n).toLocaleDateString('en-US', { timeZone: 'Asia/Jerusalem', weekday: 'short' })) }; return { d: clock.d, h: ctx.hour() }; };
  const fair = () => { const { d, h: t } = time(); return fairOpen(d,t); }, market = () => { const { d, h: t } = time(); return d < 5 ? t >= 7 && t < 21 : d === 5 && t >= 7 && t < 16; };

  // Street-level Red Line islands, each kept on its published station axis.
  for (const s of D.tram) {
    if (s.l[0] < -4300) continue;
    const island=tramIsland(pairs(s.l),s.w,ctx.railGap,ctx.trees);
    if (!island) continue;
    const B=new Bin(1100);
    const label=text([[s.n,.36,.3],[s.en||'',.24,.62],[s.ar||'',.2,.86]],2.6,.8,'#1b2644','#f4f5f7');
    tramStation(island,B,solidAt,label,ctx.world,groups);
    B.done();
    log.tram=(log.tram||0)+1;
  }

  await ctx.yieldBatch();
  // ---- the ways down to the underground stops: granite walls with green glass on them, stairs, and a leaning white ribbed portal
  for (const [x0, y0] of D.entr) { let best = null; const q = ctx.line(x0, y0, 60); const base = q ? Math.atan2(q.dy, q.dx) : 0; for (const [len, wid] of [[12, 5.4], [9, 4.4], [7.5, 3.6]]) { for (let k = 0; k < 40 && !best; k++) { const a = base + [0, Math.PI, Math.PI / 2, -Math.PI / 2][k % 4], r = Math.floor(k / 4) * 1.3, t = k * 2.4, x = x0 + Math.cos(t) * r, y = y0 + Math.sin(t) * r; if (free(x, y, a, len + 1.6, wid + 0.8, 0.6) && ctx.trees(x, y, len / 2).every((q) => Math.hypot(q[0] - x, q[1] - y) > wid / 2 + 0.4)) best = [x, y, a, len, wid]; } if (best) break; }
    if (!best) { log.entranceSkipped = (log.entranceSkipped || 0) + 1; continue; } const [x, y, a, len, wid] = best, B = new Bin(700), c = Math.cos(a), s = Math.sin(a), at = (u, v) => [x + c * u - s * v, y + s * u + c * v], gr = C(0x9b9c9b);
    for (const sd of [1, -1]) { const [px, py] = at(0, sd * wid / 2); B.box(px, py, 0, 0.62, len, 0.34, a, gr); B.glass(px, py, 0.62, 1.32, len - 0.2, a); } { const [px, py] = at(-len / 2, 0); B.box(px, py, 0, 0.62, 0.34, wid + 0.34, a, gr); B.glass(px, py, 0.62, 1.32, wid, a + Math.PI / 2); }
    const n = 16; for (let i = 0; i < n; i++) { const [px, py] = at(len / 2 - (i + 0.5) * (len - 0.6) / n, 0); B.box(px, py, 0.012, 0.03, (len - 0.6) / n - 0.05, wid - 0.4, a, C(0xa2a19c).multiplyScalar(Math.max(0.035, Math.pow(1 - i / n, 2.2)))); } // seen from above the flight darkens downwards
    const P = (u, v, z) => { const [px, py] = at(u, v); return [px, z, -py]; }, wh = C(0xe9e8e2), W = wid / 2 + 0.17; for (let i = 0; i < 12; i++) { const v0 = -W + i * 2 * W / 12, v1 = v0 + 2 * W / 12 * 0.72, u0 = -len / 2 + 0.2, u1 = u0 + 3.1; B.quad(P(u0, v0, 0.62), P(u0, v1, 0.62), P(u1, v1, 3.3), P(u1, v0, 3.3), wh); B.quad(P(u0 + 0.2, v0, 0.55), P(u1 + 0.2, v0, 3.2), P(u1, v0, 3.3), P(u0, v0, 0.62), wh); } B.box(...at(-len / 2 + 3.3, 0), 3.14, 3.34, 0.5, wid + 0.4, a, wh); for (const sd of [1, -1]) { B.quad(P(-len / 2 + 0.2, sd * W, 0.5), P(-len / 2 + 0.75, sd * W, 0.5), P(-len / 2 + 3.6, sd * W, 3.2), P(-len / 2 + 3.1, sd * W, 3.3), wh); }
    const [tx, ty] = at(len / 2 + 0.2, wid / 2 + 0.1); B.box(tx, ty, 0, 3.4, 0.5, 0.22, a, 0x22315a); B.box(tx, ty, 2.5, 3.1, 0.52, 0.24, a, 0xd23a35); B.done(); log.entrances = (log.entrances || 0) + 1; }

  await ctx.yieldBatch();
  // ---- fences: printed or white hoardings round private sites, grey corrugated sheet round the light-rail works
  function fence(B, x, y, a, len, kind, id, side = 0) { if (!free(x, y, a, len, 0.3, 0.35)) return 0; const grey = kind === 'g', col = kind === 'e' ? C(0x2f7a55) : grey ? C(0x9aa0a3) : C([0xdedcd5, 0xe4e2dc, 0xcfd3d2, 0x3f5a4a, 0xd9dcdc][Math.floor(h(id) * 5)]); if (grey) for (let k = 0; k < 6; k++) B.box(x + Math.cos(a) * ((k + 0.5) / 6 - 0.5) * len, y + Math.sin(a) * ((k + 0.5) / 6 - 0.5) * len, 0.08, 2.05, len / 6 * 0.98, k % 2 ? 0.05 : 0.11, a, C(h(x + k * .4, 2) < .12 ? 0x8f8478 : 0x8d9396).multiplyScalar((k % 2 ? 0.74 : .94) * (.9 + .16 * h(x, k)))); if (grey && !ctx.lowq) { B.box(x, y, 0.06, 0.34, len * .99, .125, a, C(0x7a6d59).multiplyScalar(.9 + .2 * h(y))); if (side && h(Math.floor((x + y) / 24)) < .42) { const nx = -Math.sin(a) * side * .062, ny = Math.cos(a) * side * .062; for (const q of [1, -1]) { const bg = C([0x3f6f86, 0x6f8a74, 0xb89a62][Math.floor(h(Math.floor((x + y) / 24), 4) * 3)]); B.box(x + nx * q, y + ny * q, .42, 1.95, len, .012, a, bg); B.box(x + nx * q * 1.12, y + ny * q * 1.12, 1.62, 1.78, len, .008, a, C(0xe4ddcb).multiplyScalar(.85)); B.box(x + nx * q * 1.12, y + ny * q * 1.12, .42, .62, len, .008, a, C(bg).multiplyScalar(.55)); } } } if (!grey) B.box(x, y, 0.06, 2.25, len, 0.06, a, col); B.box(x + Math.cos(a) * len / 2, y + Math.sin(a) * len / 2, 0, 2.15, 0.09, 0.12, a, 0x6c6f70); return 1; }
  {
    const by = new Map();
    let fences = 0;
    for (const [k, f] of D.fence) {
      if(oldBarrier(f)||(k==='h'&&coveredPermit(pairs(f))))continue;
      if (++fences % 16 === 0) await ctx.yieldBatch();
      const p = pairs(f), key = Math.floor(p[0][0] / 700) + '_' + Math.floor(p[0][1] / 700); let B = by.get(key); if (!B) by.set(key, (B = new Bin(900))); if (k !== 'e' && Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) > 0.5) p.push(p[0]); walk(p, 2.4, (x, y, a) => { log.fence = (log.fence || 0) + fence(B, x, y, a, 2.4, k, p[0][0]); }); }
    await ctx.yieldBatch();
    for (const B of by.values()) B.done();
  }
  await ctx.yieldBatch();

  // ---- Allenby: closed for the Purple Line; a new track slab in the middle, dug ground beside it, corrugated fences along both pavements
  const named = (n, cl) => ctx.R.list.filter((r) => ctx.names[r.name - 1] === n && cl.includes(ctx.rcls(r)) && r.pts && !(r.flags & 4));
  const site=ctx.allenby || allenbySite(ctx);
  const works = await createAllenby({Bin,C,ctx,log,fence,groups,sections:site.sections,layer:ctx.concrete});

  await ctx.yieldBatch();
  // ---- the Carmel Market: two rows of stalls under a patchwork of canopies, a lane between them
  const carmel = await createCarmel({ Bin, C, free, ctx, log, walk, named, market, groups, solid: solidAt });

  await ctx.yieldBatch();
  const craft=await craftFair({Bin,C,ctx,free,fair,log});
  // Keep the permanent access route and the temporary booths distinct.
  // Plan fixed furniture and walking paths clear of all market pitches.
  const reserved=(x,y,r)=>site.walking(x,y,r)||standing(x,y,r)||craft.covers(x,y,r);
  const occupied=(x,y,r)=>site.walking(x,y,r)||standing(x,y,r)||(craft.covers(x,y,r)&&fair());

  // ---- Jaffa flea market: the shade sails the aerial shows over the lane
  { const B = new Bin(600); for (const [x, y, l, w] of [[-3485.5, -3648.3, 9, 7.6], [-3475.5, -3648.3, 9, 7.6], [-3454, -3648.6, 9.2, 7]]) { B.box(x, y, 5.6, 5.64, l, w, 0, 0xc9bca4, 0.5, 0.5); } B.done(); log.sails = 3; }
  await ctx.yieldBatch();
  // ---- HaMesila Park: the rails of the Jaffa to Jerusalem railway, kept flush in the path
  { const B = new Bin(500); for (const f of D.old) walk(pairs(f), 2, (x, y, a) => { if (ctx.gap(x, y) < 0.3 || ctx.inside(x, y) || level(x, y) < -0.05) return; /* in the cutting: showplaces.js */ for (const g of [-0.52, 0.52]) B.box(x - Math.sin(a) * g, y + Math.cos(a) * g, 0.02, 0.045, 2.03, 0.075, a, 0x57493f); }); B.done(false); }

  await ctx.yieldBatch();
  await createMarkets({ Bin, C, h, free, ctx, log, walk, time, groups });
  await ctx.yieldBatch();
  await createParks({ Bin, C, h, free, ctx, log, mids: ctx.mids, clear: ctx.clear, hour: () => time().h });

  // ---- only near the viewer
  const cap = ctx.lowq ? [50, 24, 0] : [170, 80, 360], many = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, Math.max(1, n)); m.count = 0; m.frustumCulled = false; m.receiveShadow = true; m.raycast = () => {}; m.userData.noPhoto = true; ctx.world.add(m); return m; };
  const tint = (g, f) => { const G = g.index ? g.toNonIndexed() : g, p = G.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const k = C(f(p.getX(i), p.getY(i), p.getZ(i), i)); c.set([k.r, k.g, k.b], i * 3); } G.setAttribute('color', new THREE.BufferAttribute(c, 3)); G.deleteAttribute('uv'); return G; };
  const flat = (w, l, y, c) => tint(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2).translate(0, y, 0), () => c);
  const pitGeo=wellGeometry(false,ctx.lowq), grateGeo=wellGeometry(true,ctx.lowq);
  const soilMat=new ctx.Lit({vertexColors:true});
  const grilleMat=new ctx.Lit({vertexColors:true});
  if(!ctx.lowq) {
    ctx.grain(soilMat,ctx.concrete,1.04,.92);
    grilleMat.metalness=.58;
    grilleMat.roughness=.66;
  }
  const lidGeo = (() => { const g = []; const d = (r, y, c) => g.push(tint(new THREE.CircleGeometry(r, 20).rotateX(-Math.PI / 2).translate(0, y, 0), () => c)); d(0.38, 0.008, 0x6f6e6b); d(0.33, 0.011, 0x3d3c3b); for (let i = 0; i < 5; i++) g.push(flat(0.44 - Math.abs(i - 2) * 0.09, 0.035, 0.014, 0x565553).translate(0, 0, (i - 2) * 0.1)); return mergeGeometries(g); })();
  const boxLidGeo = mergeGeometries([flat(0.98, 0.68, 0.008, 0x6a6863), flat(0.88, 0.58, 0.011, 0x8a8780), flat(0.012, 0.58, 0.014, 0x55534f)]);
  const vm = new ctx.Lit({ vertexColors: true }), gm = new ctx.Lit({ vertexColors: true, side: THREE.DoubleSide }), pits = many(pitGeo, soilMat, cap[0]), grates = many(grateGeo, grilleMat, cap[0]), lids = many(lidGeo, vm, cap[1]), boxes = many(boxLidGeo, vm, cap[1]);
  const herbs=cap[2] && ctx.plants ? [
    many(ctx.plants.rosemary,ctx.leafMat,cap[2]),
    many(ctx.plants.mat,ctx.leafMat,cap[2]),
    many(ctx.plants.blades,gm,cap[2])
  ] : [];
  const beds={...ctx,reserved:(x,y,r)=>site.fixed(x,y,r)||standing(x,y,r)||ctx.reserved(x,y,r)};
  const small=[pits,grates,lids,boxes,...herbs];
  for(const m of herbs)m.userData.compact=true;
  let lastGateFloor=-1;
  const o = new THREE.Object3D(), o2 = new THREE.Color(); let lx = 1e9, ly = 1e9, was = false, lastTiles = -1;
  const put = (m, x, y, rot, s = 1, sy = s, col = null) => { if (m.count >= m.instanceMatrix.count) return; o.position.set(x, 0, -y); o.rotation.set(0, rot, 0); o.scale.set(s, sy, s); o.updateMatrix(); m.setMatrixAt(m.count, o.matrix); if (col) m.setColorAt(m.count, col); m.count++; };
  function near(x, y) { carmel.near(x, y, true); works.near(x, y, true); for (const m of small) if (m) m.count = 0; const R = ctx.lowq ? 40 : 70;
    for (const well of treeWells(ctx, x, y, R, h))
      put(well.grate ? grates : pits, well.x, well.y, well.angle);
    for (const r of ctx.roadsNear(x, y, R)) { const L = r.ln.L; for (let s = 9 + h(r.i) * 12; s < L - 4; s += 21 + 16 * h(r.i, s)) { const p = r.ln.at(s); if (Math.hypot(p.x - x, p.y - y) > R) continue; const v = (h(s, r.i) - 0.5) * r.w * 0.6; put(lids, p.x + p.nx * v, p.y + p.ny * v, h(s) * 6); const sd = h(s, 2) > 0.5 ? 1 : -1, e = (r.edge(s, sd) || r.w / 2 + 0.2) + 1.5 + h(s, 3) * 0.8, bx = p.x + p.nx * e * sd, by = p.y + p.ny * e * sd, k = ctx.cls(bx, by); if (k > 1 && k < 6 && !ctx.inside(bx, by) && ctx.gap(bx, by) > 0.8 && ctx.clear(bx,by,.47) && ctx.pathFree(bx,by,.47) && ctx.treeNear(bx,by,1.26)>.87 && !site.fixed(bx,by,.47) && !ctx.reserved(bx,by,.47)) put(boxes, bx, by, Math.atan2(p.dy, p.dx)); } }
    if(herbs.length)for(const q of understory(beds,x,y)){
      if(ctx.gateFloor?.has(q.x,q.y,q.r))continue;
      const {value:v,hue:t}=q;
      if(q.variant===2&&q.dry)o2.setRGB(.263+.067*t,.194+.052*t,.067+.026*t);
      else if(q.variant===2)o2.setRGB(.091+.059*t,.145+.068*t,.043+.026*t);
      else if(q.dry)o2.setRGB(1.43,.904,.674);
      else o2.setRGB(v*(.921+.289*t),v,v*(.758+.326*t));
      put(herbs[q.variant],q.x,q.y,q.angle,q.width,q.height,o2);
    }
    for (const m of small) if (m) { uploadInstances(m); m.visible = m.count > 0; } }
  // Sink station vertices first. Keep those final positions and the original
  // per-face attributes, including normals computed before the adjustment.
  function streamFaces(stream) {
    for (const [mesh, face] of faces) {
      const g = mesh.geometry;
      if (!g.boundingBox) g.computeBoundingBox();
      face.sphere = g.boundingSphere;
      stream.add(mesh, g.boundingBox, () => face.source.expand(face.sphere), null, () => face.enabled, null, {
        task:'street', input:() => face.source.input(), finish:data => face.source.finish(data, face.sphere)
      });
      mesh.geometry = null;
    }
  }

  function tick(x, y, on, cam) {
    for (const [m, r, w] of groups) {
      const face = faces.get(m);
      const s = face?.sphere || m.boundingSphere || m.geometry.boundingSphere || (m.geometry.computeBoundingSphere(), m.geometry.boundingSphere);
      const visible = (!w || w()) && Math.hypot(m.position.x + s.center.x - cam.x, m.position.z + s.center.z - cam.z) - s.radius < r && cam.y < r * 1.6;
      if (face) face.enabled = visible;
      else m.visible = visible;
    }
    if (!on) { if (was) for (const m of small) if (m) m.visible = false; if (was) { carmel.near(0, 0, false); works.near(0, 0, false); } was = false; lx = 1e9; return; }
    const loaded=ctx.loadedTiles(),floor=herbs.length?ctx.gateFloor?.revision:0;
    if(was && Math.hypot(x-lx,y-ly)<5 && loaded===lastTiles && floor===lastGateFloor)return;
    lastTiles=loaded;lastGateFloor=floor;was=true;lx=x;ly=y;near(x,y);
  }
  return { tick, log, streamFaces, setTime(d, t) { fixed = d == null ? null : { d, h: t }; }, open: () => ({ ...time(), fair: fair(), carmel: market() }), stalls: carmel.stalls, craft, reserved, standing:occupied, reset() { lx = 1e9; }, near: () => ({ pits: pits.count, grates: grates.count, lids: lids.count, boxes: boxes.count, bush: herbs.reduce((n,m)=>n+m.count,0), herbs: herbs.map(m=>m.count) }), pits: [pits, grates] };
}
