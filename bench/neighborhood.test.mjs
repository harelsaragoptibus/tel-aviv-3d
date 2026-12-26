import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { roofPages } from '../roof-pages.mjs';
import { tileRoof } from '../quarters.js';
import { Bag } from '../kirya_kit.js';
import { combine, coverage, neighborhood } from '../neighborhood.mjs';
import { readPlots } from '../entrances.js';

const read = name => gunzipSync(readFileSync('districts/' + name + '.bin'));

test('the global facts and doors plus neighborhoods restore the survey in source order', () => {
  const original = gunzipSync(readFileSync('entrances.bin'));
  const core = read('entry-core');
  assert.ok(core.subarray(0,8).equals(original.subarray(0,8)));
  assert.equal(core.readUInt32LE(8), 0);
  assert.equal(core.length, 16 + 8*original.readUInt32LE(0) + 12*original.readUInt32LE(4));
  assert.ok(core.subarray(16).equals(original.subarray(16, core.length)));
  const { keys, ...info } = JSON.parse(read('entry-index'));
  const parts = keys.map(k => JSON.parse(read('near-' + k)));
  const { plots, barriers } = combine(parts.reverse());
  assert.deepEqual(plots, readPlots(new DataView(original.buffer, original.byteOffset, original.length)));
  assert.ok(plots.length < parts.reduce((n,p) => n+p.plots.length, 0));
  const survey = JSON.parse(readFileSync('entrances.json'));
  assert.deepEqual(barriers, [...survey.barriers.entries()]);
  assert.deepEqual(info, { ...survey, barriers: [] });
  assert.deepEqual(coverage(-1,-960,0,-1), ['-1_-1','0_-1']);
});

const keys = Array.from({ length:18 }, (_, i) => i + '_0');
const part = key => ({ plots:[], barriers:[[parseInt(key), [0,1]]] });

test('prefetch retains the old view, ignores stale replies and reuses tiles', async () => {
  const requests = new Map(), result = [];
  const view = neighborhood(keys, k => new Promise(resolve => requests.set(k, () => resolve(part(k)))),
    data => result.push(data.barriers.map(r => r[0])), assert.fail);
  await view.update(480,480,810);
  assert.equal(requests.size,0);
  const initial = view.update(480,480,80);
  requests.get('0_0')();
  await initial;
  const border = view.update(710,480,80);
  assert.ok(view.loaded);
  const jump = view.update(2400,480,80);
  assert.equal(view.loaded,false);
  requests.get('2_0')();
  await jump;
  requests.get('1_0')();
  await border;
  await view.update(960,480,80);
  assert.deepEqual(result,[[0],[2],[0,1]]);
  assert.equal(view.cached,3);
});

test('travel bounds residency and failure falls back once for the whole city', async () => {
  const view = neighborhood(keys, async key => part(key), () => {}, assert.fail);
  for (let i = 0; i < keys.length; i++) await view.update(i*960+480,480,80);
  assert.equal(view.cached,12);
  let n = 0;
  const fallback = neighborhood(keys, async () => { throw Error('missing tile'); },
    () => n++, async () => part('0_0'));
  await fallback.update(480,480,80);
  await fallback.update(2400,480,80);
  assert.equal(n,1);
  assert.ok(fallback.loaded);
  assert.equal(fallback.cached,0);
});

test('pitched roof pages reproduce the original vertices and colours, including overhang', () => {
  const pages = [];
  const world = new THREE.Group(), material = new THREE.MeshBasicMaterial();
  const stream = { add(mesh, box, build) { pages.push({ mesh, box, build }); } };
  const roofs = roofPages(world, stream, material, tileRoof, () => {});
  const colours = [.78,.34,.14], expected = [];
  for (const x of [-1, 380]) {
    const ring = [[x-8,-5],[x+8,-5],[x+8,5],[x-8,5]];
    const axis = { x, y:0, ux:1, uy:0, hu:8, hv:5 };
    const positions = [], colors = [];
    tileRoof(ring,axis,8,2,colours,[.62,.55,.44], (q,c) => {
      positions.push(q[0],q[2],-q[1]);
      colors.push(...c);
    });
    expected.push({ position:new Float32Array(positions), color:new Float32Array(colors) });
    roofs.add(ring,axis,8,2,colours);
  }
  roofs.register();
  assert.equal(pages.length,2);
  for (const [i,{ mesh, box, build }] of pages.entries()) {
    assert.equal(mesh.castShadow, true);
    assert.equal(mesh.geometry.attributes.position, undefined);
    const step = build().next();
    assert.ok(step.done);
    const g = step.value;
    g.computeBoundingBox();
    assert.ok(box.containsBox(g.boundingBox));
    assert.ok(g.attributes.position.count > 0);
    for (const k of ['position','color']) assert.deepEqual(g.attributes[k].array,expected[i][k]);
  }
});

test('revisiting a landmark expands face colours without accumulating height offsets', () => {
  const bag = new Bag();
  bag.tri([0,0,7],[0,1,7],[1,0,7],0xff0000);
  bag.tri([0,0,8],[0,1,8],[1,0,8],0x0000ff);
  let build;
  bag.page(new THREE.MeshBasicMaterial(), true, { add(m, box, create) { build = create; } },
    g => g.translate(0,-6.5,0));
  bag.p.length = bag.c.length = 0;
  for (let i = 0; i < 2; i++) {
    const g = build().next().value;
    assert.deepEqual([...g.attributes.color.array],[1,0,0,1,0,0,1,0,0,0,0,1,0,0,1,0,0,1]);
    assert.equal(g.attributes.position.getY(0),.5);
    assert.equal(g.attributes.position.getY(5),1.5);
    g.dispose();
  }
});
