import { readPreview } from '../preview-tile.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const json = path => JSON.parse(readFileSync(path, 'utf8'));
const index = json('preview/index.json');

test('every place has a tile and uses the current survey coordinates', () => {
  const meta = json('meta.json');
  assert.deepEqual(index.places, meta.places);
  assert.equal(index.q, meta.q);
  const [x, y] = index.places[0].p;
  for (const { n, p } of index.places) {
    const key = Math.round((p[0] - x) / index.size) + '_' + Math.round((p[1] - y) / index.size);
    assert.ok(index.keys.includes(key), n + ' missing from preview');
  }
});

test('all preview tiles decompress with valid roof faces and survey data', () => {
  for (const key of index.keys) {
    const { buildings, roads, trees } = readPreview(gunzipSync(readFileSync('preview/' + key + '.bin')));
    if (key === '0_0') {
      assert.ok(buildings.length && trees.length && roads.some(r => r[2]?.[0] && r[2]?.[1]));
    }
    assert.equal(trees.length % 3, 0);
    for (const [, , ring, faces] of buildings) {
      assert.equal(ring.length % 2, 0);
      assert.equal(faces.length % 3, 0);
      assert.ok(faces.every(i => Number.isInteger(i) && i >= 0 && 2 * i < ring.length), key);
    }
  }
});
