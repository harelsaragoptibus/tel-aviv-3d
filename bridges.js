import {marinaApproach} from './boathouse.mjs?v=141';
import {excavations} from './eshkol-plan.mjs?v=141';
import {riverSilt,laidStone} from './site-finish.mjs?v=141';
import {siteCut} from './site-plan.mjs?v=141';
import {siteWorks} from './vertical-city.mjs?v=141';
import {channelDepth,sideRun} from './channel-section.mjs?v=141';
import {channelWater} from './channel-water.mjs?v=141';
import {parkMast} from './mesila-section.mjs?v=141';
import { positionBox } from './geometry-steps.mjs?v=141';
import { Column } from './packed-columns.mjs?v=141';
import { BridgeTile } from './bridge-tile.mjs?v=141';
// Roads, tracks and paths above each other: the walled channel of the Ayalon with its lanes, railway and stream, the slip roads in and out
// of it, the viaduct over the Yarkon and Rokach, the streets that pass over, and every bridge of the city that is raised. The heights
// live in level.js (setDecks); this file takes the affected pieces out of the flat street layers, draws them at their height, and builds
// what holds them: walls, slabs, piers, parapets, barriers, sign gantries, overhead line, lamp masts.
import * as THREE from 'three';
import { shoulder } from './ramp-crossings.mjs?v=141';
import { setDecks, bodyLevel } from './level.js?v=141';

const LAY = { sidewalk: 0, walk: 1, plazaWalk: 1, tramBed: 1, ballast: 1, cycle: 2, asphalt: 3, motorway: 4, kerb: 2.5, kerbK: 2.5, kerbD: 2.5, kerbFace: 2.6, /* under the asphalt, as in town: where a link road runs into the street, the street lies over its kerbs */ tact: 6, bike: 6, rail: 7, mark: 8, zebra: 8, arrow: 8, yell: 8 };
const TUNNEL = new Set([14330, 753]); // Shtrit and Wallenberg Streets, which pass below Pinhas Rosen in a tunnel that the road data leave out
const DROP = new Set([28486]); // flat pieces that would run across the tracks
const NODRAW = new Set([4611, 13724, 21967, 3260, 13406, 12775, 1832, 30226, 14767, 14768, 14769]); // drawn as buildings (HaShalom, Savidor, HaHagana), as their own model (Yehudit Bridge), or not built in the data

export async function createBridges(ctx) { // { J, roads, rails, cls(r), street(c), walk(c), drive(c) }
  for (const r of ctx.roads) if (r.i === 18821 && r.pts) { const p = r.pts, a = p[0], b = p[p.length - 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); r.pts = p.map(([x, y]) => [x - (b[1] - a[1]) / l * 2.2, y + (b[0] - a[0]) / l * 2.2]); } // the footway of the Begin Road bridge is mapped on its kerb; the pavement of the aerial (2022) and the measured kerb lie 2 m further out
  const H = setDecks(ctx.J, ctx.roads, ctx.rails, (r) => ctx.street(ctx.cls(r)) || ctx.cls(r) === 'service'), { ways, byRoad, byRail, floor, floorAt, groundAt, segs, hit, h } = H, hidden = new Set(), hole = (x, y) => H.near(x, y) && groundAt(x, y) < -0.05;
  marinaApproach(byRoad.get(546));
  // ---- whatever else reaches over the channel stays at street level as a deck
  const step4 = (p) => H.dens(p, 4);
  for (const r of ctx.roads) {
    if (r.i % 2000 === 0) await ctx.yieldBatch();
    if (byRoad.has(r.i) || (r.flags & 4) || !r.pts) continue; const c = ctx.cls(r), drive = ctx.drive(c), foot = ctx.walk(c) || c === 'cycleway'; if (!drive && !foot) continue; if (!r.pts.some((p) => H.near(p[0], p[1])) && !step4(r.pts).some((p) => H.near(p[0], p[1]))) continue; const p = step4(r.pts), inn = p.map((q) => hole(q[0], q[1])), n = inn.filter(Boolean).length; if (!n) continue;
    if (NODRAW.has(r.i)) { hidden.add(r.i); if (r.i === 13406) byRoad.set(r.i, H.add({ id: r.i, kind: 5, br: 1, pts: p, z: p.map(() => 0), w: 8, hw: 5, over: true, str: true, foot: false, own: true })); continue; } const up = (r.flags & 2) || r.layer > 0, ends = inn[0] + inn[p.length - 1]; if (foot ? !up && ends : ends === 2 && !up) { hidden.add(r.i); continue; } // a yard road or a platform path down on the floor
    r.pts = p; r._ln = null; const str = ctx.street(c) || c === 'service', w = { id: r.i, kind: 5, br: 1, pts: p, z: p.map(() => 0), w: r.w, hw: str ? r.w / 2 + (c === 'service' ? 0.8 : 3) : r.w / 2 + 0.45, over: true, str, foot: !str }; byRoad.set(r.i, H.add(w)); }
  // the covered part between the two ramps (OpenStreetMap 31650635): lines 2, 44, 108, 178, 208, 242 and 258 run through it by their own route shapes. It opens no hole and is not drawn; it only keeps whoever drives through at its depth
  const TUBE = [[3166, 2177.9], [3189.5, 2183.2], [3202, 2185.2], [3216.2, 2186.7], [3232.8, 2186.8]]; if (byRoad.has(14330) && byRoad.has(753)) { const p = step4(TUBE), z = byRoad.get(753).z[0]; H.add({ id: -31650635, kind: 0, br: 0, pts: p, z: p.map(() => z), w: 6.5, hw: 4.55, over: true, str: false, foot: false, tube: true }); }
  // the roads and tracks that stay on the ground, where they pass near a bridge: whoever drives on them is not lifted by the deck above
  for (const r of ctx.roads) {
    if (r.i % 2000 === 0) await ctx.yieldBatch();
    if (byRoad.has(r.i) || (r.flags & 4) || !r.pts || !(ctx.drive(ctx.cls(r)) || ctx.walk(ctx.cls(r)) || ctx.cls(r) === 'cycleway')) continue; H.addFlat(r.pts, r.w, !ctx.drive(ctx.cls(r))); } ctx.rails.forEach((rl, i) => { if (byRail.has(i) || rl.tunnel) return; const p = []; for (let k = 0; k < rl.p.length; k += 2) p.push([rl.p[k], rl.p[k + 1]]); H.addFlat(p, 2.6, true); });
  // ---- which road a vertex of the flat layers belongs to
  let owner = null, S0 = null; const from = new Map(); function own(strips, o) { S0 = strips; for (const k in strips) { const S = strips[k]; if (!S.own) S.own = []; while (S.own.length < S.n) S.own.push(owner); } owner = o; }
  const zOn = (w, x, y) => { let b = 1e9, z = 0; for (const id of segs(x, y)) if (ways[id >> 12] === w && hit(id, x, y, 4)) { const s = Math.abs(h.l) + h.e * 3; if (s < b) { b = s; z = h.z; } } if (b < 1e9) return z; for (let i = 0; i < w.pts.length; i++) { const d = Math.hypot(w.pts[i][0] - x, w.pts[i][1] - y); if (d < b) { b = d; z = w.z[i]; } } return z; };
  const O = [0, 0, 0], up = {};
  async function split(strips, tick) { own(strips, null); for (const k in strips) { const S = strips[k]; S.seal(); if (!(k in LAY) || !S.n) { delete S.own; continue; } const P = S.pos, I = S.idx, U = { pos: new Column(Float32Array), idx: new Column(Uint32Array), n: 0, ka: S.ka && new Column(Float32Array) }, map = new Map(), ka = S.ka && S.ka.length / S.n;
      // Most of the city's triangles stay flat. Only allocate projected
      // vertices for a deck or a triangle near the channel. Adjacent faces
      // on the same deck share vertex elevations.
      // Surviving triangles keep their original order. The write cursor
      // never overtakes the read cursor, even when a deck is removed.
      let kept = 0;
      function keep(a, b, c) { I[kept++] = a; I[kept++] = b; I[kept++] = c; }
      const heights = new Map();
      let deck;
      function height(q) {
        let z = heights.get(q);
        if (z === undefined) heights.set(q, z = zOn(deck, P[q*3], -P[q*3+2]));
        return z;
      }
      for (let t = 0; t < I.length; t += 3) {
        if (t % 30000 === 0) await tick();
        const a = I[t], b = I[t+1], c = I[t+2], o = S.own[a];
        if (typeof o === 'number' && (hidden.has(o) || DROP.has(o))) continue;
        const w = o == null ? null : typeof o === 'string' ? byRail.get(+o.slice(1)) : byRoad.get(o);
        const cx = (P[a*3] + P[b*3] + P[c*3]) / 3;
        const cy = (-P[a*3+2] - P[b*3+2] - P[c*3+2]) / 3;
        if (!w && !H.near(cx, cy)) { keep(a, b, c); continue; }
        // HaMesila has its own bicycle surface on the floor of the cutting.
        // Projecting an unowned paint strip would put it on Shlush bridge.
        if(k==='bike' && floorAt(cx,cy,.25)?.s.name==='mesila')continue;
        const v = [a, b, c], X = [P[a*3], P[b*3], P[c*3]], Y = [-P[a*3+2], -P[b*3+2], -P[c*3+2]];
        let z = null;
        if (w && !w.over) {
          if (deck !== w) { heights.clear(); deck = w; }
          z = [height(a), height(b), height(c)];
          if (Math.max(Math.abs(z[0]), Math.abs(z[1]), Math.abs(z[2])) < .03 &&
              !floorAt(cx, cy, .5) && !X.some((x, i) => floorAt(x, Y[i]))) z = null;
          else if (k === 'sidewalk') continue;
        }
        else if (w) { if (hole(cx, cy) || X.some((x, i) => hole(x, Y[i]))) { if (k === 'sidewalk') continue; z = [0, 0, 0]; } }
        else { if (segs(cx, cy).some((id) => ways[id >> 12].own && hit(id, cx, cy, 0.5))) continue; H.stand(cx, cy, O); if (typeof o === 'number' && O[0] > 2 && !hole(cx, cy)) { keep(v[0], v[1], v[2]); continue; } /* a road of its own that passes below the deck stays down */ if (Math.abs(O[0]) > 0.03 || hole(cx, cy)) { if (hole(cx, cy) && O[0] < -0.05) continue; z = X.map((x, i) => O[0] + O[1] * (x - cx) + O[2] * (Y[i] - cy)); } }
        if (!z) { keep(v[0], v[1], v[2]); continue; }
        // Reuse a vertex only on its own deck. Channel projections are
        // per triangle, so their keys occupy a separate (negative) range.
        const base = (w ? w.i : -1 - t) * S.n;
        for (let i = 0; i < 3; i++) {
          const q = v[i], key = base + q;
          let m = map.get(key);
          if (m === undefined) {
            m = U.n++;
            map.set(key, m);
            U.pos.push(P[q * 3], z[i] + 0.006 * LAY[k], P[q * 3 + 2]);
            if (ka) for (let e = 0; e < ka; e++) U.ka.push(S.ka[q * ka + e]);
          }
          U.idx.push(m);
        }
      }
      S.idx = I.subarray(0, kept); if (U.n) {
        up[k] = { pos:U.pos.finish(), idx:U.idx.finish(), ka:U.ka?.finish() };
      } delete S.own; } }
  // a flat layer's material, drawn at its height: with depth, each layer a hair above the one below
  function raise(k, make) {
    const y = LAY[k], mat = make();
    Object.assign(mat, { polygonOffset: true, polygonOffsetFactor: -y * 0.5, polygonOffsetUnits: -y * 6 });
    const m = new THREE.Mesh(undefined, mat);
    m.receiveShadow = true;
    m.renderOrder = y;
    m.userData.kind = 'deco';
    m.userData.noPhoto = true;
    m.raycast = () => {};
    return m;
  }

  // ================= what is built
  async function build(B) { // { world, Lit, grain, LAYER, surface, SURF, lowq, roadGap, inside, streets, rcls }
    const { Lit, grain, LAYER, surface, SURF, world } = B, bags = new Map(), CELL = 900, st = { walls: 0, parapet: 0, piers: 0, gantries: 0, portals: 0, masts: 0, decks: 0 };
    const M = { asphalt: surface(new Lit({ color: 0x55555a }), SURF.asphalt), ballast: surface(new Lit({ color: 0x8c867b }), SURF.gravel, laidStone), soil: surface(new Lit({ color: 0xa6906d }), SURF.yard, riverSilt), verge: surface(new Lit({ color: 0x9c9686 }), SURF.gravel), pavers: surface(new Lit({ color: 0x9f998e }), SURF.pavers),
      solid: grain(new Lit({ vertexColors: true }), LAYER.concrete, 2.2, 0.9), metal: new Lit({ vertexColors: true, roughness: 0.5, metalness: 0.25 }), steel: new Lit({ color: 0x858c90, roughness: 0.5, metalness: 0.4 }), black: new THREE.MeshBasicMaterial({ color: 0x07080a }) };
    for (const k in M) M[k].side = THREE.DoubleSide;
    const TINT = { conc: ['solid', 0xb9b4a8], dark: ['solid', 0x8b877d], noise: ['solid', 0xa8a394], white: ['metal', 0xe4e4df], steel: ['metal', 0x858c90] }; for (const k in TINT) { const c = new THREE.Color(TINT[k][1]); TINT[k][1] = [c.r, c.g, c.b]; } // one material for all concrete, one for all metal: the shade is in the vertices
    const bag = (m, x, y, near) => { const k = m + '|' + Math.floor(x / CELL) + '|' + Math.floor(y / CELL) + (near ? '|n' : ''); let b = bags.get(k); if (!b) bags.set(k, (b = new BridgeTile(m, near))); return b; };
    const quad = (m, a, b, c, d, near) => {
      const t = TINT[m];
      bag(t ? t[0] : m, a[0], a[1], near).quad(a, b, c, d, t?.[1]);
    };
    const box = (m, a, b, w, t, z0 = 0, near) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L * w / 2, ny = dx / L * w / 2, P = (q, s, z) => [q[0] + nx * s, q[1] + ny * s, q[2] + z]; quad(m, P(a, 1, z0), P(b, 1, z0), P(b, 1, t), P(a, 1, t), near); quad(m, P(b, -1, z0), P(a, -1, z0), P(a, -1, t), P(b, -1, t), near); quad(m, P(a, 1, t), P(b, 1, t), P(b, -1, t), P(a, -1, t), near); quad(m, P(a, -1, z0), P(b, -1, z0), P(b, 1, z0), P(a, 1, z0), near); quad(m, P(a, -1, z0), P(a, 1, z0), P(a, 1, t), P(a, -1, t), near); quad(m, P(b, 1, z0), P(b, -1, z0), P(b, -1, t), P(b, 1, t), near); }; // a beam from a to b, its height between z0 and t above them
    const post = (m, x, y, z0, z1, r, near, n = 8) => { for (let i = 0; i < n; i++) { const a = i / n * 6.28319, b = (i + 1) / n * 6.28319, A = [x + Math.cos(a) * r, y + Math.sin(a) * r], C = [x + Math.cos(b) * r, y + Math.sin(b) * r]; quad(m, [...A, z0], [...C, z0], [...C, z1], [...A, z1], near); } };
    const nrm = (w, k) => { const a = w.d[Math.max(0, k - 1)], b = w.d[Math.min(w.d.length - 1, k)]; let x = -(a[1] + b[1]), y = a[0] + b[0]; const l = Math.hypot(x, y) || 1; x /= l; y /= l; const c = Math.max(0.6, x * -b[1] + y * b[0]); return [x / c, y / c]; };
    const covered = (x, y, z, me, tol = 0.4) => { for (const id of segs(x, y)) { const w = ways[id >> 12]; if (w !== me && !w.tube && hit(id, x, y, 0.1) && h.e < 0.8 && Math.abs(h.z - z) < tol) return w; } const f = floorAt(x, y, 0.1); return !!(f && Math.abs(f.z - z) < tol); };
    const lanes = (x, y, m, z) => { for (const id of segs(x, y)) { const w = ways[id >> 12]; if (hit(id, x, y, 2) && Math.abs(h.l) < w.w / 2 + m && (z === undefined || h.z < z - 1)) return true; } return false; }; // on a carriageway or a track (below z)
    // ---- parapets: a concrete one on roads, posts and rails beside people
    // no railing across the carriageway of another road: where two decks or a ramp and a street run into each other, only the pieces beside the lanes are drawn
    const inLane = (x, y, z, me) => { for (const id of segs(x, y)) { const w = ways[id >> 12]; if (w !== me && !w.rail && !w.foot && !w.tube && hit(id, x, y, 0) && Math.abs(h.l) < w.w / 2 + 0.05 && h.e < 0.3 && Math.abs(h.z - z) < 1.4) return true; } return Math.abs(z) < 0.8 && B.roadGap(x, y) < 0 && Math.abs(groundAt(x, y, me) - z) < 0.8; };
    const beside = (kind, a, b, me) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / 0.8)), P = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; let from = -1; for (let i = 0; i <= n; i++) { const q = P((i + 0.5) / n), free = i < n && !inLane(q[0], q[1], q[2], me); if (free && from < 0) from = i; if (!free) { if (from >= 0) lineTo(kind, P(from / n), P(i / n)); from = -1; if (i < n) st.across = (st.across || 0) + L / n; } } };
    const lineTo = (kind, a, b) => { if (kind === 'rail') { box('conc', a, b, 0.22, 0.35, -0.1); } else if (kind === 'road') { box('conc', a, b, 0.28, 0.9, -0.1); st.parapet += Math.hypot(b[0] - a[0], b[1] - a[1]); } else { box('conc', a, b, 0.3, kind === 'street' ? 0.45 : 0.12, -0.1); for (const t of kind === 'street' ? [0.75, 1.08] : [0.45, 0.78, 1.12]) box('steel', a, b, 0.05, t, t - 0.05); const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 2)); for (let i = 0; i < n; i++) { const t = i / n; box('steel', [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], [a[0] + (b[0] - a[0]) * (t + 0.05 / L), a[1] + (b[1] - a[1]) * (t + 0.05 / L), a[2]], 0.05, 1.1, 0, true); } st.parapet += L; } };
    // ---- both sides of every way, by what lies just outside: nothing at a neighbour of the same height, a wall up in a cutting, a wall down on a ramp, a slab on a bridge
    const isOpen = (w, x, y, z) => (w.br || w.over) && z - groundAt(x, y, w) > 2.2;
    let steps = 0;
    for (const w of ways) { if (w.own || w.tube) continue; const bare = ctx.J.bare?.has(w.id) && !w.rail; const P = w.pts, n = P.length, N = P.map((_, k) => nrm(w, k)), kind = w.rail ? 'rail' : w.str ? 'street' : w.foot ? 'foot' : 'road', T = w.foot ? 0.55 : 1.05, E = (k, s, m = 0) => [P[k][0] + N[k][0] * s * (shoulder(w,k) + m), P[k][1] + N[k][1] * s * (shoulder(w,k) + m), w.z[k]];
      for (let k = 0; k + 1 < n; k++) {
        if (++steps % 400 === 0) await B.yieldBatch();
        const mz = (w.z[k] + w.z[k + 1]) / 2, cx = (P[k][0] + P[k + 1][0]) / 2, cy = (P[k][1] + P[k + 1][1]) / 2, open = isOpen(w, cx, cy, mz), over = w.over && hole(cx, cy); if (!open && !over && Math.max(Math.abs(w.z[k]), Math.abs(w.z[k + 1])) < 0.02 && !floorAt(cx, cy) && ![1, -1].some((s) => floorAt(P[k][0] + N[k][0] * s * w.hw, P[k][1] + N[k][1] * s * w.hw) || floorAt(P[k + 1][0] + N[k + 1][0] * s * w.hw, P[k + 1][1] + N[k + 1][1] * s * w.hw))) continue; const A = E(k, 1), B2 = E(k + 1, 1), C = E(k, -1), D = E(k + 1, -1);
        if (bare && (!w.over || hole(cx, cy))) continue;
        if (w.str && (over || !w.over)) quad('pavers', A, C, D, B2); else if (!w.over && !w.rail && !w.foot && !(floorAt(A[0], A[1]) && floorAt(C[0], C[1]) && floorAt(B2[0], B2[1]) && floorAt(D[0], D[1]))) quad('asphalt', ...[A, C, D, B2].map((q) => [q[0], q[1], q[2] - 0.03])); else if (w.rail && !floorAt(cx, cy)) quad('ballast', ...[A, C, D, B2].map((q) => [q[0], q[1], q[2] - 0.05])); else if (w.foot) { const dz = w.z[k + 1] - w.z[k], n = Math.abs(dz) / w.d[k][2] > 0.15 ? Math.max(1, Math.round(Math.abs(dz) / 0.17)) : 0, mix = (a, b, t, z) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, z]; // stairs where it is steep
          if (!n) quad('pavers', ...[A, C, D, B2].map((q) => [q[0], q[1], q[2] - 0.02])); else for (let i = 0; i < n; i++) { const t0 = i / n, t1 = (i + 1) / n, z = w.z[k] + dz * (dz > 0 ? t1 : t0), z0 = w.z[k] + dz * (dz > 0 ? t0 : t1), r0 = dz > 0 ? t0 : t1; quad('conc', mix(A, B2, t0, z), mix(C, D, t0, z), mix(C, D, t1, z), mix(A, B2, t1, z)); quad('dark', mix(A, B2, r0, z0), mix(C, D, r0, z0), mix(C, D, r0, z), mix(A, B2, r0, z)); } }
        if (open || over) { st.decks += w.d[k][2]; quad('dark', ...[A, B2, D, C].map((q) => [q[0], q[1], q[2] - T])); if (!w.foot && w.hw > 3) for (let g = -w.hw + 1.4; g < w.hw - 1; g += 2.6) { const f = g / w.hw, a = [P[k][0] + N[k][0] * g, P[k][1] + N[k][1] * g, w.z[k] - T], b = [P[k + 1][0] + N[k + 1][0] * g, P[k + 1][1] + N[k + 1][1] * g, w.z[k + 1] - T]; box('dark', a, b, 0.55, 0.02, -0.55, true); void f; } }
        for (const s of [1, -1]) { const a = s > 0 ? A : D, b = s > 0 ? B2 : C, e0 = E(k, s, 0.7), e1 = E(k + 1, s, 0.7), qx = (e0[0] + e1[0]) / 2, qy = (e0[1] + e1[1]) / 2; if (covered(qx, qy, mz, w)) continue; let g = groundAt(qx, qy, w); if (g < -0.3 && !w.over && mz < -0.3 && mz - g > 0.25) { const f0 = E(k, s, 2.4), f1 = E(k + 1, s, 2.4), g2 = groundAt((f0[0] + f1[0]) / 2, (f0[1] + f1[1]) / 2, w); if (g2 > -0.3) g = g2; } /* the last strip of floor beside the outer wall */ const drop = mz - g; let gz = (q) => { const v = groundAt(q[0], q[1], w); return Math.abs(v - g) > 1.5 ? g : v; }; const ga = gz(s > 0 ? e0 : e1), gb = gz(s > 0 ? e1 : e0);
          if (drop > 0.25) { if (open || over) quad('conc', [a[0], a[1], a[2] - T], [b[0], b[1], b[2] - T], b, a); else { quad('conc', [a[0], a[1], ga - 0.15], [b[0], b[1], gb - 0.15], b, a); st.walls += w.d[k][2]; } const inn = (q, c) => [q[0] + (c[0] - q[0]) * 0.16 / w.hw, q[1] + (c[1] - q[1]) * 0.16 / w.hw, q[2]]; beside(kind, inn(a, s > 0 ? P[k] : P[k + 1]), inn(b, s > 0 ? P[k + 1] : P[k]), w); }
          else if (drop < -0.25 && !w.over) { quad('conc', [a[0], a[1], a[2] - 0.15], [b[0], b[1], b[2] - 0.15], [b[0], b[1], gb], [a[0], a[1], ga]); st.walls += w.d[k][2]; if (g > -0.6 && !lanes(qx, qy, 0)) beside('street', [a[0], a[1], ga], [b[0], b[1], gb], w); } } }
      // the open ends of a bridge that begins at an abutment
      for (const k of [0, n - 1]) { const z = w.z[k], g = groundAt(P[k][0], P[k][1], w); if (!w.over && z - g > 0.4) { const dir = k ? 1 : -1, d = w.d[k ? n - 2 : 0], x = P[k][0] + d[0] * dir * 1.6, y = P[k][1] + d[1] * dir * 1.6; if (!covered(x, y, z, w, 0.8)) quad('conc', [...E(k, 1).slice(0, 2), g - 0.1], [...E(k, -1).slice(0, 2), g - 0.1], E(k, -1), E(k, 1)); } } }
    // ---- a footbridge with no mapped stairs gets a straight flight at that end, to the side that is free
    await B.yieldBatch();
    st.flights = 0; for (const [x, y, dx, dy, H0, wd] of ctx.J.stairs || []) { const run = H0 / 0.17 * 0.31, free = (ux, uy) => { let n = 0; for (let s = 1; s < run + 1.5; s += 1) if (B.inside(x + ux * s, y + uy * s) || B.roadGap(x + ux * s, y + uy * s) < 1.2) n++; return n; }, [ux, uy] = [[-dy, dx], [dy, -dx], [dx, dy]].sort((a, b) => free(...a) - free(...b))[0], g = 0, n = Math.round(H0 / 0.17), h2 = wd / 2 + 0.2, P = (s, o, z) => [x + ux * s - uy * o, y + uy * s + ux * o, z]; if (free(ux, uy) > 2) continue; st.flights++;
      for (let i = 0; i < n; i++) { const s = 0.9 + i * 0.31, z = H0 - (i + 1) * H0 / n; quad('conc', P(s, h2, z), P(s, -h2, z), P(s + 0.31, -h2, z), P(s + 0.31, h2, z)); quad('dark', P(s, h2, z), P(s, -h2, z), P(s, -h2, z + H0 / n), P(s, h2, z + H0 / n)); } quad('conc', P(-0.6, h2, H0), P(-0.6, -h2, H0), P(0.9, -h2, H0), P(0.9, h2, H0)); quad('dark', P(-0.6, h2, H0 - 0.3), P(0.9, h2, H0 - 0.3), P(0.9, -h2, H0 - 0.3), P(-0.6, -h2, H0 - 0.3)); quad('dark', P(0.9, h2, H0 - 0.35), P(0.9 + run, h2, -0.1), P(0.9 + run, -h2, -0.1), P(0.9, -h2, H0 - 0.35)); for (const e of [1, -1]) { quad('conc', P(0.9, h2 * e, H0 - 0.35), P(0.9 + run, h2 * e, g - 0.1), P(0.9 + run, h2 * e, g + 0.15), P(0.9, h2 * e, H0)); for (const u of [0.55, 1.05]) box('steel', P(0.9, h2 * e, H0 + u), P(0.9 + run, h2 * e, g + u), 0.05, 0.03, -0.03); for (let i = 0; i <= 6; i++) { const q = P(0.9 + run * i / 6, h2 * e, 0), z = H0 * (1 - i / 6); post('steel', q[0], q[1], z, z + 1.05, 0.025, true, 4); } } post('conc', ...P(0.2, 0, 0).slice(0, 2), -0.1, H0 - 0.3, 0.28, false, 10); }
    // ---- the two spiral stairs at the Mivtza Kadesh bridge (steps in OpenStreetMap, round white tops in the aerial of 2022): x, y, radius, where they meet the deck, sense
    st.spirals = 0; for (const [x, y, R, dx, dy, sense] of [[3215.5, 1766.4, 2.3, 1, 0, 1], [3246.8, 1763, 2.3, -1, 0, -1]]) { let H0 = 0; for (let u = 1; u < 8; u += 0.5) H0 = Math.max(H0, H.stand(x + dx * (R + u), y + dy * (R + u), O)[0]); if (H0 < 2) continue; st.spirals++; const n = Math.round(H0 / 0.17), q0 = Math.atan2(dy, dx), da = 0.36 * sense, r0 = 0.22, P = (q, r, z) => [x + Math.cos(q) * r, y + Math.sin(q) * r, z];
      for (let i = 0; i < n; i++) { const q = q0 + (i + 0.6) * da, z = H0 - (i + 1) * H0 / n, a = P(q, r0, z), b = P(q, R, z), c = P(q + da * 1.06, R, z), d = P(q + da * 1.06, r0, z), dn = (p) => [p[0], p[1], p[2] - 0.07]; quad('white', a, b, c, d); quad('steel', dn(a), dn(d), dn(c), dn(b)); quad('white', dn(b), dn(c), c, b); quad('steel', dn(a), dn(b), b, a); for (const u of [0.95, 0.5]) { const e = [b[0], b[1], z + u + H0 / n], f = [c[0], c[1], z + u]; box('white', e, f, 0.05, 0.04, -0.02, true); } if (i % 2 === 0) post('white', b[0], b[1], z, z + 1.05, 0.02, true, 4); }
      post('white', x, y, -0.1, H0 + 1.1, r0, false, 10); const L = P(q0, 0, H0), w = 0.75, T = (s, o) => [L[0] + dx * s - dy * o, L[1] + dy * s + dx * o, H0]; quad('white', T(0, w), T(0, -w), T(R + 1.6, -w), T(R + 1.6, w)); quad('steel', ...[T(0, w), T(R + 1.6, w), T(R + 1.6, -w), T(0, -w)].map((p) => [p[0], p[1], H0 - 0.12])); for (const e of [w, -w]) for (const u of [0.5, 1.05]) box('white', [...T(0.3, e).slice(0, 2), H0 + u], [...T(R + 1.2, e).slice(0, 2), H0 + u], 0.05, 0.04, -0.02, true); }
    // ---- where a sunken road goes into a tunnel: the wall over it and the dark mouth
    st.portals2 = 0; for (const w of ways) if (!w.over && !w.rail && !w.foot && (w.kind === 0 || TUNNEL.has(w.id))) for (const k of [0, w.pts.length - 1]) { const z = w.z[k]; if (z > -3) continue; const d = w.d[k ? w.d.length - 1 : 0], dir = k ? 1 : -1, x = w.pts[k][0], y = w.pts[k][1]; if (covered(x + d[0] * dir * 2, y + d[1] * dir * 2, z, w, 1) || segs(x + d[0] * dir * 4, y + d[1] * dir * 4).some((id) => ways[id >> 12] !== w && !ways[id >> 12].over && hit(id, x + d[0] * dir * 4, y + d[1] * dir * 4, 0) && Math.abs(h.z - z) < 1)) continue; st.portals2++; const top = Math.min(5.3, -z - 1), o = w.hw + 6, P = (s, u) => [x - d[1] * s, y + d[0] * s, u]; quad('black', P(-w.hw, z), P(w.hw, z), P(w.hw, z + top), P(-w.hw, z + top)); quad('conc', P(-w.hw, z + top), P(w.hw, z + top), P(w.hw, 0.9), P(-w.hw, 0.9)); void o; }
    // ---- piers: under every open stretch, where neither lanes nor tracks run
    const flat = new Map(); for (const r of ctx.roads) { if (r.i % 3000 === 0) await B.yieldBatch(); if (byRoad.has(r.i) || (r.flags & 4) || !r.pts || !ctx.drive(ctx.cls(r))) continue; for (let i = 0; i + 1 < r.pts.length; i++) { const [ax, ay] = r.pts[i], [bx, by] = r.pts[i + 1]; const m = r.w / 2 + 2; for (let u = Math.floor((Math.min(ax, bx) - m) / 40); u <= Math.floor((Math.max(ax, bx) + m) / 40); u++) for (let v = Math.floor((Math.min(ay, by) - m) / 40); v <= Math.floor((Math.max(ay, by) + m) / 40); v++) { const k = u * 100003 + v; let a = flat.get(k); if (!a) flat.set(k, (a = [])); a.push([ax, ay, bx, by, r.w / 2]); } } }
    const onFlat = (x, y, m) => { for (const [ax, ay, bx, by, hw] of flat.get(Math.floor(x / 40) * 100003 + Math.floor(y / 40)) || []) { const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1e-6, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2)); if (Math.hypot(x - ax - dx * t, y - ay - dy * t) < hw + m) return true; } return false; };
    await B.yieldBatch();
    const piers = [];
    let checked = 0;
    for (const w of ways) {
      if (++checked % 100 === 0) await B.yieldBatch();
      if (w.own || ctx.J.bare?.has(w.id) && !w.rail) continue; let s = 0, last = -8; const gap = w.foot ? 16 : 19; for (let k = 0; k < w.d.length; k++) { const [ux, uy, L] = w.d[k]; for (let u = 0; u < L; u += 1.5, s += 1.5) { if (s - last < gap) continue; const x = w.pts[k][0] + ux * u, y = w.pts[k][1] + uy * u, z = w.z[k] + (w.z[k + 1] - w.z[k]) * u / L; if (!isOpen(w, x, y, z)) continue; const cols = w.hw > 6 ? [-0.62, 0, 0.62] : w.hw > 3.2 ? [-0.5, 0.5] : [0], r = w.foot ? 0.3 : w.rail ? 0.65 : 0.55, Q = cols.map((c) => [x - uy * c * w.hw, y + ux * c * w.hw]);
          if (Q.some((q) => lanes(q[0], q[1], r + 0.7, z) || (groundAt(q[0], q[1], w) > -0.1 && onFlat(q[0], q[1], r + 0.5)) || B.inside(q[0], q[1]) || piers.some((p) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1.6))) continue; const T = w.foot ? 0.55 : 1.05; let ok = true; for (const q of Q) { const g = groundAt(q[0], q[1], w); if (z - g < 2) ok = false; } if (!ok) continue; last = s; for (const q of Q) { const f = floorAt(q[0], q[1]), g = groundAt(q[0], q[1], w) - (f && f.band === 3 ? 1.7 : 0.2); post('conc', q[0], q[1], g, z - T, r, false, 10); piers.push([q[0], q[1], g]); st.piers++; } if (cols.length > 1 || w.foot) box('conc', [x - uy * w.hw * 0.86, y + ux * w.hw * 0.86, z], [x + uy * w.hw * 0.86, y - ux * w.hw * 0.86, z], r * 2.2, -T + 0.02, -T - 0.75); } } }
    // ---- Yehudit Bridge, off the aerial of 2022: a white spine that springs from both corners at either end, meets over the middle and carries the
    // two walkways, which swell out south of it in the west and north of it in the east, on curved ribs. Heights and rib spacing by eye from published pictures
    { const top = [[-107, -1961], [-90, -1962], [-75, -1963.6], [-60, -1964.8], [-50, -1963.6], [-40, -1961], [-30, -1960.2], [-15, -1961.6], [-1, -1963]], bot = [[-107, -1973.6], [-95, -1974.4], [-80, -1976], [-66, -1976.2], [-55, -1973.6], [-45, -1971.6], [-33, -1971.6], [-20, -1973.8], [-2, -1976.6]], X0 = -106, X1 = -2, at = (L, x) => { let i = 1; while (i < L.length - 1 && L[i][0] < x) i++; const t = Math.max(0, Math.min(1, (x - L[i - 1][0]) / (L[i][0] - L[i - 1][0]))), s = t * t * (3 - 2 * t); return L[i - 1][1] + (L[i][1] - L[i - 1][1]) * s; };
      const N = 52, half = (t) => { const c = Math.abs(t - 0.52) * 2; return 0.55 + 5.6 * Math.pow(c, 1.7); }, mid = (t) => -1967.6 - 1.6 * (t - 0.5), rise = (t) => 0.2 + 7.6 * Math.pow(Math.sin(Math.PI * Math.max(0, Math.min(1, t))), 0.8), sp = (t, e) => [X0 + (X1 - X0) * t, mid(t) + e * half(t), rise(t)]; for (let i = 0; i < N; i++) { const t0 = i / N, t1 = (i + 1) / N, x0 = X0 + (X1 - X0) * t0, x1 = X0 + (X1 - X0) * t1, a = [x0, at(top, x0), 0], b = [x1, at(top, x1), 0], c = [x1, at(bot, x1), 0], d = [x0, at(bot, x0), 0], m0 = [x0, mid(t0), 0], m1 = [x1, mid(t1), 0], dn = (q, z) => [q[0], q[1], z]; quad('pavers', a, m0, m1, b); quad('asphalt', m0, d, c, m1); quad('white', dn(a, -0.9), dn(b, -0.9), dn(c, -0.9), dn(d, -0.9)); for (const [p, q] of [[a, b], [d, c]]) { quad('white', dn(p, -0.9), dn(q, -0.9), dn(q, 0.18), dn(p, 0.18)); box('white', p, q, 0.12, 1.25, 1.17); }
        for (const e of [1, -1]) box('white', sp(t0, e), sp(t1, e), 0.55, 0.35, -0.35); if (i % 2 === 0 && i > 1 && i < N - 1) { if (rise(t0) > 3.3) box('white', sp(t0, 1), sp(t0, -1), 0.3, 0.15, -0.15); for (const [e, o] of [[1, a], [-1, d]]) { let prev = sp(t0, e); for (let k = 1; k <= 5; k++) { const u = k / 5, q = [x0, prev[1], 0]; const s0 = sp(t0, e); q[1] = s0[1] + (o[1] - s0[1]) * Math.sin(u * Math.PI / 2); q[2] = s0[2] * (1 - (1 - Math.cos(u * Math.PI / 2))) + 0.1; box('white', prev, q, 0.22, 0.12, -0.12); prev = q; } } } }
      for (const [x, y] of [[-46, -1967.4], [-86, -1968.4]]) if (!lanes(x, y, 1.2, 0)) post('conc', x, y, groundAt(x, y) - 0.2, -0.9, 1, false, 14); }
    await B.yieldBatch();
    // ---- the floor of the corridor and its walls
    const b7 = (q, i) => q.b[i][7], LOW = 0.06; for (const q of floor) if (!q.bank) { await B.yieldBatch(); const V = (i, o, z = 0) => [q.x[i] + q.nx[i] * o, q.y[i] + q.ny[i] * o, q.f[i] - LOW + z], b = q.b; for (let i = 0; i + 1 < q.n; i++) { const j = i + 1, band = (m, g, e, zg = 0, ze = 0) => { if (b[i][g] - b[i][e] > 0.02 || b[j][g] - b[j][e] > 0.02) quad(m, V(i, b[i][g], zg), V(j, b[j][g], zg), V(j, b[j][e], ze), V(i, b[i][e], ze)); };
        band('asphalt', 0, 1); band('ballast', 1, 3); band('asphalt', 6, 7); if (q.ch[i]) { band('verge', 3, 4); band('dark', 5, 6); const D = -channelDepth, a4 = b[i][4], b4 = b[j][4], a5 = b[i][5], b5 = b[j][5], S = sideRun; quad('dark', V(i, a4), V(j, b4), V(j, b4 - S, D), V(i, a4 - S, D)); quad('soil', V(i, a4 - S, D), V(j, b4 - S, D), V(j, b5 + S, D), V(i, a5 + S, D)); quad('dark', V(i, a5 + S, D), V(j, b5 + S, D), V(j, b5), V(i, a5)); if (!q.ch[i - 1]) quad('dark', V(i, a4), V(i, a5), V(i, a5 + S, D), V(i, a4 - S, D)); if (!q.ch[j]) quad('dark', V(j, b4), V(j, b5), V(j, b5 + S, D), V(j, b4 - S, D)); } else band('verge', 3, 6);
        const f = (q.f[i] + q.f[j]) / 2; for (const [g, s] of [[0, 1], [7, -1]]) { const x = (V(i, b[i][g] + 0.6 * s)[0] + V(j, b[j][g] + 0.6 * s)[0]) / 2, y = (V(i, b[i][g] + 0.6 * s)[1] + V(j, b[j][g] + 0.6 * s)[1]) / 2, w = (() => { for (const id of segs(x, y)) if (!ways[id >> 12].over && hit(id, x, y, -0.3) && h.z < 0.3 && h.z > f - 0.4) return ways[id >> 12]; return null; })(); const a = V(i, b[i][g]), c = V(j, b[j][g]); if (w) continue; if (Math.abs(f) < 0.12) continue; const A0 = f < 0 ? a : [a[0], a[1], -0.1], C0 = f < 0 ? c : [c[0], c[1], -0.1], A1 = f < 0 ? [a[0], a[1], 0] : a, C1 = f < 0 ? [c[0], c[1], 0] : c; quad('conc', A0, C0, C1, A1); st.walls += 10;
          const under = ways.length && covered(x, y, 0, null, 0.2); if (!under) { const N = (q.name === 'north' && i < 95) || (q.name === 'main' && g === 0 && i < 92) || (q.name === 'main' && g === 0 && i > 335 && i < 395); if (N && f < 4) { box('noise', A1, C1, 0.18, 3.4, -0.1); box('conc', A1, [A1[0] + (C1[0] - A1[0]) * 0.04, A1[1] + (C1[1] - A1[1]) * 0.04, A1[2]], 0.34, 3.55, 0); } else lineTo(f < 0 ? 'street' : 'road', A1, C1); } }
        // the low concrete barriers between the lanes and the railway, and between the stream and the lanes
        for (const g of [1, 6]) { const s = g === 1 ? -0.35 : 0.35, a = V(i, b[i][g] + s, LOW), c = V(j, b[j][g] + s, LOW); if (lanes(a[0], a[1], 0.3) || lanes(c[0], c[1], 0.3) || lanes((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, 0.3)) continue; box('conc', a, c, 0.5, 0.3, -0.05); box('conc', a, c, 0.24, 0.92, 0.3); } }
      for (const i of [0, q.n - 1]) if (q.f[i] < -0.4) { const dir = i ? 1 : -1, i0 = i ? i - 1 : 0, dx = (q.x[i0 + 1] - q.x[i0]) / 10 * dir, dy = (q.y[i0 + 1] - q.y[i0]) / 10 * dir; for (let o = b7(q, i); o < q.b[i][0] - 0.01; o += 1) { const o2 = Math.min(q.b[i][0], o + 1), m = V(i, (o + o2) / 2), c = covered(m[0] + dx * 1.5, m[1] + dy * 1.5, q.f[i], null, 1); if (c) continue; quad('conc', V(i, o), V(i, o2), [...V(i, o2).slice(0, 2), 0.9], [...V(i, o).slice(0, 2), 0.9]); } } // the channel ends here: a wall, but for the ways that go on
      for (const i of [0, q.n - 1]) if (q.f[i] > 0.4) quad('conc', [...V(i, b[i][0]).slice(0, 2), -0.1], [...V(i, b[i][7]).slice(0, 2), -0.1], V(i, b[i][7]), V(i, b[i][0])); }
    await B.yieldBatch();
    // ---- sign gantries where the aerial shows them
    const boards = []; for (const name in ctx.J.gantries) { const q = floor.find((f) => f.name === name); for (const [k, s] of ctx.J.gantries[name]) { const i = Math.min(q.n - 2, Math.floor(k)), t = k - i, L = (a) => a[i] + (a[i + 1] - a[i]) * t, B = (g) => q.b[i][g] + (q.b[i + 1][g] - q.b[i][g]) * t, o0 = s > 0 ? B(1) - 0.35 : B(6) + 0.35, o1 = s > 0 ? B(0) - 0.4 : B(7) + 0.4, z = L(q.f), P = (o, u) => [L(q.x) + L(q.nx) * o, L(q.y) + L(q.ny) * o, z + u]; for (const o of [o0, o1]) { const p = P(o, 0); post('steel', p[0], p[1], z, z + 7.5, 0.2); } for (const u of [6.3, 7.4]) box('steel', P(o0, u), P(o1, u), 0.16, 0.08, -0.08); const n = Math.floor(Math.abs(o1 - o0) / 2.4); for (let e = 0; e < n; e++) { const f0 = o0 + (o1 - o0) * e / n, f1 = o0 + (o1 - o0) * (e + 1) / n; box('steel', P(f0, e % 2 ? 6.3 : 7.4), P(f1, e % 2 ? 7.4 : 6.3), 0.08, 0.04, -0.04); } const dir = [-L(q.ny) * -1, L(q.nx) * -1], sg = s > 0 ? -1 : 1; void dir; for (const [f, m] of [[0.3, 0], [0.68, 1]]) boards.push({ p: P(o0 + (o1 - o0) * f, 6.85), nx: L(q.nx), ny: L(q.ny), back: sg, m }); st.gantries++; } }
    { const sheet = (m) => { const c = document.createElement('canvas'); c.width = 256; c.height = 160; const g = c.getContext('2d'); g.fillStyle = '#e9ecee'; g.fillRect(0, 0, 256, 160); g.fillStyle = '#1b56a5'; g.fillRect(5, 5, 246, 150); g.fillStyle = '#fff'; const arrow = (x) => { g.fillRect(x - 6, 92, 12, 28); g.beginPath(); g.moveTo(x - 20, 118); g.lineTo(x + 20, 118); g.lineTo(x, 146); g.fill(); }; if (m) { arrow(72); arrow(184); } else { arrow(128); } g.strokeStyle = '#fff'; g.lineWidth = 5; g.strokeRect(92, 22, 72, 52); g.font = '700 42px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('20', 128, 50); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }; // road 20 is the Ayalon; destinations are left out: no source for them
      for (const m of [0, 1]) { const L = boards.filter((b) => b.m === m), t = sheet(m), I = new THREE.InstancedMesh(new THREE.BoxGeometry(4.6, 2.9, 0.12), [0, 1, 2, 3, 4, 5].map((k) => k === 4 ? new Lit({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.06 }) : M.steel), L.length), o = new THREE.Object3D(); I.userData.flatBase = true; L.forEach((b, i) => { const fx = -b.ny * b.back, fy = b.nx * b.back; o.position.set(b.p[0] + fx * 0.25, b.p[2], -(b.p[1] + fy * 0.25)); o.rotation.y = Math.atan2(fx, -fy); o.updateMatrix(); I.setMatrixAt(i, o.matrix); }); I.computeBoundingSphere(); I.raycast = () => {}; I.castShadow = true; I.userData.noPhoto = true; world.add(I); } }
    // ---- the overhead line of the railway: a portal every 50 m and a wire over every track (HaShalom station draws its own)
    const clearAbove = (x, y, z) => { for (const id of segs(x, y)) if (hit(id, x, y, 5) && h.z > z + 3) return false; return true; }; const kir = (y) => y < -1235 && y > -2360;
    for (const q of floor) for (let i = 2; i < q.n - 1; i += 5) { if (kir(q.y[i])) continue; const o1 = q.b[i][2] + 0.1, o0 = q.b[i][3] - 0.1, z = q.f[i], P = (o, u) => [q.x[i] + q.nx[i] * o, q.y[i] + q.ny[i] * o, z + u]; if (o1 - o0 < 5 || o1 - o0 > 60) continue; if ([o0, (o0 + o1) / 2, o1].some((o) => !clearAbove(P(o, 0)[0], P(o, 0)[1], z)) || [o0, o1].some((o) => { const p = P(o, 0); return lanes(p[0], p[1], -0.4) || B.inside(p[0], p[1]); }) || B.inside(P((o0 + o1) / 2, 0)[0], P((o0 + o1) / 2, 0)[1])) continue; for (const o of [o0, o1]) { const p = P(o, 0); post('steel', p[0], p[1], z, z + 7.6, 0.14, true, 6); } box('steel', P(o0, 7.4), P(o1, 7.4), 0.2, 0.15, -0.15, true); box('steel', P(o0, 6.7), P(o1, 6.7), 0.08, 0.05, -0.05, true); st.portals++; }
    const wire = []; for (const w of ways) if (w.rail) for (let k = 0; k + 1 < w.pts.length; k++) { if (kir(w.pts[k][1])) continue; const a = w.pts[k], b = w.pts[k + 1]; for (const u of clearAbove(a[0], a[1], w.z[k]) && clearAbove(b[0], b[1], w.z[k + 1]) ? [5.35, 6.5] : [4.95]) wire.push([a, b, w.z[k] + u, w.z[k + 1] + u]); }
    { const G = new Map(); for (const [a, b, z0, z1] of wire) { const k = Math.floor(a[0] / 300) + '|' + Math.floor(a[1] / 300); let l = G.get(k); if (!l) G.set(k, (l = [])); l.push(a[0], z0, -a[1], b[0], z1, -b[1]); } const mat = new THREE.LineBasicMaterial({ color: 0x3c3a38 }); for (const l of G.values()) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(l, 3)); const m = new THREE.LineSegments(g, mat); g.computeBoundingSphere(); m.raycast = () => {}; m.userData.reach = 420; nearM.push(m); world.add(m); } }
    st.deckLamps = deckLamps().length; for (const [x, y, z, ax, ay] of deckLamps()) { post('steel', x, y, z, z + 10, 0.09, false, 6); box('steel', [x, y, z + 10], [x + ax * 1.5, y + ay * 1.5, z + 10.15], 0.08, 0.04, -0.04); box('steel', [x + ax * 1.3, y + ay * 1.3, z + 10.15], [x + ax * 2.1, y + ay * 2.1, z + 10.15], 0.3, 0.07, -0.05); }
    // ---- Holon Junction station: two platforms outside the two tracks, each with a white canopy about 98 m long (aerial 2022; ends of the platforms from OpenStreetMap)
    { const A = [-1531, -5539.5], Bq = [-1653, -5626.5], L = Math.hypot(Bq[0] - A[0], Bq[1] - A[1]), ax = (Bq[0] - A[0]) / L, ay = (Bq[1] - A[1]) / L, T = [15, 16, 34, 35, 36, 38].map((i) => byRail.get(i)).filter(Boolean), all = ways.filter((w) => w.rail && w.pts.some((p) => Math.hypot(p[0] + 1592, p[1] + 5583) < 60)); void T; st.platforms = 0; const near2 = (x, y, me) => { let b = 99; for (const w of all) if (w !== me) for (let k = 0; k < w.d.length; k++) { const [ux, uy, l] = w.d[k], q = Math.max(0, Math.min(l, (x - w.pts[k][0]) * ux + (y - w.pts[k][1]) * uy)); b = Math.min(b, Math.hypot(w.pts[k][0] + ux * q - x, w.pts[k][1] + uy * q - y)); } return b; };
      for (const w of all) for (let k = 0; k < w.d.length; k++) { const [ux, uy, l] = w.d[k], n = Math.max(1, Math.round(l / 4)); for (let i = 0; i < n; i++) { const P = [i / n, (i + 1) / n].map((t) => [w.pts[k][0] + ux * l * t, w.pts[k][1] + uy * l * t, w.z[k] + (w.z[k + 1] - w.z[k]) * t]), m = [(P[0][0] + P[1][0]) / 2, (P[0][1] + P[1][1]) / 2], s = (m[0] - A[0]) * ax + (m[1] - A[1]) * ay; if (s < 0 || s > L) continue; const e = [1, -1].find((g) => near2(m[0] - uy * 5 * g, m[1] + ux * 5 * g, w) > 6.5); if (!e) continue; let W = 6; const at2 = (q, o, z) => [q[0] - uy * o * e, q[1] + ux * o * e, q[2] + z]; while (W > 1.5 && P.some((q) => { const p = at2(q, 1.62 + W + 0.5, 0); return [0, 0.4, 0.8].some((f) => { const g = at2(q, 1.62 + W * f + 0.5, 0); return lanes(g[0], g[1], 0.2) && Math.hypot(0, 0) === 0 && near2(g[0], g[1], w) > 2.6; }) || lanes(p[0], p[1], 0.2); })) W -= 0.5; if (W <= 1.5) continue; st.platforms++;
        const a = at2(P[0], 1.62, 0.95), b = at2(P[1], 1.62, 0.95), c = at2(P[1], 1.62 + W, 0.95), d = at2(P[0], 1.62 + W, 0.95), dn = (q, z) => [q[0], q[1], z]; quad('pavers', a, b, c, d); quad('conc', dn(a, a[2] - 1.3), dn(b, b[2] - 1.3), b, a); quad('conc', dn(d, Math.min(0, d[2] - 1.3)), dn(c, Math.min(0, c[2] - 1.3)), c, d); for (const [q, v] of [[a, d], [b, c]]) quad('conc', dn(q, q[2] - 1.3), dn(v, v[2] - 1.3), v, q);
        if (s > 28 && s < 126) { const z = 4.05, a1 = at2(P[0], 1.9, z), b1 = at2(P[1], 1.9, z), c1 = at2(P[1], 1.62 + W + 0.2, z + 0.35), d1 = at2(P[0], 1.62 + W + 0.2, z + 0.35), up2 = (q) => [q[0], q[1], q[2] + 0.22]; quad('white', up2(a1), up2(b1), up2(c1), up2(d1)); quad('steel', a1, b1, c1, d1); quad('white', a1, b1, up2(b1), up2(a1)); quad('white', d1, c1, up2(c1), up2(d1)); if (i === 0 && k % 1 === 0) { const q = at2(P[0], 1.62 + W * 0.62, 0); post('steel', q[0], q[1], q[2] + 0.95, q[2] + z + 0.2, 0.14, false, 8); } } } } }
    // ---- HaHagana station: the strip of deck between the street bridge and the three stair and lift shafts at the south ends of the platforms (aerial 2022; the
    // light-rail bridge was being built on it, OpenStreetMap 389737617), with a railing and a door to each shaft. The third shaft is missing in the building data
    { const S = [[-828, -3636.4, 4.4, 7.3], [-813.1, -3645.5, 4.4, 7.7], [-797, -3654.2, 4.4, 7.6]], F = -6.5, yo = (x) => -3640.1 - (x + 828) * 0.585, yi = (x) => -3651.7 - (x + 834) * 0.5, X0 = -858, X1 = -784, n = 37; for (let i = 0; i < n; i++) { const a = X0 + (X1 - X0) * i / n, b = X0 + (X1 - X0) * (i + 1) / n, P = (x, y, z) => [x, y, z]; quad('pavers', P(a, yo(a), 0.02), P(a, yi(a), 0.02), P(b, yi(b), 0.02), P(b, yo(b), 0.02)); quad('dark', P(a, yo(a), -1), P(b, yo(b), -1), P(b, yi(b), -1), P(a, yi(a), -1)); quad('conc', P(a, yo(a), -1), P(b, yo(b), -1), P(b, yo(b), 0.02), P(a, yo(a), 0.02)); if (!S.some((q) => Math.abs((a + b) / 2 - q[0]) < 2.6)) lineTo('foot', P(a, yo(a) - 0.2, 0.02), P(b, yo(b) - 0.2, 0.02)); }
      for (const x of [X0, X1]) quad('conc', [x, yo(x), -1], [x, yi(x), -1], [x, yi(x), 0.02], [x, yo(x), 0.02]); for (const [x, y] of [[-836, yo(-836) - 1.5], [-820.5, yo(-820.5) - 1.5], [-805, yo(-805) - 1.5], [-789, yo(-789) - 1.5]]) if (!lanes(x, y, 1.1)) post('conc', x, y, F - 0.2, -0.95, 0.45, false, 10);
      const [cx, cy, w, l] = S[2]; box('conc', [cx, cy + l / 2, F], [cx, cy - l / 2, F], w, 11.3, -0.2); for (const [x, y, w2, l2] of S) { quad('black', [x - 1.1, y - l2 / 2 - 0.04, 0.03], [x + 1.1, y - l2 / 2 - 0.04, 0.03], [x + 1.1, y - l2 / 2 - 0.04, 2.5], [x - 1.1, y - l2 / 2 - 0.04, 2.5]); quad('black', [x - 1.1, y + l2 / 2 + 0.04, F + 0.95], [x + 1.1, y + l2 / 2 + 0.04, F + 0.95], [x + 1.1, y + l2 / 2 + 0.04, F + 3.4], [x - 1.1, y + l2 / 2 + 0.04, F + 3.4]); void w2; } }
    // ---- the mast beside the tracks at Hadar Yosef, a square lattice 0.6 m wide where a register entry had been drawn as a 30 m block
    { const x = 1621.9, y = 3249.6, g = groundAt(x, y), H1 = 30.4, c = [[-0.3, -0.3], [0.3, -0.3], [0.3, 0.3], [-0.3, 0.3]], P = (i, z) => [x + c[i % 4][0], y + c[i % 4][1], g + z]; for (let i = 0; i < 4; i++) post('steel', ...P(i, 0).slice(0, 2), g - 0.2, g + H1, 0.035, false, 4); for (let z = 0; z < H1 - 1; z += 1.2) for (let i = 0; i < 4; i++) box('steel', P(i + ((z / 1.2 | 0) % 2), z), P(i + 1 - ((z / 1.2 | 0) % 2), z + 1.2), 0.03, 0.015, -0.015); for (const [a, z] of [[0, 28], [2.1, 28], [4.2, 28], [1, 24.5]]) box('white', [x + Math.cos(a) * 0.5, y + Math.sin(a) * 0.5, g + z], [x + Math.cos(a) * 0.62, y + Math.sin(a) * 0.62, g + z], 0.3, 1.9, 0); }
    // ---- Yitzhak Navon Bridge: under construction. Sources of January 2026 (Globes, JDN): 104 m long, two lanes with pavements and cycle paths, steel deck put together
    // on the east side and pushed over the road on temporary piers in the stream channel, opening about mid 2028. Nothing newer was found, so how far the steel
    // reaches is an assumption: over the northbound lanes to the pier beside the railway, with the launching nose in front; no roadway and nothing over the western half
    { const E0 = [186, -1150.8], D = [-0.9521, 0.3058], N = [-D[1], D[0]], P = (s, o, z) => [E0[0] + D[0] * s + N[0] * o, E0[1] + D[1] * s + N[1] * o, z], HW = 7.2, L = 42, B1 = 2.1, TOPZ = 0.35, yel = 'gold'; TINT.gold = ['metal', [0.62, 0.42, 0.05]]; TINT.rust = ['metal', [0.27, 0.12, 0.07]];
      for (const o of [-HW + 1.6, HW - 1.6]) { box('rust', P(0, o, TOPZ), P(L, o, TOPZ), 0.7, 0, -0.12); box('rust', P(0, o, TOPZ), P(L, o, TOPZ), 0.08, -0.1, -B1); box('rust', P(0, o, TOPZ - B1), P(L, o, TOPZ - B1), 0.9, 0.06, -0.06); for (let s = 0; s <= L; s += 3.8) for (const e of [-0.2, 0.2]) box('rust', P(s, o + e, TOPZ), P(s + 0.05, o + e, TOPZ), 0.3, -0.1, -B1, true);
        for (let i = 0; i < 6; i++) { const s0 = L + i * 2.2, s1 = s0 + 2.2, d0 = B1 * (1 - i / 8.5), d1 = B1 * (1 - (i + 1) / 8.5); box(yel, P(s0, o, TOPZ - B1 + d0), P(s1, o, TOPZ - B1 + d1), 0.3, 0, -0.16); box(yel, P(s0, o, TOPZ - B1), P(s1, o, TOPZ - B1), 0.34, 0.16, 0); box(yel, P(s0, o, TOPZ - B1 + (i % 2 ? d0 : 0.1)), P(s1, o, TOPZ - B1 + (i % 2 ? 0.1 : d1)), 0.16, 0.07, -0.07); } }
      for (let s = 1.9; s < L; s += 3.8) { box('rust', P(s, -HW + 1.6, TOPZ - 0.5), P(s, HW - 1.6, TOPZ - 0.5), 0.3, 0.32, -0.3); for (const e of [-1, 1]) box('rust', P(s, e * (HW - 1.6), TOPZ - 0.45), P(s, e * HW, TOPZ - 0.2), 0.2, 0.12, -0.12); } for (let s = L + 1; s < L + 13; s += 4.4) box(yel, P(s, -HW + 1.6, TOPZ - B1 + 0.5), P(s, HW - 1.6, TOPZ - B1 + 0.5), 0.24, 0.12, -0.12);
      for (const e of [-1, 1]) { for (const u of [0.55, 1.1]) box(yel, P(0, e * HW, TOPZ + u), P(L, e * HW, TOPZ + u), 0.05, 0.03, -0.03); for (let s = 0; s <= L; s += 2.3) { const q = P(s, e * HW, 0); post(yel, q[0], q[1], TOPZ - 0.1, TOPZ + 1.12, 0.03, true, 4); } }
      st.navon = 0; for (const s of [5, 40.5, 48]) for (const o of [-HW + 1.6, HW - 1.6]) { const q = P(s, o, 0), g = groundAt(q[0], q[1]); if (lanes(q[0], q[1], 1)) continue; st.navon++; for (const [a, b] of [[-0.6, -0.6], [0.6, -0.6], [0.6, 0.6], [-0.6, 0.6]]) post(yel, q[0] + a, q[1] + b, g - 1.7, TOPZ - B1 - 0.3, 0.11, false, 6); box('steel', P(s - 1, o, TOPZ - B1 - 0.06), P(s + 1, o, TOPZ - B1 - 0.06), 1.6, 0, -0.3); } }
    // Keep distance and photo visibility independent from residency.
    await B.yieldBatch();
    let vertices = 0;
    for (const tile of bags.values()) {
      vertices += tile.points.length / 3;
      if (vertices > 80000) { await B.yieldBatch(); vertices = 0; }
      tile.seal();
      const group = new THREE.Group(), m = new THREE.Mesh(undefined, M[tile.m]);
      m.castShadow = !tile.flat && !B.lowq;
      m.receiveShadow = true;
      m.raycast = () => {};
      group.userData.noPhoto = true;
      group.userData.bridge = tile.m;
      group.userData.sphere = tile.sphere;
      if (tile.near) group.userData.reach = B.lowq ? 250 : 600;
      else if (tile.m === 'metal' || tile.m === 'steel') group.userData.reach = 2600;
      if (group.userData.reach) nearM.push(group);
      group.matrixAutoUpdate=group.matrixWorldAutoUpdate=false;
      m.matrixAutoUpdate=m.matrixWorldAutoUpdate=false;
      group.add(m);
      world.add(group);
      B.stream.add(m, tile.bounds, () => tile.expand(), null, null, null, {
        task:'bridge', input:() => ({ points:tile.points, colors:tile.colors, flat:tile.flat }),
        finish:data => tile.finish(data)
      }, 1.85);
    }
    st.excavation=siteWorks(B);
    st.channelTriangles=channelWater(B,floor);
    // ---- the hole in the flat town: everything drawn flat skips it (see flatLayer in app.js)
    { const p = [], tri = (a, b, c) => { for (const q of [a, b, c]) p.push(q[0], 0, -q[1]); }; for (const q of floor) for (let i = 0; i + 1 < q.n; i++) { if (Math.min(q.f[i], q.f[i + 1]) > -0.02) continue; const V = (k, g) => [q.x[k] + q.nx[k] * q.b[k][g], q.y[k] + q.ny[k] * q.b[k][g]]; tri(V(i, 0), V(i, 7), V(i + 1, 7)); tri(V(i, 0), V(i + 1, 7), V(i + 1, 0)); }
      for (const w of ways) if (!w.over) { const N = w.pts.map((_, k) => nrm(w, k)); for (let k = 0; k + 1 < w.pts.length; k++) { if (Math.min(w.z[k], w.z[k + 1]) > -0.02) continue; const V = (i, s) => [w.pts[i][0] + N[i][0] * s * w.hw, w.pts[i][1] + N[i][1] * s * w.hw]; tri(V(k, 1), V(k, -1), V(k + 1, -1)); tri(V(k, 1), V(k + 1, -1), V(k + 1, 1)); } }
      siteCut(tri); excavations(tri);
      // a lid over each tunnel, depth only: the flat town hides nothing by itself, and a bus down there would show through the junction
      for (const w of ways) if (w.tube) { const N = w.pts.map((_, k) => nrm(w, k)), q = []; for (let k = 0; k + 1 < w.pts.length; k++) { const V = (i, s) => [w.pts[i][0] + N[i][0] * s * 14, -0.06, -(w.pts[i][1] + N[i][1] * s * 14)]; q.push(...V(k, 1), ...V(k, -1), ...V(k + 1, -1), ...V(k, 1), ...V(k + 1, -1), ...V(k + 1, 1)); } const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(q, 3)); const lid = new THREE.Mesh(lg, new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide })); lid.renderOrder = -4800; lid.raycast = () => {}; lid.userData.noPhoto = true; lid.userData.bridge = 'lid'; world.add(lid); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(p.length), 3)); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ colorWrite: false, depthTest: false, depthWrite: false, side: THREE.DoubleSide, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp })); m.renderOrder = -4900; m.frustumCulled = false; m.raycast = () => {}; m.userData.noPhoto = true; holeM = m; world.add(m); }
    st.holeWays = ways.length; return st; }
  // lamps of the viaducts: a ten-metre pole on the free edge of each carriageway, every 38 m (typical; the aerial shows poles, not their exact places)
  let deckL = null; const deckLamps = () => { if (deckL) return deckL; deckL = []; for (const w of ways) { if (w.rail || w.foot || w.str || w.own || w.over || w.kind !== 0 || w.w < 9) continue; const side = [1, -1].map((e) => { let n = 0; for (let k = 0; k < w.d.length; k += 3) { const [ux, uy] = w.d[k], x = w.pts[k][0] - uy * (w.hw + 1.5) * e, y = w.pts[k][1] + ux * (w.hw + 1.5) * e; for (const id of segs(x, y)) if (ways[id >> 12] !== w && hit(id, x, y, 0.5) && Math.abs(h.z - w.z[k]) < 1.5) { n++; break; } } return n; }), e = side[0] <= side[1] ? 1 : -1; let s = 0;
      for (let k = 0; k < w.d.length; k++) { const [ux, uy, l] = w.d[k]; s += l; if (s < 19 || w.z[k] < 2.2) continue; const o = (w.hw - 0.42) * e, x = w.pts[k][0] - uy * o, y = w.pts[k][1] + ux * o, z = w.z[k]; if (floorAt(x, y, 1)) continue; let bad = false; for (const id of segs(x, y)) { const v = ways[id >> 12]; if (v !== w && hit(id, x, y, 0.4) && h.z > z - 1.5) bad = true; } if (bad || deckL.some((q) => Math.hypot(q[0] - x, q[1] - y) < 24)) continue; s = -19; deckL.push([x, y, z, uy * e, -ux * e]); } } return deckL; };
  let holeM = null; const nearM = [];
  // lamp masts of the motorway: a pole with an arm over the lanes every 40 m along the inner barriers
  function masts(L, cone, ok) {
    let n = 0;
    // Index existing lamps and every accepted mast before the next query.
    // Keep the original square exclusion zone, including its open boundary.
    const nearby = new Map(), cell = x => Math.floor(x / 12);
    function index(x, y) {
      const key = cell(x) * 100003 + cell(y);
      let bucket = nearby.get(key);
      if (!bucket) nearby.set(key, bucket = []);
      bucket.push(x, y);
    }
    for (const l of L.list) index(l[0], l[1]);
    function far(x, y, d) {
      for (let i = cell(x - d); i <= cell(x + d); i++) {
        for (let j = cell(y - d); j <= cell(y + d); j++) {
          const bucket = nearby.get(i * 100003 + j);
          if (!bucket) continue;
          for (let k = 0; k < bucket.length; k += 2) {
            if (Math.abs(bucket[k] - x) < d && Math.abs(bucket[k + 1] - y) < d) return false;
          }
        }
      }
      return true;
    }
    for (const w of ways) if (w.str && w.hw > 5) { let s = 0, last = -14; for (let k = 0; k < w.d.length; k++) { const [ux, uy, l] = w.d[k]; s += l; if (s - last < 27 || !(w.over ? hole(w.pts[k][0], w.pts[k][1]) : w.z[k] > 1)) continue; for (const sd of [1, -1]) { const o = (w.hw - 0.55) * sd, x = w.pts[k][0] - uy * o, y = w.pts[k][1] + ux * o; if (segs(x, y).some((id) => ways[id >> 12] !== w && ways[id >> 12].str && hit(id, x, y, 0.5)) || !far(x, y, 12) || !ok(x, y, true)) continue; const rot = Math.atan2(-ux * sd, uy * sd); index(x, y); L.list.push([x, y, rot, cone, 1, 9, '', -1]); L.pos.push(x + Math.cos(rot) * 1.6, 8.95, -(y + Math.sin(rot) * 1.6)); L.size.push(11); n++; last = s; } } } // on the bridges that carry a street
    for (const q of floor) {
      const park=q.name==='mesila';
      for (let i=1; i<q.n-1; i+=4) for(const [g,s] of park ? [[1,1]] : [[1,1],[6,-1]]) {
        const o=q.b[i][g]-.35*s;
        const at=park ? parkMast(q,i) : [q.x[i]+q.nx[i]*o,q.y[i]+q.ny[i]*o];
        if(!at)continue;
        const [x,y]=at;
        if(park && !far(x,y,10))continue;
        let bad=false;
        for (const id of segs(x,y)) if(hit(id,x,y,2)) {
          if(Math.abs(h.l)<ways[id>>12].w/2+.3 || h.z>q.f[i]+2)bad=true;
        }
        if(bad || !ok(x,y))continue;
        const rot=Math.atan2(q.ny[i]*s,q.nx[i]*s),height=park?5.45:10;
        L.list.push([x,y,rot,cone,1,height,'',-1]);
        L.pos.push(x+Math.cos(rot)*1.6,height-.05,-(y+Math.sin(rot)*1.6));
        L.size.push(park?8:12.5);
        if(park)index(x,y);
        n++;
      }
    }
    for (let k = 0; k < L.size.length; k++) { const x = L.pos[k * 3], y = -L.pos[k * 3 + 2]; if (H.near(x, y)) L.pos[k * 3 + 1] += H.stand(x, y, O)[0]; } for (const [x, y, z, ax, ay] of deckLamps()) { (L.deck = L.deck || new Map()).set(L.size.length, [x + ax * 5.6, z + 0.12, -(y + ay * 5.6), 6]); /* its pool lies on the deck and ends at the parapet */ L.pos.push(x + ax * 1.7, z + 9.9, -(y + ay * 1.7)); L.size.push(12.5); n++; } return n; }
  // stations drawn by other modules as if the tracks lay at street level: their parts move with the floor
  async function sink(world, tick) {
    let n = 0, start = performance.now();
    for (const m of world.children) {
      if (performance.now() - start > 5) {
        await tick();
        start = performance.now();
      }
      if (!m.isMesh || m.isInstancedMesh || m.material.depthTest === false || m.userData.flatLayer || m.userData.bridge || m.userData.kind === 'building' || m.userData.kind === 'deco' || m.userData.kind === 'area') continue;
      if (m.position.lengthSq() <= 0.01) n += sinkGeometry(m.geometry);
    }
    return n;
  }
  function sinkGeometry(geometry) {
    const job = sinkSteps(geometry);
    let step;
    do { step = job.next(); } while (!step.done);
    if (step.value) geometry.computeBoundingSphere();
    return step.value;
  }
  function* sinkSteps(geometry) {
    let n = 0;
    const p = geometry.attributes.position;
    if (!p) return 0;
    if (!geometry.boundingBox) geometry.boundingBox = yield* positionBox(p.array);
    const { min, max } = geometry.boundingBox;
    const overlaps = (x0, x1, y0, y1) => max.x > x0 && min.x < x1 && -min.z > y0 && -max.z < y1;
    if (-max.z > 1850 || !(overlaps(380,640,-560,-240) || overlaps(-870,-780,-3830,-3600)
        || overlaps(990,1110,1700,1870) || overlaps(-150,110,-2360,-1235))) return 0;
    let hit2 = false;
      for (let i = 0; i < p.count; i++) {
        if (i && i % 1024 === 0) yield;
        const x = p.getX(i), y = -p.getZ(i), z = p.getY(i); let d = 0; if (x > 380 && x < 640 && y > -560 && y < -240) d = -6.5; else if (x > -870 && x < -780 && y > -3830 && y < -3600) d = -6.5; else if (x > 990 && x < 1110 && y > 1700 && y < 1870) { const f = floorAt(x, y, 3); d = f ? f.z : 5; } else if (x > -150 && x < 110 && y > -2360 && y < -1235) { if (z > 6.8 && x > -96 && x < -38 && y > -1552 && y < -1488) d = -6.5 * Math.max(0, Math.min(1, (x + 88.6) / 45)); else { const f = floorAt(x, y); if (f && f.z < -0.3) d = f.z; } } if (d) { p.setY(i, z + d); hit2 = true; n++; } } if (hit2) { p.needsUpdate = true; geometry.boundingBox = yield* positionBox(p.array); }
    return n;
  }
  const A3 = [0, 0, 0], above = (x, y) => { if (!H.near(x, y)) return false; const z = H.stand(x, y, A3)[0]; return z - groundAt(x, y) > 2; };
  // how far the ends of something on wheels stand above or below the deck under them (it is drawn as a straight body on the slope at its middle)
  const Q0 = [0, 0, 0], Q1 = [0, 0, 0], offDeck = (x, y, yaw, half, at = [-half, -half / 2, 0, half / 2, half]) => { if (!H.near(x, y)) return 0; const c = Math.cos(yaw), s = Math.sin(yaw); bodyLevel(x, y, yaw, half, Q0); let m = 0; for (const f of at) { const px = x + c * f, py = y + s * f; if (!H.near(px, py)) continue; const body = Q0[0] + (Q0[1] * c + Q0[2] * s) * f, on = H.surface(px, py, c, s, body); if (on === null) continue; const d = on - body; if (Math.abs(d) > Math.abs(m)) m = d; } return m; };
  return { tube: byRoad.has(14330) && byRoad.has(753) ? TUBE : [], offDeck, H, above, own, split, raise, up, build, masts, sink, sinkGeometry, sinkSteps, hidden, hole, over: ways.filter((w) => w.over).length,
    lane: (x, y) => { if (!H.near(x, y)) return false; const f = floorAt(x, y); if (f && Math.abs(f.z) > 0.05) { for (const id of segs(x, y)) if (ways[id >> 12].str && hit(id, x, y, 0)) return false; return true; } for (const id of segs(x, y)) { const w = ways[id >> 12]; if (!w.str && hit(id, x, y, 0.3) && (Math.abs(h.z) > 0.05 || w.over)) return true; } return false; }, // ground of the motorway or a slip road: nothing of the town stands there
    tick(cam, on) { if (holeM) holeM.visible = on; for (const m of nearM) { const b = m.userData.sphere || m.geometry.boundingSphere; m.visible = on && cam.distanceTo(b.center) - b.radius < m.userData.reach; } } };
}
