// XY in metres. Additional vertex coordinates (chainage, distance across
// a kerb) travel with each clipped edge so the paint phase never restarts.
export function grid(size = 16) {
  const cells = new Map();
  function visit(p, fn) {
    let l = Infinity, b = Infinity, r = -Infinity, t = -Infinity;
    for (const [x,y] of p) {
      l = Math.min(l,x); r = Math.max(r,x); b = Math.min(b,y); t = Math.max(t,y);
    }
    for (let i = Math.floor(l/size); i <= Math.floor(r/size); i++)
      for (let j = Math.floor(b/size); j <= Math.floor(t/size); j++) fn(i*100003+j);
  }
  return {
    clear() { cells.clear(); },
    all() { const items = new Set(); for (const cell of cells.values()) for (const item of cell) items.add(item); return items; },
    add(p, item) { visit(p, k => (cells.get(k) ?? cells.set(k, []).get(k)).push(item)); },
    near(p) {
      const out = new Set();
      visit(p, k => { for (const a of cells.get(k) ?? []) out.add(a); });
      return out;
    }
  };
}

export function half(p, distance) {
  const out = [];
  let a = p.at(-1), u = distance(a);
  for (const b of p) {
    const v = distance(b);
    if (u*v < 0) out.push(a.map((x,i) => x + (b[i]-x)*u/(u-v)));
    if (v >= 0) out.push(b);
    a = b; u = v;
  }
  return out;
}

const cross = (a,b,c) => (b[0]-a[0])*(c[1]-a[1]) - (b[1]-a[1])*(c[0]-a[0]);
export function area(p) {
  let s = 0;
  for (let i = 2; i < p.length; i++) s += cross(p[0],p[i-1],p[i]);
  return s/2;
}
export function faces(p) {
  const [a,b,c,d] = p;
  if (p.length === 3) return [p];
  const sign = Math.sign(area(p));
  if (p.every((a,i) => sign*cross(a,p[(i+1)%4],p[(i+2)%4]) > 0)) return [p];
  // Same diagonal as strip4, including folded strips on the inside of bends.
  return [[a,b,d],[b,c,d]].filter(q => Math.abs(area(q)) > 1e-9);
}

export function planes(p, margin = 0) {
  const sign = Math.sign(area(p));
  return p.map((a,i) => {
    const b = p[(i+1)%p.length], x = b[0]-a[0], y = b[1]-a[1];
    const s = sign / (Math.hypot(x,y) || 1);
    return q => s*(x*(q[1]-a[1])-y*(q[0]-a[0])) + margin;
  });
}

// Partition the subject as soon as it leaves each half plane. Keep the
// original polygon when there is no intersection, even at a shared edge.
export function subtract(p, mask) {
  if (mask.some(f => p.every(q => f(q) <= 1e-9))) return [p];
  let inside = p;
  const out = [];
  for (const f of mask) {
    if (inside.every(q => f(q) >= 0)) continue;
    const outside = half(inside, q => -f(q));
    inside = half(inside, f);
    if (Math.abs(area(inside)) < 1e-10) return [p];
    if (Math.abs(area(outside)) > 1e-10) out.push(outside);
  }
  return out;
}

export function emit(layer,p,paint) {
  const n = layer.n;
  for (const [x,y,s] of p) {
    layer.pos.push(x,0,-y);
    if (paint != null) layer.ka.push(s,paint);
  }
  for (let i = 2; i < p.length; i++) layer.idx.push(n,n+i-1,n+i);
  layer.n += p.length;
}

export function rectangle(x,y,u,v,len,w) {
  return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b]) =>
    [x+(a*u*len-b*v*w)/2,y+(a*v*len+b*u*w)/2]);
}

export function markingPlan(nodes) {
  const masks = grid(), approaches = grid();
  function block(p,kind) {
    const padded = planes(p,0.08);
    // Include clearance across grid boundaries.
    masks.add(p.flatMap(([x,y]) => [[x-.12,y-.12],[x+.12,y+.12]]),{p,kind,padded});
  }
  for (const links of nodes.values()) {
    if (links.length < 2) continue;
    const arms = [];
    for (const [r,i] of links) for (const j of [i-1,i+1]) {
      const a = r.pts[i], b = r.pts[j];
      if (!b) continue;
      const dx = b[0]-a[0], dy = b[1]-a[1], l = Math.hypot(dx,dy);
      if (l) arms.push({a,u:dx/l,v:dy/l,w:r.w});
    }
    if (arms.length < 3) continue;
    // A junction extends along each arm to the far edge of the crossing
    // carriageway. Ordinary two-arm continuations retain their lines.
    for (const {a:[x,y],u,v,w} of arms) {
      let reach = 0;
      for (const b of arms) {
        const sin = Math.abs(u*b.v-v*b.u);
        if (sin > .3) reach = Math.max(reach,b.w/2/Math.max(.65,sin));
      }
      if (!reach) continue;
      block(rectangle(x+u*reach/2,y+v*reach/2,u,v,reach,w),'junction');
      approaches.add([[x,y],[x+u*(reach+10),y+v*(reach+10)]],{x,y,u,v,w,reach});
    }
  }
  function crossing(x,y,u,v,len,width) {
    const p = rectangle(x,y,u,v,len,width);
    block(p,'zebra');
    // A zebra just outside the crossing carriageway forms the mouth of
    // the junction. Do not restart a dash between that zebra and the node.
    for (const a of approaches.near(p)) {
      const dx = x-a.x, dy = y-a.y, distance = dx*a.u+dy*a.v;
      if (Math.abs(u*a.u+v*a.v) < .94 || Math.abs(dx*a.v-dy*a.u) > a.w/2) continue;
      const gap = distance-len/2-a.reach;
      if (gap <= 0 || gap > 6) continue;
      const mid = (distance+a.reach)/2;
      block(rectangle(a.x+a.u*mid,a.y+a.v*mid,a.u,a.v,distance-a.reach,a.w),'junction');
    }
  }
  function mark(layer,p) {
    let parts = faces(p);
    for (const {padded} of masks.near(p)) {
      parts = parts.flatMap(piece => subtract(piece,padded));
      if (!parts.length) return;
    }
    for (const piece of parts) emit(layer,piece);
  }
  // Clip across the full width. Project each intersected mask onto the
  // original dash so a slanted stop line cannot leave a triangular stub.
  function dash(layer,x,y,u,v,len,w) {
    const p = rectangle(x,y,u,v,len,w);
    const holes = [];
    for (const {padded} of masks.near(p)) {
      let q = p;
      for (const f of padded) {
        q = half(q,f);
        if (!q.length) break;
      }
      if (!q.length) continue;
      const offsets = q.map(([a,b]) => (a-x)*u+(b-y)*v);
      holes.push([Math.min(...offsets),Math.max(...offsets)]);
    }
    if (!holes.length) return emit(layer,p);
    let from = -len/2;
    for (const [a,b] of holes.sort((a,b) => a[0]-b[0]).concat([[len/2,len/2]])) {
      const mid = (from+a)/2;
      if (a-from > .15) emit(layer,rectangle(x+u*mid,y+v*mid,u,v,a-from,w));
      from = Math.max(from,b);
    }
  }
  return {block,crossing,mark,dash,masks,finish:approaches.clear};
}

// Resolve claims once across district boundaries. Retain only the cuts,
// not the citywide spatial index, after the initial pass.
export function ownership() {
  const index = grid(), changed = new Map();
  function claim(id,key,p) {
    const group = [];
    const [a,b,,d] = p;
    const length = Math.hypot(d[0]-a[0],d[1]-a[1]) || 1;
    const scale = Math.sign(cross(a,d,b)) / length;
    const distance = q => cross(a,d,q)*scale;
    for (const face of faces(p)) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const [x,y] of face) {
        x0 = Math.min(x0,x); y0 = Math.min(y0,y);
        x1 = Math.max(x1,x); y1 = Math.max(y1,y);
      }
      const item = {id,key,face,parts:[face],distance,group,x0,y0,x1,y1};
      group.push(item);
      for (const other of index.near(face)) {
        if (x1 <= other.x0 || x0 >= other.x1 || y1 <= other.y0 || y0 >= other.y1) continue;
        const edges = planes(other.face);
        if (edges.some(f => face.every(q => f(q) <= 0))) continue;
        const own = planes(face);
        if (own.some(f => other.face.every(q => f(q) <= 0))) continue;
        // Inferred edges have negative keys. A conflict with a surveyed
        // or locally corrected run always belongs to that run.
        if(key<0 && other.key>=0){cut(item,edges);continue;}
        if(other.key<0 && key>=0){cut(other,own);continue;}
        // Distance from the measured (road-facing) edge inside each strip.
        const diff = q => item.distance(q)-other.distance(q);
        const tie = face.every(q => Math.abs(diff(q)) < 1e-8);
        if (!tie || other.id <= id) cut(item,tie ? edges : [...edges,diff]);
        if (!tie || other.id > id) cut(other,tie ? own : [...own,q => -diff(q)]);
      }
      index.add(face,item);
    }
  }
  function cut(item,mask) {
    const next = item.parts.flatMap(p => subtract(p,mask));
    if (next.length === item.parts.length && next.every((p,i) => p === item.parts[i])) return;
    item.parts = next;
    changed.set(item.key,item.group);
  }
  return {claim, finish() {
    for (const [key,group] of changed) changed.set(key,group.flatMap(a => a.parts));
    return changed;
  }};
}

// Bridge ownership uses the unpainted road footprint. Trim only after the
// bridge pass, so shortening a dash cannot move its centroid onto a deck.
export function trimRoadMarks(layer, end, paint, Strip) {
  const out = new Strip(), offsets = new Uint32Array(end/4+1);
  const {pos,idx} = layer;
  let i = 0;
  for (let j = 0; j < end; j += 4) {
    const from = i;
    while (i < idx.length && idx[i] < j+4) i += 3;
    const at = k => [pos[k*3],-pos[k*3+2]];
    if (i-from === 6) {
      const [a,b,c,d] = [j,j+1,j+2,j+3].map(at);
      const dx = b[0]-a[0], dy = b[1]-a[1], len = Math.hypot(dx,dy);
      paint.dash(out,(a[0]+c[0])/2,(a[1]+c[1])/2,dx/len,dy/len,len,Math.hypot(d[0]-a[0],d[1]-a[1]));
    } else if (i > from) paint.mark(out,[at(idx[from]),at(idx[from+1]),at(idx[from+2])]);
    offsets[j/4+1] = out.n;
  }
  const delta = out.n-end;
  for (; i < idx.length; i++) out.idx.push(idx[i]+delta);
  for (let j = end*3; j < pos.length; j++) out.pos.push(pos[j]);
  out.n += layer.n-end;
  out.seal();
  Object.assign(layer,out);
  return offsets;
}
