// Builds one tile of the far city away from the main thread: download, unpack, thin out, and pack into small whole numbers.
// In: { id, key, url, x, y } with x, y the centre of the 2 km tile. Out: { id, key, cells, roads, trees, streets } or { id, key, error }.
//
// Buildings, 16 bytes a corner: aP int16 x4 = east, height, south, window bays (-1 on a roof); quarter metres, decimetres
//                               aC uint8 x4 = colour, share of glass;  aM uint8 x4 = heading of the wall, floors, centre of the building
// The centre of the building (middle of its bounding box, 3 m steps) lets the near view switch off whole buildings.
import { readPreview } from './preview-tile.mjs';

const CELL = 2000 / 3, SLACK = 0.8, clamp3 = (v) => Math.max(0, Math.min(2, v)); // metres

async function unpack(response) {
  if (typeof DecompressionStream === 'function') return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const { gunzipSync } = await import('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/fflate.module.js'); // Safari before 16.4
  return gunzipSync(new Uint8Array(await response.arrayBuffer())).buffer;
}

// Drop corners that change the outline by less than SLACK. The roof keeps its own triangles: a dropped corner moves to its neighbour.
function thin(ring, slack) {
  const n = ring.length / 2, to = new Int16Array(n).fill(-1), next = new Int16Array(n), prev = new Int16Array(n);
  for (let i = 0; i < n; i++) { next[i] = (i + 1) % n; prev[i] = (i + n - 1) % n; }
  let left = n;
  while (left > 4) {
    let best = slack, at = -1, i = 0; while (to[i] >= 0) i++;
    for (let k = 0, p = i; k < left; k++, p = next[p]) {
      const a = prev[p], b = next[p], ax = ring[2 * a], ay = ring[2 * a + 1], dx = ring[2 * b] - ax, dy = ring[2 * b + 1] - ay, L = Math.hypot(dx, dy);
      const px = ring[2 * p] - ax, py = ring[2 * p + 1] - ay, d = L < 1e-6 ? Math.hypot(px, py) : Math.abs(px * dy - py * dx) / L;
      if (d < best) { best = d; at = p; }
    }
    if (at < 0) break;
    const a = prev[at], b = next[at], da = Math.hypot(ring[2 * a] - ring[2 * at], ring[2 * a + 1] - ring[2 * at + 1]), db = Math.hypot(ring[2 * b] - ring[2 * at], ring[2 * b + 1] - ring[2 * at + 1]);
    to[at] = da < db ? a : b; next[a] = b; prev[b] = a; left--;
  }
  const end = (i) => { while (to[i] >= 0) i = to[i]; return i; }, id = new Int16Array(n).fill(-1), out = [];
  for (let i = 0; i < n; i++) if (to[i] < 0) { id[i] = out.length / 2; out.push(ring[2 * i], ring[2 * i + 1]); }
  for (let i = 0; i < n; i++) if (to[i] >= 0) id[i] = id[end(i)];
  return { ring: out, id };
}

const hash = (a, b) => { let h = Math.imul(a ^ 0x5bd1e995, 0x27d4eb2d) ^ Math.imul(b ^ 0x1b873593, 0x165667b1); h ^= h >>> 15; return (Math.imul(h, 0x85ebca6b) >>> 8 & 0xffff) / 65535; };
const WALLS = [[243, 243, 240], [238, 235, 228], [247, 248, 247], [234, 227, 214], [240, 239, 235], [229, 229, 227], [243, 237, 225], [223, 220, 213], [243, 243, 240], [239, 238, 234], [240, 221, 160], [238, 205, 178]];
const TOWERS = [[226, 230, 231], [205, 215, 220], [240, 239, 234], [190, 202, 210]];

function buildings(list, q, X, Y) {
  const cells = new Map();
  for (const b of list) {
    const t = thin(b[2], SLACK * q), r = t.ring; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    if (r.length < 6) continue;
    for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); y0 = Math.min(y0, r[i + 1]); y1 = Math.max(y1, r[i + 1]); }
    const cx = (x0 + x1) / 2 / q, cy = (y0 + y1) / 2 / q, i = clamp3(Math.floor((cx - X) / CELL + 1.5)), j = clamp3(Math.floor((cy - Y) / CELL + 1.5)), k = i + '_' + j;
    let c = cells.get(k); if (!c) cells.set(k, c = { x: X + (i - 1) * CELL, y: Y + (j - 1) * CELL, list: [], n: 0, m: 0, top: 0, r: 0 });
    const faces = []; for (let f = 0; f < b[3].length; f += 3) { const a = t.id[b[3][f]], d = t.id[b[3][f + 1]], e = t.id[b[3][f + 2]]; if (a !== d && d !== e && a !== e) faces.push(a, d, e); }
    const size = Math.max(b[0] / 10, Math.hypot(x1 - x0, y1 - y0) / q * .5);
    c.list.push({ h: b[0], roof: b[1], r, faces, cx, cy, size, seed: hash(b[2][0], b[2][1]) }); c.n += r.length / 2 * 5; c.m += r.length * 3 + faces.length;
    c.top = Math.max(c.top, b[0] / 10); c.r = Math.max(c.r, Math.hypot(Math.max(Math.abs(x0 / q - c.x), Math.abs(x1 / q - c.x)), Math.max(Math.abs(y0 / q - c.y), Math.abs(y1 / q - c.y))));
  }
  const out = [];
  for (const c of cells.values()) {
    c.list.sort((a, b) => b.size - a.size); // the biggest first: a far cell draws only the beginning of its index
    const P = new Int16Array(c.n * 4), C = new Uint8Array(c.n * 4), M = new Uint8Array(c.n * 4), I = c.n > 65535 ? new Uint32Array(c.m) : new Uint16Array(c.m), sizes = new Float32Array(c.list.length), ends = new Uint32Array(c.list.length);
    let n = 0, m = 0;
    c.list.forEach((b, at) => {
      const gx = Math.max(0, Math.min(255, Math.round((b.cx - c.x) / 3 + 128))), gy = Math.max(0, Math.min(255, Math.round((b.cy - c.y) / 3 + 128))), first = n, r = b.r, tall = b.h > 340 && hash(b.h, r[1]) < .55, k = r.length / 2;
      const put = (x, y, h, u, v, R, G, B, glass, turn) => { P[4 * n] = Math.round((x / q - c.x) * 4); P[4 * n + 1] = h; P[4 * n + 2] = Math.round(-(y / q - c.y) * 4); P[4 * n + 3] = u; C[4 * n] = R; C[4 * n + 1] = G; C[4 * n + 2] = B; C[4 * n + 3] = glass; M[4 * n] = turn; M[4 * n + 1] = v; M[4 * n + 2] = gx; M[4 * n + 3] = gy; n++; };
      // roofs of the survey are dark photographs with shadows in them: lift them towards whitewash and concrete, each house its own amount
      let R = b.roof >> 16, G = b.roof >> 8 & 255, B = b.roof & 255; const red = R > G * 1.22 && R > B * 1.35, lift = red ? .1 : .5 + .35 * b.seed, tone = 198 + 44 * hash(b.h, r[0]);
      R = R + (tone * .92 - R) * lift; G = G + (tone * .955 - G) * lift; B = B + (tone * .995 - B) * lift; if (red) { R = Math.min(R, 132); G = Math.min(G * .84, 72); B = Math.min(B * .8, 58); }
      for (let i = 0; i < r.length; i += 2) put(r[i], r[i + 1], b.h, -1, 0, R, G, B, b.seed * 255, 0);
      for (const f of b.faces) I[m++] = first + f;
      const W = tall ? TOWERS[Math.floor(b.seed * 3.99)] : WALLS[Math.floor(b.seed * (b.h > 200 ? 9.99 : 11.99))], glass = tall ? 200 + 55 * hash(r[1], b.h) : 90 * hash(r[1], b.h), floors = Math.min(255, Math.max(1, Math.round(b.h / 32)));
      for (let i = 0; i < k; i++) {
        const j = (i + 1) % k, x = r[2 * i], y = r[2 * i + 1], X2 = r[2 * j], Y2 = r[2 * j + 1], L = Math.hypot(X2 - x, Y2 - y); if (L < 1) continue;
        const turn = Math.round((Math.atan2(-(X2 - x), Y2 - y) / (2 * Math.PI) + 1) * 256) & 255, bays = Math.max(1, Math.round(L / q / (tall ? 3.25 : 3)));
        put(x, y, 0, 0, 0, ...W, glass, turn); put(X2, Y2, 0, bays, 0, ...W, glass, turn); put(X2, Y2, b.h, bays, floors, ...W, glass, turn); put(x, y, b.h, 0, floors, ...W, glass, turn);
        I[m++] = n - 4; I[m++] = n - 3; I[m++] = n - 2; I[m++] = n - 4; I[m++] = n - 2; I[m++] = n - 1;
      }
      sizes[at] = b.size; ends[at] = m;
    });
    out.push({ x: c.x, y: c.y, r: c.r, top: c.top, P: P.slice(0, 4 * n), C: C.slice(0, 4 * n), M: M.slice(0, 4 * n), I: I.slice(0, m), sizes, ends });
  }
  return out;
}

// Streets as ribbons with mitred bends, all pavements first and then all carriageways, so that no pavement crosses a junction.
// aP int16 x4 = east, south, metres along, side (-1, 1);  aC uint8 x4 = kind (0 pavement, 1 carriageway), half width in 0.25 m, 0, 0
function streets(list, q, X, Y) {
  let n = 0, m = 0; for (const r of list) { const k = r[1].length / 2; if (k > 1) { n += k * 4; m += (k - 1) * 12; } }
  const P = new Int16Array(n * 4), C = new Uint8Array(n * 4), I = n > 65535 ? new Uint32Array(m) : new Uint16Array(m), labels = []; let half_ = 0; n = m = 0;
  for (const kind of [0, 1]) for (const [w, p, name] of list) {
    if (!kind) half_ = -1; else if (half_ < 0) half_ = m; // where the carriageways begin
    const k = p.length / 2; if (k < 2) continue; const half = w / 8 + (kind ? 0 : 2); let along = 0, longest = 0, best = null; // width in quarter metres
    for (let i = 0; i < k; i++) {
      const x = p[2 * i], y = p[2 * i + 1]; let ax = 0, ay = 0, bx = 0, by = 0;
      if (i) { const L = Math.hypot(x - p[2 * i - 2], y - p[2 * i - 1]) || 1; ax = (x - p[2 * i - 2]) / L; ay = (y - p[2 * i - 1]) / L; along += L / q; if (L > longest) { longest = L; best = [(x + p[2 * i - 2]) / 2 / q, (y + p[2 * i - 1]) / 2 / q, ax, ay]; } }
      if (i < k - 1) { const L = Math.hypot(p[2 * i + 2] - x, p[2 * i + 3] - y) || 1; bx = (p[2 * i + 2] - x) / L; by = (p[2 * i + 3] - y) / L; }
      if (!i) { ax = bx; ay = by; } if (i === k - 1) { bx = ax; by = ay; }
      let tx = ax + bx, ty = ay + by; const T = Math.hypot(tx, ty); if (T < .2) { tx = bx; ty = by; } else { tx /= T; ty /= T; }
      const s = half / Math.max(.5, tx * bx + ty * by), ex = i === 0 ? -half * .5 : i === k - 1 ? half * .5 : 0; // run a little into the junction
      for (const side of [1, -1]) { P[4 * n] = Math.round((x / q - ty * s * side + tx * ex - X) * 4); P[4 * n + 1] = -Math.round((y / q + tx * s * side + ty * ex - Y) * 4); P[4 * n + 2] = Math.min(32767, Math.round(along)); P[4 * n + 3] = side; C[4 * n] = kind * 255; C[4 * n + 1] = Math.min(255, Math.round(half * 4)); n++; }
      if (i) { I[m++] = n - 4; I[m++] = n - 3; I[m++] = n - 2; I[m++] = n - 3; I[m++] = n - 1; I[m++] = n - 2; }
    }
    if (kind && name && best) labels.push({ x: best[0], y: best[1], he: name[1], en: name[0], w: w * longest / q });
  }
  labels.sort((a, b) => b.w - a.w);
  return { P: P.slice(0, 4 * n), C: C.slice(0, 4 * n), I: I.slice(0, m), half: half_, labels: labels.slice(0, 90) };
}

// One point a tree: int16 x4 = east, south, crown radius (decimetres), a number of its own. Mixed, so that any first part is a fair sample.
function trees(t, q, X, Y) {
  const n = t.length / 3, order = Uint32Array.from({ length: n }, (_, i) => i), key = Float32Array.from({ length: n }, (_, i) => hash(t[3 * i], t[3 * i + 1])); order.sort((a, b) => key[a] - key[b]);
  const P = new Int16Array(n * 4);
  order.forEach((i, k) => { P[4 * k] = Math.round((t[3 * i] / q - X) * 4); P[4 * k + 1] = -Math.round((t[3 * i + 1] / q - Y) * 4); P[4 * k + 2] = t[3 * i + 2]; P[4 * k + 3] = Math.round(hash(t[3 * i + 1], t[3 * i]) * 1000); });
  return P;
}

// The ground of the whole city, packed by scripts/phone_land_bake.mjs: every number is the difference to the one before, low bytes first.
function readLand(buf) {
  const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), B = new Uint8Array(buf, 4 + n), move = [];
  const planes = (A, k, at) => { const w = A.BYTES_PER_ELEMENT, m = A.length / k; for (let c = 0; c < k; c++) { let p = 0; const o = at + c * m * w; for (let i = 0; i < m; i++) { let d = B[o + i] | B[o + m + i] << 8; if (w === 4) d |= B[o + 2 * m + i] << 16 | B[o + 3 * m + i] << 24; p += (d >>> 1) ^ -(d & 1); A[i * k + c] = p; } } move.push(A.buffer); return A; };
  const parts = head.parts.map((p) => { const K = new Uint8Array(p.nv * 2); for (let c = 0; c < 2; c++) for (let i = 0, v = 0; i < p.nv; i++) K[2 * i + c] = v = v + B[p.K + c * p.nv + i] & 255; move.push(K.buffer); return { ...p, P: planes(new Int16Array(p.nv * 2), 2, p.P), K, I: planes(p.wide ? new Uint32Array(p.nf) : new Uint16Array(p.nf), 1, p.I) }; });
  return [{ parts, shore: head.shore, stones: head.stones, boats: head.boats }, move];
}

self.onmessage = async ({ data: { id, key, url, x, y, q, land } }) => {
  if (land) { try { const r = await fetch(url); if (!r.ok) throw Error('land ' + r.status); const [d, move] = readLand(await unpack(r)); postMessage({ key: 'land', land: d }, move); } catch (e) { postMessage({ key: 'land', error: String(e && e.message || e) }); } return; }
  try {
    const r = await fetch(url); if (!r.ok) throw Error(key + ' ' + r.status);
    const raw = readPreview(new Uint8Array(await unpack(r)));
    const cells = buildings(raw.buildings, q, x, y), road = streets(raw.roads, q, x, y), tree = trees(raw.trees, q, x, y), move = [road.P.buffer, road.C.buffer, road.I.buffer, tree.buffer];
    for (const c of cells) move.push(c.P.buffer, c.C.buffer, c.M.buffer, c.I.buffer, c.sizes.buffer, c.ends.buffer);
    postMessage({ id, key, cells, road, tree }, move);
  } catch (e) { postMessage({ id, key, error: String(e && e.message || e) }); }
};
