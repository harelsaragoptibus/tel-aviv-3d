import test from 'node:test';
import assert from 'node:assert/strict';
import { inventory } from './scenes.mjs';

test('inventory checks picking data per batch and totals across batches', t => {
  const objects = ['signal', 'busstop', 'busstop'].map((kind, i) => {
    const array = new Float32Array(16);
    array[12] = i; array[14] = -1;
    return { count: 1, instanceMatrix: { array }, userData: { kind, list: [{ x: i, y: 1 }] } };
  });
  for (const kind of ['road', 'deco']) {
    objects.push({ userData: { kind }, geometry: { attributes: { rid: {} }, index: { count: 24 }, drawRange: { start: 0, count: 12 } } });
  }
  globalThis.window = { __city: { world: { traverse: visit => objects.forEach(visit) } } };
  t.after(() => { delete globalThis.window; });
  assert.deepEqual(inventory(), { signal: 1, busstop: 2, road: 4, deco: 4 });
  objects[2].userData.list = objects[1].userData.list;
  assert.throws(inventory, /picking/);
});
