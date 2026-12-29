import { splitPartSteps, onHill, gradeRoot } from './hill.js?v=143';
import { positionBox } from './geometry-steps.mjs?v=143';
import * as THREE from 'three';
import { uploadSpan } from './dynamic-buffers.mjs?v=143';

// Road vertices are already in world space. Test each triangle against the
// same shoreline mask as twoLevels, once when its cell is prepared. Keep the
// low indices in survey runs so the beach and town have identical paint order.
export function preparePart(part, levels) {
  const job = preparePartSteps(part, levels);
  while (!job.next().done) { /* synchronous callers */ }
}

export function* preparePartSteps(part, levels) {
  const { pos, idx, runs } = part;
  const position = new THREE.BufferAttribute(pos, 3);
  part.box = yield* positionBox(pos);
  part.lowBox = new THREE.Box3();
  const low = [];
  const point = new THREE.Vector3();
  for (const run of runs) {
    run.part = part;
    run.lowStart = low.length;
    if (levels && part.box.min.x <= 700) {
      for (let i = run.start; i < run.end; i += 3) {
        const a = idx[i]*3, b = idx[i+1]*3, c = idx[i+2]*3;
        if (i && i % 1536 === 0) yield;
        if (!levels.touches(Math.min(pos[a], pos[b], pos[c]), -Math.max(pos[a+2], pos[b+2], pos[c+2]),
                            Math.max(pos[a], pos[b], pos[c]), -Math.min(pos[a+2], pos[b+2], pos[c+2]))) continue;
        for (let j = i; j < i+3; j++) {
          low.push(idx[j]);
          part.lowBox.expandByPoint(point.fromBufferAttribute(position, idx[j]));
        }
      }
    }
    run.lowEnd = low.length;
  }
  part.low = new Uint32Array(low);
  yield* splitPartSteps(part); // what lies on the hill of Old Jaffa is drawn apart
}

function allocate(parts, capacity) {
  const retained = parts.filter(p => p.offset != null).sort((a,b) => a.offset - b.offset);
  const holes = [];
  let cursor = 0;
  for (const p of retained) {
    if (p.offset > cursor) holes.push({ start:cursor, size:p.offset-cursor });
    cursor = p.offset + p.n;
  }
  holes.push({ start:cursor, size:capacity-cursor });
  const incoming = parts.filter(p => p.offset == null).sort((a,b) => b.n-a.n);
  for (const p of incoming) {
    const hole = holes.find(h => h.size >= p.n);
    if (!hole) {
      // Fragmentation. Repack in place without changing GPU allocations.
      let base = 0;
      for (const q of parts) { q.offset = base; base += q.n; }
      return parts;
    }
    p.offset = hole.start;
    hole.start += p.n;
    hole.size -= p.n;
  }
  return incoming;
}

const copy = (mesh, kind) => mesh?.children.find(c => c.userData[kind]);
// Several large layers grow together when a coastal view opens inland.
// Uploading their entire replacement buffers together can synchronise the
// GPU. Leave room for a second neighbourhood. Cap the slack in each array
// and keep small pages (and their 16-bit pointers) small.
function reserve(n, vertices = false) {
  const maxExtra = vertices ? 196608 : 524288;
  if (n < 8192) return Math.ceil(n * 1.25);
  const spare = Math.min(maxExtra, n < 32768 ? Math.ceil(n * .5) : n);
  const next = n + spare;
  if (vertices && n <= 49152) return Math.min(65535, next);
  return next;
}
function geometry(vertices, indices, attributes) {
  // A small fringe (e.g. coast beside raised terrain) can grow twice as
  // fast as the main area. Let the smaller index lists use some of the
  // same headroom, or they force new buffers for every vertex attribute.
  const fringe = Math.min(131072, Math.floor(vertices * .48));
  const g = new THREE.BufferGeometry();
  const Index = vertices > 65535 ? Uint32Array : Uint16Array;
  g.setIndex(new THREE.BufferAttribute(new Index(indices && Math.max(reserve(indices), fringe)), 1).setUsage(THREE.DynamicDrawUsage));
  // Not a static plane. The page has already been tessellated by splitPart.
  // Until indices() publishes the real range, all reserved positions are
  // zeroes. Treating those as downtown geometry used to split them again.
  g.setDrawRange(0,0);
  for (const [name, attr] of Object.entries(attributes)) g.setAttribute(name, attr);
  g.boundingBox = new THREE.Box3();
  g.boundingSphere = new THREE.Sphere();
  return g;
}

// A prepared cell is immutable. Merge the few incoming runs into the
// previous survey order, dropping evictions. The same index interval is
// reusable only while the part still owns the same vertex slot.
const layouts = new WeakMap();
function survey(parts, previous, whole) {
  // An empty token identifies the reusable parts for this pass without
  // attaching an old layer or its evicted neighbours to any survivor.
  const active = new Map(), added = [], kept = {};
  let last = -1;
  for (const p of parts) {
    const prior = previous?.active.get(p);
    if (prior && prior.offset === p.offset && prior.rank > last) {
      p.retained = kept;
      last = prior.rank;
    } else for (const run of p.runs) added.push(run);
    active.set(p,{rank:active.size,offset:p.offset});
  }
  if (added.length > 1) added.sort((a,b) => a.order - b.order);
  if (last < 0) return {active,runs:added,whole};
  const runs = [];
  let i = 0;
  for (const r of previous.runs) {
    if (r.part.retained !== kept) continue;
    while (i < added.length) {
      const a = added[i];
      if (a.order > r.order || (a.order === r.order &&
        active.get(a.part).rank > active.get(r.part).rank)) break;
      runs.push(a);
      i++;
    }
    runs.push(r);
  }
  while (i < added.length) runs.push(added[i++]);
  return {active,runs,whole,kept};
}

// Adding one cell near the front of a long layer can otherwise move
// megabytes of surveyed roads. Use the spare space at either end of the
// existing index buffer. Anchor the longest retained interval that fits.
// drawRange is still a single dense interval in exact survey order.
function anchor(index, runs, kept, size, low, hill) {
  if (size * index.array.BYTES_PER_ELEMENT < 32768) return null;
  const spare = index.count-size;
  let start = 3*Math.floor(spare/6), first = 0, length = 0;
  if (kept) {
    let count = 0, offset = -1, same = 0;
    for (const r of runs) {
      const n = hill ? r.hillEnd-r.hillStart : low ? r.lowEnd-r.lowStart : r.end-r.start;
      if (!n) continue;
      if (r.part.retained !== kept) same = 0;
      else {
        const from = hill ? r.raisedAt : low ? r.lowAt : r.flatAt;
        const head = from-count;
        same = offset === head ? same+n : n;
        offset = head;
        if (same > length && head >= 0 && head <= spare) {
          start = head;
          first = from+n-same;
          length = same;
        }
      }
      count += n;
    }
  }
  return { start,first,end:first+length };
}

function uploadIndices(index, first, end, fixed) {
  if (first >= end) return;
  const ranges = index.updateRanges;
  // A culled layer may still have a pair of pending uploads. Merge
  // those into the new interval so no earlier write can be lost.
  if (ranges.length > 1) {
    const tail = ranges.pop();
    first = Math.min(first,tail.start);
    end = Math.max(end,tail.start+tail.count);
  }
  if (fixed && !ranges.length && fixed.first>first && fixed.end<end &&
      (fixed.end-fixed.first)*index.array.BYTES_PER_ELEMENT >= 16384) {
    index.addUpdateRange(first,fixed.first-first);
    index.addUpdateRange(fixed.end,end-fixed.end);
    index.needsUpdate = true;
  } else uploadSpan(index,first,end);
}

function indices(g, layout, low, fresh, hill, size) {
  const { runs, kept } = layout, { index } = g, array = index.array;
  const fixed = anchor(index,runs,kept,size,low,hill);
  const start = fixed?.start ?? 0;
  let count = start, first = Infinity, end = 0;
  const right = [], insert = [];
  let source = -1, target = 0, length = 0;
  function move() {
    if (!length) return;
    // Retained intervals remain in the same relative order. Left shifts
    // are safe now. Right shifts run back to front before filling gaps.
    if (target < source) array.copyWithin(target,source,source+length);
    else right.push(target,source,source+length);
    length = 0;
  }
  function write(run, at) {
    const p = run.part, data = hill ? p.hill : low ? p.low : p.idx;
    const start = hill ? run.hillStart : low ? run.lowStart : run.start;
    const stop = hill ? run.hillEnd : low ? run.lowEnd : run.end;
    const offset = p.offset;
    if (fresh) {
      for (let i=start; i<stop; i++) array[at++] = data[i]+offset;
      return;
    }
    // A cell can reuse an evicted slot with the same connectivity.
    // Avoid a redundant upload in that case, even after compaction.
    for (let i=start; i<stop; i++,at++) {
      const value = data[i]+offset;
      if (value === array[at]) continue;
      array[at] = value;
      first = Math.min(first,at);
      end = Math.max(end,at+1);
    }
  }
  for (const run of runs) {
    const n = hill ? run.hillEnd-run.hillStart : low ? run.lowEnd-run.lowStart : run.end-run.start;
    if (!n) continue;
    const from = hill ? run.raisedAt : low ? run.lowAt : run.flatAt;
    if (hill) run.raisedAt = count;
    else if (low) run.lowAt = count;
    else run.flatAt = count;
    if (!kept) {
      write(run,count);
    } else if (run.part.retained !== kept) {
      insert.push(run,count);
    } else if (from !== count) {
      if (source+length !== from || target+length !== count) {
        move();
        source = from;
        target = count;
      }
      length += n;
      first = Math.min(first,count);
      end = count+n;
    }
    count += n;
  }
  move();
  for (let i=right.length-3; i>=0; i-=3) array.copyWithin(right[i],right[i+1],right[i+2]);
  for (let i=0; i<insert.length; i+=2) write(insert[i],insert[i+1]);
  if (!fresh) uploadIndices(index,first,end,fixed);
  g.setDrawRange(start,count-start);
  g.boundingBox.getBoundingSphere(g.boundingSphere);
}

// One mesh per material. Unused slots never enter the index draw range,
// picking, bounds or lower copy. Three cannot resize an uploaded attribute.
export function updateLayer(mesh, parts, create, levels, drop) {
  let n = 0, size = 0, low = 0, raised = 0;
  for (const p of parts) {
    n += p.n;
    size += p.idx.length;
    low += p.low.length;
    raised += p.hill?.length ?? 0;
  }
  // When all triangles are on the slope, no empty parent or second
  // index buffer is needed. Mixed coastal views keep both draw orders.
  const whole=!size && raised>0;
  if(whole){size=raised;raised=0;}
  const old = mesh?.geometry;
  const fresh = !old || n > old.attributes.position.count || size > old.index.count ||
    low > (copy(mesh, 'beach')?.geometry.index.count ?? 0) || raised > (copy(mesh, 'hill')?.geometry.index.count ?? 0) ||
    (old.attributes.position.count > 4*n && old.attributes.position.count > 32768);
  if (fresh) {
    if(mesh)gradeRoot(mesh,false);
    mesh?.traverse(o => o.geometry.dispose());
    const capacity = reserve(n, true);
    const normals = new Int8Array(3*capacity);
    for (let i = 1; i < normals.length; i += 3) normals[i] = 127;
    const attr = width => new THREE.BufferAttribute(new Float32Array(capacity*width), width).setUsage(THREE.DynamicDrawUsage);
    const attrs = { position:attr(3), normal:new THREE.BufferAttribute(normals, 3, true) };
    if (parts[0].rid) attrs.rid = attr(1);
    if (parts[0].ka) attrs.ka = attr(parts[0].ka.length / parts[0].n);
    mesh = create(geometry(capacity, size, attrs));
    if (low) {
      levels.cut(mesh.material);
      const child = new THREE.Mesh(geometry(capacity, low, attrs), mesh.material);
      child.renderOrder = mesh.renderOrder - 3000;
      child.receiveShadow = true;
      child.raycast = () => {};
      child.userData.kind = 'low';
      child.position.y = -drop;
      child.userData.beach = true;
      mesh.add(child);
    }
    if (raised) mesh.add(onHill(new THREE.Mesh(geometry(capacity, raised, attrs), mesh.material), mesh));
  }
  const g = mesh.geometry, beach = copy(mesh, 'beach'), hill = copy(mesh, 'hill');
  const prior = layouts.get(g);
  let incoming = false, same = prior?.active.size === parts.length;
  for (let i=0; i<parts.length; i++) {
    const p = parts[i], entry = prior?.active.get(p);
    if (entry?.rank !== i) same = false;
    if (entry?.offset !== p.offset || p.offset == null) {
      p.offset = null;
      incoming = true;
    }
  }
  // A newly activated or released cell may only contain paint beyond
  // the projected horizon. Its visible set never changed.
  if (same && !incoming) return mesh;
  const changed = incoming ? allocate(parts, g.attributes.position.count) : [];
  const layout = survey(parts, prior?.whole === whole ? prior : null, whole);
  layouts.set(g,layout);
  for (const p of changed) {
    function write(name, data) {
      const attr = g.attributes[name];
      if (data.length !== p.n*attr.itemSize) throw Error('Invalid road attribute ' + name);
      attr.array.set(data, p.offset*attr.itemSize);
      if (!fresh) uploadSpan(attr, p.offset, p.offset+p.n);
    }
    write('position', p.pos);
    if (g.attributes.rid) write('rid', p.rid);
    if (p.ka) write('ka', p.ka);
  }
  g.boundingBox.makeEmpty();
  beach?.geometry.boundingBox.makeEmpty();
  for (const p of parts) {
    g.boundingBox.union(p.box);
    beach?.geometry.boundingBox.union(p.lowBox);
  }
  gradeRoot(mesh,whole);
  indices(g, layout, false, fresh,whole,size);
  if (beach) {
    beach.visible = low > 0;
    if (low) indices(beach.geometry, layout, true, fresh,false,low);
    else beach.geometry.setDrawRange(0, 0);
  }
  if (hill) {
    hill.visible = raised > 0;
    hill.geometry.boundingBox.copy(g.boundingBox);
    if (raised) indices(hill.geometry, layout, false, fresh, true,raised);
    else hill.geometry.setDrawRange(0, 0);
  }
  return mesh;
}
