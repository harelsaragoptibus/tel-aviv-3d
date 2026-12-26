import { flatNormals, finishBounds } from './geometry-steps.mjs?v=2';
import * as THREE from 'three';

// Keep just the roof recipe beside the simulation footprint. Expand a
// pitched roof only when it can contribute to the image or shadow map.
export function roofPages(world, stream, material, draw, sink) {
  const cells = new Map(), ordered = [];
  function add(ring, axis, height, rise, color) {
    const key = Math.floor(axis.x / 360) + ',' + Math.floor(axis.y / 360);
    let cell = cells.get(key);
    if (!cell) {
      cell = { box:new THREE.Box3(), rows:[] };
      cells.set(key, cell);
    }
    for (const [x,y] of ring) {
      cell.box.min.x = Math.min(cell.box.min.x, x);
      cell.box.max.x = Math.max(cell.box.max.x, x);
      cell.box.min.z = Math.min(cell.box.min.z, -y);
      cell.box.max.z = Math.max(cell.box.max.z, -y);
    }
    const row = { ring, axis, height, rise, color };
    cell.rows.push(row);
    ordered.push(row);
  }
  function register() {
    for (const { box, rows } of cells.values()) {
      // Allow for overhanging eaves, pitched ridges and track depressions.
      box.min.y = -12;
      box.max.y = 24;
      box.expandByScalar(4);
      const m = new THREE.Mesh(undefined, material);
      m.castShadow = true;
      world.add(m);
      stream.add(m, box, function* () {
        const positions = [], colors = [];
        const point = (p, c) => {
          positions.push(p[0],p[2],-p[1]);
          colors.push(c[0],c[1],c[2]);
        };
        let n = 0;
        for (const r of rows) {
          draw(r.ring, r.axis, r.height, r.rise, r.color, [.62,.55,.44], point);
          if (++n % 32 === 0) yield;
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        yield* flatNormals(g);
        // The original mesh received the track adjustment after lighting
        // normals had been computed. Apply the same rule on every rebuild.
        const correction = sink(g);
        if (correction?.next) yield* correction;
        return yield* finishBounds(g);
      });
    }
  }
  // The diagnostic samples use the original survey triangle order.
  function samples() {
    let i = 0;
    const points = [];
    for (const r of ordered) draw(r.ring, r.axis, r.height, r.rise, r.color, [.62,.55,.44], q => {
      if (i++ % 18 === 0) points.push([Math.round(q[0]),Math.round(q[1])]);
    });
    return [.2,.5,.8].map(k => points[Math.floor(i / 18 * k)]);
  }
  return { add, register, samples };
}
