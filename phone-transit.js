// The transit side of the phone edition, without three.js and without a page: reading the packed lines, laying live
// reports onto a line's driving lane, and the timetable of movement between two reports. Runs in phone-bus-worker.js
// (or on the page where workers are missing) and in bench/phone-transit.test.mjs.

// ---- packed columns: a JSON head, then every column split into its low, middle and high bytes (they pack well)
export function pack(head, cols) {
  const names = Object.keys(cols), meta = names.map((k) => { let m = 0; for (const v of cols[k]) { if (!(v >= 0) || v !== Math.floor(v)) throw Error(`column ${k}: ${v}`); if (v > m) m = v; } return [k, cols[k].length, m > 0xffffff ? 4 : m > 0xffff ? 3 : m > 255 ? 2 : 1]; });
  const h = new TextEncoder().encode(JSON.stringify({ ...head, cols: meta })), size = 4 + h.length + meta.reduce((n, m) => n + m[1] * m[2], 0), out = new Uint8Array(size);
  new DataView(out.buffer).setUint32(0, h.length, true); out.set(h, 4); let at = 4 + h.length;
  for (const [k, n, b] of meta) for (let j = 0; j < b; j++) for (let i = 0; i < n; i++) out[at++] = Math.floor(cols[k][i] / 2 ** (8 * j)) & 255;
  return out;
}
const SIGNED = new Set(['x', 'y', 'runAt', 'id', 'callStop', 'callAt', 'group', 'ax', 'ay']); // stored as steps from the value before
export function unpack(bytes) {
  const n = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + n))), c = {}; let at = 4 + n;
  for (const [k, len, b] of head.cols) { const a = b === 1 && !SIGNED.has(k) ? bytes.slice(at, at + len) : b === 2 && !SIGNED.has(k) ? new Uint16Array(len) : SIGNED.has(k) ? new Int32Array(len) : new Uint32Array(len);
    if (b > 1 || SIGNED.has(k)) for (let j = 0, s = 0; j < b; j++, s += 8) for (let i = 0; i < len; i++) a[i] |= bytes[at + j * len + i] << s;
    if (SIGNED.has(k)) for (let i = 0, p = 0; i < len; i++) a[i] = p += (a[i] >>> 1) ^ -(a[i] & 1);
    c[k] = a; at += len * b; }
  delete head.cols; return { head, c };
}
export async function fetchPacked(url, tries = 4, wait = 1200) { // a phone in a lift: try again, a little later each time
  for (let k = 1; ; k++) { try { const r = await fetch(url); if (!r.ok) throw Error(`HTTP ${r.status}`); return unpack(new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())); } catch (e) { if (k >= tries) throw e; await new Promise((f) => setTimeout(f, wait * k * k)); } }
}

export function readLines(bytesOrPacked) {
  const { head, c } = bytesOrPacked.head ? bytesOrPacked : unpack(bytesOrPacked), n = c.id.length, byRef = new Map(), callFrom = new Uint32Array(n + 1), runFrom = new Uint32Array(c.runN.length + 1);
  for (let i = 0; i < n; i++) { byRef.set(c.id[i], i); callFrom[i + 1] = callFrom[i] + c.callN[i]; }
  for (let i = 0; i < c.runN.length; i++) runFrom[i + 1] = runFrom[i] + c.runN[i];
  return { head, c, byRef, callFrom, runFrom, shapes: c.runN.length, lines: new Map(), breaks: new Map(head.breaks.map(([i, ...b]) => [i, b])), tunnels: new Map(head.tunnels.map(([i, ...b]) => [i, b])), agency: new Map(head.agencies.map((a) => [a[0], a])) };
}
export function routeOf(L, ref) { const i = L.byRef.get(+ref); if (i === undefined) return null; const { c, head } = L, w = head.words, a = head.agencies[c.agency[i]];
  return { i, ref: +ref, line: w[c.name[i]], to: w[c.to[i]], toEn: w[c.toEn[i]], agency: a[0], op: a[1], opEn: a[2], rail: c.kind[i] === 0, dir: c.dir[i], shape: c.shape[i] - 1 }; }
export function callsOf(L, ref) { const i = L.byRef.get(+ref); if (i === undefined) return null; const a = L.callFrom[i], b = L.callFrom[i + 1]; return { st: L.c.callStop.subarray(a, b), at: L.c.callAt.subarray(a, b) }; }
// the driving lane of one shape: x, y and the distance along it, made when first asked for
export function shapeLine(L, i) {
  if (i < 0 || i >= L.shapes) return null; let l = L.lines.get(i); if (l) return l;
  let n = 0; for (let r = L.runFrom[i]; r < L.runFrom[i + 1]; r++) n += L.c.runLen[r];
  const x = new Float32Array(n), y = new Float32Array(n), cum = new Float32Array(n), k = 1 / L.head.q, brk = L.breaks.get(i) || [], B = new Set(brk); let j = 0;
  for (let r = L.runFrom[i]; r < L.runFrom[i + 1]; r++) for (let a = L.c.runAt[r], e = a + L.c.runLen[r]; a < e; a++, j++) { x[j] = L.c.x[a] * k; y[j] = L.c.y[a] * k; if (j) cum[j] = cum[j - 1] + (B.has(j) ? 0 : Math.hypot(x[j] - x[j - 1], y[j] - y[j - 1])); }
  l = { i, n, x, y, cum, len: cum[n - 1] || 0, brk, tun: L.tunnels.get(i) || [] }; L.lines.set(i, l); return l;
}

// ---- a place on a lane
export function cellAt(l, s) { let lo = 0, hi = l.n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (l.cum[m] <= s) lo = m; else hi = m; } return lo; }
// A stretch before the start or past the end, and one across a break (where a bus turns round out of sight), goes on in the direction it had.
export function pointAt(l, s, out = [0, 0], from = null) {
  let k = cellAt(l, s < 0 ? 0 : s > l.len ? l.len : s);
  if (from != null && l.brk.length) for (const b of l.brk) { const c = l.cum[b]; if (from >= c && s < c) { k = b; break; } if (from < c && s >= c) { k = b - 2; break; } } // stay on the piece the vehicle is on
  if (k < 0) k = 0; let a = k, b = Math.min(l.n - 1, k + 1); while (b < l.n - 1 && l.cum[b] - l.cum[a] < .01) b++; if (l.cum[b] - l.cum[a] < .01) { while (a > 0 && l.cum[b] - l.cum[a] < .01) a--; }
  const L = l.cum[b] - l.cum[a] || 1, f = (s - l.cum[a]) / L; out[0] = l.x[a] + (l.x[b] - l.x[a]) * f; out[1] = l.y[a] + (l.y[b] - l.y[a]) * f; return out;
}
// The body stands with both axles on the lane, so it turns the way a bus turns and can never slide sideways.
const P0 = [0, 0], P1 = [0, 0];
export function poseAt(l, s, half, out) { pointAt(l, s - half, P0, s); pointAt(l, s + half, P1, s); const dx = P1[0] - P0[0], dy = P1[1] - P0[1]; out.x = (P0[0] + P1[0]) / 2; out.y = (P0[1] + P1[1]) / 2; if (dx * dx + dy * dy > .04) out.yaw = Math.atan2(dy, dx); return out; }
export const inTunnel = (l, s) => { for (let k = 0; k < l.tun.length; k += 2) if (s >= l.tun[k] && s <= l.tun[k + 1]) return true; return false; };

// ---- laying reports onto a lane. A line can pass the same street twice, or come back along it, so one report alone does not say
// where on the line a bus is: every pass is a candidate, and the row of reports together decides.
export const NEAR = 45;
export function passes(l, x, y, reach = 60) { // every pass of the lane by a point: [distance along, distance from, heading]
  const out = []; let best = null; const shut = () => { if (best) out.push(best); best = null; };
  for (let k = 1; k < l.n; k++) { const ax = l.x[k - 1], ay = l.y[k - 1], bx = l.x[k], by = l.y[k]; if ((ax < x - reach && bx < x - reach) || (ax > x + reach && bx > x + reach) || (ay < y - reach && by < y - reach) || (ay > y + reach && by > y + reach)) { shut(); continue; }
    if (l.cum[k] === l.cum[k - 1]) { if (l.brk.includes(k)) shut(); continue; } const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))), d = Math.hypot(x - ax - dx * t, y - ay - dy * t); if (d > reach) { shut(); continue; }
    const s = l.cum[k - 1] + (l.cum[k] - l.cum[k - 1]) * t, h = Math.atan2(dy, dx); if (best && s - best.s > 25 && d < best.d + 15 && Math.cos(h - best.h) < .3) shut(); if (!best || d < best.d) best = { s, d, h }; }
  shut(); return out;
}
// fixes: [{ t, x, y, b: compass bearing, v: km/h, d: metres driven since the start of the trip }], oldest first -> { s: [...], off } or null
export function matchLine(l, fixes) {
  if (!l || l.n < 2 || !fixes.length) return null; let prev = null, off = 0; const rows = [];
  for (const f of fixes) { const C = passes(l, f.x, f.y).map((c) => { let cost = Math.min(c.d, 60) ** 2 / 200; if (f.v > 3) { const h = Math.PI / 2 - f.b * Math.PI / 180, k = Math.cos(h - c.h); cost += k < -.5 ? 14 : k < .3 ? 5 : 0; } return { ...c, cost, f }; });
    if (!C.length || !C.some((c) => c.d <= NEAR)) off++; if (!C.length) { rows.push(null); continue; }
    if (prev) for (const c of C) { let m = 1e9, from = null; for (const p of prev) { const ds = c.s - p.s, dt = Math.max(1, f.t - p.f.t), air = Math.hypot(f.x - p.f.x, f.y - p.f.y); let k = p.sum;
        if (ds < 0) k += ds > -30 ? -ds / 15 : 25 + Math.min(40, -ds / 50); else if (ds / dt > 25) k += 12 + (ds / dt - 25) * 2;
        if (f.d != null && p.f.d != null && f.d >= p.f.d) k += Math.min(18, Math.abs(ds - (f.d - p.f.d)) / 60); else k += Math.min(18, Math.max(0, ds - air * 1.6 - 60) / 60);
        if (k < m) { m = k; from = p; } } c.sum = m + c.cost; c.from = from; }
    else for (const c of C) c.sum = c.cost;
    rows.push(C); prev = C; }
  if (!prev || off * 2 > fixes.length) return null;
  const s = new Array(fixes.length).fill(null); let c = prev.reduce((a, b) => (b.sum < a.sum ? b : a)); const total = c.sum; for (let i = rows.length - 1; i >= 0 && c; i--) { if (!rows[i]) continue; s[i] = c.s; c = c.from; }
  for (let i = 0; i < s.length; i++) if (s[i] == null) s[i] = i ? s[i - 1] : s.find((v) => v != null); // a stray report: it stands where it was last seen
  for (let i = 1; i < s.length; i++) if (s[i] < s[i - 1] + 6 && s[i] > s[i - 1] - 40) s[i] = Math.max(s[i - 1], s[i] > s[i - 1] + 3 && fixes[i].v > 5 ? s[i] : s[i - 1]); else if (s[i] < s[i - 1]) s[i] = s[i - 1]; // GPS shivers at a stop, a bus does not
  return { s, off, cost: total / fixes.length };
}
// a trip whose line is unknown, or that left its line: another line's lane that all its reports lie on, in the right direction
export function borrowLine(L, near, fixes) {
  if (fixes.length < 3) return null; const a = fixes[0], b = fixes.at(-1); if (Math.hypot(a.x - b.x, a.y - b.y) < 120) return null; let best = null;
  const A = near(a.x, a.y), B = new Set(near(b.x, b.y)); for (const i of A) { if (!B.has(i)) continue; const l = shapeLine(L, i), m = matchLine(l, fixes); if (!m || m.off || m.cost > 3.5) continue; const run = m.s.at(-1) - m.s[0]; if (run < 60) continue; if (!best || m.cost < best.cost) best = { ...m, line: l }; }
  return best;
}
export function lineGrid(L, cell = 200) { // which lanes pass through each square of the town
  const G = new Map(); for (let i = 0; i < L.shapes; i++) { const seen = new Set(); let g = 0; for (let r = L.runFrom[i]; r < L.runFrom[i + 1]; r++) for (let a = L.c.runAt[r], e = a + L.c.runLen[r]; a < e; a++, g++) { const k = Math.floor(L.c.x[a] / L.head.q / cell) * 1009 + Math.floor(L.c.y[a] / L.head.q / cell); if (seen.has(k)) continue; seen.add(k); let q = G.get(k); if (!q) G.set(k, (q = [])); q.push(i); } }
  return (x, y) => { const S = new Set(); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const k of G.get((Math.floor(x / cell) + i) * 1009 + Math.floor(y / cell) + j) || []) S.add(k); return [...S]; };
}

// ---- movement between reports: rows of [time, distance along, speed]. Between two reports a bus drives at an even speed, brakes for the
// stops of its line on the way, stands there for a moment and drives on; it is at each report's place at that report's time.
export const DWELL = 11;
export function timetable(fixes, s, calls, t0 = 0) {
  const K = [], put = (t, d, v) => { const n = K.length; if (n && t - K[n - 3] < .05) { K[n - 1] = Math.min(K[n - 1], v); return; } K.push(t - t0, d, v); }; const n = fixes.length, mean = []; for (let i = 0; i + 1 < n; i++) mean.push((s[i + 1] - s[i]) / Math.max(1, fixes[i + 1].t - fixes[i].t));
  const at = (i) => (i <= 0 || i >= n - 1 ? (n > 1 ? Math.min(mean[Math.max(0, Math.min(n - 2, i - (i > 0 ? 1 : 0)))], 14) : 0) : mean[i - 1] <= .3 || mean[i] <= .3 ? 0 : 2 * mean[i - 1] * mean[i] / (mean[i - 1] + mean[i]));
  const T = (i) => fixes[i].t - t0; const drive = (ta, sa, va, tb, sb, vb) => { const tau = tb - ta, D = sb - sa; if (tau <= .05) return; if (D < .5) { put2(ta, sa, 0); put2(tb, sb, 0); return; }
    const r = Math.min(9, tau / 3); let c = (D - (va + vb) / 2 * r) / (tau - r); if (c < Math.max(va, vb) * .4) { const f = Math.min(1, .8 * D / tau / Math.max(va, vb, .01)); va *= f; vb *= f; c = (D - (va + vb) / 2 * r) / (tau - r); }
    put2(ta, sa, va); put2(ta + r, sa + (va + c) / 2 * r, c); put2(tb - r, sb - (vb + c) / 2 * r, c); put2(tb, sb, vb); };
  const put2 = (t, d, v) => { const m = K.length; if (m && t - K[m - 3] < .05) { K[m - 1] = Math.min(K[m - 1], v); return; } K.push(t, d, v); };
  if (n === 1) { K.push(T(0), s[0], 0); return K; }
  for (let i = 0; i + 1 < n; i++) { const D = s[i + 1] - s[i], dt = T(i + 1) - T(i), stops = []; if (D > 25 && calls) for (const c of calls.at) if (c > s[i] + 8 && c < s[i + 1] - 8 && !(stops.length && c - stops.at(-1) < 15)) stops.push(c);
    let dwell = DWELL; while (stops.length && D / Math.max(1, dt - stops.length * (dwell + 5)) > 12.5) { if (dwell > 5) dwell -= 2; else { stops.splice(stops.length >> 1, 1); dwell = DWELL; } } // too fast to have called at all of them: some were passed
    const marks = [s[i], ...stops, s[i + 1]], way = marks.slice(1).map((m, k) => m - marks[k] + 25), sum = way.reduce((a, b) => a + b, 0), move = dt - stops.length * dwell; let t = T(i);
    for (let k = 0; k < way.length; k++) { const te = k === way.length - 1 ? T(i + 1) : t + move * way[k] / sum; drive(t, marks[k], k ? 0 : at(i), te, marks[k + 1], k === way.length - 1 ? at(i + 1) : 0); t = te; if (k < way.length - 1) t += dwell; } }
  { const m = K.length, v = K[m - 1]; if (v > .3) K.push(K[m - 3] + 7, K[m - 2] + v * 3.5, 0); } // past the last report it rolls out and waits for news
  return K;
}
export function alongAt(K, t, out) { // -> out.s, out.v
  const n = K.length; if (t <= K[0]) { out.s = K[1]; out.v = 0; return out; } if (t >= K[n - 3]) { out.s = K[n - 2]; out.v = 0; return out; }
  let lo = 0, hi = n / 3 - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (K[m * 3] <= t) lo = m; else hi = m; } const a = lo * 3, h = K[a + 3] - K[a], u = (t - K[a]) / h, s0 = K[a + 1], s1 = K[a + 4], v0 = K[a + 2] * h, v1 = K[a + 5] * h, u2 = u * u, u3 = u2 * u;
  out.s = s0 + v0 * (u3 - 2 * u2 + u) + (s1 - s0) * (3 * u2 - 2 * u3) + v1 * (u3 - u2); out.v = Math.max(0, (v0 * (3 * u2 - 4 * u + 1) + (s1 - s0) * (6 * u - 6 * u2) + v1 * (3 * u2 - 2 * u)) / h); return out;
}

// The step a drawn vehicle takes towards the place its timetable gives. New reports can move that place: then it drives a little faster to
// catch up, or stands until the timetable has caught up with it. It never rolls back and never jumps while it is near its place.
export const FAR_OFF = 220;
export function step(s, want, v, dt) { const gap = want - s; if (gap < -FAR_OFF || gap > FAR_OFF) return want; if (gap <= 0) return s; return s + Math.min(gap, Math.max(v * dt, 0) + Math.min(gap * .6, 9) * dt); }
// Does the nose of a stand in b? Places on the map with yaw and half lengths; used so that two vehicles never drive through one another.
export function noseIn(a, b, room = 1.6) { const c = Math.cos(a.yaw), s = Math.sin(a.yaw), cb = Math.cos(b.yaw), sb = Math.sin(b.yaw); if (c * cb + s * sb < -.4) return false; // oncoming: it has its own lane
  for (const q of [a.half - 1, a.half + room]) { const dx = a.x + c * q - b.x, dy = a.y + s * q - b.y, u = dx * cb + dy * sb, w = -dx * sb + dy * cb; if (Math.abs(u) < b.half + .3 && Math.abs(w) < 1.7) return true; } return false; }

// two bodies in one place, or closer than people would park them
export function touching(a, b, room = 1.2) { const dx = a.x - b.x, dy = a.y - b.y, reach = a.half + b.half + room; if (dx * dx + dy * dy > reach * reach) return false; for (const [p, q] of [[a, b], [b, a]]) { const c = Math.cos(p.yaw), s = Math.sin(p.yaw), cq = Math.cos(q.yaw), sq = Math.sin(q.yaw); for (let i = -2; i <= 2; i++) { const u = i / 2 * (p.half + room / 2), x = p.x + c * u - q.x, y = p.y + s * u - q.y; if (Math.abs(x * cq + y * sq) < q.half + room / 2 && Math.abs(-x * sq + y * cq) < 2) return true; } } return false; }

// ---- what is shown runs some way behind the newest report, so that nearly every vehicle has a report on both sides of the moment shown
export function shownTime(last, newest) { if (!last.length) return newest - 120; const a = last.slice().sort((p, q) => p - q), q = a[Math.floor(a.length * .2)]; return Math.max(newest - 420, Math.min(newest - 60, q)); }
// the snapshots of the feed worth reading: loaded ones not read yet, newest first, at most six; old ones beyond a quarter of an hour tell nothing
export function newSnapshots(rows, seen, max = 6) { const all = []; for (const r of Array.isArray(rows) ? rows : []) { const m = /^(\d{4})\/(\d\d)\/(\d\d)\/(\d\d)\/(\d\d)/.exec(r?.snapshot_id || ''); if (m && r.etl_status === 'loaded') all.push({ id: r.id, t: Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5]) / 1000 }); }
  all.sort((a, b) => b.t - a.t); return { any: all.length > 0, fresh: all.filter((s) => !seen.has(s.id) && s.t > all[0].t - 900).slice(0, max).map((s) => s.id), taken: new Map(all.map((s) => [s.id, s.t + 59])) }; }

// ---- the trips on the road, from the rows of the live feed
export function createTrips(L, map) {
  const rides = new Map(), near = (() => { let g = null; return (x, y) => (g ||= lineGrid(L))(x, y); })(); let newest = 0;
  function add(rows, now, taken) { let n = 0; // taken: when each snapshot was made; a report cannot be later than that
    for (const w of rows) { const t = Math.floor(Date.parse(w.recorded_at_time) / 1000); const end = taken?.get(w.siri_snapshot_id) ?? now; if (!(t > now - 3600 && t < end + 75) || !Number.isFinite(w.lon) || !Number.isFinite(w.lat)) continue; // some reports carry a time that cannot be
      const id = w.siri_ride__id; let r = rides.get(id); if (!r) { const m = routeOf(L, w.siri_route__line_ref), a = L.agency.get(+w.siri_route__operator_ref); if (+w.siri_route__operator_ref === 2) continue; // the railway is not a bus
          r = { id, ref: +w.siri_route__line_ref, op: +w.siri_route__operator_ref, veh: String(w.siri_ride__vehicle_ref || ''), meta: m || { ref: +w.siri_route__line_ref, line: '', to: '', toEn: '', op: a?.[1] || '', opEn: a?.[2] || '', rail: false, shape: -1 }, p: [], dirty: true }; rides.set(id, r); }
      if (r.p.some((q) => q.t === t)) continue; const f = { t, x: (w.lon - map.lon) * map.kx, y: (w.lat - map.lat) * map.ky, b: w.bearing || 0, v: w.velocity || 0, d: w.distance_from_journey_start ?? null }; r.p.push(f); if (r.p.length > 1 && t < r.p.at(-2).t) r.p.sort((a, b) => a.t - b.t); if (r.p.length > 14) r.p.shift(); r.dirty = true; n++; }
    { const T = [...rides.values()].map((r) => r.p.at(-1).t).sort((a, b) => a - b); if (T.length) newest = Math.max(newest, T[Math.floor((T.length - 1) * .97)]); } // not the very last one: a few vehicles have a clock that runs ahead
    for (const [id, r] of rides) if (r.p.at(-1).t < newest - 900) rides.delete(id);
    return n; }
  function settle(r) { if (!r.dirty) return false; r.dirty = false; r.line = null; const l = shapeLine(L, r.meta.shape); let m = l && matchLine(l, r.p); if (m) r.line = l; else if (!r.meta.rail) { m = borrowLine(L, near, r.p); if (m) r.line = m.line; } r.own = !!l && r.line === l;
    r.s = m ? m.s : null; r.K = m ? timetable(r.p, m.s, r.own ? callsOf(L, r.ref) : null, r.p[0].t) : null; return true; }
  function ends() { const by = new Map(); for (const r of rides.values()) { r.until = Infinity; if (!r.veh || r.veh === '0') continue; let a = by.get(r.veh); if (!a) by.set(r.veh, (a = [])); a.push(r); } for (const a of by.values()) if (a.length > 1) { a.sort((p, q) => p.p[0].t - q.p[0].t || p.id - q.id); for (let i = 0; i + 1 < a.length; i++) a[i].until = a[i + 1].p[0].t; } } // one vehicle is in one place: its next trip ends the one before
  return { rides, add, settle, ends, get newest() { return newest; }, shown: () => shownTime([...rides.values()].map((r) => r.p.at(-1).t).filter((t) => t > newest - 480), newest) };
}
