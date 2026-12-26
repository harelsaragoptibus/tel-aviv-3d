import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { spatialStream } from '../spatial-stream.mjs';
import { runtimeGeometry } from '../runtime-geometry.mjs';
import { StreetSolids } from '../street-solids.mjs';
import { BridgeTile } from '../bridge-tile.mjs';
import { Bag } from '../kirya_kit.js';
import { buildTile } from '../geometry.mjs';
import { triangulateLand } from '../surface-pages.mjs';

function drain(job) {
  let step;
  do { step = job.next(); } while (!step.done);
  return step.value;
}

// Exercise the worker boundary, including alias preservation within a
// tile and transfer of owned buffers back to the renderer.
function roundTrip(task, input) {
  const result = runtimeGeometry(task, structuredClone(input), THREE);
  const transfer = Object.values(result).filter(ArrayBuffer.isView).map(a => a.buffer);
  const data = structuredClone(result, { transfer });
  assert.ok(transfer.every(b => b.byteLength === 0));
  return data;
}
function sameGeometry(actual, expected) {
  for (const [name, attr] of Object.entries(expected.attributes)) {
    assert.deepEqual(actual.attributes[name].array, attr.array);
    assert.equal(actual.attributes[name].normalized, attr.normalized);
  }
  assert.deepEqual(actual.boundingSphere, expected.boundingSphere);
}

test('market callbacks stay local and street and bridge buffers survive transfer and reentry', () => {
  const market = new StreetSolids();
  market.when = () => true;
  market.box(0, 1, 2, 3, 4, 5, .6, 0x55aa77);
  const { boundingSphere } = market.seal();
  sameGeometry(market.finish(roundTrip('street', market.input()), boundingSphere), drain(market.expand(boundingSphere)));
  const tile = new BridgeTile('asphalt', false);
  tile.quad([0,0,0],[0,2,2],[2,2,0],[2,0,1],[1,.2,.5]);
  tile.seal();
  const { points, colors, flat } = tile;
  sameGeometry(tile.finish(roundTrip('bridge', { points, colors, flat })), drain(tile.expand()));
});

test('landmark transfers preserve unsunk sources, colors, normals and adjusted bounds', () => {
  const bag = new Bag();
  bag.box(5, 10, 7, 3, 6, 12, 0xf06133);
  for (const drop of [0,6.5]) {
    let fallback, remote;
    const stream = { add(m, box, build, release, enabled, activate, job) { fallback = build; remote = job; } };
    bag.page(new THREE.MeshBasicMaterial(), true, stream, function* (g) {
      if (drop) g.translate(0,-drop,0);
      return drop;
    });
    const expected = drain(fallback());
    for (let i=0; i<2; i++) sameGeometry(drain(remote.finish(roundTrip(remote.task, remote.input()))), expected);
  }
});

test('runtime walls preserve pick offsets, all shader inputs and exact culling sphere', () => {
  const pts = [[0,0],[8,0],[8,6],[0,6]];
  const rows = [{ pts, volumes:[{pts, y0:0, y1:12}], year:1988, wear:1, style:2,
    flags:0, seed:2, floors:3, front:-1, doors:[{e:1,c:4}], roof:[1,2,3,255] }];
  const expected = buildTile(rows, THREE);
  const result = roundTrip('walls', rows);
  for (const [k,a] of Object.entries(expected)) if (ArrayBuffer.isView(a)) assert.deepEqual(result[k],a);
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(expected.pos,3));
  g.computeBoundingSphere();
  assert.deepEqual(result.sphere,[...g.boundingSphere.center,g.boundingSphere.radius]);
});

test('terrain worker preserves holes, rotation, indices and survey order', () => {
  const polygon = { r:[[0,0,50,0,50,50,0,50],[10,10,10,20,20,20,20,10]] };
  const ref = triangulateLand(polygon);
  const attr = new THREE.BufferAttribute(ref.pos,3);
  attr.applyMatrix4(new THREE.Matrix4().makeRotationX(-Math.PI/2));
  const result = roundTrip('land', [{ polygon, order:7 }]);
  assert.deepEqual(result.pos, attr.array);
  assert.deepEqual([...result.idx], [...ref.idx]);
  assert.deepEqual(result.runs, [{ order:7, start:0, end:ref.idx.length }]);
  assert.equal(runtimeGeometry('land', [], THREE), null);
});

const settle = () => new Promise(resolve => setImmediate(resolve));
function setup(run) {
  const camera = new THREE.PerspectiveCamera(90,1,1,3000);
  const stream = spatialStream(camera, new THREE.DirectionalLight(), undefined, { diagnostics: true });
  stream.useWorkers([{ available:true, run }]);
  const installed = [];
  function add(x) {
    const box = new THREE.Box3(new THREE.Vector3(x,0,0),new THREE.Vector3(x+1,1,1));
    stream.watch(box, () => -x, v => installed.push(v), () => {}, {
      task:'land', input:() => x, finish:v => v,
    });
  }
  function move(z) {
    camera.position.z = z;
    stream.update();
    stream.prepareNearby();
  }
  return { stream, add, move, installed };
}

test('one job per lane, no speculative publication, and warm results are reused', async () => {
  const jobs = [];
  const { stream, add, move, installed } = setup(async (task, x, runtime) => {
    jobs.push([task,x,runtime]);
    return x;
  });
  add(175); add(150);
  move(100); move(101);
  assert.deepEqual(jobs,[['land',150,true]]);
  await settle();
  move(102);
  await settle();
  assert.deepEqual(installed,[]);
  move(160); move(180);
  assert.deepEqual(installed,[150,175]);
  assert.equal(stream.stats.runtimeHits,2);
  assert.equal(stream.stats.misses,0);
});

test('a jump uses the full fallback immediately and a late worker cannot overwrite it', async () => {
  let done;
  const { stream, add, move, installed } = setup(() => new Promise(resolve => { done = resolve; }));
  add(180);
  move(100); move(210);
  assert.deepEqual(installed,[-180]);
  done(180); await settle();
  move(220);
  assert.deepEqual(installed,[-180]);
  assert.equal(stream.stats.runtimeLate,1);
  assert.equal(stream.stats.runtimeDropped,1);
  assert.equal(stream.stats.readyBytes,0);
});

test('reversal cancels work and a failed lane uses cooperative preparation without a retry loop', async () => {
  let done;
  const { stream, add, move, installed } = setup(() => new Promise((resolve,reject) => {
    if (done) reject(Error('worker unavailable'));
    else done = resolve;
  }));
  add(300);
  move(150);
  for (let i=0; i<7; i++) move(20);
  done(300); await settle();
  assert.equal(stream.stats.runtimeDropped,1);
  assert.equal(stream.stats.runtimeLate,0);
  for (let i=0; i<7; i++) move(150);
  await settle();
  move(151); move(310);
  assert.deepEqual(installed,[-300]);
  assert.equal(stream.stats.runtimeFailed,1);
  assert.equal(stream.stats.runtimeJobs,2);
  assert.equal(stream.stats.readyBytes,0);
});

test('a fast zoom reserves a worker for a distant mesh even when nearby cells fill the CPU queue', async () => {
  const jobs = [];
  const { stream, add, move } = setup(async (_,x) => { jobs.push(x); return x; });
  const original = performance.now;
  let time = 1;
  try {
    performance.now = () => time;
    for (let x=200; x<240; x++) {
      stream.watch(new THREE.Box3(new THREE.Vector3(x,0,0),new THREE.Vector3(x+1,1,1)),
        () => x, () => {}, () => {});
    }
    add(500);
    for (let z=100; z<160; z+=10) {
      move(z);
      time += 32;
    }
    assert.deepEqual(jobs,[]);
    move(160);
    assert.deepEqual(jobs,[500]);
    assert.equal(stream.stats.predicted,1);
    await settle();
  } finally {
    performance.now = original;
  }
});
