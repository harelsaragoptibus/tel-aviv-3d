import { uploadSpan, uploadPrefix } from './dynamic-buffers.mjs?v=143';

// Vehicle and pedestrian writers regenerate a prefix each tick, even for
// parked vehicles. Compare the actual Float32 bits so nearly equal positions
// still move. Keep a high-water prefix per attribute, not one per frame.
const prefixes = new WeakMap();
function changedRows(attribute, count) {
  const { array, itemSize } = attribute;
  if (!(array instanceof Float32Array)) return uploadPrefix(attribute, count);
  const length = count * itemSize;
  let cache = prefixes.get(attribute);
  if (!cache || cache.array !== array) {
    cache = { array, bits:new Uint32Array(array.buffer, array.byteOffset, array.length),
      previous:new Uint32Array(length), used:0, range:{ start:0, count:0 } };
    prefixes.set(attribute, cache);
  }
  const { bits } = cache;
  if (cache.previous.length < length) {
    const larger = new Uint32Array(Math.min(array.length, Math.max(length, cache.previous.length*2)));
    larger.set(cache.previous);
    cache.previous = larger;
  }
  const prev = cache.previous;
  const limit = Math.min(cache.used, length);
  let first = 0;
  while (first < limit && bits[first] === prev[first]) first++;
  if (first === length) return;
  let end = length;
  while (end > first && end <= limit && bits[end-1] === prev[end-1]) end--;
  for (let i=first; i<end; i++) prev[i] = bits[i];
  cache.used = Math.max(cache.used, length);
  // While culled, an earlier pending edit must survive a later shrink.
  const start = Math.floor(first/itemSize), stop = Math.ceil(end/itemSize);
  if (attribute.updateRanges.length) return uploadSpan(attribute, start, stop);
  cache.range.start = start * itemSize;
  cache.range.count = (stop - start) * itemSize;
  attribute.updateRanges.push(cache.range);
  attribute.needsUpdate = true;
}

export function uploadChangedInstances(mesh, extra) {
  if (!mesh.count) return;
  changedRows(mesh.instanceMatrix, mesh.count);
  if (mesh.instanceColor) changedRows(mesh.instanceColor, mesh.count);
  if (extra) changedRows(extra, mesh.count);
}

// Three prepares materials and uploads attributes before testing count.
// Collect uncullable leaves only when the simulation adds a new set of models.
export function skipEmptyBatches(world, draw, fleet) {
  const batches = [], hidden = [];
  function refresh() {
    batches.length = 0;
    world.traverse(m => {
      if (m.isInstancedMesh && !m.frustumCulled && !m.children.length) batches.push(m);
    });
  }
  function render() {
    try {
      // Fleet models live beside the town. Operators and trailers can
      // arrive between frames, after the simulation caches were built.
      if(fleet?.visible)for(const m of fleet.children){
        if(m.visible&&m.isInstancedMesh&&!m.count&&!m.children.length){
          hidden.push(m);
          m.visible=false;
        }
      }
      for (const m of batches) {
        if (m.visible && !m.count && !m.children.length) {
          hidden.push(m);
          m.visible = false;
        }
      }
      draw();
    } finally {
      for (const m of hidden) m.visible = true;
      hidden.length = 0;
    }
  }
  refresh();
  render.refresh = refresh;
  return render;
}
