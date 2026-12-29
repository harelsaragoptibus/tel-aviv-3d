import {outletEdge} from './estuary.mjs?v=141';
import {onLanding} from './boathouse.mjs?v=141';

// The Yarkon is split at polygon boundaries. Follow the connected pieces
// upstream from its outlet, omitting the Ayalon channel and nearby ponds.
// Remember both sides of shared edges so no bank cuts across a join.
function reaches(polygons) {
  const owners = new Map(), stream = new Set();
  for (const {r: [p]} of polygons) {
    if (p.length < 6) continue;
    let ymin = Infinity, xmin = Infinity, ymax = -Infinity;
    for (let i = 0; i < p.length; i += 2) {
      xmin = Math.min(xmin, p[i]);
      ymin = Math.min(ymin, p[i+1]);
      ymax = Math.max(ymax, p[i+1]);
    }
    if (xmin > 3100 || ymax < 880 || ymin > 2150) continue;
    const part = {p, river: ymin >= 880, next: [], skip: new Set()};
    for (let i = 0; i < p.length; i += 2) {
      const j = (i+2) % p.length;
      const a = [p[i], p[i+1]], b = [p[j], p[j+1]];
      if (outletEdge(a,b)) { stream.add(part); part.skip.add(i); continue; }
      const key = a[0] < b[0] || a[0] === b[0] && a[1] < b[1] ? a+'|'+b : b+'|'+a;
      const other = owners.get(key);
      if (other) {
        part.next.push(other.part); other.part.next.push(part);
        part.skip.add(i); other.part.skip.add(other.i);
      } else owners.set(key, {part, i});
    }
  }
  for (const part of stream) for (const other of part.next) if (other.river) stream.add(other);
  return stream;
}

const random = v => { const t = Math.sin(v*127.1 + 311.7)*43758.5453; return t-Math.floor(t); };

// flatLayer uses 0.06 to order paint but both water and lawn are at
// zero. Roll from the lawn through soil back down to the water surface.
// Ease into unbroken water at each side of the club's landing.
function section(x, y, nx, ny, limit = Infinity) {
  const edge = onLanding(x-3.5,y) || onLanding(x+3.5,y) ? .025 :
    onLanding(x-7,y) || onLanding(x+7,y) ? .55 : 1;
  const taper = Math.min(edge, Math.max(.025, Math.min(x+1430,3100-x)/6));
  const v = random(x + y*31.2), h = (.08 + .12*v)*taper;
  const w = taper*Math.min(limit, (.86 + .35*Math.sin(x*.16 + y*.11) + .33*random(x*3.1-y)) * (x > 1390 ? .65 : 1));
  const tone = .76 + .48*random(x*2.61+y);
  const point = (t, z, r, g, b) => [x + nx*t, z, -(y + ny*t), r*tone, g*tone, b*tone];
  return [
    point(0, 0, .24, .30, .12),
    point(w*.32, h, .12+.055*v, .15+.072*v, .07),
    point(w*.71, h*.36, .113, .086, .044),
    point(w, 0, .04, .031, .018)
  ];
}

function append(page, row) {
  if (page.rows.has(row)) return page.rows.get(row);
  const start = page.pos.length/3;
  page.rows.set(row, start);
  for (const [x, h, z, r, g, b] of row) {
    page.pos.push(x,h,z);
    page.col.push(Math.round(r*255), Math.round(g*255), Math.round(b*255));
  }
  return start;
}

export async function mobileBanks(polygons, {roadGap, pathGap, yieldBatch}) {
  const pages = new Map(), reeds = [];
  const parts = reaches(polygons), joins = new Map();
  // Compute one inward direction per bank vertex, including the six
  // endpoints where the four mapped stretches meet. Shared edges do not
  // enter this sum, since they are open water.
  for (const part of parts) {
    const {p, skip} = part;
    let area = 0;
    for (let i = 0; i < p.length; i += 2) {
      const j = (i+2) % p.length;
      area += p[i]*p[j+1] - p[j]*p[i+1];
    }
    const side = part.side = Math.sign(area);
    part.normals = [];
    for (let i = 0; i < p.length; i += 2) {
      const j = (i+2) % p.length, dx = p[j]-p[i], dy = p[j+1]-p[i+1];
      const k = side / (Math.hypot(dx,dy) || 1), nx = -dy*k, ny = dx*k;
      part.normals.push([nx,ny]);
      if (skip.has(i)) continue;
      for (const at of [i,j]) {
        const key = p[at]+','+p[at+1];
        let v = joins.get(key);
        if (!v) joins.set(key, v = {u: 0, v: 0, n: 0});
        v.u += nx; v.v += ny; v.n++;
      }
    }
  }
  let count = 0;
  for (const {p, skip, side, normals} of parts) {
    const narrow = [];
    const corners = normals.map((_, i) => {
      const x = p[i*2], y = p[i*2+1];
      const normal = joins.get(x+','+y);
      if (!normal) return null;
      const {u,v,n} = normal, d = (u*u + v*v)/n, k = 1 / Math.max(.46, d);
      // At the pointed end of a narrow inlet the two banks approach
      // each other. Taper both from the angle between their edges.
      narrow[i] = d < .2 ? .88 * Math.sqrt(d/2) : Infinity;
      return section(x, y, u*k, v*k);
    });
    for (let i = 0; i < p.length; i += 2) {
      if (skip.has(i)) continue;
      const j = (i+2) % p.length, dx = p[j]-p[i], dy = p[j+1]-p[i+1];
      const length = Math.hypot(dx,dy), steps = Math.ceil(length/3.45);
      const [u,v] = normals[i/2];
      let a = corners[i/2];
      for (let k = 1; k <= steps; k++) {
        if (++count % 200 === 0) await yieldBatch();
        const b = k === steps ? corners[j/2] :
          section(p[i]+dx*k/steps, p[i+1]+dy*k/steps, u, v,
            Math.min(narrow[i/2]*k, narrow[j/2]*(steps-k))*length/steps);
        const x = (a[0][0]+b[0][0])/2, y = -(a[0][2]+b[0][2])/2;
        if (x < -1430 || x > 3100 || onLanding(x,y) || a.some(q => onLanding(q[0], -q[2])) ||
            b.some(q => onLanding(q[0], -q[2]))) { a = b; continue; }
        const ix = Math.floor(x/144), iy = Math.floor(y/144), key = ix*100003+iy;
        let page = pages.get(key);
        if (!page) pages.set(key, page = {x: ix*144+72, y: iy*144+72, pos: [], col: [], idx: [], rows: new Map()});
        const first = append(page, side > 0 ? a : b), last = append(page, side > 0 ? b : a);
        for (let t = 0; t < 3; t++) {
          const lo = first+t, hi = last+t;
          page.idx.push(lo,hi,hi+1,lo,hi+1,lo+1);
        }
        // Tufts gather in irregular beds several metres apart. Keep both
        // pedestrian access and the rowing club steps open.
        const patch = Math.sin(x/19 + Math.sin(y/13)*2) + .8*Math.sin(x/47 + y/31 + 2);
        if (patch > -.35 && random(x + 2*y) < .56 && length/steps > 1.25) {
          const q = random(x*1.1-y), r = .28 + .44*q;
          const px = a[2][0]*(1-r)+b[2][0]*r, py = -a[2][2]*(1-r)-b[2][2]*r;
          if (!onLanding(px,py) && roadGap(px,py) > 2.4 && pathGap(px,py) > 1.4) {
            const s = .55 + .52*random(y-x*3.2);
            reeds.push([px,py,-.014,6.28*q,[s,s*(.72+.35*q),s]]);
          }
        }
        a = b;
      }
    }
  }
  for (const page of pages.values()) delete page.rows;
  return {pages, reeds};
}
