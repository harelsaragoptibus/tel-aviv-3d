import {gradeRoot} from './hill.js?v=143';
import { landArrays, landSteps } from './land-arrays.mjs?v=143';
import { preparePartSteps, updateLayer } from './road-layer.mjs?v=143';
import * as THREE from 'three';

// Hold only the clipped survey coordinates and connectivity. Each triangle
// belongs to one cell even across a boundary. Runs retain the original
// drawing order for overlapping paint and coplanar decks.
export async function partitionSurface(source, tick, size = 480) {
  const { pos, idx } = source;
  const cells = new Map(), runs = [];
  let last;
  for (let i = 0; i < idx.length; i += 3) {
    if (i % 90000 === 0) await tick();
    const a = idx[i]*3;
    const key = Math.floor(pos[a]/size)*100003 + Math.floor(pos[a+2]/size);
    let cell = cells.get(key);
    if (!cell) cells.set(key, cell = { box: new THREE.Box3(), active: false });
    const { min, max } = cell.box;
    for (let j = i; j < i+3; j++) {
      const p = idx[j]*3, x = pos[p], y = pos[p+1], z = pos[p+2];
      min.x = Math.min(min.x,x); min.y = Math.min(min.y,y); min.z = Math.min(min.z,z);
      max.x = Math.max(max.x,x); max.y = Math.max(max.y,y); max.z = Math.max(max.z,z);
    }
    if (last?.cell !== cell) runs.push(last = { cell, start:i });
    last.end = i+3;
  }
  return { cells, runs };
}

function upNormals(n) {
  const normals = new Int8Array(3*n);
  for (let i = 1; i < normals.length; i += 3) normals[i] = 127;
  return new THREE.BufferAttribute(normals, 3, true);
}

// The scratch mapping is shared across layers. Clear just the entries
// touched by the current view, even on a jump between distant districts.
function finish(job) {
  let step;
  do { step = job.next(); } while (!step.done);
  return step.value;
}
export function extractSurface(source, runs, active, map, normals = true) {
  return finish(extractSteps(source, runs, active, map, normals));
}

function* extractSteps({ pos, idx, rid, ka }, runs, active, map, normals) {
  let length = 0;
  for (const run of runs) if (run.cell.active === active) length += run.end - run.start;
  if (!length) return null;
  const vertices = new Uint32Array(Math.min(pos.length/3, length));
  const index = vertices.length > 65535 ? new Uint32Array(length) : new Uint16Array(length);
  let count = 0, cursor = 0;
  for (const { cell, start, end } of runs) {
    if (cell.active !== active) continue;
    for (let i = start; i < end; i++) {
      const id = idx[i];
      if (!map[id]) {
        vertices[count++] = id;
        map[id] = count;
      }
      index[cursor++] = map[id]-1;
    }
  }
  const g = new THREE.BufferGeometry();
  function* attribute(name, data, width) {
    const out = new Float32Array(count*width);
    for (let i = 0, j = 0; i < count; i++) {
      if (i && i % 2048 === 0) yield;
      const base = vertices[i]*width;
      for (let k = 0; k < width; k++) out[j++] = data[base+k];
    }
    g.setAttribute(name, new THREE.BufferAttribute(out, width));
  }
  // A second generator can run or the current one can be abandoned
  // at any yield. Finish and clear the shared remap before yielding.
  for (let i = 0; i < count; i++) map[vertices[i]] = 0;
  if (count >= 2048) yield;
  yield* attribute('position', pos, 3);
  if (rid) yield* attribute('rid', rid, 1);
  if (ka) yield* attribute('ka', ka, ka.length/(pos.length/3));
  if (normals) g.setAttribute('normal', upNormals(count));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  return g;
}

// Match ShapeGeometry's winding, removal of duplicate points and Float32
// centroid test without building curves, UVs or a mesh for every polygon.
export function triangulateLand(polygon) {
  return finish(landSteps(polygon, THREE));
}
// A single mesh per material keeps close-up draw calls independent of
// tile count. The parent retains photo-mode visibility across rebuilds.
export function surfacePages(stream, world, roadMeshes, flatLayer, drop, levels) {
  const dirty = new Set(), roads = [], materials = new Set();
  let scratch = new Uint32Array();
  function register(template, y, cells, expand, remote, roadScale) {
    materials.add(template.material);
    const root = new THREE.Object3D(), active = new Map();
    root.userData.noPhoto = template.userData.noPhoto;
    root.renderOrder = y == null ? 0 : -1000 + Math.round(y * 1000);
    world.add(root);
    const coast = y != null && y < .2 ? levels : null;
    function create(g) {
      template.clear();
      template.geometry = g;
      if (y != null) {
        // The beach mask is computed per part, before merging the layer.
        template.userData.levels = true;
        flatLayer(template, y);
      }
      return template;
    }
    function refresh() {
      const old = root.children[0];
      if (!active.size) {
        if (!old) return;
        roadMeshes.delete(old);
        gradeRoot(old,false);
        old.traverse(o => o.geometry.dispose());
        root.clear();
        old.clear();
        old.geometry = null;
        return;
      }
      const mesh = updateLayer(old, [...active.values()], create, coast, drop);
      if (!old) root.add(mesh);
      if (mesh.userData.kind === 'road') roadMeshes.add(mesh);
    }
    for (const cell of cells.values()) {
      cell.box.min.y -= drop;
      function* finishPart(part) {
        if (!part) return null;
        yield* preparePartSteps(part, coast);
        return part;
      }
      stream.watch(cell.box, function* () {
        return yield* finishPart(yield* expand(cell));
      }, part => {
        cell.active = true;
        if (!part) return;
        if (template.userData.high && part.low.length) {
          coast.cut(template.material);
          part.low = new Uint32Array();
        }
        active.set(cell, part);
        dirty.add(refresh);
      }, () => {
        cell.active = false;
        if (active.delete(cell)) dirty.add(refresh);
      }, remote && { ...remote(cell), finish:finishPart },roadScale);
    }
  }
  async function street(m, source, y, tick) {
    const { cells, runs } = await partitionSurface(source, tick);
    for (const run of runs) (run.cell.runs ??= []).push(run);
    function extract(subset, active, normals) {
      const n = source.pos.length/3;
      if (scratch.length < n) scratch = new Uint32Array(n);
      return extractSteps(source, subset, active, scratch, normals);
    }
    roads.push({ build:active => finish(extract(runs, active, true)), kind:m.userData.kind });
    register(m, y, cells, function* (cell) {
      const g = yield* extract(cell.runs, false, false);
      const { position, rid, ka } = g.attributes;
      let cursor = 0;
      const ranges = cell.runs.map(({ start, end }) => {
        const first = cursor;
        cursor += end-start;
        return { order:start, start:first, end:cursor };
      });
      yield;
      return { pos:position.array, idx:g.index.array, rid:rid?.array, ka:ka?.array,
        n:position.count, runs:ranges };
    }, null, 1);
  }

  // Retain only the existing survey rings offscreen. The original outline,
  // holes and inside test are evaluated on first entry and after eviction.
  function land(m, polygons, y, scale=0) {
    const cells = new Map();
    for (const [order, polygon] of polygons.entries()) {
      const ring = polygon.r[0];
      if (ring.length < 6) continue;
      const key = Math.floor(ring[0]/600)*100003 + Math.floor(-ring[1]/600);
      let cell = cells.get(key);
      if (!cell) cells.set(key, cell = { box:new THREE.Box3(), active:false, rows:[] });
      const { min, max } = cell.box;
      min.y = max.y = 0;
      for (const flat of polygon.r) for (let i = 0; i < flat.length; i += 2) {
        min.x = Math.min(min.x,flat[i]); max.x = Math.max(max.x,flat[i]);
        min.z = Math.min(min.z,-flat[i+1]); max.z = Math.max(max.z,-flat[i+1]);
      }
      cell.rows.push({ polygon:{ r:polygon.r }, order });
    }
    register(m, y, cells, cell => landArrays(cell.rows, THREE), cell => ({
      task:'land', input:() => cell.rows
    }),scale);
  }
  async function warm(tick) {
    for (const layer of dirty) {
      await tick();
      layer();
    }
    dirty.clear();
  }
  function flush() {
    for (const layer of dirty) layer();
    dirty.clear();
  }
  function visitUnloaded(visit) {
    for (const { build, kind } of roads) {
      const geometry = build(false);
      if (geometry) visit({ geometry, userData:{ kind } });
    }
  }
  return { street, land, warm, flush, visitUnloaded, materials };
}
