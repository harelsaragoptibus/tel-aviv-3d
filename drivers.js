import {driverField, reportAt as target, advanceReport, lineDistance} from './driver-field.mjs?v=143';
import {waitForPlan} from './driver-cadence.mjs?v=143';
import { tramPath } from './tram-path.mjs?v=143';
import {boarding} from './boarding.mjs?v=143';
// A driver for every live bus and tram. Its path is a chain of directed road edges, its state is a place on its own lane line and a
// speed, and the place only ever grows. The feed gives the target: ahead, it drives faster; behind, it slows down and waits. A vehicle
// owns the ground up to where it can stop, so two never touch. Logic only: nothing is drawn here. Map metres, x east, y north.
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), AX = 3.6; // half the distance between the axles
const VMAX = { motorway: 25, trunk: 22, motorway_link: 16, trunk_link: 14, primary: 15, secondary: 14, tertiary: 13, residential: 9, living_street: 6, service: 7, unclassified: 11, busway: 15 };
const BIG = new Set(['trunk', 'primary', 'secondary', 'tertiary', 'primary_link', 'secondary_link', 'tertiary_link']); // streets whose crossings are kept clear
const B_CLAIM = 2.4, B_SOFT = 1.3, ACC = 1.4;
export function createDrivers(c) { // { gx, gy, ea, eb, ed, ec, ew, elanes, classes, nearEdges, bodyFits, axis(x, y, yaw), level(r, x, y, yaw), shapes, seen(x, y), light(x, y, yaw) }
  const { gx, gy, ea, eb, ed } = c, stats = { matched: 0, ms: 0, relocated: 0, jammed: 0, lost: 0, badPose: 0, poses: 0, against: new Map() };
  const from = (d) => (d & 1 ? eb[d >> 1] : ea[d >> 1]), to = (d) => (d & 1 ? ea[d >> 1] : eb[d >> 1]), len = (d) => Math.hypot(gx[to(d)] - gx[from(d)], gy[to(d)] - gy[from(d)]) || 0.01;
  const dir = (d) => { const L = len(d); return [(gx[to(d)] - gx[from(d)]) / L, (gy[to(d)] - gy[from(d)]) / L]; }, illegal = (d) => (d & 1) === 1 && !!ed[d >> 1];

  const {depth,solid,walls,clearFootprint}=driverField(c);
  const B = [[6, 1.3], [6, -1.3], [3, 1.3], [3, -1.3], [0, 1.3], [0, -1.3], [-3, 1.3], [-3, -1.3], [-6, 1.3], [-6, -1.3]];
  const wheels = [[AX, 1.15], [AX, -1.15], [-AX, 1.15], [-AX, -1.15]];
  const fits = (x, y, w) => { const k = Math.cos(w), q = Math.sin(w), check = !clearFootprint(x,y); for (let i=0;i<10;i++) { const u=6-3*(i>>1),l=(i&1)?-1.3:1.3,px = x + k * u - q * l, py = y + q * u + k * l; if (depth(px, py,0) < 0 || (check && solid(px, py))) return false; } return !woody(x, y) || c.trunk(x, y, w) > 0.45; };
  const wood = new Map(), woody = (x, y) => { const i = Math.floor(x / 8), j = Math.floor(y / 8), k = i * 100003 + j; let a = wood.get(k); if (a === undefined) wood.set(k, (a = c.treeNear(i * 8 + 4, j * 8 + 4, 13.5) < 13.4)); return a; }; // is there a trunk within reach of a bus that stands in this square of 8 m

  // ---- the path of a line, from the row of places snapShape (app.js) laid along its roads: small steps back are dropped, every stretch knows its edge.
  // Where the row turns round or leaps, a new piece begins. O: rows [x, y, place on the published route]
  function pieces(O) { const out = []; let p = null; const open = () => (p = { X: [], Y: [], E: [], V: [], U: [], L: 0 }), shut = () => { if (p && p.L > 5) out.push(p); }; open();
    for (const [x, y, u] of O) { const n = p.X.length; if (!n) { p.X.push(x); p.Y.push(y); p.E.push(-1); p.V.push(0); p.U.push([u, 0]); continue; } const dx = x - p.X[n - 1], dy = y - p.Y[n - 1], l = Math.hypot(dx, dy); if (l < 0.3) { p.U.push([u, p.L]); continue; }
      if (n > 1) { const ax = p.X[n - 1] - p.X[n - 2], ay = p.Y[n - 1] - p.Y[n - 2], cs = (dx * ax + dy * ay) / l / Math.hypot(ax, ay); if (cs < -0.3 && l < 14) { p.back = (p.back || 0) + 1; if (p.back < 5) { p.U.push([u, p.L]); continue; } } if (cs < -0.3 || l > 45) { shut(); open(); p.X.push(x); p.Y.push(y); p.E.push(-1); p.V.push(0); p.U.push([u, 0]); continue; } }
      p.back = 0; p.X.push(x); p.Y.push(y); p.L += l; p.V.push(p.L); p.U.push([u, p.L]); let b = -1, bs = 1e9; const mx = x - dx / 2, my = y - dy / 2; for (const q of c.nearEdges(mx, my, 9)) { const cs = (q.dx * dx + q.dy * dy) / l, k = q.d + 10 * (1 - Math.abs(cs)); if (k < bs) { bs = k; b = 2 * q.e + (cs < 0 ? 1 : 0); } } p.E.push(b < 0 ? p.E[p.E.length - 1] : b); }
    shut(); for (const p of out) { legal(p); round(p); } return out; }
  // the published line drawn over the wrong half of a divided road: where the right half runs beside it, the path moves over
  function legal(p) { const n = p.X.length; for (let i = 1; i < n; i++) { if (p.E[i] < 0 || !illegal(p.E[i])) continue; let j = i; while (j + 1 < n && p.E[j + 1] >= 0 && illegal(p.E[j + 1])) j++; if (p.V[j] - p.V[i - 1] > 25) { const N = [], w = []; let ok = 0; for (let k = i; k <= j; k++) { const l = p.V[k] - p.V[k - 1] || 1, dx = (p.X[k] - p.X[k - 1]) / l, dy = (p.Y[k] - p.Y[k - 1]) / l; let b = null; for (const q of c.nearEdges(p.X[k], p.Y[k], 24)) { const cs = q.dx * dx + q.dy * dy, e = 2 * q.e + (cs < 0 ? 1 : 0); if (Math.abs(cs) < 0.85 || illegal(e) || !VMAX[c.classes[c.ec[q.e]]] || (q.px - p.X[k]) * dx + (q.py - p.Y[k]) * dy < -3) continue; const g = q.d + (c.classes[c.ec[q.e]] === 'service' ? 8 : 0); if (!b || g < b.g) b = { x: q.px, y: q.py, e, g }; } if (b) ok++; N.push(b); }
        if (ok > N.length * 0.7) { N.forEach((b, q) => { if (b) { p.X[i + q] = b.x; p.Y[i + q] = b.y; p.E[i + q] = b.e; } }); stats.moved = (stats.moved || 0) + 1; p.dirty = true; } } i = j; }
    if (p.dirty) { const V = [0]; for (let k = 1; k < n; k++) V.push(V[k - 1] + Math.max(0.01, Math.hypot(p.X[k] - p.X[k - 1], p.Y[k] - p.Y[k - 1]))); for (const u of p.U) { const k = cell(p, u[1], 1), f = (u[1] - p.V[k - 1]) / (p.V[k] - p.V[k - 1] || 1); u[1] = V[k - 1] + (V[k] - V[k - 1]) * f; } p.V = V; p.L = V[n - 1]; } }
  // what still runs against a one-way street (a roundabout the published line cuts across) goes the legal way round, if there is one that is not a detour
  // A published line can also cut straight across a block between two
  // correctly oriented streets. Check the chord, not just its end edges.
  function needsRoute(p, i) {
    if (p.E[i] >= 0 && illegal(p.E[i])) return true;
    const length = p.V[i] - p.V[i - 1];
    if (length < 5) return false;
    const steps = Math.ceil(length / 3);
    for (let j = 1; j < steps; j++) {
      const x = p.X[i - 1] + (p.X[i] - p.X[i - 1]) * j / steps;
      const y = p.Y[i - 1] + (p.Y[i] - p.Y[i - 1]) * j / steps;
      if (depth(x, y) < -.3) return true;
    }
    return false;
  }
  function round(p) { for (let i = 1, g = 0; i < p.X.length && g < 60; i++) { if (!needsRoute(p, i)) continue; let j = i, last = i; while (j + 1 < p.X.length && p.V[j + 1] - p.V[last] < 14) { j++; if (needsRoute(p, j)) last = j; } g++; const a = i - 1, b = Math.min(p.X.length - 1, last + 1); if (p.V[b] - p.V[a] < 3) { i = last; continue; }
      const spot = (k, w) => { const m = Math.max(1, w ? Math.min(k + 1, p.X.length - 1) : k), l = p.V[m] - p.V[m - 1] || 1, dx = (p.X[m] - p.X[m - 1]) / l, dy = (p.Y[m] - p.Y[m - 1]) / l; let z = null; for (const q of c.nearEdges(p.X[k], p.Y[k], 16)) { const cs = q.dx * dx + q.dy * dy, e = 2 * q.e + (cs < 0 ? 1 : 0); if (illegal(e) || !VMAX[c.classes[c.ec[q.e]]]) continue; const h = q.d + 14 * (1 - Math.abs(cs)); if (!z || h < z.h) z = { e: q.e, t: q.t, px: q.px, py: q.py, h }; } return z; };
      let ok = false; for (const [s0, s1] of [[0, 0], [1, 1], [3, 3], [6, 6], [10, 10]]) { const u = Math.max(0, a - s0), v = Math.min(p.X.length - 1, b + s1), A = spot(u, 0), Z = spot(v, 1); if (!A || !Z) continue; const r = c.route(A, Z, true), D = p.V[v] - p.V[u]; if (!r || r.cost > D * 1.9 + 55) continue; const X = [], Y = [], E = []; r.pts.forEach(([x, y], k) => { const n = X.length; if (n && Math.hypot(x - X[n - 1], y - Y[n - 1]) < 0.3) return; X.push(x); Y.push(y); const q = r.segE[Math.min(k - 1, r.segE.length - 1)] ?? A.e, dx = n ? x - X[n - 1] : 0, dy = n ? y - Y[n - 1] : 0; E.push(2 * q + ((gx[eb[q]] - gx[ea[q]]) * dx + (gy[eb[q]] - gy[ea[q]]) * dy < 0 ? 1 : 0)); }); if (X.length < 2 || E.some((e, k) => k && illegal(e))) continue; E[0] = p.E[u];
        let turn = false; const pt = (k) => (k < u ? [p.X[k], p.Y[k]] : null), before = pt(u - 1); if (before && (X[1] - X[0]) * (X[0] - before[0]) + (Y[1] - Y[0]) * (Y[0] - before[1]) < 0) turn = true; if (v + 1 < p.X.length) { const n = X.length - 1; if ((X[n] - X[n - 1]) * (p.X[v + 1] - X[n]) + (Y[n] - Y[n - 1]) * (p.Y[v + 1] - Y[n]) < 0) turn = true; } if (turn) continue;
        const v0 = p.V[u], v1 = p.V[v], n = v - u + 1; p.X.splice(u, n, ...X); p.Y.splice(u, n, ...Y); p.E.splice(u, n, ...E); const V = [0]; for (let k = 1; k < p.X.length; k++) V.push(V[k - 1] + Math.max(0.01, Math.hypot(p.X[k] - p.X[k - 1], p.Y[k] - p.Y[k - 1]))); const w1 = V[u + X.length - 1], w0 = V[u]; for (const q of p.U) q[1] = q[1] <= v0 ? Math.min(q[1], w0) : q[1] >= v1 ? q[1] - v1 + w1 : w0 + (w1 - w0) * (q[1] - v0) / (v1 - v0 || 1); p.V = V; p.L = V[V.length - 1]; stats.rounded = (stats.rounded || 0) + 1; ok = true; i = u + X.length - 1; break; }
      if (!ok) { stats.stillAgainst = (stats.stillAgainst || 0) + 1; i = last; } } }
  const interp = (U, v, a, b) => { let lo = 0, hi = U.length - 1; if (v <= U[0][a]) return U[0][b] + 0; if (v >= U[hi][a]) return U[hi][b]; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (U[m][a] <= v) lo = m; else hi = m; } const p = U[lo], q = U[hi]; return p[b] + (q[b] - p[b]) * (v - p[a]) / (q[a] - p[a] || 1); };
  function shapePath(S) { if (S.path) return S.path; const t0 = performance.now(), q = c.snap(S); S.path = pieces(q.pts.map((p, i) => [p[0], p[1], q.cum[i]])); stats.matched++; stats.ms += performance.now() - t0; return S.path; }

  // a line met for the first time takes long to lay along its roads: a little in each picture
  const laid = (r) => { const S = r.rt && r.rt.sh >= 0 && c.shapes[r.rt.sh]; return budgetless || !S || !S.pts || r.rail || r.offRoute || !!S.path || !!c.snap(S, until); };

  // ---- the feed as a target: the place of every report along the path. It never runs back, and nobody flies
  function ride(r) { // -> { pieces, T: [[t, piece, v]] } ; made again only when a report has come in
    const count = r.p.length, last = r.p[count - 1].t, shape = r.rt ? r.rt.sh : -1;
    const key = r.dk;
    if (key && key.count === count && key.last === last && key.shape === shape) return r.dt;
    r.dk = {count, last, shape};
    const S = r.rt && r.rt.sh >= 0 && c.shapes[r.rt.sh]; let P = null, own = false;
    if (S && S.pts && S.pts.length > 1 && !r.offRoute) { P = r.rail ? rails(S) : shapePath(S); }
    let T = P && P.length ? track(r, P, S) : null; if (T && T.off > r.p.length / 2 && r.p.length > 2) { r.offRoute = true; T = null; } // not on its published route
    if (!T && !r.rail) { own = true; const L = c.legs(r), O = []; let w = 0; L.forEach((l, i) => l.pts.forEach((p, k) => { if (k || !i) O.push([p[0], p[1], w + l.cum[k]]); if (k === l.pts.length - 1) w += l.cum[k]; })); P = pieces(O); T = P.length ? track(r, P, S) : null; }
    return (r.dt = T ? { P, T: T.list, own, off: T.off, now: {}, lead: {} } : null); }
  function rails(S) { if (S.path) return S.path;
    const mapped=tramPath(S,c.tramTracks);
    if (mapped) return (S.path=mapped);
    const X = [], Y = [], V = [0]; S.pts.forEach(([x, y]) => { const n = X.length; if (n && Math.hypot(x - X[n - 1], y - Y[n - 1]) < 0.05) return; X.push(x); Y.push(y); if (n) V.push(V[n - 1] + Math.hypot(x - X[n - 1], y - Y[n - 1])); }); const L = V[V.length - 1]; return (S.path = [{ X, Y, E: X.map(() => -1), V, L, U: [[0, 0], [S.len, L]] }]); }
  function spots(P, x, y, R) { // every place on the pieces that passes within R of a point: the nearest of each passage
    const o = []; P.forEach((p, i) => { let b = null, out = 0; for (let k = 1; k < p.X.length; k++) { const ax = p.X[k - 1], ay = p.Y[k - 1], dx = p.X[k] - ax, dy = p.Y[k] - ay, q = dx * dx + dy * dy || 1e-9, l = Math.sqrt(q); if (Math.abs(ax - x) > R + l || Math.abs(ay - y) > R + l) { out += l; if (b && out > 40) { o.push(b); b = null; } continue; } const u = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / q)), d = Math.hypot(ax + dx * u - x, ay + dy * u - y); if (d > R) { out += l; if (b && out > 40) { o.push(b); b = null; } continue; } out = 0; if (!b || d < b.d) b = { i, v: p.V[k - 1] + l * u, d, ux: dx / l, uy: dy / l }; } if (b) o.push(b); }); return o; }
  function track(r, P, S) { let A = null, off = 0; const base = []; let sum = 0; for (const p of P) { base.push(sum); sum += p.L + 30; }
    for (const p of r.p) { const mv = p.v > 5, hx = Math.sin(p.b * Math.PI / 180), hy = Math.cos(p.b * Math.PI / 180), C = spots(P, p.x, p.y, 60); if (!C.length) { off++; continue; } const N = []; for (const q of C) { const w = base[q.i] + q.v, own = (q.d / 12) ** 2 + (mv ? 3 * (1 - (q.ux * hx + q.uy * hy)) : 0); if (!A) { N.push({ w, q, t: p.t, g: own, prev: null }); continue; } let b = null; for (const a of A) { const dt = Math.max(1, p.t - a.t), d = w - a.w, vv = d / dt, D = Math.hypot(p.x - a.x, p.y - a.y), g = a.g + own + (d < 0 ? Math.min(40, -d / 8) : 0) + Math.max(0, vv - 24) * 4 + Math.max(0, d - D * 1.8 - 80) / 40; if (!b || g < b.g) b = { w: Math.max(w, a.w), q, t: p.t, g, prev: a }; } N.push(b); } for (const n of N) { n.x = p.x; n.y = p.y; } A = N; }
    if (!A) return null; let z = A.reduce((a, b) => (b.g < a.g ? b : a)); const list = []; for (; z; z = z.prev) list.unshift([z.t, z.w]); if (list.length < 2) return null; list.base = base; return { list, off }; } // [time, metres along all pieces]
  const piece = (R, w) => { let i = R.P.length - 1; while (i > 0 && R.T.base[i] > w) i--; return [i, Math.min(R.P[i].L, w - R.T.base[i])]; };

  // ---- the lane line: samples a metre apart, grown ahead of the vehicle, never changed under it or before its feet
  const cell = (p, v, k) => { const V = p.V, n = V.length - 1; if (k > 1 || n < 9) { while (k < n && V[k] < v) k++; return k; } let lo = 1, hi = n; while (lo < hi) { const m = (lo + hi) >> 1; if (V[m] < v) lo = m + 1; else hi = m; } return lo; };
  function lateral(e, lane) { if (e < 0) return 0; const q = e >> 1, w = ew(q), L = Math.max(1, c.elanes[q] || 1), per = ed[q] ? L : Math.max(1, L >> 1), lw = ed[q] ? w / L : w / 2 / per, lim = Math.max(0, w / 2 - 1.45); if (lane && per < 2) return Math.max(ed[q] ? -lim : 0, Math.min(lim, w / 2 - lw / 2) - 2.9); return Math.max(-lim, Math.min(lim, w / 2 - lw / 2 - Math.min(lane, per - 1) * lw)); }
  const ew = (q) => c.ew[q] || 7, roomy = (q) => { const w = ew(q), L = Math.max(1, c.elanes[q] || 1); return ed[q] ? (L > 1 || w >= 5.8 ? 2 : 0) : L > 3 || w / 2 >= 5.7 ? 2 : w >= 5.8 ? 1 : 0; }; // is there room beside a standing bus on its own half of the road
  function onOffset(q,i,Q){
    const radius = Math.abs(q.off) - .25;
    if (Math.abs(q.off) < .3) return true;
    const last = Math.min(Q.length-1,i+16);
    for (let j=Math.max(0,i-16); j<=last; j++) {
      const dx = Q[j].cx-q.x, dy = Q[j].cy-q.y;
      if (Math.abs(dx) >= radius || Math.abs(dy) >= radius) continue;
      if (Math.hypot(dx,dy) < radius) return false;
    }
    return true;
  }
  // A probe inspects only the presence of a surviving sample. Every
  // array used for geometry must still run the complete offset filter.
  function raw(p, v0, v1, lane, off = null, probe = false) {
    const Q = []; let k = cell(p, Math.max(0, v0), 1); const slew = off == null ? 0.09 : 0.2; for (let v = v0; v <= v1; v += 1) { const u = Math.max(0, Math.min(p.L, v)); k = cell(p, u, k); const l = p.V[k] - p.V[k - 1] || 1, dx = (p.X[k] - p.X[k - 1]) / l, dy = (p.Y[k] - p.Y[k - 1]) / l, f = (u - p.V[k - 1]) + (v - u), o = lateral(p.E[k], lane); off = off == null ? o : off + Math.max(-slew, Math.min(slew, o - off)); Q.push({ cx: p.X[k - 1] + dx * f, cy: p.Y[k - 1] + dy * f, x: p.X[k - 1] + dx * f + dy * off, y: p.Y[k - 1] + dy * f - dx * off, off, v });
      // Once 16 future samples exist this point's entire test window is
      // fixed. The first pass may only be asking whether the line ends.
      if(probe && Q.length>=17){
        const i=Q.length-17;
        if(onOffset(Q[i],i,Q))return Q;
      }
    }
    if(probe){
      for(let i=Math.max(0,Q.length-16);i<Q.length;i++)if(onOffset(Q[i],i,Q))return Q;
      return [];
    }
    return Q.filter(onOffset);
  }
  function even(F) { const R = [F[0]]; let rest = 0; for (let i = 1; i < F.length; i++) { const a = F[i - 1], b = F[i], l = Math.hypot(b.x - a.x, b.y - a.y); let s = 1 - rest; while (s <= l) { const u = s / l; R.push({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, v: a.v + (b.v - a.v) * u }); s += 1; } rest = l - (s - 1); } return R; }
  // Match the interpolated axle positions in poseAt, including after smoothing.
  const pose = (F, i) => {
    const a = F[i+3], b = F[i+4], c = F[i-3], d = F[i-4], u = AX-3;
    const x = a.x + (b.x-a.x)*u, y = a.y + (b.y-a.y)*u;
    const X = c.x + (d.x-c.x)*u, Y = c.y + (d.y-c.y)*u;
    return [(x+X)/2, (y+Y)/2, Math.atan2(y-Y,x-X)];
  };
  function smooth(F, i0, i1, n) { for (let it = 0; it < n; it++) { let px = F[i0 - 1].x, py = F[i0 - 1].y; for (let i = i0; i < i1; i++) { const x = F[i].x, y = F[i].y, q = F[i + 1]; F[i].x = x * 0.5 + (px + q.x) * 0.25; F[i].y = y * 0.5 + (py + q.y) * 0.25; px = x; py = y; } } }
  let budgetless = false, until = 0; const amiss = (F, fix) => { let m = 0; for (let i = Math.max(4, fix + 1); i < F.length - 4; i++) { const p = pose(F, i); if (!fits(p[0], p[1], p[2])) m++; } return m; };
  function shape(F, fix, p) { // where a corner still does not fit, it is tried nearer the centre line, on it, and swung out wide; the way with the fewest faults is taken
    if(!p || (!budgetless && performance.now() >= until-3.5))return shape1(F,fix);
    const G = F.map((q) => ({ ...q })); shape1(F, fix); let m = amiss(F, fix); if (!m || !(budgetless || (performance.now() < until - 3.5 && c.seen(F[fix].x, F[fix].y)))) return F; let best = F; // A weight above 1 reflects the path past the centre line into oncoming traffic.
    for (const k of [0.5, 1, -0.6]) { const H = G.map((q, i) => { if (i <= fix) return { ...q }; const w = k * Math.min(1, (i - fix) / 12, (F.length - 1 - i) / 6), j = cell(p, q.v, 1), l = p.V[j] - p.V[j - 1] || 1, u = Math.max(0, Math.min(1, (q.v - p.V[j - 1]) / l)), cx = p.X[j - 1] + (p.X[j] - p.X[j - 1]) * u, cy = p.Y[j - 1] + (p.Y[j] - p.Y[j - 1]) * u; return { x: q.x + (cx - q.x) * w, y: q.y + (cy - q.y) * w, v: q.v }; }); shape1(H, fix); const z = amiss(H, fix); if (z < m) { m = z; best = H; if (!z) break; } } if (best !== F) for (let i = 0; i < F.length; i++) F[i] = best[i]; if (m) stats.tight = (stats.tight || 0) + 1; return F; }
  function shape1(F, fix) { // F[0..fix] stays as it is
    const n = F.length - 1; if (n - fix < 4) return F; for (let i = Math.max(1, fix + 1); i < n; i++) { const a = F[Math.max(0, i - 5)], b = F[i], d = F[Math.min(n, i + 5)], t = Math.abs(wrap(Math.atan2(d.y - b.y, d.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x))); if (t > 0.12) { let j = i; while (j < n - 1 && j < i + 6) j++; smooth(F, Math.max(fix + 1, i - 14), Math.min(n, j + 14), 30); i = j; } }
    const miss = (x, y, check) => (check && solid(x, y) ? 4 : 0) + Math.max(0, 0.13 - depth(x, y,.13)); // how far a corner of the body hangs over the kerb
    const cost = (x, y, w, k, q, out) => {
      const check = !clearFootprint(x,y);
      let f=0,b=0;
      for(let j=0;j<10;j++){
        const u=6-3*(j>>1),l=(j&1)?-1.3:1.3;
        const m = miss(x + k * u - q * l, y + q * u + k * l, check); if (!m) continue; if (u > 0) f += m; else if (u < 0) b += m; else { f += m / 2; b += m / 2; } } const t = woody(x, y) ? Math.max(0, 0.5 - c.trunk(x, y, w)) : 0; out[0]=f+t;out[1]=b+t;return out; };
    let todo = null, a0 = n, a1 = 0; for (let i = Math.max(4, fix + 1); i < n - 3; i++) { const p = pose(F, i); if (fits(p[0], p[1], p[2])) continue; a0 = Math.min(a0, i); a1 = Math.max(a1, i); todo = todo || new Uint8Array(n + 1); for (let q = Math.max(fix + 1, i - 9); q <= Math.min(n - 1, i + 9); q++) todo[q] = 1; }
    if (todo) { const center=[0,0],left=[0,0],right=[0,0], G = new Float32Array(n + 1), W = new Float32Array(n + 1), rest = new Uint8Array(n + 1); for (let it = 0; it < 30; it++) { const lo = Math.max(fix + 1, a0 - 12 - it), hi = Math.min(n, a1 + 13 + it); let bad = 0; G.fill(0); W.fill(0); for (let i = Math.max(4, lo); i < Math.min(n - 3, hi); i++) { if (!todo[i] || rest[i] > it) continue; const p = pose(F, i), k = -Math.sin(p[2]), q = Math.cos(p[2]), z = cost(p[0],p[1],p[2],q,-k,center); if (z[0] + z[1] < 0.001) { rest[i] = it + 3; continue; } bad++; const o = 0.3, l = cost(p[0] + k * o, p[1] + q * o, p[2],q,-k,left), r = cost(p[0] - k * o, p[1] - q * o, p[2],q,-k,right);
        for (let e=0;e<2;e++) { const m=e?i-4:i+4, g = Math.max(-0.35, Math.min(0.35, (r[e] - l[e]) * 0.8)); if (!g) continue; for (let j = Math.max(fix + 1, m - 5); j <= Math.min(n - 1, m + 5); j++) { const w = 1 - Math.abs(j - m) / 6; G[j] += g * w; W[j] += w; todo[j] = 1; } } }
      if (!bad) break; for (let i = lo; i < hi; i++) if (W[i]) { const a = F[i - 1], b = F[i + 1], l = Math.hypot(b.x - a.x, b.y - a.y) || 1, g = G[i] / Math.max(1, W[i]); F[i].x -= (b.y - a.y) / l * g; F[i].y += (b.x - a.x) / l * g; } for (let i = Math.max(1, lo); i < hi; i++) if (todo[i]) { const e = i; while (i < hi - 1 && todo[i + 1]) i++; smooth(F, e, i + 1, 2); } } }
    for (let it = 0; it < 4; it++) { let bad = 0; for (let i = Math.max(5, fix + 1); i < n - 4; i++) { const a = F[i - 4], b = F[i], f = F[i + 4]; if (Math.abs(wrap(Math.atan2(f.y - b.y, f.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x))) < 0.62) continue; bad++; smooth(F, Math.max(fix + 1, i - 9), Math.min(n, i + 10), 14); i += 5; } if (!bad) break; } // nothing turns tighter than about 6.5 m
    return F; }
  // the vehicle's own line: d.F samples, d.i0 = number of the first, d.s its place (metres, sample number)
  // Minimise the worst intrusion as well as its duration. Counting rejected
  // poses alone can prefer a short cut across a kerb to a shallow overhang.
  function clearance(F, i, edges, long) {
    const [x, y, yaw] = pose(F, i), dx = Math.cos(yaw), dy = Math.sin(yaw);
    let worst = 0;
    for (const [u, v] of B) {
      const a = x + u * dx - v * dy, b = y + u * dy + v * dx;
      worst = Math.max(worst, .04 - depth(a, b, .04), solid(a, b) || solid(a + .25 * Math.sign(v) * -dy, b + .25 * Math.sign(v) * dx) ? 5 : 0);
    }
    // The wheel contacts lie between the outline samples. Give an axle
    // crossing a kerb more weight than a corner swinging past it.
    let wheel = 0;
    if (!long) for (const [u, v] of wheels) {
      const a = x + u * dx - v * dy, b = y + u * dy + v * dx;
      wheel = Math.max(wheel, .15 - depth(a, b, .15));
    }
    // Avoid swinging into an opposing lane to clear a corner. At junctions
    // a matching through lane takes precedence over a crossing street.
    let conflict = 0, legal = Infinity;
    for (const { e, dx: ux, dy: uy, length } of edges) {
      const dot = dx * ux + dy * uy;
      if (Math.abs(dot) < .72) continue;
      // Each trial moves both the body and its heading. Project again
      // onto the finite segment rather than using the initial snap point.
      const rx = x - gx[ea[e]], ry = y - gy[ea[e]];
      const along = Math.max(0, Math.min(length, rx * ux + ry * uy));
      const ax = rx - ux * along, ay = ry - uy * along;
      const distance = Math.hypot(ax, ay), width = ew(e) / 2;
      const side = (rx * uy - ry * ux) * Math.sign(dot);
      if (ed[e] ? dot > 0 : side >= -.9) {
        legal = Math.min(legal, Math.max(0, distance - width + .25) + 2 * Math.max(0, .85 - Math.abs(dot)));
      } else if (distance < width) {
        const intrusion = ed[e] ? width - distance : Math.min(-.9 - side, width - distance);
        conflict = Math.max(conflict, Math.min(intrusion + .35, 5 * (Math.abs(dot) - .72) + .4));
      }
    }
    return worst + 1.5 * wheel + Math.min(conflict, legal);
  }

  function refine(F, fixed, long) {
    // Move each axle's path independently, blending back into the original
    // lane over one wheelbase. Check all poses affected by each trial.
    const lo = Math.max(4, fixed - 3), hi = F.length - 5;
    const misses = new Float32Array(F.length);
    const edges = [];
    for (let i = lo; i <= hi; i++) {
      edges[i] = c.nearEdges(F[i].x, F[i].y, 7).filter(q => VMAX[c.classes[c.ec[q.e]]]);
      for (const edge of edges[i]) edge.length = len(edge.e * 2);
      misses[i] = clearance(F, i, edges[i], long);
    }
    const loss = e => e * (e + .1) * (long ? 1 : 1 + Math.max(0, e - .4));
    for (const step of long ? [.7, .35, .16] : [.95, .65, .38, .22, .1]) {
      for (let i = lo; i <= hi; i++) {
        if (misses[i] < .01 || misses[i] < misses[i - 1] || misses[i] < misses[i + 1]) continue;
        for (const center of long ? [i - 4, i + 4] : [i, i - 4, i + 4]) {
          if (center <= fixed || center >= F.length - 1) continue;
          const a = F[center - 1], b = F[center + 1];
          const angle = Math.atan2(b.y - a.y, b.x - a.x);
          const start = Math.max(fixed + 1, center - 7), end = Math.min(F.length - 2, center + 7);
          const left = Math.max(lo, start - 4), right = Math.min(hi, end + 4);
          const nx = -Math.sin(angle), ny = Math.cos(angle);
          const move = amount => {
            for (let j = start; j <= end; j++) {
              const taper = Math.min(1, (j - fixed) / 5, (F.length - 1 - j) / 5);
              const w = amount * taper * (.5 + .5 * Math.cos(Math.PI * (j - center) / 8));
              F[j].x += w * nx;
              F[j].y += w * ny;
            }
          };
          let best = 0, shift = 0;
          for (let j = left; j <= right; j++) best += loss(misses[j]);
          for (const delta of [step, -step]) {
            move(delta);
            let cost = .03 * step * step;
            for (let j = left; j <= right && cost < best; j++) cost += loss(clearance(F, j, edges[j], long));
            move(-delta);
            if (cost < best) { best = cost; shift = delta; }
          }
          if (!shift) continue;
          move(shift);
          for (let j = left; j <= right; j++) misses[j] = clearance(F, j, edges[j], long);
        }
        i += 3;
      }
    }
  }
  // A turn that clears both rigid axles may still sweep the tail across
  // the inside kerb. Replay the renderer's passive hinge along the path,
  // including the approach so its angle carries into the next bend.
  function sweep(F, fixed) {
    const joint = {};
    let loss = 0, worst = 0, peak = -1, frame = 0;
    for (let i = 4; i < F.length - 4; i++) {
      const [x, y, yaw] = pose(F, i);
      c.hinge(joint, x, y, yaw, frame++);
      if (i < fixed - 3) continue;
      const dx = Math.cos(joint.angle), dy = Math.sin(joint.angle);
      let miss = 0;
      for (const u of [-3, 0, 3]) for (const v of [-1.25, 1.25]) {
        const a = joint.ax + u * dx - v * dy, b = joint.ay + u * dy + v * dx;
        miss = Math.max(miss, .1 - depth(a, b, .1), solid(a, b) ? 4 : 0);
      }
      if (miss > worst) { worst = miss; peak = i; }
      loss += miss * miss;
      const ux = Math.cos(yaw), uy = Math.sin(yaw);
      for (const [u, v] of B) {
        const a = x + u * ux - v * uy, b = y + u * uy + v * ux;
        const over = Math.max(0, .05 - depth(a, b, .05), solid(a, b) ? 4 : 0);
        loss += over * over;
      }
    }
    return { loss: loss + worst * worst, worst, peak };
  }

  function fitTrailer(F, fixed) {
    let best = sweep(F, fixed);
    for (const step of [.9, .65, .4, .2]) {
      if (best.worst < .08) break;
      const peak = best.peak;
      // The hinge is behind the cab. Shape the approach as well as the exit.
      for (const center of [peak - 10, peak - 5, peak, peak + 5]) {
        if (center <= fixed || center >= F.length - 1) continue;
        const a = F[center - 1], b = F[center + 1];
        const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        const nx = (a.y - b.y) / len, ny = (b.x - a.x) / len;
        const shift = amount => {
          for (let i = Math.max(fixed + 1, center - 9); i <= Math.min(F.length - 2, center + 9); i++) {
            const taper = Math.min(1, (i - fixed) / 6, (F.length - 1 - i) / 6);
            const offset = amount * taper * (.5 + .5 * Math.cos(Math.PI * (i - center) / 10));
            F[i].x += nx * offset;
            F[i].y += ny * offset;
          }
        };
        let chosen = 0;
        for (const amount of [step, -step]) {
          shift(amount);
          const trial = sweep(F, fixed);
          shift(-amount);
          if (trial.loss + .05 * step * step < best.loss) { best = trial; chosen = amount; }
        }
        if (chosen) shift(chosen);
      }
    }
  }
  function grow(d, R, now) { const end = d.i0 + d.F.length - 1; const need = 45 + d.v * 6.5 + (d.more || 0); if (d.done || (!now && end - d.s > need)) return; const p = R.P[d.pc], v0 = d.F.length ? d.F[d.F.length - 1].v : d.v0; if (v0 >= p.L - 0.5) { d.done = true; return; }
    const v1 = Math.min(p.L, v0 + (d.F.length > 1 ? 45 : 75) + d.v * 2); if (d.rail) { const G = raw(p, Math.ceil(v0 + 0.01), v1, 0); if (!G.length) { d.done = true; return; } d.F.push(...even([d.F[d.F.length - 1], ...G]).slice(1)); return; }
    const last = d.F.length - 1;
    const keep = now ? last : Math.max(0, Math.min(last, Math.ceil(d.end - d.i0) + 8));
    const back = Math.max(keep, d.F.length - 40);
    const side = d.swing ? offAt(p, d.F[last]) : null;
    d.swing = false;
    const reuse = side == null && back === last;
    const G = raw(p, d.F[last].v + 1, v1, d.lane, null, !reuse);
    if (!G.length) { d.done = true; return; }
    d.F.length = back + 1;
    const H = (reuse ? G : raw(p, d.F[back].v + 1, v1, d.lane, side)).filter((q) => q.v > d.F[back].v + 0.5); const a = d.F[back], b = d.F[Math.max(0, back - 1)]; while (H.length > 2 && (H[0].x - a.x) * (a.x - b.x) + (H[0].y - a.y) * (a.y - b.y) < 0) H.shift(); if (!H.length) { d.done = true; return; } const N = even([a, ...H]), F = d.F.slice(Math.max(0, back - 20), back).concat(N), fx = Math.min(20, back); shape(F, fx, p);
    // Smoothing changes arc length. Recheck the actual metre-spaced path
    // before reserving it, keeping the already claimed prefix fixed.
    const path = F.slice(0, fx).concat(even(F.slice(fx)));
    if (budgetless || performance.now() < until) {
      // Even a bus entirely on asphalt can cut into opposing traffic.
      const turn = path.some((q, i) => i >= 4 && i + 4 < path.length &&
        Math.hypot(path[i - 4].x + path[i + 4].x - 2 * q.x, path[i - 4].y + path[i + 4].y - 2 * q.y) > .5);
      if ((!d.long && turn) || amiss(path, fx)) refine(path, fx, d.long);
    }
    // Out of sight the rear section is fitted only while there is time left in the frame.
    if (d.long && c.hinge && (budgetless || performance.now() < until || c.seen(path[fx].x, path[fx].y))) {
      fitTrailer(path, fx);
      // The solver changes arc length. Check the same axle spacing the
      // driver will use, retaining the approach across planning windows.
      const spaced = even(path.slice(fx));
      path.splice(fx, path.length - fx, ...spaced);
      if (sweep(path, fx).worst > .3) fitTrailer(path, fx);
    }
    if (c.ramp) c.ramp(d.r, path, fx);
    const E = even(path.slice(fx)); d.F.length = back; d.F.push(...E);
    // A folded match can send both axle samples to the same point,
    // flipping the body through 180 degrees in a single step. End this
    // leg before the cusp and let the normal route reacquisition take over.
    for (let i = Math.max(8,back+1); i < d.F.length; i++) {
      const a = d.F[i-8], b = d.F[i];
      if ((a.x-b.x)**2 + (a.y-b.y)**2 < 16) {
        d.F.length = i;
        d.done = true;
        break;
      }
    }
  }
  const offAt = (p, f) => { const k = cell(p, f.v, 1), l = p.V[k] - p.V[k - 1] || 1, dx = (p.X[k] - p.X[k - 1]) / l, dy = (p.Y[k] - p.Y[k - 1]) / l; return (f.x - p.X[k - 1]) * dy - (f.y - p.Y[k - 1]) * dx; };
  const at = (d, s) => { const i = Math.max(0, Math.min(d.F.length - 1, s - d.i0)), k = Math.min(d.F.length - 2, Math.floor(i)), u = i - k, a = d.F[k], b = d.F[k + 1]; return [a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u, a.v + (b.v - a.v) * u]; };
  // Distant drivers advance in batches. Spread each batch over the intervening
  // displayed frames, along the same path, without extrapolating past a stop.
  function display(d,dt) {
    if (d.drawS == null || d.drawS > d.s) d.drawS = d.s;
    if (d.goalS !== d.s) {
      d.goalS = d.s;
      d.smoothing = d.leave ? 0 : d.planPeriod || 0;
    }
    // A camera move or the last report can change the update cadence.
    // Consume any outstanding distance without jumping to the new pose.
    const previous = d.drawS;
    if (d.s > d.drawS) {
      const advance = (d.s-d.drawS)*dt/Math.max(dt,d.smoothing||0);
      d.drawS += Math.min(advance,dt*(d.rail ? 20 : 32));
      d.smoothing=Math.max(0,(d.smoothing||0)-dt);
    }
    if (d.drawS === d.s) return d.out.p;
    const p = poseAt(d, d.drawS, d.displayPose ??= [0,0,0]);
    // A distant bus plans several frames together. Near a wall the intermediate
    // pose can clip a corner even though the reserved pose has cleared it.
    // Finish the step early only within the ordinary per-frame speed limit.
    if (!d.rail && !d.hide && d.s - previous <= 32 * dt && walls(p[0], p[1], d)) {
      const dx = Math.cos(p[2]), dy = Math.sin(p[2]);
      if (occupied(p,dx,dy,false)) {
        d.drawS = d.s;
        return d.out.p;
      }
    }
    return p;
  }
  // Both axles use the same clamped interpolation as at(). Only the
  // resulting pose escapes. Skip the two intermediate arrays, and the
  // route coordinate when all that is needed is the pose.
  function poseAt(d, s, result) {
    const F = d.F, n = F.length - 1, h = d.rail ? 8 : AX;
    const i = Math.max(0, Math.min(n, s + h - d.i0)), j = Math.max(0, Math.min(n, s - h - d.i0));
    const k = Math.min(n - 1, Math.floor(i)), l = Math.min(n - 1, Math.floor(j));
    const a = F[k], b = F[k+1], u = i - k, c = F[l], e = F[l+1], v = j - l;
    const x = a.x + (b.x - a.x) * u, y = a.y + (b.y - a.y) * u;
    const X = c.x + (e.x - c.x) * v, Y = c.y + (e.y - c.y) * v;
    if (!result) return [(x+X)/2,(y+Y)/2,Math.atan2(y-Y,x-X)];
    result[0] = (x+X)/2;
    result[1] = (y+Y)/2;
    result[2] = Math.atan2(y-Y,x-X);
    return result;
  }
  function routePosition(d) {
    const F = d.F, i = Math.max(0, Math.min(F.length - 1, d.s - d.i0));
    const k = Math.min(F.length - 2, Math.floor(i)), a = F[k], b = F[k+1];
    return a.v + (b.v - a.v) * (i - k);
  }

  // Keep the edge bracket on the driver. A feed replacement or a
  // position before the last interval falls back to the same lower bound.
  function currentEdge(d) {
    const p = d.R.P[d.pc], V = p.V, v = routePosition(d);
    let k = d.edgeIndex;
    if (!(k > 0 && k < V.length && (k === 1 || V[k-1] < v) && v <= V[k])) {
      k = cell(p,v,1);
      d.edgeIndex = k;
    }
    return p.E[k];
  }

  // ---- driving
  const start = (P, v, lane) => { const k = cell(P, v, 1), l = P.V[k] - P.V[k - 1] || 1, dx = (P.X[k] - P.X[k - 1]) / l, dy = (P.Y[k] - P.Y[k - 1]) / l, u = v - P.V[k - 1], o = lateral(P.E[k], lane); return { x: P.X[k - 1] + dx * u + dy * o, y: P.Y[k - 1] + dy * u - dx * o, v }; };
  const CELL = 24, grid = new Map(), gk = (x, y) => Math.floor(x / CELL) * 100003 + Math.floor(y / CELL), coach = [0], articulated = [0,-9], tram = [-11,0,11], HL = (d, o) => (d.rail ? 5.5 : o ? 3 : 6); // an articulated bus reaches six metres further back
  const hits = (a, b, f, l) => { const dx = b[0] - a[0], dy = b[1] - a[1]; if (dx * dx + dy * dy > (13 + f) ** 2 + 60) return false; if (Math.abs(a[3] - b[3]) > 3) return false; const A = Math.cos(a[2]), B = Math.sin(a[2]), C = Math.cos(b[2]), D = Math.sin(b[2]), k = Math.abs(A * C + B * D), q = Math.abs(A * D - B * C), h = a[4] + f, w = 1.28 + l, H = b[4], W = b[5]; return Math.abs(dx * A + dy * B) <= h + H * k + W * q && Math.abs(dy * A - dx * B) <= w + H * q + W * k && Math.abs(dx * C + dy * D) <= H + h * k + w * q && Math.abs(dy * C - dx * D) <= W + h * q + w * k; };
  const put = (b) => { const k = gk(b[0], b[1]); let a = grid.get(k); if (!a) grid.set(k, (a = [])); a.push(b); b[8] = a; }, take = (b) => { const a = b[8], i = a ? a.indexOf(b) : -1; if (i < 0) return; const z = a.pop(); if (i < a.length) a[i] = z; b[8] = null; }; // the ground that is taken: a box stays in its square until its vehicle moves
  const all = new Set(), join = (r, d) => { r.drv = d; all.add(d); d.B = boxes(d, d.s); d.bs = d.s; for (const b of d.B) put(b); }, drop = (r, t) => { const d = r.drv; r.drv = null; if (!d) return; for (const b of d.B) take(b); for (const b of d.C) take(b); d.B = []; d.C = []; all.delete(d); if (t != null) r.back = t + 1; };
  // A vehicle keeps its own occupied boxes. Collision probes use a
  // separate set and only transfer the final, cleared set to the grid.
  const carB = [], probe = [];
  function boxes(d,s,out = []) {
    const offsets = d.rail ? tram : d.long ? articulated : coach;
    out.length = offsets.length;
    for (let i=0; i<offsets.length; i++) {
      const o = offsets[i], b = poseAt(d,s+o,out[i]);
      b[3] = d.under ? -9 : c.level(d.r,b[0],b[1],b[2]);
      b[4] = HL(d,o);
      b[5] = 1.28;
      b[6] = d;
      b[7] = s;
      out[i] = b;
    }
    return out;
  }
  function occupied(p,k,u,cached){
    if(cached && clearFootprint(p[0],p[1]))return false;
    for(let i=0;i<10;i++){
      const f=6-3*(i>>1),l=(i&1)?-1.3:1.3;
      const x=p[0]+k*f-u*l, y=p[1]+u*f+k*l;
      if(cached ? solid(x,y) : c.solid(x,y))return true;
    }
    return false;
  }
  function free(d,s,f=.9,l=.12) {
    for (const a of boxes(d,s,probe)) {
      for (let i=-1; i<=1; i++) for (let j=-1; j<=1; j++) {
        const occupants = grid.get(gk(a[0]+i*CELL,a[1]+j*CELL));
        if (!occupants) continue;
        for (const b of occupants) {
          const other = b[6];
          if (other === d || (other.car && (d.carWait > 8 || d.rail))) continue;
          if (d.rail && other.rail && Math.cos(a[2]-b[2]) < 0) continue;
          const gap = d.wide && other.v < .5 && !other.rail && Math.cos(a[2]-b[2]) > .7 ? 18 : f;
          if (hits(a,b,gap,l)) {
            d.by = other;
            return false;
          }
        }
      }
    }
    return true;
  }
  const ZG = new Map(), zebras = (x, y) => { const o = []; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const z of ZG.get((Math.floor(x / 16) + i) * 100003 + Math.floor(y / 16) + j) || []) o.push(z); return o; }; for (const z of c.zebras || []) { const k = Math.floor(z.x / 16) * 100003 + Math.floor(z.y / 16); (ZG.get(k) || ZG.set(k, []).get(k)).push(z); } // nor on a pedestrian crossing
  const crossing = (d, i) => { const q = d.F[i]; if (q.j !== undefined) return q.j; const p = poseAt(d, d.i0 + i), k = Math.cos(p[2]), u = Math.sin(p[2]); q.j = 0; if (!d.rail) for (const n of c.nearEdges(p[0], p[1], 20)) { const cs = Math.abs(n.dx * k + n.dy * u), cl = c.classes[c.ec[n.e]]; if (cs > 0.8 || !BIG.has(cl)) continue; const f = (n.px - p[0]) * k + (n.py - p[1]) * u, l = (n.py - p[1]) * k - (n.px - p[0]) * u, h = ew(n.e) / 2; if (f < 6.4 + h && f > -6.4 - h - (d.long ? 6 : 0) && Math.abs(l) < h + 2 && Math.abs(c.lev(n.px, n.py, Math.atan2(n.dy, n.dx)) - c.lev(p[0], p[1], p[2])) < 3) { q.j = 1; break; } } if (!q.j && !d.rail) for (const z of zebras(p[0], p[1])) { const f = (z.x - p[0]) * k + (z.y - p[1]) * u, l = (z.y - p[1]) * k - (z.x - p[0]) * u; if (f < 7.8 && f > -7.8 - (d.long ? 6 : 0) && Math.abs(l) < (z.w || 7) / 2 + 0.5) { q.j = 1; break; } } return q.j; }; // on the ground of a crossing street nobody waits
  function stopsOf(r, R) { if (R.stops) return R.stops; R.stops = []; if (!R.own && r.rt && r.rt.sd) for (const sd of r.rt.sd) R.P.forEach((p, i) => { const U = p.U; if (sd >= U[0][0] - 1 && sd <= U[U.length - 1][0] + 1) R.stops.push(R.T.base[i] + interp(U, sd, 0, 1)); }); R.stops.sort((a, b) => a - b); return R.stops; }
  const place = (d) => d.R.T.base[d.pc] + routePosition(d);
  const why = (stats.no = {}); let who = null; const no = (k) => { why[k] = (why[k] || 0) + 1; who.no = k; return null; };
  function enter(r, R, w) { // a vehicle appears where the feed has it, standing free of all others
    who = r; let [pc, v] = piece(R, w); const P = R.P[pc]; if (P.L < 26) return no('short'); const long = !r.rail && !!(c.long && c.long(r)); v = Math.max(long ? 20 : 14, Math.min(P.L - 14, v)); const back = r.rail ? 24 : long ? 20 : 12, v0 = Math.max(0, v - back), d = {
      // Drivers use the same fields whether a new line starts on a
      // straight or at a crossing. Keep the hot records uniform.
      r,R,pc,v0,lane:0,rail:!!r.rail,long,F:[],i0:0,s:0,end:0,v:0,C:[],B:[],
      wait:0,carWait:0,dwell:0,next:0,age:0,a:0,bs:-1,stop:0,more:0,
      at:false,back:0,brake:false,by:null,done:false,gap:0,red:0,eye:0,
      far:0,hide:false,into:false,leave:false,lim:'',look:0,mark:0,near:false,
      out:null,swing:false,under:false,why:'',wide:false,ask:0,
      drawS:null,goalS:null,smoothing:0,saved:0,planPeriod:0,planLeft:0,
      edgeIndex:-1,alongIndex:-1,wallWindow:null,origin:null,displayPose:null,eyePose:null
    }; if (r.rail && v0 < 1 && P.L < 60) return no('short'); const K = r.prep; if (K && K.R === R && K.pc === pc && Math.abs(K.w - v) < 8) { if (!free(K.d, K.d.s, 2, 0.3)) return no('taken'); r.prep = null; return K.d; }
    d.F = [start(P, v0, 0)]; d.end = -9; grow(d, R); d.s = d.end = Math.min(v - v0, d.F.length - 6); if (d.F.length < 20) return no('line'); if (!r.rail) { let ok = false; for (const o of [0, 3, -3, 6, 10, 15, 21, 28]) if (d.s + o > (long ? 13 : 4) && d.s + o < d.F.length - 6 && fits(...poseAt(d, d.s + o))) { d.s += o; ok = true; break; } if (!ok) return no('fit'); d.end = d.s; } const p = poseAt(d, d.s); if (r.rail) d.under = c.under(p[0], p[1]); const W = place(d); d.stop = stopsOf(r, R).findIndex((x) => x > W + 4); if (d.stop < 0) d.stop = 1e9; if (!free(d, d.s, 2, 0.3)) { r.prep = { R, pc, w: v, d }; return no('taken'); } return d; }
  function follow(d, R) { // the reports have changed: the same path, or a new one that is joined ahead of the vehicle
    if (R === d.R) return true; const same = R.P === d.R.P; if (same) { d.R = R; return true; } const q = poseAt(d, Math.max(d.end, d.s)), i = Math.min(d.F.length - 1, Math.max(4, Math.ceil(d.end - d.i0) + 8)), f = d.F[i], S = spots(R.P, f.x, f.y, 7).filter((z) => z.ux * Math.cos(q[2]) + z.uy * Math.sin(q[2]) > 0.8).sort((a, b) => a.d - b.d)[0]; if (!S) return false;
    const dv = S.v - f.v; d.F.length = i + 1; for (const z of d.F) z.v += dv; d.pc = S.i; d.R = R; d.done = false; d.stop = 1e9; return true; }
  function lane(d, n) { const k = Math.ceil(d.end - d.i0) + 6; if (d.lane === n || k + 10 >= d.F.length) return; d.lane = n; d.F.length = k; d.done = false; d.swing = true; grow(d, d.R, true); stats.passes = (stats.passes || 0) + (n ? 1 : 0); }
  const passable = (d) => { if (d.lane || d.rail) return false; for (let u = 2; u < 48; u += 5) { const i = Math.floor(d.s - d.i0) + u; if (i >= d.F.length - 5) break; if (crossing(d, i)) return false; } /* not on or before a crossing */ const p = d.R.P[d.pc], v = at(d, d.s)[2]; // Pass only with enough space on our side for the whole manoeuvre.
    for (let k = cell(p, v, 1); k < p.V.length; k++) {
      if (p.E[k] < 0 || roomy(p.E[k] >> 1) !== 2) return false;
      if (p.V[k] > v + 45) break;
    }
    return true;
  };
  function extend(d, lim) { const goal = Math.min(lim, d.s + d.v * d.v / (2 * B_CLAIM) + d.v * 1.3 + 6); d.why = ''; d.by = null; let g = 0; while (d.end < goal && g++ < 30) { const max = d.i0 + d.F.length - (d.rail ? 26 : 10); let q = Math.min(d.end + 2, max); if (q <= d.end + 0.01) { d.why = 'end'; return; } if (crossing(d, Math.min(d.F.length - 1, Math.floor(q - d.i0)))) { const p = poseAt(d, d.end); if (!c.go(p[0], p[1], p[2]) && d.red < 70) { d.why = 'red'; return; } while (q < max && crossing(d, Math.floor(q - d.i0))) q += 1; if (q > max - 1 && !d.done) { d.more = Math.min(160, (d.more || 0) + 30); grow(d, d.R); return; } } /* the whole crossing, and room behind it, or none of it */
      for (let z = d.end + 1; ; z += 2) { const e = Math.min(z, q); if (!free(d, e)) { d.why = d.by && d.by.car ? 'car' : 'bus'; return; } if (e >= q) break; } for (let z = d.end + 2; z < q; z += 3) for (const b of boxes(d, z)) { put(b); d.C.push(b); }
      // The last successful free() above tested exactly q. All of its
      // boxes already contain the sampled deck level and axle pose.
      for (const b of probe) { put(b); d.C.push(b); }
      probe.length = 0;
      d.end = q; } }
  const CAR = { car: true }; let turn = 0, unread = 0; const list = [], active = [], idle = [], hash = (n) => { const v = Math.sin(n * 12.9898) * 43758.5453; return v - Math.floor(v); };
  const wait=boarding(c);
  function step(rides, t, dt0, budget = 7) { // -> [{ r, d, p: [x, y, yaw], ... }] of this frame
    until = performance.now() + budget;
    const T0 = performance.now();
    list.length = 0;
    if (++turn % 40 === 0) for (const d of all) if (d.mark < turn - 40) drop(d.r);
    const first = unread > 0;
    unread = 0;
    budgetless = budget > 1e6;
    active.length = idle.length = 0;
    let index=0;
    wait.begin(turn);
    for (const r of rides) {
      const p = r.p, z = r.drv;
      index++;
      // A final feed sample is held for 75 seconds. Its expiry, unlike
      // motion planning, is checked on every frame, including skipped ones.
      if (p.length < 2 || t < p[0].t || t > p[p.length-1].t+75) {
        if(z)drop(r,t);
        continue;
      }
      if(!z && budget<1e6){wait.offer(r,t,index);continue;}
      if(z?.out) {
        const {p:pose}=z.out;
        const dist2=c.distance2?c.distance2(pose[0],pose[1]):0;
        if(waitForPlan(z,r.id,dist2,budgetless||z.rail||z.leave||c.focused?.(r),dt0)) {
          z.mark=turn;
          z.saved=(z.saved||0)+dt0;
          idle.push(z);
          continue;
        }
      }
      if (r.dk == null) { const nearby = c.seen(p[0].x, p[0].y); if (nearby) unread++; if (performance.now() > until || (first && !nearby && budget < 1e6) || !laid(r)) continue; } /* what lies before the camera comes first */ const R = ride(r); if (!R) { if (r.drv) drop(r, t); continue; } let d = r.drv; if (d && !d.leave && !follow(d, R)) { d.leave = true; stats.lost++; } /* it leaves on its old path */
      if (!d && t < (r.back || 0)) continue;
      advanceReport(R.T, t, R.now);
      active.push(r);
    }
    const queue=wait.pending();
    let written=0,full=false;
    for(const r of queue){
      const key=r.dk;
      // Map a fresh route before claims take the rest of the budget.
      // Cached plans are cheap enough to offer until the entry cutoff.
      if(!key || key.count!==r.p.length || key.last!==r.p[r.p.length-1].t ||
        key.shape!==(r.rt?r.rt.sh:-1)){
        if(full)continue;
        if(performance.now()>until){full=true;continue;}
        if(!laid(r))continue;
      }
      if(ride(r))queue[written++]=r;
    }
    queue.length=written;
    for (const b of carB) take(b);
    let numCars = 0;
    if (c.cars) for (const a of c.cars()) {
      const b = carB[numCars] ??= [0,0,0,0,0,0,CAR,0,null];
      b[0] = a.x; b[1] = a.y; b[2] = a.yaw;
      b[3] = c.lev(a.x,a.y,a.yaw);
      b[4] = a.hl; b[5] = a.hw;
      put(b);
      numCars++;
    }
    carB.length = numCars;
    for (const z of idle) list.push(z.out);
    for (const r of active) { const d = r.drv; if (!d) continue; d.mark = turn; if (d.C.length && d.C[0][7] <= d.s) { let k = 0; while (k < d.C.length && d.C[k][7] <= d.s) take(d.C[k++]); d.C.splice(0, k); } if (d.bs !== d.s) { for (const b of d.B) take(b); boxes(d, d.s, d.B); d.bs = d.s; for (const b of d.B) put(b); } }
    // ride() owns r.dt until a new packet arrives. No need to pack a
    // fresh [ride, route, target] tuple per driver per frame.
    // Refresh the reservation grid before adding new vehicles. Routes
    // in the deterministic replay retain their original feed order.
    for(let i=-queue.length;i<active.length;i++){
      if(i<0 && performance.now()>until+3){i=-1;continue;}
      const r=i<0?queue[queue.length+i]:active[i];
      const R = r.dt, T = R.now;
      if(i<0)advanceReport(R.T,t,T);
      let d = r.drv; const dt = Math.min(0.25, dt0 + ((d && d.saved) || 0)); if (d) d.saved = Math.max(0,(d.saved||0)+dt0-dt); if (!d) { if (t < (r.back || 0) || performance.now() > until + 3) continue; d = enter(r, R, T.w + [0, 0, -16, 16, -30, 30][(r.tries || 0) % 6]); if (!d) { r.back = t + (r.no === 'taken' ? 0.4 : 6); r.tries = (r.tries || 0) + 1; continue; } r.tries = 0; join(r, d); d.mark = turn; }
      d.age += dt; const W = d.R === R && !d.leave ? place(d) : 0, gap = d.leave ? 0 : T.w - W, lead = d.leave ? 0 : advanceReport(R.T, t + (d.v < 0.5 ? 6 : 2), R.lead).w - W, /* who stands sets off in time to be there */ p0 = poseAt(d, d.s, d.origin ??= [0,0,0]), seen = c.seen(p0[0], p0[1]); d.gap = gap; d.near = seen; grow(d, d.R);
      d.far = gap > 420 || gap < -260 ? (d.far || 0) + dt : 0; if (d.why === 'end' && d.done && d.v < 0.2 && gap > 20) d.far += 10 * dt; const shutIn = d.wait > (seen ? 20 : 5) && gap > (seen ? 40 : 25); if (d.far > (seen ? 25 : 2) || shutIn) { if (shutIn) stats[seen ? 'jammedSeen' : 'jammed'] = (stats[seen ? 'jammedSeen' : 'jammed'] || 0) + 1; d.leave = true; } // hopelessly away from the truth, or shut in: it leaves here and comes back at its place
      if (d.leave) { d.a -= dt / 0.7; if (d.a <= 0 || !seen) { drop(r, t); stats.relocated++; continue; } } else if (d.into && !d.hide) d.a = Math.max(0.02, d.a - dt / 0.7); else d.a = Math.min(1, d.a + (seen ? dt / 0.7 : 1));
      const e = currentEdge(d), q = e >> 1; let vm = d.rail ? 16 : Math.min(27, Math.max((VMAX[c.classes[c.ec[q]]] || 11) * (gap > 40 ? 1.2 : 1), T.v * 1.3)) /* the feed itself shows how fast it goes here */, want = Math.max(0, Math.min(vm, T.v + gap / 2.4)); if (d.v < 0.3 ? !(lead > 7) : want < 1.3 && gap < 4) want = 0; else if (d.v < 0.3) want = Math.max(want, 4); // it stands or it drives, it does not creep
      let lim = 1e9; const S = stopsOf(r, R); if (!d.leave && d.stop < S.length) { const ds = S[d.stop] - W; if (ds < -3) { d.stop++; d.dwell = 0; } else if (gap < 25 && T.v < 7.5 && ds < 160) { lim = d.s + ds; if (ds < 1.2 && d.v < 0.4) { d.dwell += dt; want = 0; d.at = true; if ((d.dwell > 4 + 4 * hash(r.id + d.stop) && gap > -6) || gap > 25) { d.stop++; d.dwell = 0; } } else if (want > 0 || ds < 45) want = Math.max(want, 3); } } // it calls at its stops, unless it is late
      if (d.more && !crossing(d, Math.min(d.F.length - 1, Math.floor(d.end - d.i0) + 2))) d.more = 0; if (want > 0 && (d.v > 0.2 || !d.why || (d.ask = (d.ask || 0) - dt) < 0)) { extend(d, lim); d.ask = 0.1; } /* who stands asks for more road ten times a second */ const room = Math.max(0, Math.min(d.end, lim) - d.s); let vt = Math.min(want, Math.sqrt(2 * (d.end < lim ? 2.2 : B_SOFT) * room)); for (let k = 0; k < 34; k += 3) { const i = Math.floor(d.s - d.i0) + k; if (i + 5 >= d.F.length || i < 5) break; const b = d.F[i]; let w = b.k; if (w === undefined) { const a = d.F[i - 4], f = d.F[i + 4]; w = b.k = Math.abs(wrap(Math.atan2(f.y - b.y, f.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x))) / 4; } if (w > 0.02) vt = Math.min(vt, Math.sqrt(1.8 / w + 2 * B_SOFT * Math.max(0, k - 2))); }
      d.lim = want < vm - 0.5 ? 'want' : vt < want - 0.5 ? (Math.sqrt(2 * (d.end < lim ? 2.2 : B_SOFT) * room) < want - 0.5 ? 'room' : 'bend') : 'top'; const v0 = d.v; d.v = vt > d.v ? Math.min(vt, d.v + ACC * dt) : Math.max(vt, d.v - (vt < d.v - 2 ? 2.4 : 1.6) * dt); if (d.v < 0.05 && vt < 0.1) d.v = 0; { const s1 = Math.min(Math.max(d.s, d.end), d.s + d.v * dt); d.v = Math.min(d.v, (s1 - d.s) / dt + 0.5); d.s = s1; } d.brake = d.v < v0 - 0.2 * dt || d.v === 0; const held = want > 0 && d.v < 0.2; d.wait = held && d.why !== 'red' ? d.wait + dt : 0; d.red = held && d.why === 'red' ? (d.red || 0) + dt : 0; d.carWait = d.why === 'car' && d.v < 1 ? d.carWait + dt : d.carWait > 8 && d.v > 0 ? d.carWait - dt : 0;
      if (!d.rail && !d.leave && (d.look = (d.look || 0) - dt) < 0) { d.look = 0.7; const B = d.by; d.wide = lead > 9 && passable(d) && !(d.stop < S.length && S[d.stop] - W < 40 && gap < 25); if (d.wide && B && !B.car && B.v < 0.5 && !B.rail && d.why === 'bus') { lane(d, 1); d.wide = false; } else if (d.lane && !B && d.s > (d.back || 0)) lane(d, 0); if (B) d.back = d.s + 45; } // past a bus that stands, where there is a second lane
      while (d.s - d.i0 > 90) { d.F.splice(0, 40); d.i0 += 40; } const p = poseAt(d, d.s, d.out?.p); if (d.rail) d.under = c.under(p[0], p[1]); else { const k = Math.cos(p[2]), u = Math.sin(p[2]); d.hide = depth(p[0], p[1],-.5) < -0.5 || (walls(p[0], p[1], d) && occupied(p,k,u,false)); if (d.hide) d.a = 0; else if (!d.leave && (d.eye = (d.eye || 0) - dt) < 0) { d.eye = 0.15; const e = poseAt(d, d.s + 2 + d.v * 0.8, d.eyePose ??= [0,0,0]), g = Math.cos(e[2]), h = Math.sin(e[2]); d.into = depth(e[0], e[1],-.5) < -0.5 || occupied(e,g,h,true); } } /* in the bus station, under a house, or where the map has no road it drives on unseen */ const w = place(d), U = d.R.P[d.pc].U, sA = d.R.own ? null : lineDistance(d,U, w - d.R.T.base[d.pc]); { const o = d.out || (d.out = { r, d, p, s: {} }), S = o.s; o.p = p; S.x = S.cx = p[0]; S.y = S.cy = p[1]; S.yaw = p[2]; S.dx = Math.cos(p[2]); S.dy = Math.sin(p[2]); S.e = q; S.kmh = Math.round(d.v * 3.6); S.last = T.last ?? r.p[r.p.length - 1].t; S.sAlong = sA; S.alpha = d.a; S.brake = d.brake; list.push(o); } }
    stats.stepMs = (stats.stepMs || 0) * 0.98 + (performance.now() - T0) * 0.02; return list; }
  function ahead(r, t) { // where it will be in t seconds
    const d = r.drv; if (!d) return null; if (!d.fc || d.fc.s !== d.s) { let s = d.s, v = d.v, out = [s], g = d.gap || 0; const S = d.R.stops || [], W = place(d), T = d.gap > 60 ? 13 : 9; let ds = d.stop < S.length && g < 25 ? S[d.stop] - W : 1e9, hold = d.dwell ? Math.max(0, 9 - d.dwell) : 9; for (let k = 0; k < 33; k++) { const room = Math.min(ds, 1e9) - (s - d.s); if (d.why === 'red' && v < 0.3 && k < 2) { out.push(s); continue; } if (room < 1.5 && hold > 0) { v = 0; hold--; } else v = Math.min(v + ACC, T, room > 1.5 ? Math.sqrt(2 * B_SOFT * room) : T); s = Math.min(s + v, d.i0 + d.F.length - 6); out.push(s); } d.fc = { s: d.s, out }; }
    const i = Math.min(32, Math.floor(t)), a = d.fc.out[i], b = d.fc.out[Math.min(33, i + 1)] ?? a; return poseAt(d, a + (b - a) * (t - i)); }
  return { display, stats, shapePath, illegal, ride, target, piece, grow, poseAt, at, lateral, step, ahead, place, reset() { grid.clear(); all.clear(); probe.length = carB.length = active.length = idle.length = 0; } };
}

// a vehicle that leaves or comes back dissolves in a fine pattern of dots: the instanced attribute aFade (1 = there, 0 = gone) on every material of the bus
export function fading(mat) { const was = mat.onBeforeCompile, own = Object.prototype.hasOwnProperty.call(mat, 'customProgramCacheKey') ? mat.customProgramCacheKey : null; mat.onBeforeCompile = function (sh, r) { was.call(this, sh, r); sh.vertexShader = 'attribute float aFade; varying float vFade;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vFade = aFade;');
    sh.fragmentShader = 'varying float vFade;\n' + sh.fragmentShader.replace('void main() {', 'void main() {\n if (vFade < 0.995) { vec2 fq = floor(gl_FragCoord.xy); if (fract(52.9829189 * fract(dot(fq, vec2(0.06711056, 0.00583715)))) >= vFade) discard; }'); }; mat.customProgramCacheKey = function () { return (own ? own.call(this) : 'plain') + '|fade'; }; return mat; }
