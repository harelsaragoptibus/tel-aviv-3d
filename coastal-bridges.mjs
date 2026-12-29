import { BufferGeometry, Float32BufferAttribute } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const reading = [[-1572, 2148.9], [-1593, 2098.9], [-1613.5, 2033.8], [-1619.75, 2009.5], [-1622, 1994.2]];
const deckWidth = 4.4, pathWidth = 2;
// Footway 2037 meets shore fence 87 here. Its next recorded bend
// takes it west around the row of trees, before it rejoins path 31424.
const southLanding = [-1614.2088, 2031.0442];

// Footway 2037 runs continuously through both landings. The surveyed
// shore fences (OSM 1182352245 and 103189595) have no gate there.
// Split each at the two rails. One opening straddles a polyline vertex.
export function readingFences(id, q) {
  if ((id !== 509 && id !== 87) || q[0] !== 0) return [q];
  const span = id === 509 ? 0 : 2;
  const [ax, ay] = reading[span], [bx, by] = reading[span + 1];
  const run = Math.hypot(bx - ax, by - ay), u = (bx - ax) / run, v = (by - ay) / run;
  const half = (span === 0 ? deckWidth : pathWidth) / 2 + .15;
  const side = i => (q[i] - ax) * v - (q[i + 1] - ay) * u;
  const cuts = [];
  for (let i = 2; i + 3 < q.length; i += 2) {
    const a = side(i), b = side(i + 2);
    if (a === b) continue;
    for (const rail of [-half, half]) {
      const t = (rail - a) / (b - a);
      if (t < 0 || t >= 1) continue;
      const x = q[i] + t * (q[i + 2] - q[i]);
      const y = q[i + 1] + t * (q[i + 3] - q[i + 1]);
      const along = (x - ax) * u + (y - ay) * v;
      if (along >= 0 && along <= run) cuts.push({ i, t, x, y });
    }
  }
  if (cuts.length !== 2) return [q];
  const [a, b] = cuts.sort((p, q) => p.i - q.i || p.t - q.t);
  return [[...q.slice(0, a.i + 2), a.x, a.y], [q[0], q[1], b.x, b.y, ...q.slice(b.i + 2)]];
}

// Both the surveyed armour and procedural rubble use the sloping bank
// as their datum. Lower only rocks that would poke through the landing.
// Retain their list slots so the shape choices elsewhere stay unchanged.
export function readingRockHeight(x, y, size, h, level) {
  if (x < -1620 || x > -1586 || y < 2030 || y > 2103) return h;
  const [a,b] = reading[1], [c,d] = reading[2];
  const lateral = Math.abs((x-a)*(d-b) - (y-b)*(c-a)) / Math.hypot(c-a,d-b);
  if (lateral > 2.5 + 1.35 * size) return h;
  return Math.min(h, -.1 - 1.35 * size - level(x, y));
}

// From the bridge abutments up to the first full bend of the Yarkon.
export const mouth = { west: -1620, south: 1260, east: -1435, north: 1666 };

// At a grazing angle a ray can pass beneath the flat ground before it
// reaches the lowered river. Continue the mapped banks below that edge.
// The face meets both the high ground and the sea copy at the outlet.
export function mouthBanks(area, drop) {
  if (area?.k !== 'water' || !area.r[0]) return null;
  const ring = area.r[0], pos = [], col = [];
  const edge = (i, y, tone) => {
    pos.push(ring[i], y, -ring[i + 1]);
    col.push(...tone);
  };
  const lip = [.08, .105, .04], soil = [.12, .079, .047], wet = [.031, .024, .018];
  function strip(i, j, h, k, a, b) {
    edge(i, h, a); edge(j, h, a); edge(j, k, b);
    edge(i, h, a); edge(j, k, b); edge(i, k, b);
  }
  for (let i = 0; i < ring.length; i += 2) {
    const x = ring[i], y = ring[i + 1], j = (i + 2) % ring.length;
    if (x < mouth.west || x > mouth.east || y < mouth.south || y >= mouth.north) continue;
    strip(i, j, 0, -.32, lip, soil);
    strip(i, j, -.32, -drop - .15, soil, wet);
  }
  if (!pos.length) return null;
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  g.userData.lv = 0;
  return g;
}

// Both crossings meet the path at town level. The coastal height mask
// follows the centre of Wauchope and runs under Reading's middle span.
export function coastalBridges(box) {
  const spans = [];
  function bridge(path, width, colour, approach = 0, endWidth = width) {
    const angles = path.slice(1).map(([x, y], i) => Math.atan2(y - path[i][1], x - path[i][0]));
    for (let i = 0; i < angles.length; i++) {
      const a = path[i], b = path[i + 1], angle = angles[i];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]), parts = [];
      // Mitre the deck and the rail profiles at each bend.
      // Local z points to the right of the path.
      const inset = i ? Math.tan((angle - angles[i - 1]) / 2) : 0;
      const last = i === angles.length - 1;
      const taper = last ? (width - endWidth) / 2 : 0;
      const outset = last ? 0 : Math.tan((angles[i + 1] - angle) / 2);
      const start = z => -length / 2 - (i ? 0 : approach) - inset * z;
      const end = z => length / 2 + outset * z;
      function beam(h, w, y, z, c) {
        const g = box(length, h, w, 0, y, z, c), p = g.attributes.position;
        for (let k = 0; k < p.count; k++) {
          const far = p.getX(k) > 0, side = p.getZ(k);
          const edge = far ? side - Math.sign(side) * taper : side;
          p.setX(k, far ? end(edge) : start(edge));
          p.setZ(k, edge);
        }
        g.computeVertexNormals();
        parts.push(g);
      }
      beam(.1, width, .02, 0, 0x8d7f6c);
      if (colour !== null) for (const side of [-1, 1]) {
        const z = side * (width / 2 + .15);
        beam(.2, .22, 1.3, z, colour);
        beam(.28, .3, .12, z, colour);
        const from = start(z), run = end(z) - from, bays = Math.ceil(run / 5);
        const steps = Math.round(Math.hypot(run, taper) / bays / .32);
        // One shared post at each bend. Space pickets between the posts.
        for (let j = 0; j < bays * steps + (last ? 1 : 0); j++) {
          const t = j / (bays * steps), q = from + run * t, edge = z - side * taper * t;
          if (j % steps === 0) parts.push(box(.26, 1.3, .26, q, .65, edge, colour));
          else parts.push(box(.03, 1.05, .03, q, .75, edge, 0xb8ae8f));
        }
      }
      const span = mergeGeometries(parts);
      span.rotateY(angle);
      span.translate((a[0] + b[0]) / 2, 0, -(a[1] + b[1]) / 2);
      span.userData.lv = 0; // coast.solid must keep every vertex at deck height.
      spans.push(span);
    }
  }
  // Continue over path 536 until the full width rests on the west quay.
  bridge([[-1613.5, 1590.2], [-1515.5, 1664.2]], 5.2, 0xd6cfb6, 2);
  bridge([...reading.slice(0, 3), southLanding], deckWidth, 0x7d8386, 0, pathWidth);
  bridge([southLanding, ...reading.slice(3)], pathWidth, null);
  return spans;
}
