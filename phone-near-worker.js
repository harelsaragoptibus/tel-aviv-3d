// Near detail of the phone edition, away from the main thread: fetches one square of 128 m (phone/n/<i>_<j>.bin, made by scripts/phone_pack.mjs)
// and turns it into a few finished meshes of small whole numbers. The first message brings what all squares share.
let lib = null, base = '', tail = '', earcut = null;
const CUT = 'https://cdn.jsdelivr.net/npm/three@0.160.0/src/extras/Earcut.js';

async function unpack(url) {
  const r = await fetch(url); if (!r.ok) throw Error(url + ' ' + r.status);
  if (typeof DecompressionStream === 'function') return new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const { gunzipSync } = await import('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/fflate.module.js'); // Safari before 16.4
  return gunzipSync(new Uint8Array(await r.arrayBuffer()));
}
class Reader { // numbers are kept as differences, low bytes first, then high bytes
  constructor(u) { this.u = u; this.k = 0; }
  int() { const u = this.u, k = this.k; this.k += 4; return u[k] | u[k + 1] << 8 | u[k + 2] << 16 | u[k + 3] << 24; }
  col(n, to = new Int16Array(n), at = 0, step = 1) { const u = this.u, k = this.k; let p = 0; for (let i = 0; i < n; i++) { const z = u[k + i] | u[k + n + i] << 8; p += (z >>> 1) ^ -(z & 1); to[at + i * step] = p; } this.k += n * 2; return to; }
  col8(n, to = new Uint8Array(n), at = 0, step = 1) { const u = this.u, k = this.k; let p = 0; for (let i = 0; i < n; i++) to[at + i * step] = p = p + u[k + i] & 255; this.k += n; return to; }
  index(m, n) { const u = this.u, k = this.k, I = n > 65535 ? new Uint32Array(m) : new Uint16Array(m); let p = 0; for (let i = 0; i < m; i++) { const z = u[k + i] | u[k + m + i] << 8 | u[k + 2 * m + i] << 16; p += (z >>> 1) ^ -(z & 1); I[i] = p; } this.k += m * 3; return I; }
}

async function shared(url) {
  const cut = import(CUT); cut.catch(() => {});
  const u = await unpack(url), v = new DataView(u.buffer, u.byteOffset), n = v.getUint32(0, true), info = JSON.parse(new TextDecoder().decode(u.subarray(4, 4 + n))); let k = 4 + n + (4 - (n % 4)) % 4;
  const take = (T, count) => { const a = new T(u.buffer.slice(u.byteOffset + k, u.byteOffset + k + count * T.BYTES_PER_ELEMENT)); k += Math.ceil(count * T.BYTES_PER_ELEMENT / 4) * 4; return a; };
  const kits = info.kits.map((q, i) => ({ hang: i < info.hang, n: q.n, m: q.m, size: q.s, q: q.q, fine: !!q.f, p: take(Int16Array, q.n * 3), c: take(Uint8Array, q.n * 3), ix: take(Uint16Array, q.m), a: q.a ? take(Uint8Array, q.n) : null }));
  for (const q of kits) if (q.a) { // bars and glass are drawn apart from the solid parts
    const solid = [], sheer = []; for (let i = 0; i < q.m; i += 3) (q.a[q.ix[i]] === 1 || q.a[q.ix[i]] === 2 ? sheer : solid).push(q.ix[i], q.ix[i + 1], q.ix[i + 2]); q.parts = [solid, sheer].map((I) => { const id = new Map(), list = []; return { bars: I === sheer, ix: Uint16Array.from(I, (j) => { let e = id.get(j); if (e === undefined) { id.set(j, e = list.length); list.push(j); } return e; }), list }; }); }
  const trees = info.trees.map((t) => ({ R: t.R, H: t.H, n: t.n, p: take(Int16Array, t.n * 3), nr: take(Int8Array, t.n * 3), c: take(Uint8Array, t.n * 3), u: take(Int16Array, t.n * 2) }));
  const folk = info.folk.map((q) => ({ n: q.n, h: q.h, P: take(Int16Array, q.n * 24), c: take(Uint8Array, q.n * 3), ix: take(Uint16Array, q.m) })), carBits = take(Uint8Array, info.carBytes);
  const tw = take(Uint8Array, info.twBytes), front = take(Uint8Array, info.frontBytes); earcut = (await cut).Earcut.triangulate; lib = { kits, T: info.T };
  const back = { glsl: info.glsl, sz: info.sz, T: info.T, cells: info.cells, trees, folk, cars: info.cars, carBits, tw, front }; postMessage({ shared: back }, trees.flatMap((t) => [t.p.buffer, t.nr.buffer, t.c.buffer, t.u.buffer]).concat(tw.buffer, front.buffer));
}

// one mesh made of many copies: P = x, height, -y in centimetres and what the surface is; C = colour as the root of the light
const mesh = (n, m) => ({ P: new Int16Array(n * 4), C: new Uint8Array(n * 4), I: n > 65535 ? new Uint32Array(m) : new Uint16Array(m), n: 0, m: 0 });
function add(M, kit, part, r, i) {
  const { x, y, z, yaw, sx, sy, sz, R, G, B } = r, c = Math.cos(yaw[i] / 4000), s = Math.sin(yaw[i] / 4000), q = kit.q * 100 / 250, ax = sx[i] * q, ay = sy[i] * q, az = sz[i] * q, X = x[i], Y = z[i] * 2, Z = -y[i], { P, C, I } = M, list = part && part.list, n = list ? list.length : kit.n, ix = part ? part.ix : kit.ix, b = M.n, p = kit.p, k = kit.c, a = kit.a, cr = R[i], cg = G[i], cb = B[i];
  for (let v = 0; v < n; v++) { const j = list ? list[v] : v, e = p[j * 3] * ax, f = p[j * 3 + 2] * az, o = (b + v) * 4; P[o] = X + c * e + s * f; P[o + 1] = Y + p[j * 3 + 1] * ay; P[o + 2] = Z - s * e + c * f; P[o + 3] = a ? a[j] : 0; const own = a && a[j]; C[o] = own ? k[j * 3] : k[j * 3] * cr / 255; C[o + 1] = own ? k[j * 3 + 1] : k[j * 3 + 1] * cg / 255; C[o + 2] = own ? k[j * 3 + 2] : k[j * 3 + 2] * cb / 255; C[o + 3] = 255; }
  for (let v = 0, o = M.m; v < ix.length; v++) I[o + v] = b + ix[v]; if (list && part.bars) for (let v = 0; v < n; v += 4) { const o = (b + v) * 4, glass = a[list[v]] === 2, l = glass ? 0 : Math.min(32000, Math.round(Math.hypot(P[o + 4] - P[o], P[o + 6] - P[o + 2]) * 2)); P[o + 3] = P[o + 15] = glass ? -400 : 0; P[o + 7] = P[o + 11] = glass ? -400 : l; } // railings: how far along, in half centimetres
  M.n += n; M.m += ix.length;
}
const FINE = 1.05; // metres: what is smaller is left out farther away

// Where people walk: a line a good metre behind the kerb, along stones that follow on from one another.
function walksBeside(d, ty, n) {
  const at = new Map(), key = (x, y, s) => Math.round(x / 40) + '_' + Math.round(y / 40) + s, side = (i) => (ty[i] > 15 ? 'l' : 'r'), used = new Uint8Array(n), into = new Set(), out = []; for (let i = 0; i < n; i++) { at.set(key(d[0][i], d[1][i], side(i)), i); into.add(key(d[2][i], d[3][i], side(i))); }
  const next = (i) => { for (const a of [0, -40, 40]) for (const b of [0, -40, 40]) { const j = at.get(key(d[2][i] + a, d[3][i] + b, side(i))); if (j !== undefined && j !== i && !used[j]) return j; } };
  for (const pass of [0, 1]) for (let s = 0; s < n; s++) { if (used[s] || !pass && into.has(key(d[0][s], d[1][s], side(s)))) continue; const w = []; let long = 0; for (let i = s; i !== undefined; i = next(i)) { used[i] = 1; const dx = d[2][i] - d[0][i], dy = d[3][i] - d[1][i], l = Math.hypot(dx, dy) || 1, t = ty[i] > 15 ? 1 : -1, nx = -t * dy / l * 135, ny = t * dx / l * 135; long += l; if (l < 60) continue; if (!w.length) w.push((d[0][i] + nx) / 100, (d[1][i] + ny) / 100); w.push((d[2][i] + nx) / 100, (d[3][i] + ny) / 100); } if (long > 1200 && w.length > 3) out.push(w); }
  return out; }
async function square(key) {
  const u = await unpack(base + key + tail), h = new Reader(u), count = h.int(), sec = []; for (let i = 0; i < count; i++) sec.push([h.int(), h.int()]);
  const o = { key }, T = lib.T; let at = h.k; const S = {}; for (const [id, n] of sec) { S[id] = new Reader(u.subarray(at, at + n)); at += n; }
  if (S[1]) { // walls: where one of four corners begins is marked, and what follows from its corners is not stored (shell4 in phone_pack.mjs)
    const r = S[1], n = r.int(), m = r.int(), u = r.u, k = r.k, P = new Int16Array(n * 4), W = new Int16Array(n * 4), B = new Uint8Array(n * 16), d = (e, i) => { const z = u[k + n + e * 2 * n + i] | u[k + n + e * 2 * n + n + i] << 8; return (z >>> 1) ^ -(z & 1); }, by = k + n * 17; r.k = by + n * 16; let last = 0;
    for (let i = 0; i < n;) { const w = u[k + i] ? 4 : 1; let L = 0, nx = 0, nz = 0; for (let v = 0; v < w; v++) { const j = i + v, o = j * 4, p = (v === 0 ? last : v === 2 ? i + 1 : i) * 4, h = (w < 2 || v & 1 ? j - 1 : j - 4) * 4, b = o - 4; P[o] = (j ? P[p] : 0) + d(0, j); P[o + 2] = (j ? P[p + 2] : 0) + d(2, j); P[o + 1] = (h >= 0 ? P[h + 1] : 0) + d(1, j); W[o + 2] = (h >= 0 ? W[h + 2] : 0) + d(6, j); P[o + 3] = (j ? P[b + 3] : 0) + d(3, j); W[o + 3] = (j ? W[b + 3] : 0) + d(7, j); }
      if (w > 1) { const dx = P[i * 4 + 4] - P[i * 4], dy = P[i * 4 + 6] - P[i * 4 + 2], h = Math.hypot(dx, dy) || 1; L = Math.round(h); nx = Math.trunc(dy / h * 127); nz = Math.trunc(dx / h * 127); }
      for (let v = 0; v < w; v++) { const j = i + v, o = j * 4, q = j * 16; W[o] = (w > 1 ? (v === 1 || v === 2 ? L : 0) : j ? W[o - 4] : 0) + d(4, j); W[o + 1] = (w > 1 ? L : j ? W[o - 3] : 0) + d(5, j); for (let e = 0; e < 16; e++) B[q + e] = u[by + e * n + j] + (w > 1 && e === 4 ? nx : w > 1 && e === 6 ? nz : j ? B[q + e - 16] : 0); } last = w > 1 ? i + 1 : i; i += w; }
    let top = 0; for (let i = 0; i < n; i++) { P[i * 4] *= 2; P[i * 4 + 1] = (P[i * 4 + 1] + P[i * 4 + 3]) * 2; P[i * 4 + 2] *= -2; top = Math.max(top, P[i * 4 + 1]); } o.walls = { P, W, B, I: r.index(m, n), top }; }
  { let coarse = [0, 0], fine = [0, 0], sheer = [0, 0], groups = [], rec = null, soup = null;
    if (S[2]) { const r = S[2], g = r.int(), n = r.int(), ids = new Uint16Array(r.u.buffer.slice(r.u.byteOffset + r.k, r.u.byteOffset + r.k + g * 4)); r.k += g * 4; rec = { x: r.col(n), y: r.col(n), z: r.col(n), yaw: r.col(n), sx: r.col(n), sy: r.col(n), sz: r.col(n), R: r.col8(n), G: r.col8(n), B: r.col8(n) };
      let i = 0; for (let e = 0; e < g; e++) { const kit = lib.kits[ids[e * 2]], c = ids[e * 2 + 1]; for (let v = 0; v < c; v++, i++) { const size = kit.size * Math.max(rec.sx[i], rec.sz[i], rec.sy[i]) / 250, small = kit.fine || size < FINE; groups.push([kit, i, small, small ? 2 : size >= 3 ? 0 : kit.hang || size >= 1.8 ? 1 : 2]); const to = small ? fine : coarse, s = kit.parts; if (s) { to[0] += s[0].list.length; to[1] += s[0].ix.length; sheer[0] += s[1].list.length; sheer[1] += s[1].ix.length; } else { to[0] += kit.n; to[1] += kit.m; } } } }
    if (S[3]) { const r = S[3], n = r.int(), m = r.int(); soup = { n, m, p: [r.col(n), r.col(n), r.col(n)], c: [r.col8(n), r.col8(n), r.col8(n)], I: r.index(m, n) }; coarse[0] += n; coarse[1] += m; }
    const A = mesh(...coarse), F = mesh(...fine), H = mesh(...sheer); 
    if (soup) { const b = A.n; for (let v = 0; v < soup.n; v++) { const e = (b + v) * 4; A.P[e] = soup.p[0][v] * 2; A.P[e + 1] = soup.p[2][v] * 2; A.P[e + 2] = -soup.p[1][v] * 2; for (let q = 0; q < 3; q++) A.C[e + q] = soup.c[q][v]; A.C[e + 3] = 255; } for (let v = 0; v < soup.m; v++) A.I[A.m + v] = b + soup.I[v]; A.n += soup.n; A.m += soup.m; }
    const parted = []; for (const tier of [0, 1, 2]) { if (tier) parted.push(A.m); for (const [kit, i, small, t] of groups) { if (t !== tier) continue; const to = small ? F : A; if (kit.parts) { add(to, kit, kit.parts[0], rec, i); if (kit.parts[1].ix.length) add(H, kit, kit.parts[1], rec, i); } else add(to, kit, null, rec, i); } }
    if (A.m) { A.far = parted[0]; A.big = parted[1]; o.solid = A; } if (F.m) o.fine = F; if (H.m) o.sheer = H; }
  if (S[4]) o.heights = S[4].col(289);
  if (S[5]) { const r = S[5], eighths = r.int(), n = r.int(), nk = S[11] ? S[11].int() : 0, painted = r.int(), pm = r.int(), k = r.int(), rl = r.int(), pal = r.u.subarray(r.k, r.k + k * 4), P = new Int16Array((n + nk * 8) * 4), C = new Uint8Array((n + nk * 8) * 4), H = o.heights, K = new Uint8Array(n), I = []; r.k += k * 4; r.col(n, P, 0, 4); r.col(n, P, 2, 4); for (let i = 0; i < eighths; i++) { P[i * 4] = Math.round(P[i * 4] * 12.5 - T * 50); P[i * 4 + 2] = Math.round(P[i * 4 + 2] * 12.5 - T * 50); }
    // streets, pavements, lawns and the paint on them: outlines are cut into triangles, every corner knows its colour and kind
    const b = r.u, end = r.k + rl; let at = r.k, v0 = 0; const num = () => { let x = 0, s = 0, q; do { q = b[at++]; x |= (q & 127) << s; s += 7; } while (q > 127); return x; }; while (at < end) { const kind = num(), rings = num(), flat = [], holes = [], first = v0; for (let q = 0; q < rings; q++) { const c = num(); if (q) holes.push(v0 - first); for (let v = 0; v < c; v++, v0++) { flat.push(P[v0 * 4], P[v0 * 4 + 2]); K[v0] = kind; } } if (v0 - first === 4 && rings === 1) { const [a, c, d, e, f, g, h, l] = flat; if (a === h || c === l || a === d || c === e) { const convex = (d - a) * (g - c) - (e - c) * (f - a) > 0 && (f - d) * (l - e) - (g - e) * (h - d) > 0 && (h - f) * (c - g) - (l - g) * (a - f) > 0 && (a - h) * (e - l) - (c - l) * (d - h) > 0; if (convex) { I.push(first, first + 1, first + 2, first, first + 2, first + 3); continue; } } } for (const t of earcut(flat, holes)) I.push(first + t); }
    r.k = end; { const p = r.col8(painted), q = r.index(pm, painted); K.set(p, v0); for (const t of q) I.push(v0 + t); }
    for (let i = 0; i < n; i++) { const e = i * 4, q = K[i] * 4; C[e] = pal[q + 1]; C[e + 1] = pal[q + 2]; C[e + 2] = pal[q + 3]; C[e + 3] = pal[q]; }
    if (nk) { const g = S[11], d = Array.from({ length: 6 }, () => g.col(nk)), ty = g.col8(nk); o.walks = walksBeside(d, ty, nk); let v = n; for (let i = 0; i < nk; i++) { const low = ty[i] & 8, deep = low ? 1 : 12, x0 = d[0][i], y0 = d[1][i], x3 = d[2][i], y3 = d[3][i], s0 = d[4][i], s1 = s0 + d[5][i], turn = ty[i] > 15, len = Math.hypot(x3 - x0, y3 - y0) || 1, wx = (turn ? -1 : 1) * (y3 - y0) / len * 27, wy = (turn ? 1 : -1) * (x3 - x0) / len * 27; // kerb stones: the top, and the face down to the road, which lies below the paving
        for (const [x, y, s, back, face, down] of [[x0, y0, s0, 0, 14, 0], [x0 + wx, y0 + wy, s0, 255, 14, 0], [x3 + wx, y3 + wy, s1, 255, 14, 0], [x3, y3, s1, 0, 14, 0], [x0, y0, s0, 0, 15, 0], [x3, y3, s1, 0, 15, 0], [x3, y3, s1, 255, 15, deep], [x0, y0, s0, 255, 15, deep]]) { const e = v++ * 4; P[e] = x; P[e + 1] = -down; P[e + 2] = y; P[e + 3] = s; C[e] = ty[i] & 7; C[e + 1] = back; C[e + 3] = face; } const b = v - 8; I.push(b, b + 1, b + 2, b, b + 2, b + 3); if (turn) I.push(b + 4, b + 6, b + 5, b + 4, b + 7, b + 6); else I.push(b + 4, b + 5, b + 6, b + 4, b + 6, b + 7); } }
    for (let e = 0; e < P.length; e += 4) { if (H) { const x = Math.max(0, Math.min(15.999, (P[e] / 100 + T / 2) / 8)), y = Math.max(0, Math.min(15.999, (P[e + 2] / 100 + T / 2) / 8)), a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b, h = b * 17 + a; P[e + 1] += Math.round(((H[h] * (1 - u) + H[h + 1] * u) * (1 - v) + (H[h + 17] * (1 - u) + H[h + 18] * u) * v) * 2); } P[e + 2] = -P[e + 2]; }
    for (let t = 0; t < I.length; t += 3) { const a = I[t] * 4, b = I[t + 1] * 4, c = I[t + 2] * 4; if (C[a + 3] !== 15 && (P[b] - P[a]) * (P[c + 2] - P[a + 2]) - (P[b + 2] - P[a + 2]) * (P[c] - P[a]) > 0) { const q = I[t + 1]; I[t + 1] = I[t + 2]; I[t + 2] = q; } } // every patch faces up
    let lo = 1e9, hi = -1e9; if (H) for (const h of H) { lo = Math.min(lo, h); hi = Math.max(hi, h); } o.ground = { P, C, I: P.length > 262140 ? Uint32Array.from(I) : Uint16Array.from(I), steep: hi - lo > 120 }; }
  const table = (id, wide, bytes) => { if (!S[id]) return null; const r = S[id], n = r.int(), t = { n }; for (const w of wide) t[w] = r.col(n); for (const w of bytes) t[w] = r.col8(n); return t; };
  o.trees = table(7, ['x', 'y', 'z', 'r', 'h', 'turn'], ['kind', 'tone']); o.cars = table(8, ['x', 'y', 'z', 'yaw'], ['model', 'R', 'G', 'B']); o.lamps = table(9, ['x', 'y', 'z', 'size'], []);
  if (S[10]) o.names = JSON.parse(new TextDecoder().decode(S[10].u));
  for (const k of ['walls', 'solid', 'fine', 'sheer', 'ground']) if (o[k]) o[k].ball = ball(o[k].P);
  return o;
}
function ball(P) { const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (let i = 0; i < P.length; i++) { const e = i & 3; if (e > 2) continue; if (P[i] < a[e]) a[e] = P[i]; if (P[i] > b[e]) b[e] = P[i]; } const c = a.map((v, e) => (v + b[e]) / 2); let r = 0; for (let i = 0; i < P.length; i += 4) r = Math.max(r, (P[i] - c[0]) ** 2 + (P[i + 1] - c[1]) ** 2 + (P[i + 2] - c[2]) ** 2); return [...c, Math.sqrt(r)]; }
const buffers = (o) => { const L = []; for (const v of Object.values(o)) if (v && typeof v === 'object') { if (v.buffer instanceof ArrayBuffer) L.push(v.buffer); else if (!Array.isArray(v)) L.push(...buffers(v)); } return L; };

let line = Promise.resolve(); // one square is built at a time; downloads of the next wait in line
self.onmessage = ({ data }) => {
  if (data.shared) { base = data.base; tail = data.tail; line = shared(data.shared).catch((e) => postMessage({ shared: null, error: String(e) })); return; }
  line = line.then(() => square(data.key)).then((o) => postMessage(o, [...new Set(buffers(o))]), (e) => postMessage({ key: data.key, error: String(e) }));
};
