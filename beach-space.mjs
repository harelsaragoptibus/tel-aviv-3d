// Plan view in east/north metres, the same positive heading as beach.js.
// Half extents include a little clearance for trim, hands and feet.
export function footprint(x, y, yaw, length, width) {
  const u = Math.cos(yaw), v = Math.sin(yaw);
  const dx = Math.abs(u) * length + Math.abs(v) * width;
  const dy = Math.abs(v) * length + Math.abs(u) * width;
  return {x, y, u, v, length, width,
    i0: Math.floor((x - dx) / 5), i1: Math.floor((x + dx) / 5),
    j0: Math.floor((y - dy) / 5), j1: Math.floor((y + dy) / 5)};
}

// Project onto both pairs of local axes. A long access mat only occupies
// its actual strip, even where it cuts diagonally across several cells.
export function overlaps(a, b) {
  const x = b.x - a.x, y = b.y - a.y;
  const c = Math.abs(a.u*b.u + a.v*b.v), s = Math.abs(a.u*b.v - a.v*b.u);
  return Math.abs(a.u*x + a.v*y) < a.length + c*b.length + s*b.width
      && Math.abs(a.u*y - a.v*x) < a.width + c*b.width + s*b.length
      && Math.abs(b.u*x + b.v*y) < b.length + c*a.length + s*a.width
      && Math.abs(b.u*y - b.v*x) < b.width + c*a.width + s*a.length;
}

export function beachSpace() {
  const cells = new Map();
  return {
    add(r) {
      for (let i = r.i0; i <= r.i1; i++) for (let j = r.j0; j <= r.j1; j++) {
        const key = i * 100003 + j;
        let list = cells.get(key);
        if (!list) cells.set(key, list = []);
        list.push(r);
      }
    },
    blocked(r) {
      for (let i = r.i0; i <= r.i1; i++) for (let j = r.j0; j <= r.j1; j++) {
        const list = cells.get(i * 100003 + j);
        if (list) for (const other of list) if (overlaps(r, other)) return true;
      }
      return false;
    }
  };
}

export function onSand(r, sand) {
  if (!sand(r.x, r.y)) return false;
  for (let i = -1; i <= 1; i += 2) for (let j = -1; j <= 1; j += 2)
    if (!sand(r.x + i*r.u*r.length - j*r.v*r.width, r.y + i*r.v*r.length + j*r.u*r.width)) return false;
  return true;
}

function accessStrips(mats) {
  return mats.map(([[ax, ay], [bx, by]]) => {
    const dx = bx - ax, dy = by - ay;
    return footprint((ax + bx) / 2, (ay + by) / 2, Math.atan2(dy, dx), Math.hypot(dx, dy)/2, .9);
  });
}

// A few white discs in the aerial lie across a mapped access mat.
// Omit only a conflicting pole or sand heap. Keep every other position
// and the same sparse selection of parasols on phones.
export function hireParasols(rows, mats, lowq) {
  const strips = accessStrips(mats);
  return rows.filter(([x,y,,,scale], i) => {
    if (lowq && i % 3) return false;
    const radius = .34*scale + .04;
    for (const strip of strips) {
      const dx = x - strip.x, dy = y - strip.y;
      const u = Math.max(0, Math.abs(strip.u*dx + strip.v*dy) - strip.length);
      const v = Math.max(0, Math.abs(strip.u*dy - strip.v*dx) - strip.width);
      if (u*u + v*v < radius*radius) return false;
    }
    return true;
  });
}

// Reserve rendered furniture. Leave the open space under large public
// shades available to bathers, with just the masts and tables protected.
export function beachFurniture({mat, shade, guard}, bars) {
  const space = beachSpace();
  for (const r of accessStrips(mat))
    space.add(footprint(r.x, r.y, Math.atan2(r.v, r.u), r.length + .08, r.width + .08));
  for (const [x, y, , a] of bars) {
    // The wicker chairs reach 2.26 m along one side of the 3.95 m roof.
    space.add(footprint(x + .15*Math.cos(a), y + .15*Math.sin(a), a, 2.23, 2.07));
  }
  let large = 0;
  for (const [x, y, big] of shade) {
    const a = big ? large++ : .3, r = big ? 4.2 : 2.5, size = big ? .19 : .98;
    space.add(footprint(x, y, a, size, size));
    for (let k = 0; k < 6; k++) {
      const t = a - k * 1.0472;
      space.add(footprint(x + r*Math.cos(t), y + r*Math.sin(t), a, .18, .18));
    }
  }
  for (const [x, y, angle, w, d] of guard) {
    const length = Math.min(7.5, Math.max(4.6, d * .82)) / 2;
    const width = Math.min(8, Math.max(5, w * .82)) / 2;
    space.add(footprint(x, y, angle * Math.PI / 180, length + 2.4, width + 2.6));
  }
  return space;
}

export const chairSpace = (x, y, yaw) => footprint(x, y, yaw, 1.07, .39);

// Keep the exact mapped parasol anchors. Cache the expensive checks on
// static ground under each candidate, then decide conflicts in grid order
// before sorting by viewing distance for the instance limit.
export function loungerLayout(grid, furniture, sand, rnd) {
  const cache = new WeakMap();
  function candidates(q) {
    if (cache.has(q)) return cache.get(q);
    const seats = [];
    for (const side of [-1, 1]) {
      const u = rnd(q[0] * 3.1 + q[1] + side);
      if (u < .12) continue;
      const a = Math.PI * .91 + (u - .5) * .3;
      const px = q[0] - Math.sin(a) * .62 * side, py = q[1] + Math.cos(a) * .62 * side;
      const room = chairSpace(px, py, a);
      if (!furniture.blocked(room) && onSand(room, sand)) seats.push({room, px, py, a, u});
    }
    cache.set(q, seats);
    return seats;
  }
  return (x, y, radius) => {
    const area = radius + 4, nearby = [], busy = beachSpace(), result = [];
    for (let i = Math.floor((x - area) / 20); i <= Math.floor((x + area) / 20); i++)
      for (let j = Math.floor((y - area) / 20); j <= Math.floor((y + area) / 20); j++)
        for (const q of grid.get(i * 100003 + j) || []) {
          const far = Math.hypot(q[0] - x, q[1] - y);
          if (far >= area) continue;
          busy.add(footprint(q[0], q[1], 0, .115, .115));
          nearby.push({q, far});
        }
    for (const {q, far} of nearby) for (const seat of candidates(q)) {
      if (busy.blocked(seat.room)) continue;
      busy.add(seat.room);
      if (far < radius) result.push({seat, far, y: q[1]});
    }
    return result.sort((a, b) => a.far - b.far);
  };
}
