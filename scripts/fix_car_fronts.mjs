import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const file = new URL('../mdl/cars.bin', import.meta.url);
const cars = readFileSync(file);
const original = '20caed55924301b9cf3b6af94269bb6c347181018a2b9c17768cdfac0ce9dc0a';
if (createHash('sha256').update(cars).digest('hex') !== original) {
  throw new Error('Expected original cars.bin. Refusing to rotate an already fixed or unknown file.');
}

const models = JSON.parse(readFileSync(new URL('cars.json', file), 'utf8'));
for (const id of [0, 3, 5, 7]) { // Compact, minivan, Pickup, Sport
  for (const { o, v } of models[id].lod) {
    const normals = (o + 6 * v + 3) & ~3;
    for (let j = 0; j < v; j++) {
      // Half turn around Y preserves winding and leaves the material byte intact.
      for (const axis of [0, 2]) {
        const p = o + 6 * j + 2 * axis;
        const n = normals + 4 * j + axis;
        cars.writeInt16LE(-cars.readInt16LE(p), p);
        cars.writeInt8(-cars.readInt8(n), n);
      }
    }
  }
}
writeFileSync(file, cars);
