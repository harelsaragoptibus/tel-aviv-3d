// Coordinates in map metres. Keep the camera path independent of machine speed.
export const scenes = [
  { name: 'overview', target: [-1792, -2496], offset: [420, 460, 620], time: 'day' },
  { name: 'close', target: [-1792, -2496], offset: [48, 49, 65], time: 'day' },
  { name: 'pan', target: [-260, -1442], offset: [140, 180, 220], time: 'day', pan: 150 },
  { name: 'night', target: [-1839, -1076], offset: [44, 55, 78], time: 'night' },
];

// Serialized by Playwright. No imports or references to Node in this function.
export async function measure({ scene, frames, warmup }) {
  const { renderer, controls, camera, setTod, frameLoop, getPR } = window.__city;
  const gl = renderer.getContext();
  const raf = () => new Promise(resolve => requestAnimationFrame(resolve));
  const draw = window.benchDraw;
  // Establish the requested neighborhood before warm-up. The separate
  // cold-travel benchmark includes download and activation time.
  await window.__city.localDetail?.update(...scene.target, Math.hypot(...scene.offset));
  const { models } = window.__city;
  if (models && Math.hypot(...scene.offset) <= 650) {
    models.update(Math.hypot(...scene.offset));
    await models.ready;
    if (!models.loaded) throw Error('Missing simulation assets');
  }
  setTod(scene.time);
  const records = [];
  let previous;
  for (let i = -warmup; i <= frames; i++) {
    await raf();
    const x = scene.target[0] + (scene.pan || 0) * Math.max(i, 0) / frames;
    controls.target.set(x, 0, -scene.target[1]);
    camera.position.set(...scene.offset).add(controls.target);
    const start = performance.now();
    draw(frameLoop, renderer);
    const cpu = performance.now() - start;
    if (i > 0) {
      const { calls, triangles } = renderer.info.render;
      records.push({ interval: start - previous, cpu, calls, triangles, shadowTriangles: window.shadowTriangles });
    }
    previous = start;
  }
  if (gl.isContextLost() || !records.every(r => r.triangles > 0)) throw Error('No valid frames');
  const png = renderer.domElement.toDataURL('image/png').split(',')[1];
  return { records, png, ratio: getPR(), ...renderer.info.memory };
}

// Run after timing. Check the city as a whole, including areas outside snapshots.
export function inventory() {
  const counts = { busstop: 0, signal: 0, road: 0, deco: 0 };
  function visit(obj) {
    const { kind, list } = obj.userData;
    if (kind === 'busstop' || kind === 'signal') {
      if (list.length !== obj.count) throw Error('Lost instance metadata for ' + kind);
      counts[kind] += obj.count;
      const m = obj.instanceMatrix.array;
      for (let i = 0; i < list.length; i++) {
        if (m[16 * i + 12] !== Math.fround(list[i].x) || m[16 * i + 14] !== Math.fround(-list[i].y)) {
          throw Error('Instance position and picking data differ for ' + kind);
        }
      }
    }
    if (kind === 'road' || kind === 'deco') {
      const g = obj.geometry;
      if (kind === 'road' && !g.attributes.rid) throw Error('Missing road IDs');
      // Pooled road buffers have unused capacity beyond the live indices.
      counts[kind] += Math.min(g.drawRange.count, (g.index || g.attributes.position).count) / 3;
    }
  }
  window.__city.world.traverse(visit);
  // After timing, regenerate evicted pages individually using the live
  // surface generator. Count real triangles and verify road IDs there too.
  window.__city.visitUnloadedRoads?.(visit);
  if (!Object.values(counts).every(v => v > 0)) throw Error('Incomplete city');
  return counts;
}

// After timing, compare every tree, including those outside the captures.
// Ignore object identities. Keep the original tile order, per-mesh index,
// crown fit, model scales, rotation, tint and the final placement edits.
export async function treeInventory() {
  const { tiles } = window.__city;
  if (!tiles) return;
  let count = 0;
  for (const tile of tiles.values()) count += tile.trees.length;
  const data = new Float64Array(15 * count);
  let k = 0;
  for (const tile of tiles.values()) for (const tr of tile.trees) {
    if (tr[5]?.userData.list[tr[6]] !== tr) throw Error('Tree picking data differs');
    for (let i = 0; i < 16; i++) if (i !== 5) data[k++] = tr[i];
  }
  if (!count) throw Error('Empty tree survey');
  const digest = await crypto.subtle.digest('SHA-256', data);
  return { count, digest: [...new Uint8Array(digest)].map(n => n.toString(16).padStart(2, '0')).join('') };
}
