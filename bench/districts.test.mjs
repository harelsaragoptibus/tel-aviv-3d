import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { decodeDistricts } from '../road-districts.mjs';
import { expandAsset, surveys } from '../packed-assets.mjs';
import { registerRoads, clippedRoads } from '../road-surfaces.mjs';
import { spatialStream } from '../spatial-stream.mjs';
import { encodePreview } from '../scripts/encode_preview.mjs';
import { readPreview } from '../preview-tile.mjs';

function bytes(key) {
  return Uint8Array.from(gunzipSync(readFileSync('districts/' + key + '.bin'))).buffer;
}
const parts = [0,1,2,3].map(i => bytes('roads-' + i));

test('district roads restore the entire original survey regardless of arrival order', () => {
  const { roads, cells, cellFor, clipped } = decodeDistricts(parts.toReversed());
  const raw = Buffer.from(readFileSync('roads.b64.txt', 'utf8'), 'base64');
  assert.ok(Buffer.from(roads).equals(raw));
  assert.ok(cells.length > 1 && clipped.some(Boolean));
  for (const [i, { ids, box }] of cells.entries()) {
    assert.ok(box[0] <= box[2] && box[1] <= box[3]);
    for (const id of ids) assert.equal(cellFor[id], i);
  }
  assert.throws(() => decodeDistricts(parts.slice(1)));
  assert.throws(() => decodeDistricts([...parts, parts[0]]));
  assert.throws(() => decodeDistricts([...parts.slice(0,3), parts[3].slice(0,-2)]));
});

test('packed survey and model bytes equal their sources, including padding', () => {
  const files = { ...surveys, cars:'mdl/cars.bin', people:'mdl/people.bin', poses:'mdl/poses.bin' };
  for (const [key, file] of Object.entries(files)) {
    const src = file.endsWith('.txt') ? Buffer.from(readFileSync(file,'utf8'),'base64') : readFileSync(file);
    const data = bytes(key);
    assert.ok(Buffer.from(expandAsset(data)).equals(src), key);
    assert.throws(() => expandAsset(data.slice(1)));
  }
});

test('preview preserves signed coordinates, long deltas, UTF-8 labels and roof face order', () => {
  const tile = {
    buildings: [[320,0xffffff,[-3,8,12,-16,256,42],[1,0,2]]],
    roads: [[12,[-32768,0,32767,0],['Market','שוק']], [21,[0,0,1,1],null]],
    trees: [128,-7,25,-127,-128,37],
  };
  const data = encodePreview(tile);
  assert.deepEqual(readPreview(data), tile);
  assert.throws(() => readPreview(data.subarray(0,-1)));
});

test('clipped road replay retains the flat triangles and separates later decorations', () => {
  const strips = { asphalt: { n: 4 } };
  const decks = clippedRoads(strips);
  decks.mark(5);
  Object.assign(strips.asphalt, { n: 7, pos: new Float64Array(21),
    idx: new Uint32Array([1,2,3,4,5,6]), rid: new Float32Array([-1,5,5,5,-1,-1,-1]) });
  decks.finish();
  assert.deepEqual([...strips.asphalt.idx], [0,1,2]);
  assert.equal(strips.asphalt.n, 3);
  const result = { asphalt: { n: 0, pos: [], idx: [], rid: [] } };
  decks.replay(5,result);
  assert.deepEqual(result.asphalt.idx, [1,2,3]);
  assert.deepEqual(result.asphalt.rid, [-1,5,5,5]);
});

test('crossing cells preserve road and junction order and release stale picking meshes', () => {
  const camera = new THREE.OrthographicCamera(-5,5,5,-5,.1,100);
  camera.position.z = 10;
  const sun = new THREE.DirectionalLight();
  const world = new THREE.Group(), stream = spatialStream(camera, sun);
  const roadMeshes = new Set();
  const make = (id, { asphalt: s }) => {
    s.pos.push(0,0,0,1,0,0,0,0,1);
    s.rid.push(id,id,id);
    s.idx.push(s.n,s.n+1,s.n+2);
    s.n += 3;
  };
  const data = [[7,12],[3,13]].map(([id,order]) =>
    ({ ids:[id], box:[-9,0,9,1], ends:[[id,null,order]] }));
  const pages = registerRoads(data, { stream, world, roadMeshes, materials:new Map([['asphalt', new THREE.MeshBasicMaterial()]]),
    styles:{asphalt:[0,.13]}, flatLayer() {}, drawRoad:make, drawEnd:(s,id) => make(id,s) });
  const move = x => { camera.position.x = x; stream.update(); pages.flush(); };
  move(0);
  const [mesh] = roadMeshes;
  const g = mesh.geometry;
  assert.deepEqual([...g.index.array.subarray(0, g.drawRange.count)].filter((_,i) => i%3 === 0).map(i => g.attributes.rid.getX(i)), [3,7,7,3]);
  let disposed = 0;
  g.addEventListener('dispose', () => disposed++);
  move(30);
  assert.ok(roadMeshes.has(mesh));
  move(500);
  assert.equal(disposed,1);
  assert.equal(roadMeshes.size,0);
  move(0);
  assert.equal(roadMeshes.size,1);
  assert.ok(!roadMeshes.has(mesh));
});
