// The road grid includes the width of each ribbon. Search the centre cell
// first, then only neighbours close enough to beat the current clearance.
export function roadClearance(grid, cell) {
  function nearest(key, x, y, best) {
    const rows = grid.get(key);
    if (!rows) return best;
    for (let i = 0; i < rows.length; ++i) {
      const s = rows[i], limit = best + s[4];
      if (limit < 0) continue;
      const ax = x - s[0], ay = y - s[1], dx = s[2] - s[0], dy = s[3] - s[1];
      const t = Math.max(0, Math.min(1, (ax * dx + ay * dy) / (dx * dx + dy * dy || 1e-6)));
      const ex = ax - t * dx, ey = ay - t * dy;
      // Use the same hypot rounding as the survey for close calls.
      if (ex * ex + ey * ey > limit * limit + 1e-8) continue;
      best = Math.min(best, Math.hypot(ex, ey) - s[4]);
    }
    return best;
  }
  return function gap(x, y) {
    const i = Math.floor(x / cell), j = Math.floor(y / cell), key = i * 100003 + j;
    let best = nearest(key, x, y, 99);
    const left = x - i * cell, bottom = y - j * cell;
    if (best < Math.min(left, bottom, cell - left, cell - bottom) - 1e-7) return best;
    const west = left <= best + 1e-7, east = cell - left <= best + 1e-7;
    const south = bottom <= best + 1e-7, north = cell - bottom <= best + 1e-7;
    for (let k = west ? -1 : 0; k <= (east ? 1 : 0); k++) {
      const base = key + k * 100003;
      if (k) best = nearest(base, x, y, best);
      if (south) best = nearest(base - 1, x, y, best);
      if (north) best = nearest(base + 1, x, y, best);
    }
    return best;
  };
}

// Kerb queries used to visit every segment of the same road once per
// sampled grid cell. Keep the survey's exact candidate set, narrowing it
// only by the largest lateral distance accepted by the kerb test.
export function kerbClearance(cells, cell, line, kerbOff) {
  const cache = new Map();
  function candidates(cx, cy) {
    const seen = new Set(), out = [];
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const roads = cells.get((cx + i) * 100003 + cy + j);
      if (!roads) continue;
      for (const r of roads) {
        if (seen.has(r)) continue;
        seen.add(r);
        const p = r.pts, s = line(r).s, reach = r.w / 2 + 8;
        for (let k = 1; k < p.length; k++) {
          const [x, y] = p[k-1], [bx, by] = p[k];
          // A repeated survey point has no direction. The original
          // kerb test treats its offset as zero across the search cells.
          const dx = bx - x, dy = by - y, l2 = dx * dx + dy * dy || 1e-6;
          if ((dx || dy) && (Math.max(x, bx) + reach < cx * cell || Math.min(x, bx) - reach > (cx+1) * cell ||
              Math.max(y, by) + reach < cy * cell || Math.min(y, by) - reach > (cy+1) * cell)) continue;
          const next=p[k+1];
          const nx=next ? next[0]-bx : 0, ny=next ? next[1]-by : 0;
          out.push({ r, x, y, dx, dy, nx, ny, l2, length: Math.sqrt(l2), start: s[k-1], reach });
        }
      }
    }
    return out;
  }
  return function clear(x, y, margin = .3) {
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell), key = cx * 100003 + cy;
    let rows = cache.get(key);
    if (!rows) cache.set(key, rows = candidates(cx, cy));
    for (const q of rows) {
      const ax = x - q.x, ay = y - q.y;
      const u = (ax * q.dx + ay * q.dy) / q.l2;
      if (u < 0) continue;
      if (u > 1) {
        // The point lies beyond this segment. If it also projects before
        // the next, sample the missing outer sector at the shared vertex.
        if (!(q.nx || q.ny)) continue;
        const ex=ax-q.dx, ey=ay-q.dy;
        if (ex*q.nx+ey*q.ny >= 0 || ex*ex+ey*ey > q.reach*q.reach) continue;
        const side = q.dx*q.ny - q.dy*q.nx < 0 ? 1 : -1;
        const s=q.start+q.length;
        const e=kerbOff(q.r,s,side) ?? kerbOff(q.r,s-.001,side);
        if(e!=null && ex*ex+ey*ey < (e+margin)*(e+margin)) return false;
        continue;
      }
      const c = (q.dx * ay - q.dy * ax) / q.length;
      if (Math.abs(c) > q.reach) continue;
      const e = kerbOff(q.r, q.start + u * q.length, c > 0 ? 1 : -1);
      if (e != null && Math.abs(c) < e + margin) return false;
    }
    return true;
  };
}

// A sample covers offsets from -.75 to +.75 m in .375 m increments.
// That stride is smaller than a half-metre cell, so every cell between
// the endpoints is covered. Store 32 adjacent columns per row bitmask.
export function bikePathGrid() {
  const rows = new Map();
  function markPath(x, y) {
    const left = Math.floor((x - .75) * 2), right = Math.floor((x + .75) * 2);
    const a = (left >> 5) * 100003, b = (right >> 5) * 100003;
    const start = -1 << (left & 31), end = -1 >>> (31 - (right & 31));
    const last = Math.floor((y + .75) * 2);
    for (let j = Math.floor((y - .75) * 2); j <= last; j++) {
      if (a === b) rows.set(a + j, rows.get(a + j) | (start & end));
      else {
        rows.set(a + j, rows.get(a + j) | start);
        rows.set(b + j, rows.get(b + j) | end);
      }
    }
  }
  function onBikePath(x, y) {
    const i = Math.floor(x * 2);
    return !!(rows.get((i >> 5) * 100003 + Math.floor(y * 2)) & (1 << (i & 31)));
  }
  return { markPath, onBikePath };
}
