import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Matrix4, MeshStandardMaterial, Scene } from 'three';
import { createBeach } from '../beach.js';
import { level, setLevel } from '../level.js?v=143';

const read = name => readFileSync(new URL('../' + name, import.meta.url));
setLevel(JSON.parse(read('coast.json')).low);
const x = -2812, y = -1700;
const chairs = Array.from({length: 40}, (_, i) =>
  [x - i % 5 * 3, y + 2 * Math.floor(i / 5), Math.PI * .91 + i * .003]);

for (const lowq of [false, true]) {
  test(`beach loungers keep their occupants aligned through weather and camera changes, lowq=${lowq}`, async t => {
    // Only the local pose files. The dry fixture has no water or independent
    // bathers, so every instance must have a corresponding issued lounger.
    t.mock.method(globalThis, 'fetch', async url => {
      const name = url.split('?')[0];
      assert.ok(['bathers.json', 'bathers.bin', 'bathers_far.bin'].includes(name));
      const b = read(name);
      return {ok: true, json: () => JSON.parse(b), arrayBuffer: () => Uint8Array.from(b).buffer};
    });
    const world = new Scene();
    const beach = createBeach({
      world, Lit: MeshStandardMaterial, lowq,
      areas: [{k: 'beach', r: [[x-30,y-30, x,y-30, x+30,y-30, x+30,y, x+30,y+30, x,y+30, x-30,y+30, x-30,y]]}],
      groundKind: () => null
    });
    beach.beds(chairs);
    beach.tick(x, y, true, 13);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(beach.ready, 2);
    function occupants(hour, rain = 0, eye = x) {
      beach.tick(eye, y, true, hour, rain);
      const seen = new Set();
      for (const m of world.children) {
        if (!m.visible || !m.geometry.attributes.aSuit) continue;
        const p = m.geometry.attributes.position;
        for (let j = 0; j < m.count; j++) {
          const matrix = new Matrix4();
          m.getMatrixAt(j, matrix);
          const e = matrix.elements, px = e[12], py = -e[14];
          const index = chairs.findIndex(([a,b]) => Math.hypot(a - px, b - py) < .001);
          assert.ok(index >= 0 && !seen.has(index));
          seen.add(index);
          assert.ok(Math.abs(Math.atan2(e[8], e[10]) - chairs[index][2]) < .001);
          // Both poses and mesh resolutions rest on the seat, including
          // after each person's scale and the sand elevation are applied.
          let hip = Infinity, heel = Infinity;
          for (let i = 0; i < p.count; i++) {
            const h = p.getX(i)*e[1] + p.getY(i)*e[5] + p.getZ(i)*e[9] + e[13] - level(px, py);
            if (p.getX(i) < 0) hip = Math.min(hip, h);
            else heel = Math.min(heel, h);
          }
          assert.ok(Math.abs(hip - .35) < .01);
          assert.ok(Math.abs(heel - .35) < .035);
        }
      }
      assert.equal(seen.size, beach.count);
      return seen;
    }
    const day = occupants(13);
    assert.ok(day.size > 0 && day.size < chairs.length);
    assert.deepEqual(occupants(13, 0, x + 9), day);
    const rain = occupants(13, .25);
    assert.ok(rain.size < day.size && [...rain].every(i => day.has(i)));
    assert.equal(occupants(13, .9).size, 0);
    assert.equal(occupants(0).size, 0);
    assert.deepEqual(occupants(13), day);
    beach.beds([]);
    assert.equal(occupants(13).size, 0);
  });
}
