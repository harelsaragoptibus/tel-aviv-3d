import { homeRoofs, boxOf } from './roof-layout.mjs?v=141';
// Geometry kernels shared by module workers and the no-worker fallback.
// No DOM, renderer or scene objects cross the worker boundary.
export const signedArea = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], c = p[(i + 1) % p.length]; s += a[0] * c[1] - c[0] * a[1]; } return s / 2; };
export const frontAttr = (b, e, w) => { const o = b.fr && b.fr[e]; return o === undefined || !b.fr ? w : [o & 255, (o >> 8) & 255, o >> 16, w[3] + 8]; }; // the wall's place in the texture instead of its door cells
export function wallDoors(b, i, curved, up) { const r = [0, 0, 0, curved ? 2 : 0]; let n = 0; if (b.doors) for (const d of b.doors) if ((up ? d.e0 : d.e) === i) { if (n < 3) r[n++] = (up ? d.c0 : d.c) + 1; r[3] = curved ? 2 : 1; } if (b.listed && b.listed.plain && b.listed.plain.includes(i)) r[3] = b.listed.noshop ? 4 : 3; return r; }
export function curvedEdges(P) { // edges that approximate a round corner: at least three short ones in a row, turning the same way a little each time
  const n = P.length, L = [], A = []; for (let i = 0; i < n; i++) { const a = P[i], c = P[(i + 1) % n]; L.push(Math.hypot(c[0] - a[0], c[1] - a[1])); A.push(Math.atan2(c[1] - a[1], c[0] - a[0])); }
  const turn = (i) => { let d = A[(i + 1) % n] - A[i]; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; }, out = new Set();
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, k = (i + 2) % n; if (L[i] > 3.4 || L[j] > 3.4 || L[k] > 3.4 || L[j] < 0.25) continue; const t1 = turn(i), t2 = turn(j); if (t1 > 0.06 && t2 > 0.06 && t1 < 0.75 && t2 < 0.75) { out.add(i); out.add(j); out.add(k); } }
  return out; }

export function buildTile(buildings, THREE) {
  const job = buildTileSteps(buildings, THREE);
  let step;
  do { step = job.next(); } while (!step.done);
  return step.value;
}

export function* buildTileSteps(buildings, THREE) {
  let nv = 0, ni = 0;
  const all = [], metadata = [], spots = [];
  for (const { volumes: vols } of buildings) {
    const vs = vols.map((vol) => { let f; try { f = THREE.ShapeUtils.triangulateShape(vol.pts.map((q) => new THREE.Vector2(q[0], q[1])), []); } catch { f = []; } nv += vol.pts.length * (vol.open ? 6 : 5); ni += vol.pts.length * 6 + f.length * (vol.open ? 6 : 3); return { vol, f }; });
    all.push(vs);
    if (all.length % 32 === 0) yield;
  }
  const pos = new Float32Array(nv * 3), wall = new Float32Array(nv * 3), info = new Uint8Array(nv * 4), tint = new Uint8Array(nv * 4), nrm = new Int8Array(nv * 4), door = new Uint8Array(nv * 4), year = new Float32Array(nv), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  const starts = new Int32Array(buildings.length + 1);
  let v = 0, ii = 0;
  for (const [bi,b] of buildings.entries()) {
    starts[bi] = v;
    const { seed, multi, roof } = b, rk = roof[3];
    let roofY, curved;
    for (const { vol, f } of b.hidden ? [] : all[bi]) {
      const p = vol.pts, n = p.length, ccw = signedArea(p) < 0 ? -1 : 1, y0 = vol.y0, h = vol.y1, tn = vol.tint || [0, 0, 0], tv = vol.variant || 0, pt = vol.p1 || p;
      const fl = multi ? Math.max(1, Math.min(255, Math.round(h / 3.6))) : b.floors;
      const setInfo = (k) => { info[k * 4] = b.style; info[k * 4 + 1] = seed; info[k * 4 + 2] = fl; info[k * 4 + 3] = (b.flags & (b.fr || b.arc ? 62 : 63) & 127) | (b.nohome ? 128 : 0); year[k] = b.year + (b.stone ? .25 : b.wear === 1 ? .5 : b.wear === 2 ? .75 : 0); tint[k * 4] = tn[0]; tint[k * 4 + 1] = tn[1]; tint[k * 4 + 2] = tn[2]; tint[k * 4 + 3] = tv; };
      let per = 0; if (vol.wrap) for (let i = 0; i < n; i++) { const a = p[i], c = p[(i + 1) % n]; per += Math.hypot(c[0] - a[0], c[1] - a[1]); }
      let run = 0; const ring = b.arc && p === b.arc.ring, wd = (p === b.pts || ring) && !vol.wrap && (b.style <= 7), cv = wd && b.style === 2 ? (curved = curvedEdges(p)) : null;
      // Write directly into the final arrays. An overview tile can have
      // hundreds of thousands of corners, each with the same attribute layout.
      function vertex(q, y, u, length, height, nx, ny, nz, nw) {
        const a = v*3, b = v*4;
        pos[a] = q[0]; pos[a+1] = y; pos[a+2] = -q[1];
        wall[a] = u; wall[a+1] = length; wall[a+2] = height;
        nrm[b] = nx; nrm[b+1] = ny; nrm[b+2] = nz; nrm[b+3] = nw;
        setInfo(v++);
      }
      function triangle(a,b,c) {
        idx[ii++] = a;
        idx[ii++] = b;
        idx[ii++] = c;
      }
      for (let i = 0; i < n; i++) {
        const a = p[i], c = p[(i + 1) % n], len = Math.hypot(c[0] - a[0], c[1] - a[1]), dw = b.volumes[b.front] === vol ? frontAttr(b, i, [0, 0, 0, 0]) : wd ? ring || !b.arc ? frontAttr(b, i, wallDoors(b, i, cv && cv.has(i))) : wallDoors(b, i, cv && cv.has(i), true) : null;
        const u0 = vol.wrap ? run : 0, L = vol.wrap ? per : len; run += len;
        const hw = b.br && p === b.pts && b.br.has(i) ? y0 : h, v0 = v;
        const nx = len ? (c[1]-a[1])/len*127*ccw : 0;
        const nz = len ? (c[0]-a[0])/len*127*ccw : 0;
        const nw = len ? 127*ccw : 0;
        vertex(a, y0, u0, L, vol.H || h, nx, 0, nz, nw);
        vertex(c, y0, u0+len, L, vol.H || h, nx, 0, nz, nw);
        vertex(pt[(i+1)%n], hw, u0+len, L, vol.H || h, nx, 0, nz, nw);
        vertex(pt[i], hw, u0, L, vol.H || h, nx, 0, nz, nw);
        if (dw) for (let k = v0; k < v; k++) door.set(dw, k*4);
        if (vol.skE) for (let k = v0; k < v; k++) { tint[k * 4] = vol.skE[i] & 255; tint[k * 4 + 1] = vol.skE[i] >> 8; }
        triangle(v0, v0+1, v0+2);
        triangle(v0, v0+2, v0+3);
      }
      const r0 = v, ry = !multi && !vol.crown && b.style >= 0 && b.style <= 7 && h > 5 ? h - 0.75 : vol.ry ?? h; // the roof lies behind a parapet
      if (!vol.crown) roofY = ry;
      const bx = pt === b.pts && b.box || boxOf(pt), way = Math.round((Math.atan2(bx.uy, bx.ux) / Math.PI + 2) % 1 * 65535) % 65536; // which way the sheets of the roof lie
      for (let i = 0; i < n; i++) {
        const offset = v*4;
        door[offset] = way >> 8; door[offset+1] = way & 255;
        vertex(pt[i], ry, 0, -1, h, 0, 127, 0, 127);
        if (rk !== 255) {
          tint[offset] = Math.max(1, roof[0]);
          tint[offset+1] = roof[1];
          tint[offset+2] = roof[2];
          if (rk === 1) info[offset+3] |= 64;
        } else tint.fill(0, offset, offset+4);
      }
      for (const tr of f) triangle(r0+tr[0], r0+tr[1], r0+tr[2]);
      if (vol.open) {
        const s0 = v;
        for (let i = 0; i < n; i++) vertex(p[i], y0, 0, -2, h, 0, -127, 0, 127);
        for (const tr of f) triangle(s0+tr[0], s0+tr[2], s0+tr[1]);
      }
    }
    if (b.residential) spots.push({ b, h: roofY ?? b.h, A: b.area });
    metadata.push({ roofY, curved });
    if (bi % 16 === 15) yield;
  }
  starts[buildings.length] = v;
  const { heaters, rooms } = homeRoofs(spots);
  buildings.forEach((b, i) => {
    if (b.residential) Object.assign(metadata[i], { box: b.box, hot: b.hot });
  });
  return { pos, wall, info, nrm, door, tint, year, idx, starts, metadata, heaters, rooms };
}

// A survey building can occupy several cells. Pack the actual collision grid
// once without cloning the buildings and their associated scene references.
export function packFootprints(grid, cell) {
  const offsets = new Map(), cells = new Map();
  let size = 0;
  for (const [key, list] of grid) {
    cells.set(key, list.map(b => {
      if (!offsets.has(b)) {
        offsets.set(b, size);
        size += 5 + 2 * b.pts.length;
      }
      return offsets.get(b);
    }));
  }
  const data = new Float64Array(size);
  for (const [b, offset] of offsets) {
    data.set(b.bb, offset);
    data[offset + 4] = b.pts.length;
    let i = offset + 5;
    for (const p of b.pts) {
      data[i++] = p[0];
      data[i++] = p[1];
    }
  }
  return { cell, cells, data };
}

function inside({ cell, cells, data }, x, y) {
  const offsets = cells.get(Math.floor(x / cell) * 100003 + Math.floor(y / cell));
  if (!offsets) return false;
  for (const offset of offsets) {
    if (x < data[offset] || x > data[offset+2] || y < data[offset+1] || y > data[offset+3]) continue;
    const start = offset + 5, end = start + 2 * data[offset+4];
    let hit = false;
    for (let i = start, j = end - 2; i < end; j = i, i += 2) {
      const xi = data[i], yi = data[i+1], xj = data[j], yj = data[j+1];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
    }
    if (hit) return true;
  }
  return false;
}

const directions = Array.from({ length: 8 }, (_, a) => [Math.cos(a * .785), Math.sin(a * .785)]);
function fit(grid, x, y, radius) {
  scale: for (const k of [1, .8, .62, .46, .33]) {
    const r = radius * k;
    for (const [dx, dy] of directions) {
      for (const f of [1, .95, .85, .75, .6, .45, .3]) {
        if (inside(grid, x + dx * r * f, y + dy * r * f)) continue scale;
      }
    }
    return k;
  }
  return 0;
}

export async function fitCrowns({ grid, trees }, yieldBatch) {
  const scales = new Float64Array(trees.length / 3);
  for (let i = 0; i < scales.length; ++i) {
    if (yieldBatch && i % 1000 === 0) await yieldBatch();
    scales[i] = fit(grid, trees[3*i], trees[3*i+1], trees[3*i+2]);
  }
  return { scales };
}
