import { ownership, markingPlan, rectangle, emit, half, area } from './street-paint.mjs?v=1';
import { kerbClearance } from './clearance.mjs?v=1';
// The street surface as it really is: kerbs where the aerial shows them, painted in the colours that say who may park,
// the ground of every pavement, yard and park by what it is made of, and the paint on the road.
// Everything flat is drawn on top of or beside the roads of app.js; no road moves.
import * as THREE from 'three';
import { LAYER, matU, MAT_GLSL } from './look.js?v=4';

const lin = (r, g, b) => new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace);
const WIN = 8; // metres of street per kerb reading

export async function createStreets(ctx) { // { kerbs, tiles, ways, names, R, rcls, strips, Strip, ribbon, quad, surface, Lit, lowq, world, flatLayer, points, groundU }
  const K = new Map();
  { const v = new DataView(ctx.kerbs), n = v.getUint32(0, true); let o = 4; for (let i = 0; i < n; i++) { const id = v.getUint16(o, true), m = v.getUint8(o + 2); o += 3; const u = (k) => new Uint8Array(ctx.kerbs, o + k * m, m); K.set(id, { m, l: u(0), r: u(1), p: u(2) }); o += m * 3; } }
  const GAP = [new Map(), new Map()]; { const v = new DataView(ctx.gaps); let o = 4; for (const e of [0, 1]) for (let i = v.getUint16(e * 2, true); i > 0; i--) { const id = v.getUint16(o, true), m = v.getUint8(o + 2); GAP[e].set(id, o + 3); o += 3 + m * 3; } ctx.gapV = v; } // where the kerb line crosses another street's asphalt there is no kerb
  const gapsOf = (r, sd) => { const o = GAP[sd > 0 ? 0 : 1].get(r.i), a = []; if (o) for (let i = 0, m = ctx.gapV.getUint8(o - 1); i < m; i++) { const s = ctx.gapV.getUint16(o + i * 3, true) / 2; a.push([s, s + ctx.gapV.getUint8(o + i * 3 + 2) / 2]); } return a; };
  const S = ctx.strips; for (const k of ['kerbK', 'kerbD', 'tact', 'arrow', 'yell', 'bike', 'stoneLane', 'blvA', 'blvR']) S[k] = new ctx.Strip();
  S.kerbK.ka = []; S.bike.ka = [];
  const hide = new Set(ctx.ways.hide), bikes = new Set(ctx.ways.bike.map((b) => b[0]));
  // a street as a line one can ask for a point and a side at any distance along it
  const line = (r) => { if (r._ln) return r._ln; const p = r.pts, s = [0], n = p.length; for (let i = 1; i < n; i++) s.push(s[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
    const N = p.map((q, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)]; let ax = q[0] - a[0], ay = q[1] - a[1], bx = b[0] - q[0], by = b[1] - q[1]; const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by); if (la) { ax /= la; ay /= la; } if (lb) { bx /= lb; by /= lb; } let x = ax + bx, y = ay + by; const l = Math.hypot(x, y) || 1; x /= l; y /= l; const c = Math.max(0.6, la ? x * ax + y * ay : 1); return [-y / c, x / c]; });
    return (r._ln = { s, L: s[n - 1], at(d) { let i = 1; while (i < n - 1 && s[i] < d) i++; const h = s[i] - s[i - 1] || 1, t = Math.max(0, Math.min(1, (d - s[i - 1]) / h)), A = p[i - 1], B = p[i], M = N[i - 1], Q = N[i], dx = (B[0] - A[0]) / h, dy = (B[1] - A[1]) / h; return { x: A[0] + (B[0] - A[0]) * t, y: A[1] + (B[1] - A[1]) * t, nx: M[0] + (Q[0] - M[0]) * t, ny: M[1] + (Q[1] - M[1]) * t, dx, dy }; } }); };
  // metres from the middle of the street to its kerb on one side (+1 left, -1 right); null where it is not known or at a junction
  const kerbOff = (r, s, sd) => { const k = K.get(r.i); if (!k) return null; const w = Math.max(0, Math.min(k.m - 1, Math.floor(s / WIN))), v = (sd > 0 ? k.l : k.r)[w]; return v === 255 ? null : r.w / 2 + v / 20; };
  const parkOff = (r, s, sd) => { const k = K.get(r.i); if (!k) return undefined; const w = Math.max(0, Math.min(k.m - 1, Math.floor(s / WIN))); return ((k.p[w] >> (sd > 0 ? 0 : 4)) & 15) === 2 ? kerbOff(r, s, sd) : null; }; // the same, but only where cars were seen standing
  const kerbMax = (r, sd, s) => { const k = K.get(r.i); if (!k) return r.w / 2 + 0.45; let m = 0, n = 0; const a = sd > 0 ? k.l : k.r; for (const d of [-16, -8, 0, 8, 16]) { const v = a[Math.max(0, Math.min(k.m - 1, Math.floor((s + d) / WIN)))]; if (v !== 255) { m = Math.max(m, v * (1 - Math.abs(d) / 40)); n++; } } return r.w / 2 + (n ? m / 20 : 0.45); }; // the line a walker keeps to: outside the kerb here and just ahead
  const strip4 = (T, a, b, o0, o1, sd, rid) => { const n = T.n; for (const [q, u] of [[a, o0], [a, o1], [b, o0], [b, o1]]) { const o = u[q === a ? 0 : 1]; T.pos.push(q.x + q.nx * o * sd, 0, -(q.y + q.ny * o * sd)); if (rid != null) T.rid.push(rid); } T.idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); T.n += 4; };
  function stones(r, S, visit) { // the piece of street between the drawn carriageway and the real kerb, and the kerb itself
    const k = K.get(r.i); if (!k) return false; const L = line(r), hw = r.w / 2;
    for (const sd of [1, -1]) { const a = sd > 0 ? k.l : k.r, cut = [0]; for (const q of L.s) if (q > 0 && q < L.L) cut.push(q);
      for (let w = 1; w < k.m; w++) if (a[w] !== a[w - 1] || ((k.p[w] >> (sd > 0 ? 0 : 4)) & 15) !== ((k.p[w - 1] >> (sd > 0 ? 0 : 4)) & 15)) { const e = w * WIN; if (a[w] !== 255 && a[w - 1] !== 255 && a[w] !== a[w - 1]) cut.push(e - 0.7, e + 0.7); else cut.push(e); } const gp = gapsOf(r, sd); for (const [p, q] of gp) cut.push(Math.min(p, L.L), Math.min(q, L.L)); cut.push(L.L); cut.sort((p, q) => p - q);
      const off = (s, w0) => { const w = Math.max(0, Math.min(k.m - 1, Math.floor(s / WIN))), e = Math.round(s / WIN); if (e > 0 && e < k.m && a[e] !== 255 && a[e - 1] !== 255 && Math.abs(s - e * WIN) < 0.71) { const t = (s - e * WIN) / 1.4 + 0.5; return hw + (a[e - 1] + (a[e] - a[e - 1]) * t) / 20; } return hw + a[w0 ?? w] / 20; };
      for (let i = 1; i < cut.length; i++) { const s0 = cut[i - 1], s1 = cut[i]; if (s1 - s0 < 0.02) continue; const w = Math.max(0, Math.min(k.m - 1, Math.floor((s0 + s1) / 2 / WIN))); if (a[w] === 255) continue; const A = L.at(s0 + 1e-3), B = L.at(s1 - 1e-3), o0 = off(s0 + 1e-3, w), o1 = off(s1 - 1e-3, w), h = [hw - 0.2, hw - 0.2], c = [o0, o1];
        if (S && Math.max(o0, o1) > hw + 0.05) strip4(S.asphalt, A, B, h, c, sd, r.i);
        const sm = (s0 + s1) / 2; if (gp.some((g) => sm > g[0] && sm < g[1])) continue; const ty = (k.p[w] >> (sd > 0 ? 0 : 4)) & 15; const point = (q,o,s,u) => [q.x + q.nx*(o+u)*sd,q.y + q.ny*(o+u)*sd,s,u];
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
      if ((r.flags & 4) || !ctx.street(r) || !K.has(r.i)) continue;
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
    return { stops, arrows }; }
  // ---- boulevards with a planted middle, and carriageways laid in stone
  const mids = []; function boulevards(list, pave) { for (const { s, p: f, f: w } of list) { const p = []; for (let i = 0; i < f.length; i += 2) p.push([f[i], f[i + 1]]); const L = line({ pts: p }); mids.push({ s, L, w: (d) => { let i = 0; while (i < L.s.length - 2 && L.s[i + 1] < d) i++; const t = Math.max(0, Math.min(1, (d - L.s[i]) / (L.s[i + 1] - L.s[i] || 1))); return w[i] + (w[i + 1] - w[i]) * t; } });
      const T = s.c === 'r' ? S.blvR : S.blvA; for (let i = 1; i < p.length; i++) { const a = L.at(L.s[i - 1] + 1e-3), b = L.at(L.s[i] - 1e-3), h0 = Math.min(s.w, w[i - 1] - 1.2) / 2, h1 = Math.min(s.w, w[i] - 1.2) / 2; strip4(T, a, b, [-h0, -h1], [h0, h1], 1); }
      if (s.dash != null) for (let d = 2; d < L.L - 3; d += 4.2) { const q = L.at(d + 0.9), o = s.dash * s.w; if (clear(q.x, q.y, 0.2)) ctx.quad(S.mark, q.x + q.nx * o, q.y + q.ny * o, q.dx, q.dy, 1.8, 0.11); } }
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
  function lots(areas) { const inR = (r, x, y) => { let c = false; for (let i = 0, n = r.length / 2; i < n; i++) { const j = (i + 1) % n, ay = r[i * 2 + 1], by = r[j * 2 + 1]; if ((ay > y) !== (by > y) && x < r[i * 2] + (r[j * 2] - r[i * 2]) * (y - ay) / (by - ay)) c = !c; } return c; };
    for (const a of areas) { if (a.k !== 'parking') continue; const r = a.r[0], n = r.length / 2; let b = [0, 1, 0]; for (let i = 0; i < n; i++) { const j = (i + 1) % n, dx = r[j * 2] - r[i * 2], dy = r[j * 2 + 1] - r[i * 2 + 1], L = Math.hypot(dx, dy); if (L > b[0]) b = [L, dx / L, dy / L, r[i * 2], r[i * 2 + 1]]; } const [, ux, uy, bx, by] = b, vx = -uy, vy = ux; let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (let i = 0; i < n; i++) { const px = r[i * 2] - bx, py = r[i * 2 + 1] - by, u = px * ux + py * uy, v = px * vx + py * vy; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); } if ((u1 - u0) * (v1 - v0) > 60000) continue;
      for (let v = v0 + 2.9, k = 0; v < v1 - 2; v += k % 2 ? 11 : 5.2, k++) for (let u = u0 + 0.3; u < u1; u += 2.6) { const x = bx + ux * u + vx * v, y = by + uy * u + vy * v; if (inR(r, x + vx * 2.4, y + vy * 2.4) && inR(r, x - vx * 2.4, y - vy * 2.4)) ctx.quad(S.mark, x, y, vx, vy, 4.8, 0.1); } } }
  function yards(P) { // car parks laid out by the aerial, HaNehoshet beside HaBarzel first: asphalt, rows of bays, a kerb along both sides
    for (const q of P.asph) { const T = S.asphalt, b = T.n; for (let i = 0; i < 8; i += 2) { T.pos.push(q[i], 0, -q[i + 1]); T.rid.push(-1); } T.idx.push(b, b + 1, b + 2, b, b + 2, b + 3); T.n += 4; }
    for (const e of P.edge) for (let i = 2; i < e.length; i += 2) { const x = e[i] - e[i - 2], y = e[i + 1] - e[i - 1], l = Math.hypot(x, y); ctx.quad(ctx.strips.kerb, (e[i] + e[i - 2]) / 2, (e[i + 1] + e[i - 1]) / 2, x / l, y / l, l, 0.28); } }
  // ---- the arcades: the post-war blocks along Ibn Gabirol, from the south end to Nordau, stand on pillars over the pavement
  let arc = null; function arcade(b) { if (!arc) { arc = []; for (const r of ctx.R.list) if (ctx.names[r.name - 1] === 'אבן גבירול' && r.pts && ctx.rcls(r) !== 'construction') { const L = line(r); for (let s = 0; s <= L.L; s += 6) { const p = L.at(s); if (p.y > -1700 && p.y < 640) arc.push([p.x, p.y]); } } }
    if (b.lm || b.name || b.floors < 3 || b.floors > 8 || b.cx < -1300 || b.cx > -880 || b.cy < -1720 || b.cy > 660 || (b.year && (b.year < 1940 || b.year > 1990))) return false; for (const p of b.pts) for (const q of arc) if (Math.abs(q[0] - p[0]) < 13 && Math.hypot(q[0] - p[0], q[1] - p[1]) < 13) return true; return false; }
  function roadsNear(x, y, R) { const o = new Set(); for (let i = Math.floor((x - R) / C); i <= Math.floor((x + R) / C); i++) for (let j = Math.floor((y - R) / C); j <= Math.floor((y + R) / C); j++) for (const r of cells.get(i * 100003 + j) || []) o.add(r); return [...o].map((r) => ({ i: r.i, w: r.w, ln: line(r), edge: (s, sd) => kerbOff(r, s, sd) })); }
  // ---- bike paths in the colour the aerial shows, with their edge lines
  function bikeways() { const T = S.bike; for (const [, w4, f, z] of ctx.ways.bike) { const p = []; for (let i = 0; i < f.length; i += 2) p.push([f[i] / 4, f[i + 1] / 4]); const L = p.length > 1 ? line({ pts: p }) : null; if (!L) continue; const hw = w4 / 8, cut = [0]; for (const q of L.s) if (q > 0 && q < L.L) cut.push(q); for (let k = 1; k < z.length; k++) if (z[k] !== z[k - 1] && k * 16 < L.L) cut.push(k * 16); cut.push(L.L); cut.sort((a, b) => a - b);
      for (let i = 1; i < cut.length; i++) { const a = cut[i - 1], b = cut[i]; if (b - a < 0.05) continue; const ty = 'agrp'.indexOf(z[Math.min(z.length - 1, Math.floor((a + b) / 32))]); if (ty < 0) continue; const A = L.at(a + 1e-3), B = L.at(b - 1e-3); strip4(T, A, B, [-hw, -hw], [hw, hw], 1); T.ka.push(a, -hw, ty, hw, a, hw, ty, hw, b, -hw, ty, hw, b, hw, ty, hw); } } }
  // ---- meshes of the painted kerbs and the paint
  let kerbMaterial;
  const remake = {};
  async function painted(T, n, color, kind, y, key, body) {
    if (!T.n && key !== 'kerbK') return;
    const make = remake[key] = () => { const m = ctx.surface(new ctx.Lit({ color, side: THREE.DoubleSide }), kind), f = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => { f(sh, r); sh.vertexShader = `attribute vec${n} ka; varying vec${n} vKa;\n` + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vKa = ka;'); sh.fragmentShader = `varying vec${n} vKa;\n` + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + body); }; m.customProgramCacheKey = () => key; return m; };
    const mat = make();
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
    // Desktop still needs each crossing to lower the 3D curb there.
    if (ctx.lowq) crossed.length = 0;
    seen.clear();
    await painted(S.kerbK, 2, 0xb4b1a9, 9, 0.121, 'kerbK', `{ float ty = floor(vKa.y + 0.5), aa = fwidth(vKa.x) + 1e-4, q = abs(fract(vKa.x * 0.5) * 2.0 - 1.0) - 0.5, b = clamp(0.5 + q / aa, 0.0, 1.0), far = smoothstep(0.35, 1.2, aa); b = mix(b, 0.5, far);
          vec3 w = vec3(0.60, 0.60, 0.57), c = ty < 1.5 ? vec3(0.42, 0.045, 0.035) : ty < 2.5 ? vec3(0.04, 0.16, 0.42) : vec3(0.42, 0.045, 0.035); if (ty > 3.5) c = vec3(0.035); else if (ty > 2.5) w = vec3(0.62, 0.42, 0.04);
          float wear = smoothstep(0.42, 0.75, sN(vSW.xz * 5.0) * 0.6 + sN(vSW.xz * 21.0) * 0.4); if (ty > 0.5) diffuseColor.rgb = mix(mix(w, c, b), diffuseColor.rgb, wear * 0.55);
          float j = abs(fract(vKa.x) - 0.5) * 2.0; diffuseColor.rgb *= 1.0 - 0.35 * smoothstep(1.0 - 0.03 - aa * 2.0, 1.0, j) * (1.0 - smoothstep(0.05, 0.3, aa)); }`);
    await painted(S.bike, 4, 0x5a5a5e, 6, 0.132, 'bikeK', `{ float ty = floor(vKa.z + 0.5), aa = fwidth(vKa.y) + 1e-4, ab = fwidth(vKa.x) + 1e-4;
          if (ty == 1.0) diffuseColor.rgb = vec3(0.05, 0.172, 0.098); else if (ty == 2.0) diffuseColor.rgb = vec3(0.30, 0.10, 0.07); else if (ty == 3.0) diffuseColor.rgb = vec3(0.24, 0.235, 0.225);
          float worn = sN(vSW.xz * 1.7) * 0.5 + sN(vSW.xz * 0.3) * 0.5; diffuseColor.rgb *= 0.88 + 0.26 * worn;
          float e = vKa.w - abs(vKa.y), li = clamp((0.055 - abs(e - 0.10)) / aa + 0.5, 0.0, 1.0) * min(1.0, 0.11 / aa), da = ty == 1.0 ? clamp((0.5 - abs(fract(vKa.x * 0.5) * 2.0 - 1.0)) / ab + 0.5, 0.0, 1.0) : 1.0; da = mix(da, 0.5, smoothstep(0.4, 1.2, ab)); if (ty == 1.0 && ab > 1.2) da = 0.5;
          float wr = smoothstep(0.45, 0.8, sN(vSW.xz * 4.0)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62), li * da * (1.0 - 0.6 * wr)); }`); delete S.kerbK; delete S.bike; }
  // ---- round the viewer the kerb is a stone 12 cm high: a face to the road, a flat top, and the pavement sloping up to it. It goes down
  // to the ground at crossings, at the mouths of streets and drives, and wherever its height is not known
  const PRO = [[0, 0], [0.012, 0.105], [0.035, 0.12], [0.2, 0.12], [0.27, 0]], NP = PRO.length, KMAX = 9000; let kerb3 = null, kx = 1e9, ky = 1e9;
  const drops = new Map(); // street -> where along it people cross
  function kerbs3(x, y, on) { if (ctx.lowq || !remake.kerbK || !ctx.gap) return; if (!on) { if (kerb3) kerb3.visible = false; kx = 1e9; return; } if (Math.hypot(x - kx, y - ky) < 14) return; kx = x; ky = y; const RAD = 95;
    if (!kerb3) { const g = new THREE.BufferGeometry(), at = (n) => new THREE.BufferAttribute(new Float32Array(KMAX * NP * n), n).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', at(3)); g.setAttribute('normal', at(3)); g.setAttribute('ka', at(2)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(KMAX * (NP - 1) * 6), 1).setUsage(THREE.DynamicDrawUsage)); kerb3 = new THREE.Mesh(g, remake.kerbK()); kerb3.frustumCulled = false; kerb3.receiveShadow = true; kerb3.raycast = () => {}; kerb3.userData.kind = 'deco'; kerb3.userData.noPhoto = true; ctx.world.add(kerb3); for (const { q, wd } of crossed) { let a = drops.get(q.r.i); if (!a) drops.set(q.r.i, (a = [])); a.push([q.s, (wd || 3) / 2 + 0.3]); } crossed.length = 0; }
    const G = kerb3.geometry, P = G.attributes.position.array, N = G.attributes.normal.array, A = G.attributes.ka.array, I = G.index.array; let n = 0, m = 0;
    const near = new Set(); for (let i = Math.floor((x - RAD) / C); i <= Math.floor((x + RAD) / C); i++) for (let j = Math.floor((y - RAD) / C); j <= Math.floor((y + RAD) / C); j++) for (const r of cells.get(i * 100003 + j) || []) near.add(r);
    // Use the same clipped footprints and paint IDs as the flat pass.
    // Split along chainage for ramps and across the stone for the bevel.
    for (const r of near) {
      if (r.flags & 4 || !ctx.street(r)) continue;
      const L = line(r), D = drops.get(r.i) ?? [];
      stones(r,null,(key,p,ty,sd,gp) => {
        const start = p[0][2], end = p[2][2];
        const levels = new Map();
        function height(s) {
          if (levels.has(s)) return levels.get(s);
          const c = L.at(s), e = kerbOff(r,s,sd);
          const px = c.x+c.nx*sd*(e+.35), py = c.y+c.ny*sd*(e+.35);
          const low = e == null || gp.some(([a,b]) => Math.min(Math.abs(a-s),Math.abs(b-s)) < .3)
            || D.some(([q,h]) => Math.abs(q-s) < h+.4) || ctx.gap(px,py) < .12
            || !clear(px,py,0) || !ctx.flat(px,py);
          levels.set(s,low ? 0 : 1);
          return levels.get(s);
        }
        for (let a = start; a < end; a += 2) {
          const b = Math.min(a+2,end), c = L.at((a+b)/2);
          if (Math.hypot(c.x-x,c.y-y) > RAD) continue;
          const h = height(a), k = height(b);
          if (!h && !k) continue;
          for (const part of cuts.get(key) ?? [p]) {
            let slice = part;
            if (a > start) slice = half(slice,q => q[2]-a);
            if (!slice.length) continue;
            if (b < end) slice = half(slice,q => b-q[2]);
            if (!slice.length) continue;
            for (let j = 1; j < NP; j++) {
              const [l,z0] = PRO[j-1], [u,z1] = PRO[j];
              let face = half(slice,q => q[3]-l);
              if (!face.length) continue;
              face = half(face,q => u-q[3]);
              if (Math.abs(area(face)) < 1e-9 || n+face.length > P.length/3 || m+3*(face.length-2) > I.length) continue;
              const base = n, slope = (z1-z0)/(u-l), norm = Math.hypot(1,slope);
              for (const [px,py,s,d] of face) {
                const up = h+(k-h)*(s-a)/(b-a);
                P[3*n] = px; P[3*n+1] = (z0+(d-l)*slope+.022)*up-.02; P[3*n+2] = -py;
                N[3*n] = -c.nx*sd*slope/norm; N[3*n+1] = 1/norm; N[3*n+2] = c.ny*sd*slope/norm;
                A[2*n] = s; A[2*n+1] = ty;
                n++;
              }
              for (let i = base+2; i < n; i++) { I[m++] = base; I[m++] = i-1; I[m++] = i; }
            }
          }
        }
      });
    }
    for (const a of [G.attributes.position, G.attributes.normal, G.attributes.ka]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * NP * a.itemSize); a.needsUpdate = true; } G.index.clearUpdateRanges(); G.index.addUpdateRange(0, m); G.index.needsUpdate = true; G.setDrawRange(0, m); kerb3.visible = m > 0; kerb3.userData.n = n; }
  // ---- the ground by what it is made of (gnd/, 1 m per pixel, 1024 m tiles), fetched only round the viewer
  const TS = 1024, tiles = new Map(), idx = new Set(ctx.tiles || []); let live = 0;
  const COL = [[0, 0, 0], [0.095, 0.096, 0.102], [0.27, 0.268, 0.258], [0.43, 0.425, 0.40], [0.50, 0.41, 0.29], [0.30, 0.135, 0.09], [0.135, 0.20, 0.062], [0.085, 0.092, 0.036], [0.36, 0.25, 0.145], [0.33, 0.315, 0.28], [0.05, 0.172, 0.098]];
  const LAY = [0, LAYER.asphalt, LAYER.pavers, LAYER.slabs, LAYER.slabs, LAYER.pavers, LAYER.grass, LAYER.grass, LAYER.sand, LAYER.yard, LAYER.asphalt], REP = [1, 4.4, 1.5, 2.1, 1.7, 1.5, 2.4, 1.6, 3.2, 3.1, 2.2];
  function groundMat(tc, ta, ox, oy) { const m = new ctx.Lit({ color: 0xffffff }); m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, matU, ctx.groundU, { tCls: { value: tc }, tAng: { value: ta }, uO: { value: new THREE.Vector2(ox, oy) } });
    sh.vertexShader = 'varying vec3 vSW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vSW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = `varying vec3 vSW; uniform sampler2D uGMap, tCls, tAng; uniform float uGOn; uniform vec2 uO; ${MAT_GLSL} vec3 sNr = vec3(0.0, 0.0, 0.88);
      const vec3 GC[11] = vec3[11](${COL.map((c) => `vec3(${c.map((v) => v.toFixed(4)).join(',')})`).join(',')}); const float GL[11] = float[11](${LAY.map((v) => v.toFixed(1)).join(',')}); const float GR[11] = float[11](${REP.map((v) => v.toFixed(2)).join(',')});
      float sAA(vec2 q){ return 1.0 - smoothstep(0.22, 0.6, max(fwidth(q.x), fwidth(q.y))); }
      int cAt(ivec2 p){ return int(texelFetch(tCls, clamp(p, ivec2(0), ivec2(${TS - 1})), 0).r * 255.0 + 0.5); }
    ` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 p = vSW.xz, g = vec2(p.x - uO.x, p.y + uO.y); float px = max(length(dFdx(p)), length(dFdy(p))), nr = 1.0 - smoothstep(0.5, 2.0, px);
        ivec2 i = ivec2(floor(g)); vec2 f = fract(g) - 0.5;
        int k = cAt(i), k2 = k; float b = 1.0, b2 = 0.0; if (px < 1.5) { float w[11], ws = 0.0; for (int a = 0; a < 11; a++) w[a] = 0.0; for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { vec2 q = vec2(float(x), float(y)) - f; float t = max(0.0, 1.0 - dot(q, q) / 5.3); t *= t; w[cAt(i + ivec2(x, y))] += t; ws += t; } for (int a = 0; a < 11; a++) w[a] /= ws; // a wide round filter over the metre squares, so that a joint at any angle runs straight
          b = -1.0; b2 = -1.0; for (int a = 0; a < 11; a++) { if (w[a] > b) { b2 = b; k2 = k; b = w[a]; k = a; } else if (w[a] > b2) { b2 = w[a]; k2 = a; } } if (b2 < 0.0001) k2 = k; }
        if (k == 0) discard;
        float an = texelFetch(tAng, clamp(ivec2(g / 8.0), ivec2(0), ivec2(${TS / 8 - 1})), 0).r * 255.0 / 32.0 * 3.14159265, ca = cos(an), sa = sin(an); vec2 r = vec2(p.x * ca - p.y * sa, p.x * sa + p.y * ca);
        vec3 col = GC[k]; float big = (mV(p * 0.31) - 0.5) * 0.6 + (mV(p * 0.07 + 3.7) - 0.5) * 0.4, det1 = big * 0.22;
        bool pav = k == 2 || k == 3 || k == 4 || k == 5; vec2 uv = pav ? r : p;
        if (pav) { vec2 cell = k == 2 || k == 5 ? vec2(0.2, 0.1) : k == 3 ? vec2(0.6, 0.4) : vec2(0.4, 0.4); vec2 u = r / cell; u.x += 0.5 * mod(floor(u.y), 2.0); vec2 h = fract(u); float aa = sAA(u), jn = 1.0 - smoothstep(0.0, cell.y < 0.2 ? 0.09 : 0.03, min(min(h.x, 1.0 - h.x) * (cell.x / cell.y), min(h.y, 1.0 - h.y)));
          det1 += ((mH(floor(u)) - 0.5) * (cell.y < 0.2 ? 0.26 : 0.14) - jn * 0.32) * aa; det1 -= 0.10 * smoothstep(0.55, 0.8, mV(p * 0.7 + 4.0)); }
        else if (k == 7) { float s = smoothstep(0.42, 0.62, mV(p * 0.9 + 7.0)); col = mix(col, vec3(0.17, 0.115, 0.065), s * 0.75); det1 += (mV(p * 7.0) - 0.5) * 0.5 * sAA(p * 7.0); }
        else if (k == 6) { col = mix(col, col * vec3(1.3, 1.08, 0.75), smoothstep(0.5, 0.8, mV(p * 0.23 + 2.0)) * 0.6); }
        else if (k == 1) { det1 -= step(0.63, mV(p * 0.16 + 11.0)) * 0.08; }
        vec2 gq = vec2((p.x + 6144.0) / 12288.0, (7680.0 - p.y) / 13824.0); vec4 gm = texture2D(uGMap, gq); float lg = dot(gm.rgb, vec3(0.3, 0.55, 0.15)), lc = dot(col, vec3(0.3, 0.55, 0.15));
        if (uGOn > 0.5 && gm.a > 0.5) { float bare = k == 8 || k == 9 ? 0.4 : 1.0; col = mix(col * clamp(mix(1.0, lg / max(lc, 0.01), 0.35 * bare), 0.72, 1.3), gm.rgb * 1.18, bare * (0.12 + 0.6 * (1.0 - nr))); } // the brightness of the real place, and from far off its colour
        col *= 1.0 + det1;
        bool so = k == 6 || k == 7 || k == 8, so2 = k2 == 6 || k2 == 7 || k2 == 8; if (b2 > 0.0 && so != so2 && k2 != 0 && k != 9 && k2 != 9 && k != 1 && k2 != 1) { float gp = b - b2, wd = 0.16; col = mix(col, vec3(0.42, 0.41, 0.38), (1.0 - smoothstep(wd - fwidth(gp), wd + fwidth(gp) * 0.5, gp)) * (so ? 0.0 : 1.0) * nr); } // an edging stone between paving and planting
        vec3 det; mSample(GL[k], uv / GR[k], !pav, det, sNr); if (pav) sNr.xy = vec2(sNr.x * ca + sNr.y * sa, -sNr.x * sa + sNr.y * ca); diffuseColor.rgb = col * det; }`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize((viewMatrix * vec4(normalize(vec3(sNr.x, 1.0, -sNr.y)), 0.0)).xyz);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(sNr.z, 0.45, 1.0);'); }; m.customProgramCacheKey = () => 'gndtile'; return m; }
  const plane = new THREE.PlaneGeometry(TS, TS); plane.rotateX(-Math.PI / 2);
  async function load(k, i, j) { const t = { m: null, used: 0 }; tiles.set(k, t); try { const im = await createImageBitmap(await (await fetch(`gnd/${i}_${j}.webp${ctx.v || ''}`)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), H = TS + TS / 8, cv = document.createElement('canvas'); cv.width = TS; cv.height = H; const x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); im.close(); const d = x.getImageData(0, 0, TS, H).data, c = new Uint8Array(TS * TS), a = new Uint8Array(TS * TS / 64), A = TS / 8;
      cv.width = cv.height = 0; // Release the decoded tile canvas before the next request.
      for (let q = 0; q < c.length; q++) c[q] = Math.round(d[q * 4] / 20); for (let y = 0; y < A; y++) for (let u = 0; u < A; u++) a[y * A + u] = Math.round(d[((TS + y) * TS + u) * 4] / 4);
      const tx = (b, n) => { const t = new THREE.DataTexture(b, n, n, THREE.RedFormat); t.unpackAlignment = 1; t.needsUpdate = true; return t; }; const o = new THREE.Mesh(plane, groundMat(tx(c, TS), tx(a, A), i * TS, (j + 1) * TS)); o.position.set((i + 0.5) * TS, 0, -(j + 0.5) * TS); o.receiveShadow = true; o.userData.kind = 'area'; o.userData.noPhoto = true; o.raycast = () => {}; ctx.flatLayer(o, 0.085); o.userData.cls = c; ctx.world.add(o); t.m = o; live++; } catch (e) { console.warn('ground tile', k, e); } }
  function tick(x, y, dist) { kerbs3(x, y, dist < 260); const R = ctx.lowq ? 500 : Math.min(3200, 900 + dist * 1.2); let job = null, jd = 1e9; const on = !ctx.lowq || dist < 900; for (const k of idx) { const [i, j] = k.split('_').map(Number), dx = Math.max(0, Math.abs(x - (i + 0.5) * TS) - TS / 2), dy = Math.max(0, Math.abs(y - (j + 0.5) * TS) - TS / 2), d = Math.hypot(dx, dy), t = tiles.get(k); if (t && t.m) t.m.visible = on && d < R * 1.2; else if (!t && on && d < R && d < jd) { jd = d; job = [k, i, j]; } } if (job) load(...job); }
  function drawStops() {
    for (const args of stopsToDraw) ctx.quad(S.mark,...args);
    stopsToDraw.length = 0;
  }
  return { paint, zebra, drawStops, get kerbMaterial() { return kerbMaterial; }, K, hide, bikes, zebras, bikeways, busLanes, boulevards, mids, kerb3: () => kerb3, gap(g, f) { ctx.gap = g; ctx.flat = f; }, lots, yards, arcade, roadsNear, road, has: (i) => K.has(i), kerbOff, parkOff, kerbMax, clear, line, onStreet, crossing, signals, finish, tick, tiles, count: () => ({ streets: K.size, tiles: live }), covers: (x, y) => idx.has(Math.floor(x / TS) + '_' + Math.floor(y / TS)), at(x, y) { const i = Math.floor(x / TS), j = Math.floor(y / TS), t = tiles.get(i + '_' + j); return t && t.m ? t.m.userData.cls[(TS - 1 - Math.floor(y - j * TS)) * TS + Math.floor(x - i * TS)] : 0; } };
}
