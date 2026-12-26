import { positionBox } from './geometry-steps.mjs?v=2';
import * as THREE from 'three';
import { uploadSpan } from './dynamic-buffers.mjs?v=1';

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

function reserve(n) { return Math.ceil(n * 1.25); }
function geometry(vertices, indices, attributes) {
  const g = new THREE.BufferGeometry();
  const Index = vertices > 65535 ? Uint32Array : Uint16Array;
  g.setIndex(new THREE.BufferAttribute(new Index(reserve(indices)), 1).setUsage(THREE.DynamicDrawUsage));
  for (const [name, attr] of Object.entries(attributes)) g.setAttribute(name, attr);
  g.boundingBox = new THREE.Box3();
  g.boundingSphere = new THREE.Sphere();
  return g;
}

function indices(g, runs, low, fresh) {
  const { index } = g, array = index.array;
  let count = 0, first = Infinity, end = 0;
  for (const run of runs) {
    const p = run.part, source = low ? p.low : p.idx;
    const stop = low ? run.lowEnd : run.end;
    for (let i = low ? run.lowStart : run.start; i < stop; i++, count++) {
      const value = source[i] + p.offset;
      if (array[count] === value) continue;
      array[count] = value;
      first = Math.min(first, count);
      end = count + 1;
    }
  }
  if (!fresh) uploadSpan(index, first, end);
  g.setDrawRange(0, count);
  g.boundingBox.getBoundingSphere(g.boundingSphere);
}

// One mesh per material. Unused slots never enter the index draw range,
// picking, bounds or lower copy. Three cannot resize an uploaded attribute.
export function updateLayer(mesh, parts, create, levels, drop) {
  let n = 0, size = 0, low = 0;
  const runs = [];
  for (const p of parts) {
    n += p.n;
    size += p.idx.length;
    low += p.low.length;
    for (const r of p.runs) runs.push(r);
  }
  runs.sort((a,b) => a.order-b.order);
  const old = mesh?.geometry;
  const fresh = !old || n > old.attributes.position.count || size > old.index.count ||
    low > (mesh.children[0]?.geometry.index.count ?? 0) ||
    (old.attributes.position.count > 4*n && old.attributes.position.count > 32768);
  if (fresh) {
    mesh?.traverse(o => o.geometry.dispose());
    const capacity = reserve(n);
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
      mesh.add(child);
    }
    for (const p of parts) p.offset = null;
  }
  const g = mesh.geometry, beach = mesh.children[0];
  const changed = allocate(parts, g.attributes.position.count);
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
  indices(g, runs, false, fresh);
  if (beach) {
    beach.visible = low > 0;
    if (low) indices(beach.geometry, runs, true, fresh);
    else beach.geometry.setDrawRange(0, 0);
  }
  return mesh;
}
