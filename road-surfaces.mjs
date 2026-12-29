import { paintVisibility } from './road-paint.mjs?v=143';
import { preparePartSteps, updateLayer } from './road-layer.mjs?v=143';
import * as THREE from 'three';

export const roadLayers = ['sidewalk','asphalt','motorway','walk','plazaWalk','cycle','mark','kerb','kerbFace','kerbK','kerbD'];
const pickable = new Set(['sidewalk','asphalt','motorway','walk','plazaWalk','cycle','kerbFace']);

// Boundaries are vertex offsets, so they survive the bridge pass deleting
// arbitrary triangles. Later decorations (lots, bus lanes) stay in place.
export function clippedRoads(strips) {
  const cuts = new Map(roadLayers.map(k => [k, []]));
  const records = new Map();
  function mark(order) {
    for (const [k, ranges] of cuts) {
      const n = strips[k]?.n ?? 0;
      if (n !== (ranges.at(-1)?.end ?? 0)) ranges.push({ order, end: n });
    }
  }
  function finish(markOffsets) {
    if (markOffsets) for (const range of cuts.get('mark')) range.end = markOffsets[range.end/4];
    for (const [k, ranges] of cuts) {
      const s = strips[k];
      if (!ranges.length) continue;
      // No more height tests. Keep only the clipped prefix, so a short
      // replay record cannot pin the full double-precision strip.
      const limit = ranges.at(-1).end;
      const positions = new Float32Array(s.pos.subarray(0, limit*3));
      const ids = pickable.has(k) ? s.rid.slice(0, limit) : null;
      let kept = 0;
      while (kept < s.idx.length && s.idx[kept] < limit) kept += 3;
      const indices = s.idx.slice(0, kept);
      let start = 0, i = 0;
      for (const { order, end } of ranges) {
        const from = i;
        while (i < s.idx.length && s.idx[i] < end) i += 3;
        if (i > from) {
          if (!records.has(order)) records.set(order, []);
          records.get(order).push({
            k, start, n: end-start, idx: indices.subarray(from, i),
            pos: positions.subarray(start*3, end*3),
            // Some kerb faces use -1 even though a road owns the geometry.
            rid: ids?.subarray(start, end),
            ka: s.ka?.slice(start*2, end*2),
          });
        }
        start = end;
      }
      if (!start) continue;
      s.n -= start;
      s.idx = s.idx.slice(i);
      for (let j = 0; j < s.idx.length; j++) s.idx[j] -= start;
      s.pos = s.pos.slice(3*start);
      s.rid = s.rid.slice(start);
      if (s.ka) s.ka = s.ka.slice(2*start);
    }
    cuts.clear();
  }
  function replay(order, layers) {
    for (const run of records.get(order) ?? []) {
      const layer = layers[run.k], offset = layer.n - run.start;
      for (const i of run.idx) layer.idx.push(i + offset);
      for (const x of run.pos) layer.pos.push(x);
      if (run.ka) for (const x of run.ka) layer.ka.push(x);
      if (run.rid) for (const id of run.rid) layer.rid.push(id);
      layer.n += run.n;
    }
  }
  return { mark, finish, replay };
}

// Cache the expanded records only for resident cells. The order of
// overlapping roads, then junctions, matters even with identical materials.
function* buildCell(cell, drawRoad, drawEnd, levels) {
  const layers = {};
  for (const k of roadLayers) layers[k] = { n: 0, pos: [], idx: [], rid: [], runs: [] };
  layers.kerbK.ka = [];
  function mark(order) {
    for (const k of roadLayers) {
      const { runs, idx } = layers[k], start = runs.at(-1)?.end ?? 0;
      if (start !== idx.length) runs.push({ order, start, end: idx.length });
    }
  }
  let step = 0;
  for (const id of cell.ids) {
    drawRoad(id, layers);
    mark(id);
    if (++step % 4 === 0) yield;
  }
  for (const [end, fix, order] of cell.ends) {
    drawEnd(layers, end, fix, order);
    mark(order);
    if (++step % 8 === 0) yield;
  }
  for (const k of roadLayers) {
    const s = layers[k];
    if (!s.n) { delete layers[k]; continue; }
    s.pos = new Float32Array(s.pos);
    s.idx = new Uint32Array(s.idx);
    s.rid = pickable.has(k) ? new Float32Array(s.rid) : null;
    if (s.ka) s.ka = new Float32Array(s.ka);
    yield* preparePartSteps(s, levels);
    yield;
  }
  return layers;
}

// A prefetched cell never participates in a draw until the stream needs it.
// Complete outstanding work synchronously on a jump. No missing first frame.
function finish(job) {
  let result;
  do { result = job.next(); } while (!result.done);
  return result.value;
}

export function registerRoads(cells, { camera, stream, world, roadMeshes, materials, styles,
  kerbMaterial, flatLayer, drawRoad, drawEnd, levels, drop }) {
  const root = new THREE.Group();
  root.userData.noPhoto = true;
  world.add(root);
  const active = new Map(), meshes = new Map(), dirty = new Set();
  const begin = cell => buildCell(cell, drawRoad, drawEnd, levels);
  function mark(layers) {
    for (const k in layers) dirty.add(k);
  }
  for (const cell of cells) {
    const [x0,z0,x1,z1] = cell.box;
    const bounds = new THREE.Box3(new THREE.Vector3(x0,-20,z0), new THREE.Vector3(x1,1,z1));
    function install(layers) {
      active.set(cell, layers);
      mark(layers);
    }
    stream.watch(bounds, () => begin(cell), install, () => {
      mark(active.get(cell));
      active.delete(cell);
    }, null, 1);
  }
  function layer(k, parts, old) {
    return updateLayer(old, parts, g => {
      const painted = k === 'kerbK';
      const m = new THREE.Mesh(g, painted ? kerbMaterial : materials.get(k));
      m.receiveShadow = true;
      m.userData.kind = pickable.has(k) ? 'road' : 'deco';
      // The lower copy is built from per-cell masks instead of rescanning
      // spare capacity in twoLevels. Preserve the original draw order.
      m.userData.levels = true;
      flatLayer(m, painted ? .121 : styles[k][1]);
      m.renderOrder -= .1;
      return m;
    }, levels, drop);
  }
  function flush() {
    paintVisibility(camera,active,dirty,globalThis.innerHeight);
    if (!dirty.size) return;
    // Raycaster breaks equal-distance ties in input order. Rebuild this
    // small set in survey layer order even when only one buffer grew.
    for (const m of meshes.values()) roadMeshes.delete(m);
    for (const k of roadLayers) {
      if (!dirty.has(k)) continue;
      const parts = [];
      for (const layers of active.values()) if (layers[k] && layers[k].ink !== false) parts.push(layers[k]);
      const old = meshes.get(k);
      const mesh = parts.length ? layer(k, parts, old) : null;
      if (old === mesh) continue;
      if (old) {
        if (!mesh) old.traverse(o => o.geometry.dispose());
        root.remove(old);
        meshes.delete(k);
      }
      if (mesh) {
        meshes.set(k, mesh);
        root.add(mesh);
      }
    }
    for (const k of pickable) if (meshes.has(k)) roadMeshes.add(meshes.get(k));
    dirty.clear();
  }
  function visitUnloaded(visit) {
    for (const cell of cells) if (!active.has(cell)) {
      const layers = finish(begin(cell));
      for (const k in layers) layer(k, [layers[k]]).traverse(visit);
    }
  }
  return { flush, visitUnloaded };
}
