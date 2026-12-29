import {tileMemory,restoreTile,tileClass} from './tile-memory.mjs?v=141';
import {pavingAt} from './tree-wells.mjs?v=141';
import {surfaceLoader} from './surface-loader.mjs?v=141';
import {tilePrograms} from './gpu-warmup.mjs?v=141';
import {edgeSample,pavedJoint,looseEdge} from './surface-edge.mjs?v=141';
import {craftFloor} from './binyamin-row.mjs?v=141';
import {marmorek} from './street-frontage.mjs?v=141';
import {bikeLine,paintLimits} from './cycle-siting.mjs?v=141';
import { walkwayClearance } from './walkway-clearance.mjs?v=141';
import { parkingLines, depth as bayDepth } from './parking-plan.mjs?v=141';
import { wetGLSL, film } from './damp.js?v=141';
import { canopies, shadeAt, coverShader, bedFinish, leafFall } from './soil-cover.mjs?v=141';
import { nordauWalk } from './nordau-walk.mjs?v=141';
import { fairPaint, crossings } from './street-section.mjs?v=141';
import {stationApproach} from './rokach.mjs?v=141';
import { ownership, markingPlan, rectangle, emit, half, area } from './street-paint.mjs?v=141';
import { kerbClearance } from './clearance.mjs?v=141';
// The street surface as it really is: kerbs where the aerial shows them, painted in the colours that say who may park,
// the ground of every pavement, yard and park by what it is made of, and the paint on the road.
// Everything flat is drawn on top of or beside the roads of app.js; no road moves.
import * as THREE from 'three';
import { mark as sinkMark } from './sink.js?v=141';
import { DEPTH, WIDE, RAMP, SECTION, topAt, kerbHeight, paveHeight } from './kerb-profile.mjs?v=141';
import { SCANS } from './surf.js?v=141';
import { pinskerApproach, upFacing, rideSections } from './approach.mjs?v=141';
import { beginMedian, dividerGaps } from './begin-median.mjs?v=141';
import { sideStreets } from './side-streets.mjs?v=141';
import { createLanes } from './lanes.js?v=141';
import { LAYER, matU, MAT_GLSL } from './look.js?v=141';

const lin = (r, g, b) => new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace);
const WIN = 8; // metres of street per kerb reading

export async function createStreets(ctx) { // { kerbs, tiles, ways, names, R, rcls, strips, Strip, ribbon, quad, surface, Lit, lowq, world, flatLayer, points, groundU }
  const K = new Map();
  { const v = new DataView(ctx.kerbs), n = v.getUint32(0, true); let o = 4; for (let i = 0; i < n; i++) { const id = v.getUint16(o, true), m = v.getUint8(o + 2); o += 3; const u = (k) => new Uint8Array(ctx.kerbs, o + k * m, m); K.set(id, { m, l: u(0), r: u(1), p: u(2) }); o += m * 3; } }
  pinskerApproach(K);marmorek(K);
  const divided=beginMedian(K);
  const GAP = [new Map(), new Map()]; { const v = new DataView(ctx.gaps); let o = 4; for (const e of [0, 1]) for (let i = v.getUint16(e * 2, true); i > 0; i--) { const id = v.getUint16(o, true), m = v.getUint8(o + 2); GAP[e].set(id, o + 3); o += 3 + m * 3; } ctx.gapV = v; } // where the kerb line crosses another street's asphalt there is no kerb
  const gapsOf = (r, sd) => { const o = GAP[sd > 0 ? 0 : 1].get(r.i), a = []; if (o) for (let i = 0, m = ctx.gapV.getUint8(o - 1); i < m; i++) { const s = ctx.gapV.getUint16(o + i * 3, true) / 2; a.push([s, s + ctx.gapV.getUint8(o + i * 3 + 2) / 2]); } return divided ? dividerGaps(r.i,sd,a) : a; };
  const S = ctx.strips; for (const k of ['kerbK', 'kerbD', 'tact', 'arrow', 'yell', 'bike', 'stoneLane', 'blvA', 'blvR', 'boulWalk', 'boulEdge']) S[k] = new ctx.Strip();
  S.kerbK.ka = []; S.bike.ka = [];
  const hide = new Set(ctx.ways.hide), bikes = new Set(ctx.ways.bike.map((b) => b[0]));
  // a street as a line one can ask for a point and a side at any distance along it
  const line = (r) => { if (r._ln) return r._ln; const p = r.pts, s = [0], n = p.length; for (let i = 1; i < n; i++) s.push(s[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
    const N = p.map((q, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)]; let ax = q[0] - a[0], ay = q[1] - a[1], bx = b[0] - q[0], by = b[1] - q[1]; const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by); if (la) { ax /= la; ay /= la; } if (lb) { bx /= lb; by /= lb; } let x = ax + bx, y = ay + by; const l = Math.hypot(x, y) || 1; x /= l; y /= l; const c = Math.max(0.6, la ? x * ax + y * ay : 1); return [-y / c, x / c]; });
    return (r._ln = { s, L: s[n - 1], at(d) { let i = 1; while (i < n - 1 && s[i] < d) i++; const h = s[i] - s[i - 1] || 1, t = Math.max(0, Math.min(1, (d - s[i - 1]) / h)), A = p[i - 1], B = p[i], M = N[i - 1], Q = N[i], dx = (B[0] - A[0]) / h, dy = (B[1] - A[1]) / h; return { x: A[0] + (B[0] - A[0]) * t, y: A[1] + (B[1] - A[1]) * t, nx: M[0] + (Q[0] - M[0]) * t, ny: M[1] + (Q[1] - M[1]) * t, dx, dy }; } }); };
  // metres from the middle of the street to its kerb on one side (+1 left, -1 right); null where it is not known or at a junction
  const kerbOff = (r, s, sd) => { const k = K.get(r.i); if (!k) return null; if(k.median && sd>0 && s>=36 && s<=172) return r.w/2 + k.median(s); const w = Math.max(0, Math.min(k.m - 1, Math.floor(s / WIN))), v = (sd > 0 ? k.l : k.r)[w]; return v === 255 ? null : r.w / 2 + v / 20; };
  const parkOff = (r, s, sd) => { const k = K.get(r.i); if (!k) return undefined; const w = Math.max(0, Math.min(k.m - 1, Math.floor(s / WIN))); return ((k.p[w] >> (sd > 0 ? 0 : 4)) & 15) === 2 ? kerbOff(r, s, sd) : null; }; // the same, but only where cars were seen standing
  const kerbMax = (r, sd, s) => { const k = K.get(r.i); if (!k) return r.w / 2 + 0.45; let m = 0, n = 0; const a = sd > 0 ? k.l : k.r; for (const d of [-16, -8, 0, 8, 16]) { const v = a[Math.max(0, Math.min(k.m - 1, Math.floor((s + d) / WIN)))]; if (v !== 255) { m = Math.max(m, v * (1 - Math.abs(d) / 40)); n++; } } return r.w / 2 + (n ? m / 20 : 0.45); }; // the line a walker keeps to: outside the kerb here and just ahead
  const strip4 = (T, a, b, o0, o1, sd, rid) => { const n = T.n; for (const [q, u] of [[a, o0], [a, o1], [b, o0], [b, o1]]) { const o = u[q === a ? 0 : 1]; T.pos.push(q.x + q.nx * o * sd, 0, -(q.y + q.ny * o * sd)); if (rid != null) T.rid.push(rid); } T.idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); T.n += 4; };
  const inferred=sideStreets(ctx.R.list,line);
  function stones(r,S,visit) {
    const measured=surveyStones(r,S,visit);
    inferred.visit(r.i,visit);
    return measured || inferred.has(r.i);
  }
  function surveyStones(r, S, visit) { // the piece of street between the drawn carriageway and the real kerb, and the kerb itself
    const k = K.get(r.i); if (!k) return false; const L = line(r), hw = r.w / 2;
    for (const sd of [1, -1]) { const a = sd > 0 ? k.l : k.r, cut = [0]; for (const q of L.s) if (q > 0 && q < L.L) cut.push(q);
      for (let w = 1; w < k.m; w++) if (a[w] !== a[w - 1] || ((k.p[w] >> (sd > 0 ? 0 : 4)) & 15) !== ((k.p[w - 1] >> (sd > 0 ? 0 : 4)) & 15)) { const e = w * WIN; if (a[w] !== 255 && a[w - 1] !== 255 && a[w] !== a[w - 1]) cut.push(e - 0.7, e + 0.7); else cut.push(e); } const gp = gapsOf(r, sd); for (const [p, q] of gp) cut.push(Math.min(p, L.L), Math.min(q, L.L)); cut.push(L.L); cut.sort((p, q) => p - q);
      const off = (s, w0) => { if(k.median && sd>0 && s>=36 && s<=172)return hw+k.median(s); const w = Math.max(0, Math.min(k.m - 1, Math.floor(s / WIN))), e = Math.round(s / WIN); if (e > 0 && e < k.m && a[e] !== 255 && a[e - 1] !== 255 && Math.abs(s - e * WIN) < 0.71) { const t = (s - e * WIN) / 1.4 + 0.5; return hw + (a[e - 1] + (a[e] - a[e - 1]) * t) / 20; } return hw + a[w0 ?? w] / 20; };
      for (let i = 1; i < cut.length; i++) { const s0 = cut[i - 1], s1 = cut[i]; if (s1 - s0 < 0.02) continue; const w = Math.max(0, Math.min(k.m - 1, Math.floor((s0 + s1) / 2 / WIN))); if (a[w] === 255) continue; const A = L.at(s0 + 1e-3), B = L.at(s1 - 1e-3), o0 = off(s0 + 1e-3, w), o1 = off(s1 - 1e-3, w), h = [hw - 0.2, hw - 0.2], c = [o0, o1];
        if (S && Math.max(o0, o1) > hw + 0.05) strip4(S.asphalt, A, B, h, c, sd, r.i);
        const sm = (s0 + s1) / 2;
        if (S && k.median && sd>0 && sm>=40 && sm<168) {
          strip4(S.plazaWalk,A,B,[o0-.06,o1-.06],[o0+2.08,o1+2.08],sd,r.i);
        }
        if (gp.some((g) => sm > g[0] && sm < g[1])) continue; const ty = (k.p[w] >> (sd > 0 ? 0 : 4)) & 15; const point = (q,o,s,u) => [q.x + q.nx*(o+u)*sd,q.y + q.ny*(o+u)*sd,s,u];
        const p = [point(A,o0,s0,0),point(A,o0,s0,.27),point(B,o1,s1,.27),point(B,o1,s1,0)];
        const key = (r.i*2 + (sd < 0 ? 1 : 0))*65536 + i;
        visit(key,p,ty,sd,gp);
        if (S) strip4(S.kerbD, A, B, [o0 - 0.07, o1 - 0.07], [o0 + 0.02, o1 + 0.02], sd);
      }
    }
    return true;
  }

  async function resolveStones() {
    const plan = ownership();
    for (const r of ctx.R.list) {
      if ((r.flags & 4) || !ctx.street(r) || (!K.has(r.i) && !inferred.has(r.i))) continue;
      if (r.i % 500 === 0) await ctx.yieldBatch();
      stones(r,null,(key,p) => plan.claim(r.i,key,p));
    }
    return plan.finish();
  }
  const cuts = await resolveStones();
  function road(r,S = ctx.strips) {
    return stones(r,S,(key,p,ty) => {
      for (const part of cuts.get(key) ?? [p]) emit(S.kerbK,part,ty);
    });
  }
  // ---- crossings: stripes from kerb to kerb, a dropped edge with warning studs on both pavements
  await ctx.yieldBatch();
  const cells = new Map(), C = 40; for (const r of ctx.R.list) {
    if (r.i % 2500 === 0) await ctx.yieldBatch();
    if (!K.has(r.i)) continue; const L = line(r); for (let s = 0; s <= L.L; s += 12) { const q = L.at(s), key = Math.floor(q.x / C) * 100003 + Math.floor(q.y / C); let a = cells.get(key); if (!a) cells.set(key, (a = new Set())); a.add(r); } }
  function onStreet(x, y, reach = 5) { let best = null, bd = reach; const seen = new Set(); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const r of cells.get((Math.floor(x / C) + i) * 100003 + Math.floor(y / C) + j) || []) { if (seen.has(r)) continue; seen.add(r); const p = r.pts, s = line(r).s; for (let k = 1; k < p.length; k++) { const dx = p[k][0] - p[k - 1][0], dy = p[k][1] - p[k - 1][1], L2 = dx * dx + dy * dy || 1e-6, t = Math.max(0, Math.min(1, ((x - p[k - 1][0]) * dx + (y - p[k - 1][1]) * dy) / L2)), d = Math.hypot(x - p[k - 1][0] - dx * t, y - p[k - 1][1] - dy * t); if (d < bd) { bd = d; best = { r, s: s[k - 1] + t * (s[k] - s[k - 1]), d, dx: dx / Math.sqrt(L2), dy: dy / Math.sqrt(L2) }; } } } return best; }
  const clear = kerbClearance(cells, C, line, kerbOff);
  const edge = (r, s, sd) => { for (const d of [0, 4, -4, 9, -9, 15, -15]) { const v = kerbOff(r, s + d, sd); if (v != null) return Math.min(v, r.w / 2 + 2.4); } return r.w / 2 + 0.15; };
  const landings=crossings();
  const crossed = [];
  const seen = new Map(), zk = (x, y) => Math.floor(x / 15) * 100003 + Math.floor(y / 15);
  function zebras(list) { const R = ctx.R.list; for (const [id, s10, a10, b10, l10] of list) { const r = R[id], s = s10 / 10, c = line(r).at(s), nx = -c.dy, ny = c.dx, l = b10 / 10, rr = -a10 / 10, wd = Math.max(2.4, Math.min(5, l10 / 10)); // as seen: where, how wide, from edge to edge
      zebra(c.x,c.y,c.dx,c.dy,wd,l,rr);
      for (let t = -rr + 0.3; t < l - 0.2; t += 1.0) ctx.quad(S.zebra, c.x + nx * t, c.y + ny * t, c.dx, c.dy, wd, 0.5);
      for (const [sd, e] of [[1, l], [-1, rr]]) { const k = kerbOff(r, s, sd), o = k == null ? e : Math.max(e - 0.9, Math.min(e + 0.6, k)), tx = c.x + nx * sd * (o + 0.65), ty = c.y + ny * sd * (o + 0.65); if (o > r.w / 2 && [-1, 0, 1].every((u) => clear(tx + c.dx * u * wd / 2, ty + c.dy * u * wd / 2, 0.2))) ctx.quad(S.tact, tx, ty, c.dx, c.dy, wd, 0.6); }
      crossed.push({ q: { r, s, dx: c.dx, dy: c.dy }, l, rr, wd }); const k = zk(c.x, c.y); (seen.get(k) || seen.set(k, []).get(k)).push([c.x, c.y]); } }
  function crossing(p) { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const z of seen.get(zk(p.x + i * 15, p.y + j * 15)) || []) if (Math.hypot(z[0] - p.x, z[1] - p.y) < 13) return true; // drawn already, where it really is
    const q = onStreet(p.x, p.y, 3); if (!q) return false; { const k = zk(p.x, p.y); (seen.get(k) || seen.set(k, []).get(k)).push([p.x, p.y]); } const nx = -q.dy, ny = q.dx, l = edge(q.r, q.s, 1), rr = edge(q.r, q.s, -1); const c = line(q.r).at(q.s);
    zebra(c.x,c.y,q.dx,q.dy,3,l,rr);
    for (let t = -rr + 0.35; t < l - 0.3; t += 1.0) ctx.quad(S.zebra, c.x + nx * t, c.y + ny * t, q.dx, q.dy, 3.0, 0.5);
    for (const [sd, e] of [[1, l], [-1, rr]]) ctx.quad(S.tact, c.x + nx * sd * (e + 0.27 + 0.35), c.y + ny * sd * (e + 0.27 + 0.35), q.dx, q.dy, 3.0, 0.6);
    crossed.push({ q, l, rr }); return true; }
  // ---- at a signal: the stop line, and an arrow in each lane that says where it may go
  const poly = (T, cx, cy, ax, ay, pts, tris) => { const b = T.n; for (const [u, v] of pts) T.pos.push(cx + ax * u - ay * v, 0, -(cy + ay * u + ax * v)); for (const t of tris) T.idx.push(b + t); T.n += pts.length; };
  function arrow(cx, cy, ax, ay, turn) { const T = S.arrow, bar = (u0, v0, u1, v1, w) => { const l = Math.hypot(u1 - u0, v1 - v0) || 1, x = (u1 - u0) / l, y = (v1 - v0) / l, h = w / 2; poly(T, cx, cy, ax, ay, [[u0 - y * h, v0 + x * h], [u1 - y * h, v1 + x * h], [u1 + y * h, v1 - x * h], [u0 + y * h, v0 - x * h]], [0, 1, 2, 0, 2, 3]); }, head = (u, v, dx, dy, l, w) => poly(T, cx, cy, ax, ay, [[u + dx * l, v + dy * l], [u - dy * w, v + dx * w], [u + dy * w, v - dx * w]], [0, 1, 2]);
    const s = turn.includes('S'); if (s) { bar(-2.4, 0, 1.1, 0, 0.16); head(1.0, 0, 1, 0, 1.4, 0.38); }
    for (const [c, k] of [['L', 1], ['R', -1]]) if (turn.includes(c)) { const u = s ? -0.6 : 0.8; if (!s) bar(-2.4, 0, u, 0, 0.16); bar(u - 0.05, 0, u + 0.55, k * 0.5, 0.18); head(u + 0.45, k * 0.42, 0.35, k * 0.94, 1.0, 0.42); } }
  await ctx.yieldBatch();
  const DRV = /^(primary|secondary|tertiary|residential|unclassified|living_street|trunk|busway|motorway_link)/, node = new Map(); for (const r of ctx.R.list) {
    if (r.i % 2500 === 0) await ctx.yieldBatch();
    if ((r.flags & 4) || !DRV.test(ctx.rcls(r)) || !r.pts) continue; r.pts.forEach((p, i) => { const k = p[0] + '_' + p[1]; (node.get(k) || node.set(k, []).get(k)).push([r, i]); }); }
  const paint = markingPlan(node);
  const stopsToDraw = [];
  function zebra(x,y,u,v,width,left,right) {
    landings.add(x,y,u,v,width,left,right);
    const mid = (left-right)/2;
    paint.crossing(x-v*mid,y+u*mid,u,v,width,left+right+.5);
  }
  function stop(x,y,u,v,length,width) {
    stopsToDraw.push([x,y,u,v,length,width]);
    // The stop bar faces across the road. Include the gap to the crossing.
    paint.block(rectangle(x+v*.8,y-u*.8,u,v,length+.4,width+1.8),'stop');
  }
  function ends(p, me, dx, dy) { const o = { S: 0, L: 0, R: 0 }; let any = 0; for (const [r, i] of node.get(p[0] + '_' + p[1]) || []) for (const d of r.flags & 1 ? [1] : [1, -1]) { const q = r.pts[i + d]; if (!q || (r === me && (i + d === (i === 0 ? 1 : r.pts.length - 2)) && r.pts.length > 1 && me.pts[i] === p)) continue; const ex = q[0] - p[0], ey = q[1] - p[1], l = Math.hypot(ex, ey) || 1, c = (ex * dx + ey * dy) / l, s = (dx * ey - dy * ex) / l; any++; if (c > 0.75) o.S = 1; else if (c > -0.75) o[s > 0 ? 'L' : 'R'] = 1; } return any ? o : null; } // where one may drive on from a junction
  function signals(pts) { // pts: signal points
    const G = new Map(), key = (x, y) => Math.floor(x / 30) * 100003 + Math.floor(y / 30); for (const p of pts) { const k = key(p.x, p.y); (G.get(k) || G.set(k, []).get(k)).push(p); }
    const lit = (x, y) => { const i = Math.floor(x / 30), j = Math.floor(y / 30); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const p of G.get((i + a) * 100003 + j + b) || []) if (Math.hypot(p.x - x, p.y - y) < 24) return true; return false; }; let stops = 0, arrows = 0;
    for (const { q, l, rr, wd } of crossed) { const r = q.r, L = line(r), one = r.flags & 1, c = line(r).at(q.s); if (!lit(c.x, c.y) || !/^(primary|secondary|tertiary|residential|unclassified)/.test(ctx.rcls(r))) continue;
      for (const dir of one ? [1] : [1, -1]) { const s0 = q.s - dir * ((wd || 3) / 2 + 1.4); if (s0 < 1 || s0 > L.L - 1) continue; const ahead = dir > 0 ? L.L - q.s : q.s; if (ahead > 26 || L.L < 16) continue; // the crossing right before the junction, not one further back
        const A = L.at(s0), dx = A.dx * dir, dy = A.dy * dir, nx = -dy, ny = dx, lo = -(dir > 0 ? rr : l) + 0.4, hi = one ? (dir > 0 ? l : rr) - 0.4 : -0.1; stop(A.x + nx * (lo + hi) / 2, A.y + ny * (lo + hi) / 2, -dy, dx, hi - lo, 0.4); stops++;
        const lanes = Math.max(1, one ? r.lanes || 1 : Math.floor((r.lanes || 2) / 2)), node_ = dir > 0 ? r.pts[r.pts.length - 1] : r.pts[0], out = ends(node_, r, dx, dy); if (!out) continue;
        const w = one ? r.w / lanes : r.w / 2 / lanes, x0 = one ? -r.w / 2 : -r.w / 2; for (let k = 0; k < lanes; k++) { let t = 'S'; const right = k === 0, left = k === lanes - 1; if (lanes === 1) t = (out.S ? 'S' : '') + (out.L ? 'L' : '') + (out.R ? 'R' : ''); else { t = out.S && !(left && out.L && lanes > 2) ? 'S' : ''; if (right && out.R) t += 'R'; if (left && out.L) t += 'L'; if (!t) t = out.L ? 'L' : out.R ? 'R' : ''; } if (!t || t === 'SLR') continue;
          for (const back of [9, 27]) { const s1 = s0 - dir * back; if (s1 < 3 || s1 > L.L - 3) continue; const B = L.at(s1), ex = B.dx * dir, ey = B.dy * dir, v = x0 + (k + 0.5) * w; arrow(B.x - ey * v, B.y + ex * v, ex, ey, t); arrows++; } } } }
    if(!crossed.some(e=>e.q.r.i===31753))stationApproach(ctx.R.list[31753],line,stop,arrow);
    return { stops, arrows }; }
  // ---- boulevards with a planted middle, and carriageways laid in stone
  const mids = [], shared = walkwayClearance(); function boulevards(list, pave) { for (const { s, p: f, f: w } of list) { const p = []; for (let i = 0; i < f.length; i += 2) p.push([f[i], f[i + 1]]); const L = line({ pts: p }); mids.push({ s, L, w: (d) => { let i = 0; while (i < L.s.length - 2 && L.s[i + 1] < d) i++; const t = Math.max(0, Math.min(1, (d - L.s[i]) / (L.s[i + 1] - L.s[i] || 1))); return w[i] + (w[i + 1] - w[i]) * t; } });
      if(s.k==='nordau')nordauWalk(S,L,strip4,shared);
      else {const T = s.c === 'r' ? S.blvR : S.blvA; for (let i = 1; i < p.length; i++) { const a = L.at(L.s[i - 1] + 1e-3), b = L.at(L.s[i] - 1e-3), h0 = Math.min(s.w, w[i - 1] - 1.2) / 2, h1 = Math.min(s.w, w[i] - 1.2) / 2; strip4(T, a, b, [-h0, -h1], [h0, h1], 1); shared.add(a,b,h0,h1); }}
      if (s.dash != null) for (let d = 2; d < L.L - 3; d += 4.2) { const q = L.at(d + 0.9), o = s.dash * s.w; if(s.k==='nordau'&&q.x< -1445)continue; if (clear(q.x, q.y, 0.2)) ctx.quad(S.mark, q.x + q.nx * o, q.y + q.ny * o, q.dx, q.dy, 1.8, 0.11); } }
    for (const id of pave) { const r = ctx.R.list[id], L = line(r); for (let i = 1; i < r.pts.length; i++) strip4(S.stoneLane, L.at(L.s[i - 1] + 1e-3), L.at(L.s[i] - 1e-3), [-r.w / 2, -r.w / 2], [r.w / 2, r.w / 2], 1); } }
  // ---- bus lanes: the pair of broken yellow lines beside the kerb lane and the yellow diamonds in it
  function busLanes(list) { let km = 0; for (const [id, sd] of list) { const r = ctx.R.list[id], L = line(r), one = r.flags & 1, lanes = Math.max(1, r.lanes || 1), lw = one ? r.w / lanes : r.w / lanes, o = (r.w / 2 - Math.min(3.5, lw)) * sd; if (r.w / lanes < 2.4) continue; km += L.L / 1000;
      if (lanes > (one ? 1 : 2)) for (let s = 1; s < L.L - 3; s += 6) { const A = L.at(s), B = L.at(s + 2.6); for (const u of [-0.13, 0.13]) {
          const point = (p,d) => [p.x+p.nx*d,p.y+p.ny*d];
          const lo = o+u-.06, hi = o+u+.06;
          paint.mark(S.yell,[point(A,lo),point(A,hi),point(B,hi),point(B,lo)]);
        } }
      const c = (r.w / 2 - Math.min(3.5, lw) / 2) * sd; for (let s = 14; s < L.L - 10; s += 30) { const p = L.at(s), dx = p.dx, dy = p.dy; paint.mark(S.yell,[[-1,0],[0,.45],[1,0],[0,-.45]].map(([u,v]) =>
        [p.x+p.nx*c+dx*u-dy*v,p.y+p.ny*c+dy*u+dx*v])); } } return km; }
  // ---- mapped car parks: bay lines on the same grid streetlife.js parks its cars on
  function lots(areas) {
    for(const a of areas)if(a.k==='parking'){
      for(const [x,y,dx,dy] of parkingLines(a,true,ctx.R.list,ctx.rcls))ctx.quad(S.mark,x,y,dx,dy,bayDepth,.1);
    }
  }
  function yards(P) { // car parks laid out by the aerial, HaNehoshet beside HaBarzel first: asphalt, rows of bays, a kerb along both sides
    for (const q of P.asph) { const T = S.asphalt, b = T.n; for (let i = 0; i < 8; i += 2) { T.pos.push(q[i], 0, -q[i + 1]); T.rid.push(-1); } T.idx.push(b, b + 1, b + 2, b, b + 2, b + 3); T.n += 4; }
    for (const e of P.edge) for (let i = 2; i < e.length; i += 2) { const x = e[i] - e[i - 2], y = e[i + 1] - e[i - 1], l = Math.hypot(x, y); ctx.quad(ctx.strips.kerb, (e[i] + e[i - 2]) / 2, (e[i + 1] + e[i - 1]) / 2, x / l, y / l, l, 0.28); } }
  // ---- the arcades: the post-war blocks along Ibn Gabirol, from the south end to Nordau, stand on pillars over the pavement
  let arc = null; function arcade(b) { if (!arc) { arc = []; for (const r of ctx.R.list) if (ctx.names[r.name - 1] === 'אבן גבירול' && r.pts && ctx.rcls(r) !== 'construction') { const L = line(r); for (let s = 0; s <= L.L; s += 6) { const p = L.at(s); if (p.y > -1700 && p.y < 640) arc.push([p.x, p.y]); } } }
    if (b.lm || b.name || b.floors < 3 || b.floors > 8 || b.cx < -1300 || b.cx > -880 || b.cy < -1720 || b.cy > 660 || (b.year && (b.year < 1940 || b.year > 1990))) return false; for (const p of b.pts) for (const q of arc) if (Math.abs(q[0] - p[0]) < 13 && Math.hypot(q[0] - p[0], q[1] - p[1]) < 13) return true; return false; }
  function roadsNear(x, y, R) { const o = new Set(); for (let i = Math.floor((x - R) / C); i <= Math.floor((x + R) / C); i++) for (let j = Math.floor((y - R) / C); j <= Math.floor((y + R) / C); j++) for (const r of cells.get(i * 100003 + j) || []) o.add(r); return [...o].map((r) => ({ i: r.i, w: r.w, ln: line(r), edge: (s, sd) => kerbOff(r, s, sd) })); }
  // ---- bike paths in the colour the aerial shows, with their edge lines
  const rides = new Map(), RC = 24; // where they lie: nothing grows there and no tree pit is cut into them
  function onRide(x, y, m = 0.15) { for (const [ax, ay, bx, by, w, w1] of rides.get(Math.floor(x / RC) * 100003 + Math.floor(y / RC)) || []) { const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1e-6))); if (Math.hypot(x - ax - dx * t, y - ay - dy * t) < w + t * (w1-w) + m) return true; } return false; }
  function offKerb(f, hw) { // a strip that would lie half on a kerb, running along with it, moves beside it: onto the pavement or into the road, whichever is nearer
    const p = [], n = f.length / 2; for (let i = 0; i < n; i++) { const x = f[i * 2] / 4, y = f[i * 2 + 1] / 4; if (i) { const q = p[p.length - 1], l = Math.hypot(x - q[0], y - q[1]), m = Math.floor(l / 9); for (let k = 1; k < m; k++) p.push([q[0] + (x - q[0]) * k / m, q[1] + (y - q[1]) * k / m]); } p.push([x, y]); }
    const D = p.map((q, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l, s = onStreet(q[0], q[1], 22); if (!s || Math.abs(s.dx * ux + s.dy * uy) < 0.95) return null; const c = line(s.r).at(s.s), lat = (q[0] - c.x) * -s.dy + (q[1] - c.y) * s.dx, sd = lat > 0 ? 1 : -1, k = kerbOff(s.r, s.s, sd); if (k == null) return null; const o = Math.abs(lat) - k, out = hw + 0.42, inn = -hw - 0.12; if (o >= out || o <= inn) return [0, 0]; const m = (o > -0.3 ? out : inn) - o; return Math.abs(m) > 2.2 ? [0, 0] : [-s.dy * sd * m, s.dx * sd * m]; });
    return p.map((q, i) => { let x = 0, y = 0, w = 0; for (let k = -2; k <= 2; k++) { const d = D[i + k]; if (d) { const g = 3 - Math.abs(k); x += d[0] * g; y += d[1] * g; w += g; } } return w ? [q[0] + x / w, q[1] + y / w] : q; }); }
  const ridingLines=new Map();
  function baseCycle([,w,f]){
    return f.length>3?fairPaint(offKerb(f,w/8)):[];
  }
  function bikeways(){
    const T=S.bike;
    for(const [idx,way] of ctx.ways.bike.entries()){
      const [wayId,w4,,z]=way,base=baseCycle(way);
      if(base.length<2)continue;
      const p=bikeLine(idx,way,base,line);
      if(wayId>=0&&!ctx.lowq)ridingLines.set(wayId,p);
      if(p.length<2)continue;
      const L=line({pts:p}),width=w4/8,limits=paintLimits(wayId,z);
      for(let i=1;i<p.length;i++){
        const [ax,ay,h0=width,s0=L.s[i-1]]=p[i-1],[bx,by,h1=width,s1=L.s[i]]=p[i];
        if(s1-s0<.001||L.s[i]<=L.s[i-1]+.0001)continue;
        const e=Math.max(h0,h1)+2.0;
        let v=[ax,ay,bx,by,h0,h1];
        if(limits){
          if(limits[0]>=limits[1]||limits[0]>=s1||limits[1]<=s0)continue;
          const l=Math.max(0,(limits[0]-s0)/(s1-s0)),r=Math.min(1,(limits[1]-s0)/(s1-s0));
          v=[ax+(bx-ax)*l,ay+(by-ay)*l,ax+(bx-ax)*r,ay+(by-ay)*r,h0+(h1-h0)*l,h0+(h1-h0)*r];
        }
        for(let a=Math.floor((Math.min(ax,bx)-e)/RC);a<=Math.floor((Math.max(ax,bx)+e)/RC);a++)
          for(let b=Math.floor((Math.min(ay,by)-e)/RC);b<=Math.floor((Math.max(ay,by)+e)/RC);b++){
            const k=a*100003+b;
            (rides.get(k)||rides.set(k,[]).get(k)).push(v);
          }
        // Preserve the aerial change of pavement every 16 m in source
        // distance, even through a taper. Shader stripes use actual metres.
        let s=s0;
        while(s<s1){
          let end=s1;
          for(let j=Math.floor(s/16)+1;j<z.length&&j*16<s1;j++){
            if(z[j]!==z[j-1]){end=j*16;break;}
          }
          const ty='agrp'.indexOf(z[Math.min(z.length-1,Math.floor((s+end)/32))]);
          if(ty>=0&&end-s>=.05){
            const u=(s-s0)/(s1-s0),v1=(end-s0)/(s1-s0);
            const d=L.s[i]-L.s[i-1],a=L.s[i-1]+u*d,b=L.s[i-1]+v1*d;
            const A=L.at(a+.0001),B=L.at(b-.0001);
            const l=h0+(h1-h0)*u,r=h0+(h1-h0)*v1;
            strip4(T,A,B,[-l,-r],[l,r],1);
            T.ka.push(a,-l,ty,l,a,l,ty,l,b,-r,ty,r,b,r,ty,r);
          }
          s=end;
        }
      }
    }
  }

  // ---- meshes of the painted kerbs and the paint
  let kerbMaterial, nearKerb, backing;
  const kerbBacking = () => backing ??= sinkMark(
    new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }), 'SK_OFF');
  // The streamed flat material can gain the shoreline cut, while the raised
  // stones always use the uncut program. Warm exactly the material we draw.
  const nearKerbMaterial = () => nearKerb ??= remake.kerbK && sinkMark(remake.kerbK(), 'SK_OFF');
  const remake = {};
  async function painted(T, n, color, kind, y, key, body) {
    if (!T.n && key !== 'kerbK') return;
    const make = remake[key] = () => { const m = ctx.surface(new ctx.Lit({ color, side: THREE.DoubleSide }), kind), f = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => { f(sh, r); sh.vertexShader = `attribute vec${n} ka; varying vec${n} vKa;\n` + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vKa = ka;'); sh.fragmentShader = `varying vec${n} vKa;\n` + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + body); }; m.customProgramCacheKey = () => key; return m; };
    const mat = make();
    if (key === 'bikeK') sinkMark(mat, 'SK_PAINT');
    if (key === 'kerbK') kerbMaterial = mat;
    if (!T.n) return;
    const o = new THREE.Mesh(undefined, mat);
    o.receiveShadow = true;
    o.userData.kind = 'deco';
    await ctx.surfaces.street(o, {
      pos: new Float32Array(T.pos), ka: new Float32Array(T.ka), idx: T.idx.slice(),
    }, y, ctx.yieldBatch);
  }
  async function finish() {
    // The intersection lookup is only used to paint arrows during startup.
    node.clear();
    paint.finish();
    // Keep the crossing positions until the first kerb mesh on both tiers.
    seen.clear();
    await painted(S.kerbK, 2, 0xb4b1a9, 9, 0.121, 'kerbK', `{ float ty = floor(vKa.y + 0.5), aa = fwidth(vKa.x) + 1e-4, far = smoothstep(0.35, 1.2, aa), id = floor(vKa.x), f = fract(vKa.x), b = mix(step(0.5, fract(id * 0.5 + 0.1)), 0.5, far); // every stone is a metre long and painted by itself
          vec3 w = vec3(0.49, 0.485, 0.455), c = ty < 1.5 ? vec3(0.33, 0.045, 0.034) : ty < 2.5 ? vec3(0.045, 0.135, 0.33) : vec3(0.33, 0.045, 0.034); if (ty > 3.5) c = vec3(0.060, 0.060, 0.062); else if (ty > 2.5) w = vec3(0.52, 0.335, 0.045);
          float ow = sH(vec2(id, ty + floor(vSW.x * 0.01))), near = 1.0 - smoothstep(0.01, 0.05, aa), ed = min(f, 1.0 - f), ch = sN(vSW.xz * 26.0 + vSW.y * 31.0) * 0.55 + sN(vSW.xz * 63.0 + vSW.y * 55.0) * 0.45; // paint comes off in chips, first along the edges of the stone and on its top
          if (ty > 0.5) { vec3 pk = mix(w, c, b) * (0.86 + 0.24 * ow); float lim = 0.76 - 0.11 * ow - 0.10 * (1.0 - smoothstep(0.0, 0.07, ed)), chip = mix(0.10 + 0.10 * ow, smoothstep(lim - 0.03, lim + 0.03, ch), near); ${SCANS ? 'if (uPOn > 0.5) { vec4 q = pC(6.0, vSW.xz / 0.9 + vSW.y); pk = mix(vec3(dot(pk, vec3(0.3, 0.5, 0.2))), pk, 0.90) * mix(vec3(1.0), q.rgb, 0.55); }' : ''} diffuseColor.rgb = mix(pk, diffuseColor.rgb * 0.82, chip); }
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.255, 0.225, 0.180), 0.10 + 0.24 * smoothstep(0.35, 0.75, sN(vSW.xz * 2.3))); // dust
          diffuseColor.rgb *= 1.0 - 0.72 * (1.0 - smoothstep(0.004, 0.009 + aa * 0.7, ed)) * (1.0 - smoothstep(0.04, 0.3, aa)); }`);
    await painted(S.bike, 4, 0x5a5a5e, 6, 0.132, 'bikeK', `{ float ty = floor(vKa.z + 0.5), aa = fwidth(vKa.y) + 1e-4, ab = fwidth(vKa.x) + 1e-4;
          if (ty == 1.0) diffuseColor.rgb = vec3(0.05, 0.172, 0.098); else if (ty == 2.0) diffuseColor.rgb = vec3(0.30, 0.10, 0.07); else if (ty == 3.0) diffuseColor.rgb = vec3(0.24, 0.235, 0.225);
          float worn = sN(vSW.xz * 1.7) * 0.5 + sN(vSW.xz * 0.3) * 0.5; diffuseColor.rgb *= 0.88 + 0.26 * worn;
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.078, 0.082, 0.080), diffuseColor.rgb, 0.35), ${ctx.lowq ? 'max(0.45, smoothstep(0.03, 0.35, aa))' : 'smoothstep(0.05, 0.6, aa) * 0.8'}); /* worn and dusty: from afar a lane is nearly the grey of the street */ float e = vKa.w - abs(vKa.y), li = clamp((0.055 - abs(e - 0.10)) / aa + 0.5, 0.0, 1.0) * min(1.0, 0.11 / aa), da = ty == 1.0 ? clamp((0.5 - abs(fract(vKa.x * 0.5) * 2.0 - 1.0)) / ab + 0.5, 0.0, 1.0) : 1.0; da = mix(da, 0.5, smoothstep(0.4, 1.2, ab)); if (ty == 1.0 && ab > 1.2) da = 0.5;
          float wr = smoothstep(0.45, 0.8, sN(vSW.xz * 4.0)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.52), li * da * (1.0 - 0.6 * wr)); }`); delete S.kerbK; delete S.bike; }
  // ---- round the viewer the kerb is a stone between two levels: the road lies 12 cm lower (sink.js), the top is flush with the pavement.
  // It is let down where people cross and where cars drive in, and the pavement slopes down to it there
  const NP = SECTION.length, KMAX = ctx.lowq ? 5200 : 9000; let kerb3 = null, kx = 1e9, ky = 1e9, kt = -1, ramps = [], behind = null;
  const drops = new Map(); // street -> where along it people cross
  function kerbs3(x, y, on) { if (!remake.kerbK || !ctx.gap) return; if (!on) { if (kerb3) kerb3.visible = false; for (const m of ramps) m.visible = false; if (behind) behind.visible = false; kx = 1e9; return; } if (Math.hypot(x - kx, y - ky) < 14 && kt === memory.revision()) return; kx = x; ky = y; kt = memory.revision(); const RAD = ctx.lowq ? 62 : 95;
    if (!kerb3) { const g = new THREE.BufferGeometry(), at = (n) => new THREE.BufferAttribute(new Float32Array(KMAX * NP * n), n).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', at(3)); g.setAttribute('normal', at(3)); g.setAttribute('ka', at(2)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(KMAX * (NP - 1) * 6), 1).setUsage(THREE.DynamicDrawUsage)); kerb3 = new THREE.Mesh(g, nearKerbMaterial()); kerb3.frustumCulled = false; kerb3.receiveShadow = true; kerb3.raycast = () => {}; kerb3.userData.kind = 'deco'; kerb3.userData.noPhoto = true; ctx.world.add(kerb3); for (const { q, wd } of crossed) { let a = drops.get(q.r.i); if (!a) drops.set(q.r.i, (a = [])); a.push([q.s, (wd || 3) / 2 + 0.3]); } crossed.length = 0; }
    const G = kerb3.geometry, P = G.attributes.position.array, N = G.attributes.normal.array, A = G.attributes.ka.array, I = G.index.array; let n = 0, m = 0;
    const slope = new Map(), back = []; // the ramps by ground tile; the pavement behind the stones, for its depth only
    const near = new Set(); for (let i = Math.floor((x - RAD) / C); i <= Math.floor((x + RAD) / C); i++) for (let j = Math.floor((y - RAD) / C); j <= Math.floor((y + RAD) / C); j++) for (const r of cells.get(i * 100003 + j) || []) near.add(r);
    inferred.nearby(x,y,RAD,near);
    // Use the same clipped footprints and paint IDs as the flat pass.
    // Split along chainage for ramps and across the stone for the bevel.
    for (const r of near) {
      if (r.flags & 4 || !ctx.street(r)) continue;
      const L = line(r), D = drops.get(r.i) ?? [];
      stones(r,null,(key,p,ty,sd,gp) => {
        const start = p[0][2], end = p[2][2];
        const levels = new Map();
        function height(s) { // 1: a whole stone; 0: let down, with a ramp behind it; -1: let down where a drive or another street runs in
          if (levels.has(s)) return levels.get(s);
          const c = L.at(s), e = key < 0 ? r.w/2 : kerbOff(r,s,sd);
          const px = c.x+c.nx*sd*(e+.35), py = c.y+c.ny*sd*(e+.35);
          levels.set(s, e == null || ctx.gap(px,py) < .12 || !clear(px,py,0) || !ctx.flat(px,py) ? -1 : D.some(([q,h]) => Math.abs(q-s) < h+.4) || onRide(px,py,.12) || (key<0 && landings.has(px,py,.48)) ? 0 : 1);
          return levels.get(s);
        }
        const o0 = p[0], o1 = p[3], out = (s,d) => { const t = (s-start)/(end-start || 1), c = L.at(s), u = Math.hypot(p[1][0]-o0[0],p[1][1]-o0[1]) || 1; return [o0[0]+(o1[0]-o0[0])*t+c.nx*sd*d, o0[1]+(o1[1]-o0[1])*t+c.ny*sd*d]; };
        for (let left = start; left < end; left += 2) {
          const right = Math.min(left+2,end), c = L.at((left+right)/2);
          if (Math.hypot(c.x-x,c.y-y) > RAD || !ctx.flat(c.x,c.y)) continue;
          const atRide = (s,m=.025) => { const [px,py]=out(s,WIDE/2); return onRide(px,py,m); };
          const parts = atRide((left+right)/2,1.25) ? rideSections(left,right,atRide) : [[left,right,false]];
          for(const [a,b,track] of parts){
          const h0 = track || a>left ? 0 : height(a), k0 = track || b<right ? 0 : height(b);
          const h = Math.max(0,h0), k = Math.max(0,k0);
          let drawn = track;
          if (!track) for (const part of cuts.get(key) ?? [p]) {
            let slice = part;
            if (a > start) slice = half(slice,q => q[2]-a);
            if (!slice.length) continue;
            if (b < end) slice = half(slice,q => b-q[2]);
            if (!slice.length) continue;
            for (let j = 1; j < NP; j++) {
              const [l,z0] = SECTION[j-1], [u,z1] = SECTION[j];
              let face = half(slice,q => q[3]-l);
              if (!face.length) continue;
              face = half(face,q => u-q[3]);
              if (Math.abs(area(face)) < 1e-9 || n+face.length > P.length/3 || m+3*(face.length-2) > I.length) continue;
              if (area(face)<0) face.reverse();
              const base = n, rise = (z1-z0)*(topAt((h+k)/2)+DEPTH)/(u-l), norm = Math.hypot(1,rise);
              for (const [px,py,s,d] of face) {
                const up = h+(k-h)*(s-a)/(b-a);
                P[3*n] = px; P[3*n+1] = kerbHeight(Math.min(WIDE,Math.max(0,d)), Math.max(0,Math.min(1,up))); P[3*n+2] = -py;
                N[3*n] = -c.nx*sd*rise/norm; N[3*n+1] = 1/norm; N[3*n+2] = c.ny*sd*rise/norm;
                A[2*n] = s; A[2*n+1] = ty;
                n++;
              }
              for (let i = base+2; i < n; i++) { I[m++] = base; I[m++] = i-1; I[m++] = i; }
              drawn = true;
            }
          }
          if (!drawn) continue;
          for (const [s,v] of [[a,h],[b,k]]) if (v && gp.some(([g,q]) => Math.min(Math.abs(g-s),Math.abs(q-s)) < .06) && n+4 <= P.length/3 && m+6 <= I.length) { // the end of a row, seen from the street that runs in
            const e = s === a ? -1 : 1, base = n; for (const [d,z] of [[0,-DEPTH],[WIDE,-DEPTH],[WIDE,topAt(v)],[.02,topAt(v)]]) { const [px,py] = out(s,d); P[3*n] = px; P[3*n+1] = z; P[3*n+2] = -py; N[3*n] = c.dx*e; N[3*n+1] = 0; N[3*n+2] = -c.dy*e; A[2*n] = s; A[2*n+1] = ty; n++; } I[m++] = base; I[m++] = base+1; I[m++] = base+2; I[m++] = base; I[m++] = base+2; I[m++] = base+3; }
          const quad = (list,z) => { for (const [s,d,i] of [[a,0,0],[a,1,0],[b,1,1],[a,0,0],[b,1,1],[b,0,1]]) { const [px,py] = out(s,z[d]); list.push(px,z[2](d,i),-py); } };
          if ((h < 1 || k < 1) && h0 >= 0 && k0 >= 0) { const [px,py] = out((a+b)/2,.7), id = Math.floor(px/TS)+'_'+Math.floor(py/TS); if (tiles.get(id)?.ready) quad(slope.get(id) || slope.set(id,[]).get(id), [WIDE-.01,WIDE+RAMP,(d,i) => d ? 0 : paveHeight(WIDE,i ? k : h)]); }
          if (h0 > 0 && k0 > 0) quad(back,[.2,1.6,(d) => d ? -.24 : -.012]);
          }
        }
      });
    }
    for (const a of [G.attributes.position, G.attributes.normal, G.attributes.ka]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; } G.index.clearUpdateRanges(); G.index.addUpdateRange(0, m); G.index.needsUpdate = true; G.setDrawRange(0, m); kerb3.visible = m > 0; kerb3.userData.n = n;
    const made = (o, p) => { o.geometry.dispose(); o.geometry = new THREE.BufferGeometry(); const n = new Float32Array(p.length); for (let i = 1; i < n.length; i += 3) n[i] = 1; o.geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); o.geometry.setAttribute('normal', new THREE.BufferAttribute(n, 3)); o.visible = p.length > 0; return o; }, add = (mat, order) => { const o = new THREE.Mesh(new THREE.BufferGeometry(), mat); o.frustumCulled = false; o.receiveShadow = true; o.raycast = () => {}; o.renderOrder = order; o.userData.kind = 'deco'; o.userData.noPhoto = true; ctx.world.add(o); return o; };
    behind ||= add(kerbBacking(), -1); made(behind, back);
    // Ramps go above asphalt (-870) but under cycle tracks (-868),
    // zebra paint (-825) and tactile guidance (-801).
    for (const o of ramps) o.visible = false; let i = 0; for (const [id, p] of slope) { const o = ramps[i] || (ramps[i] = add(null, -869)); i++; o.material = tiles.get(id).m.material; made(o, upFacing(p)); } }
  const lanes = SCANS ? createLanes({ list: ctx.R.list, use: ctx.drive ?? ctx.street, line, kerb: (r) => K.get(r.i), wide: (r) => { const n = r.lanes || 0, w = r.w / Math.max(1, n); return n && w > 2.3 && w < 5.2 ? n : Math.max(1, Math.round(r.w / 3.3)); } }) : null;
  // ---- the ground by what it is made of (gnd/, half a metre per pixel, 1024 m tiles; phones take every second pixel), fetched only round the viewer
  const TS = 1024, tiles = new Map(), idx = new Set(ctx.tiles || []); let live = 0;
  const COL = [[0, 0, 0], [0.095, 0.096, 0.102], [0.27, 0.268, 0.258], [0.43, 0.425, 0.40], [0.50, 0.41, 0.29], [0.30, 0.135, 0.09], [0.135, 0.20, 0.062], [0.085, 0.092, 0.036], [0.335, 0.250, 0.160], [0.33, 0.315, 0.28], [0.05, 0.172, 0.098], [0.175, 0.132, 0.088]];
  const LAY = [0, LAYER.asphalt, LAYER.pavers, LAYER.slabs, LAYER.slabs, LAYER.pavers, LAYER.grass, LAYER.grass, LAYER.sand, LAYER.yard, LAYER.asphalt, LAYER.sand], REP = [1, 4.4, 1.5, 2.1, 1.7, 1.5, 2.4, 1.6, 3.2, 3.1, 2.2, 2.7];
  let groundPreview;
  function groundPrograms(levels) {
    if (ctx.lowq || !idx.size) return [];
    groundPreview ??= tilePrograms(() => sinkMark(groundMat(null,0,0,2),'SK_OFF'), levels);
    return groundPreview.materials();
  }
  function groundMat(tc, ox, oy, px) { const m = new ctx.Lit({ color: 0xffffff }); m.lampOff='ground'; m.userData.mirror = !ctx.lowq;
  m.onBeforeCompile = (sh) => { if (tc) groundPreview?.linked(m); film(sh,ctx.lowq); Object.assign(sh.uniforms, matU, ctx.groundU, { tCls: { value: tc }, uO: { value: new THREE.Vector2(ox, oy) } });
    sh.vertexShader = 'varying vec3 vSW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vSW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = `varying vec3 vSW; uniform sampler2D uGMap, tCls; uniform float uGOn; uniform vec2 uO; ${MAT_GLSL} ${wetGLSL(ctx.lowq)} vec3 sNr = vec3(0.0, 0.0, 0.88);
      const vec3 GC[12] = vec3[12](${COL.map((c) => `vec3(${c.map((v) => v.toFixed(4)).join(',')})`).join(',')}); const float GL[12] = float[12](${LAY.map((v) => v.toFixed(1)).join(',')}); const float GR[12] = float[12](${REP.map((v) => v.toFixed(2)).join(',')});
      float sAA(vec2 q){ return 1.0 - smoothstep(0.22, 0.6, max(fwidth(q.x), fwidth(q.y))); }
      ${coverShader(TS*px)}
      ${edgeSample.replace('CLASS_LIMIT',String(TS*px-1))}
    ` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 p = vSW.xz, g = vec2(p.x - uO.x, p.y + uO.y); float px = max(length(dFdx(p)), length(dFdy(p))), nr = 1.0 - smoothstep(0.5, 2.0, px);
        vec2 gt=g*${px.toFixed(1)};
        int k,k2;float b,b2;
        materialBorder(gt,px,k,k2,b,b2);
        ${SCANS ? 'if (k == 1 && px < 1.5) { Lane L = pLane(p); if (L.on && L.kerb && L.ed < .48 && L.ed > -2.8) { int n = 0; for (int a = 1; a < 5 && n == 0; a++) { int c = cAt(ivec2(floor((g + L.o * float(a) * 1.1) * ' + px.toFixed(1) + '))); if (c > 1 && c < 6) n = c; } if (n == 0) n = k2 > 1 && k2 < 6 ? k2 : 2; { k = n; k2 = n; b2 = 0.0; b = 1.0; } } }' : ''} // no asphalt lies behind a kerb: the pavement goes on to it
        if (k == 0) discard;
        float an = texelFetch(tCls, clamp(ivec2(g / 8.0), ivec2(0), ivec2(${TS / 8 - 1})) + ivec2(0, ${TS * px}), 0).r * 255.0 / 32.0 * 3.14159265, ca = cos(an), sa = sin(an); vec2 r = vec2(p.x * ca - p.y * sa, p.x * sa + p.y * ca);
        float lay = GL[k], stone = 0.0; vec3 col = GC[k]; float big = (mV(p * 0.31) - 0.5) * 0.6 + (mV(p * 0.07 + 3.7) - 0.5) * 0.4, det1 = big * 0.22;
        bool pav = k == 2 || k == 3 || k == 4 || k == 5; vec2 uv = pav ? r : p;
        if (pav) { vec2 cell = k == 2 || k == 5 ? vec2(0.2, 0.1) : k == 3 ? vec2(0.6, 0.4) : vec2(0.4, 0.4); vec2 u = r / cell; u.x += 0.5 * mod(floor(u.y), 2.0); vec2 h = fract(u); float aa = sAA(u), jn = 1.0 - smoothstep(0.0, cell.y < 0.2 ? 0.09 : 0.03, min(min(h.x, 1.0 - h.x) * (cell.x / cell.y), min(h.y, 1.0 - h.y)));
          det1 += ((mH(floor(u)) - 0.5) * (cell.y < 0.2 ? 0.26 : 0.14) - jn * 0.32) * aa; det1 -= 0.10 * smoothstep(0.55, 0.8, mV(p * 0.7 + 4.0)); }
        else if (k == 7) { ${bedFinish(LAYER.grass)} }
        else if (k == 11) { float wide = mV(p * 0.021 + 5.0) * 0.6 + mV(p * 0.057 + 1.0) * 0.4, m = mV(p * 0.29 + 9.0) * 0.5 + mV(p * 0.83 + 2.0) * 0.3 + mV(p * 2.9) * 0.2, gs = smoothstep(0.42, 0.60, wide * 0.55 + m * 0.45), gn = smoothstep(0.55, 0.80, mV(p * 0.043 + 30.0) * 0.6 + m * 0.4), sp = smoothstep(0.40, 0.66, mV(p * 6.1) * 0.5 + mV(p * 14.3 + 3.0) * 0.5) * sAA(p * 9.0) + 0.5 * (1.0 - sAA(p * 9.0)); // earth trodden bare, dry grass standing thin on it, a little green where it is damp
          vec3 gr = mix(vec3(0.215, 0.180, 0.098), vec3(0.118, 0.132, 0.052), gn); col = mix(col * (0.86 + 0.28 * m), gr, gs * (0.25 + 0.60 * sp)); if (gs > 0.62 && sp > 0.35) lay = ${LAYER.grass}.0; det1 += (mV(p * 4.7) - 0.5) * 0.22 * sAA(p * 5.0); }
        else if (k == 6) { float d1 = mV(p * 0.019 + 2.0), d2 = mV(p * 0.083 + 8.0), d3 = mV(p * 0.41 + 2.0), dry = smoothstep(0.42, 0.80, d1 * 0.45 + d2 * 0.35 + d3 * 0.20); if (b2 > 0.0) dry = max(dry, 0.62 * (1.0 - smoothstep(0.0, 0.75, b - b2)) * (0.4 + d3)); col = mix(col * (0.90 + 0.20 * d2), vec3(0.225, 0.215, 0.098), dry * 0.58); if (b2 > 0.0 && k2 != 7) col = mix(col, vec3(0.19, 0.145, 0.095), (1.0 - smoothstep(0.0, 0.40, b - b2 + (mV(p * 3.1) - 0.5) * 0.35)) * 0.55 * nr); } // parched at the edges, greener where the water reaches
        else if (k == 8) { float gs = smoothstep(0.56, 0.72, mV(p * 0.047 + 4.0) * 0.55 + mV(p * 0.37) * 0.45); col = mix(col * (0.88 + 0.24 * mV(p * 0.11 + 6.0)), vec3(0.205, 0.180, 0.090), gs * 0.55); }
        else if (k == 1) { det1 -= step(0.63, mV(p * 0.16 + 11.0)) * 0.08; }
        vec2 gq = vec2((p.x + 6144.0) / 12288.0, (7680.0 - p.y) / 13824.0); vec4 gm = texture2D(uGMap, gq); float lg = dot(gm.rgb, vec3(0.3, 0.55, 0.15)), lc = dot(col, vec3(0.3, 0.55, 0.15));
        if (uGOn > 0.5 && gm.a > 0.5) { float bare = k == 8 || k == 9 || k == 11 ? 0.4 : 1.0; col = mix(col * clamp(mix(1.0, lg / max(lc, 0.01), 0.35 * bare), 0.72, 1.3), gm.rgb * 1.18, bare * (0.12 + 0.6 * (1.0 - nr))); } // the brightness of the real place, and from far off its colour
        ${leafFall}
        col *= 1.0 + det1;
        ${pavedJoint.replace('CLASS_SCALE',(.5/px).toFixed(3))}
        vec3 det; mSample(lay, uv / GR[k], !pav, det, sNr); if (pav) sNr.xy = vec2(sNr.x * ca + sNr.y * sa, -sNr.x * sa + sNr.y * ca); diffuseColor.rgb = col * det;
        ${SCANS ? `if (uPOn > 0.5) { float gp = k2 == k ? 1.0 : clamp(b - b2, 0.0, 1.0), lift = clamp(lc > 0.0 && gm.a > 0.5 && uGOn > 0.5 ? mix(1.0, lg / max(lc, 0.01), 0.35) : 1.0, 0.8, 1.25); if (k == 1) { pRoad(p, r, gp, lift, px, diffuseColor.rgb, sNr); } else if (k == 9) { vec3 q = GC[9] * lift; pPave(9, p, r, 1.0, px, q, sNr); sNr.xy = vec2(sNr.x * ca + sNr.y * sa, -sNr.x * sa + sNr.y * ca); diffuseColor.rgb = q * 0.84; } else if (pav && stone < 0.99) { vec3 cs = diffuseColor.rgb; vec3 c0 = mix(GC[k], GC[k] * lift, 0.8); pPave(k, p, r, gp, px, c0, sNr); diffuseColor.rgb = mix(c0, cs, stone); sNr.xy = vec2(sNr.x * ca + sNr.y * sa, -sNr.x * sa + sNr.y * ca); } }` : ''}
        ${looseEdge.replace('SOIL_TEX',LAYER.sand.toFixed(1))}
        wetGround(p, k==1||k==10 ? 1. : pav ? .67 : k==9 ? .43 : 0., diffuseColor.rgb, sNr); }`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize((viewMatrix * vec4(normalize(vec3(sNr.x, 1.0, -sNr.y)), 0.0)).xyz);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(sNr.z, min(.45, mix(.45,.085,smoothstep(.0,.6,waterFilm))), 1.0);'); }; m.customProgramCacheKey = () => 'gndtile2' + px; return m; }
  // Some surveyed trees stand beyond the street kerb on a forecourt still
  // classified as asphalt. Give those trunks a soil opening in the ground map.
  let treeGrid=null, treeCell=0;
  const treeWells = new WeakSet();
  function soilPatch(tr,i,j,n,classes) {
    if (tr[2]>=24 && tr[2]<=26) return;
    const x=tr[0],y=tr[1],u=(x-i*TS)*n/TS,v=((j+1)*TS-y)*n/TS;
    if((classes[Math.floor(v)*n+Math.floor(u)]&15)!==1)return;
    const gap=ctx.gap(x,y);
    if(gap<1.25||!clear(x,y,.68))return;
    const m=.69;
    const diag=m*Math.SQRT2;
    if(onRide(x,y,diag)||shared.has(x,y,diag)||landings.has(x,y,diag))return;
    treeWells.add(tr);
    const r=m*n/TS;
    for(let l=Math.max(0,Math.floor(v-r));l<Math.min(n,v+r);l++)
      for(let k=Math.max(0,Math.floor(u-r));k<Math.min(n,u+r);k++){
        if((classes[l*n+k]&15)===1&&Math.abs(k+.5-u)<r&&Math.abs(l+.5-v)<r)classes[l*n+k]=7;
      }
  }

  const plane = new THREE.PlaneGeometry(TS, TS); plane.rotateX(-Math.PI / 2);
  const decode = surfaceLoader(TS, ctx.lowq);
  const memory=tileMemory(idx,tiles,ctx.lowq,TS,load);
  // Keep the temporary raster out of the long-lived sampler closures.
  function landscape(c,fine,i,j,N2) {
    canopies(fine,N2,i*TS,(j+1)*TS,treeGrid,treeCell,tr=>{
      soilPatch(tr,i,j,N2,fine);
      soilPatch(tr,i,j,TS,c);
    });
  }
  async function load(k, i, j) {
    const t=tiles.get(k);
    try {
      if (!t.blob) {
        const res = await fetch(`gnd/${i}_${j}.webp${ctx.v || ''}`);
        if (!res.ok) throw Error('Ground tile HTTP ' + res.status);
        t.blob=await res.blob();
      }
      const blob=t.blob;
      const {c,fine,px} = await decode(blob);
      const N2 = TS * px, A = TS / 8;
      ctx.renew?.(fine,i*TS,(j+1)*TS,N2,TS);
      ctx.renew?.(c,i*TS,(j+1)*TS,TS,TS);
      landscape(c,fine,i,j,N2);
      if(t.m) {
        restoreTile(t,c,fine);
        memory.complete(t);
        return;
      }
      t.cover=(x,y)=>shadeAt(t.ready?t.texture.image.data:t.tail,N2,x-i*TS,(j+1)*TS-y,t.ready?0:N2*N2);
      t.paving=(x,y)=>t.ready?pavingAt(t.texture.image.data,N2,x-i*TS,(j+1)*TS-y):null;
      const tx=t.texture=new THREE.DataTexture(fine,N2,N2+A,THREE.RedFormat);
      tx.unpackAlignment=1;
      tx.needsUpdate=true;
      const o=new THREE.Mesh(plane,groundMat(tx,i*TS,(j+1)*TS,px));
      o.position.set((i+.5)*TS,0,-(j+.5)*TS);
      o.receiveShadow=true;
      o.userData.kind='area';
      o.userData.noPhoto=true;
      o.raycast=()=>{};
      ctx.flatLayer(o,.085);
      o.userData.cls=c;
      ctx.world.add(o);
      t.m = o; live++;
      memory.complete(t);
    } catch (e) {
      console.warn('ground tile', k, e);
      t.pending=false;
      t.retry=true;
      t.blob=null;
      setTimeout(()=>{ t.retry=false; },15000);
    }
  }
  function tick(x,y,dist) {
    kerbs3(x,y,dist<260);
    if(lanes && dist<500)lanes.tick(x,y);
    memory.tick(x,y,dist);
  }
  function drawStops() {
    for (const args of stopsToDraw) ctx.quad(S.mark,...args);
    stopsToDraw.length = 0;
  }
  return {
    cache:memory.stats, nearRevision:memory.revision,
    cycleLine:r=>ridingLines.get(r.i)??r.pts,
    releaseLines:()=>ridingLines.clear(),
    cycleSource:()=>ctx.ways.bike.map(w=>baseCycle(w)),
    pavingAt(x,y) {
      return tiles.get(Math.floor(x/TS)+'_'+Math.floor(y/TS))?.paving?.(x,y)??null;
    },
    canopy(x,y){
    return tiles.get(Math.floor(x/TS)+'_'+Math.floor(y/TS))?.cover?.(x,y)??0;
  }, onLanding:landings.has, onTrack:onRide, onBoulevard:shared.has, onRide:(x,y,m)=>onRide(x,y,m)||shared.has(x,y,m), hasWell: tr=>treeWells.has(tr), setTrees(g,size){treeGrid=g;treeCell=size}, ramps:()=>ramps, sunk(k){for(const o of [kerb3,behind,...ramps])if(o)o.scale.y=k}, paint, zebra, drawStops, get kerbMaterial() { return kerbMaterial; }, get nearKerbMaterials() { return [nearKerbMaterial(), kerbBacking()]; }, groundPrograms, K, hide, bikes, zebras, bikeways, busLanes, boulevards, mids, kerb3: () => kerb3, gap(g, f) { ctx.gap = g; ctx.flat = f; }, lots, yards, arcade, roadsNear, road, has: (i) => K.has(i), kerbOff, parkOff, kerbMax, clear, line, onStreet, crossing, signals, finish, tick, tiles, count: () => ({ streets: K.size, tiles: live }), covers: (x, y) => idx.has(Math.floor(x / TS) + '_' + Math.floor(y / TS)), at(x, y) { if (onRide(x, y)) return 10; if(craftFloor(x,y))return 3; const i = Math.floor(x / TS), j = Math.floor(y / TS), t = tiles.get(i + '_' + j); return tileClass(t,(TS - 1 - Math.floor(y - j * TS)) * TS + Math.floor(x - i * TS)); } };
}
