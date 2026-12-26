import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { spatialStream } from '../spatial-stream.mjs';
import { planTile } from '../tile-plan.mjs';
import { buildTile } from '../geometry.mjs';
import { BridgeTile } from '../bridge-tile.mjs';
import { Strip } from '../packed-columns.mjs';

test('production streaming runs without collecting diagnostic counters', () => {
  const stream = spatialStream(new THREE.PerspectiveCamera(), new THREE.DirectionalLight());
  assert.equal(stream.stats, null);
  stream.update();
});

test('planning matches full roof and fixture generation, including stepped volumes', () => {
  const pts = [[0, 0], [20, 0], [20, 20], [0, 20]];
  const top = [[-1, 0], [21, 0], [21, 20], [-1, 20]];
  const b = { pts, volumes: [{ pts, y0: 0, y1: 12 }], residential: true, area: 400, i: 8,
    style: 2, year: 1980, floors: 4, seed: 90, roof: [190, 191, 192, 1], front: -1 };
  const rows = [b, { ...b, multi: true, volumes: [{ pts, p1: top, y0: -2, y1: 11 },
    { pts, y0: 11, y1: 15, crown: true }] }, { ...b, hidden: true, residential: false }];
  const plan = planTile(structuredClone(rows));
  const full = buildTile(structuredClone(rows), THREE);
  for (const key of ['metadata', 'rooms', 'heaters']) assert.deepEqual(plan[key], full[key]);
  assert.deepEqual(plan.bounds, [-1, -2, -20, 21, 15, -0]);
  const again = buildTile(rows.map(r => ({ ...r, residential: false })), THREE);
  for (const [key, value] of Object.entries(full)) {
    if (ArrayBuffer.isView(value)) assert.deepEqual(again[key], value);
  }
});

test('eviction frees geometry once, preserves shadow-only pages and restores the original mesh', async () => {
  const camera = new THREE.OrthographicCamera(-5, 5, 5, -5, .1, 100);
  camera.position.z = 10;
  const sun = new THREE.DirectionalLight();
  sun.position.set(500, 0, 10);
  sun.target.position.set(500, 0, 0);
  const stream = spatialStream(camera, sun);
  const events = [];
  function add(x, cast, enabled) {
    const m = new THREE.Mesh();
    m.castShadow = cast;
    const box = new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(x, 0, 0), new THREE.Vector3(1, 1, 1));
    stream.add(m, box, worker => {
      events.push([x, worker ? 'warm' : 'enter']);
      const geometry = new THREE.BoxGeometry();
      geometry.addEventListener('dispose', () => events.push([x, 'dispose']));
      return geometry;
    }, () => events.push([x, 'leave']), enabled);
    return m;
  }
  let enabled = true;
  const wall = add(0, true, () => enabled), caster = add(500, true), other = add(500, false);
  await stream.warm([{}], async () => {});
  assert.ok(wall.visible && caster.visible && !other.visible);
  const first = wall.geometry;
  enabled = false;
  stream.update();
  assert.ok(!wall.visible);
  enabled = true;
  camera.position.x = 20;
  stream.update();
  assert.equal(wall.geometry, first);
  camera.position.x = 500;
  stream.update();
  stream.update();
  assert.ok(!wall.visible && caster.visible && other.visible);
  assert.equal(wall.geometry, null);
  camera.position.x = 0;
  stream.update();
  assert.ok(wall.visible && wall.geometry !== first);
  assert.deepEqual(events.filter(([x]) => x === 0).map(e => e[1]), ['warm', 'dispose', 'leave', 'enter']);
  assert.equal(events.filter(([x]) => x === 500).filter(e => e[1] === 'warm').length, 1);
});

test('bridge rehydration preserves both face normals, vertex order and byte colours', () => {
  const tile = new BridgeTile('metal', false);
  const [a, b, c, d] = [[1, 4, 0], [1, 5, 2], [2, 5, 3], [2, 4, 0]];
  tile.quad(a, b, c, d, [.5, 1, 0]);
  tile.seal();
  const reference = new THREE.BufferGeometry();
  reference.setAttribute('position', new THREE.Float32BufferAttribute(
    [a, b, c, a, c, d].flatMap(([x, y, z]) => [x, z, -y]), 3));
  reference.computeVertexNormals();
  for (let i = 0; i < 2; i++) {
    const g = tile.expand().next().value;
    for (const attr of ['position', 'normal']) assert.deepEqual(g.attributes[attr].array, reference.attributes[attr].array);
    assert.deepEqual([...g.attributes.color.array], Array(6).fill([128, 255, 0]).flat());
    g.dispose();
  }
});

test('strip sealing preserves double precision at page seams and large road IDs', () => {
  const strip = new Strip();
  for (let i = 0; i < 18000; i++) {
    strip.pos.push(i / 3, 0, -i);
    strip.rid.push(i + 65535);
    strip.idx.push(i);
  }
  strip.seal();
  for (const i of [0, 5461, 16383, 16384, 17999]) {
    assert.equal(strip.pos[3 * i], i / 3);
    assert.equal(strip.rid[i], i + 65535);
    assert.equal(strip.idx[i], i);
  }
});

test('staged work is invisible until activation, cancelled on reversal and bounded in count', () => {
  const camera = new THREE.OrthographicCamera(-5,5,5,-5,.1,100);
  camera.position.z = 10;
  const stream = spatialStream(camera, new THREE.DirectionalLight(), undefined, { diagnostics: true });
  const meshes = [];
  let built = 0, attached = 0, disposed = 0;
  for (let x=15; x<35; x++) {
    const m = new THREE.Mesh();
    meshes.push(m);
    stream.add(m, new THREE.Box3(new THREE.Vector3(x,0,0),new THREE.Vector3(x+1,1,1)), function* () {
      built++;
      yield;
      const g = new THREE.BoxGeometry();
      g.addEventListener('dispose', () => disposed++);
      return g;
    }, null, null, () => attached++);
  }
  const prepare = () => { for (let i=0;i<18;i++) stream.prepareNearby(); };
  stream.update();
  prepare();
  assert.equal(built,12);
  assert.ok(stream.stats.readyBytes > 0);
  assert.equal(attached,0);
  assert.ok(meshes.every(m => !m.visible));
  camera.position.x = 12;
  stream.update();
  assert.equal(built,12);
  assert.equal(attached,3);
  assert.equal(stream.stats.hits,3);
  camera.position.x = -500;
  stream.update();
  prepare();
  assert.equal(disposed,12);
  assert.equal(stream.stats.evicted,3);
  assert.equal(stream.stats.cancelled,9);
  assert.equal(stream.stats.readyBytes,0);
});

test('a sudden jump resumes a partially staged page without exposing partial geometry', () => {
  const camera = new THREE.OrthographicCamera(-5,5,5,-5,.1,100);
  camera.position.z = 10;
  const stream = spatialStream(camera, new THREE.DirectionalLight(), undefined, { diagnostics: true });
  let entered = 0, steps = 0, installed;
  const bounds = new THREE.Box3(new THREE.Vector3(40,0,0),new THREE.Vector3(42,1,1));
  stream.watch(bounds, function* () {
    entered++;
    for (let i=0; i<5; i++) { steps++; yield; }
    return new Uint32Array([42]);
  }, result => { installed = result[0]; });
  stream.update();
  const now = performance.now;
  let time = 0;
  try {
    performance.now = () => (time+=.4);
    stream.prepareNearby();
    assert.ok(steps>0 && steps<5);
    assert.equal(installed,undefined);
  } finally { performance.now = now; }
  camera.position.x = 41;
  stream.update();
  assert.equal(entered,1);
  assert.equal(steps,5);
  assert.equal(installed,42);
});

test('an off-camera caster can be staged ahead of the moving sun', () => {
  const camera = new THREE.OrthographicCamera(-5,5,5,-5,.1,100);
  camera.position.z = 10;
  const sun = new THREE.DirectionalLight();
  sun.position.set(500,0,10);
  sun.target.position.set(500,0,0);
  const stream = spatialStream(camera, sun, undefined, { diagnostics: true });
  const m = new THREE.Mesh();
  m.castShadow = true;
  const box = new THREE.Box3(new THREE.Vector3(550,0,0),new THREE.Vector3(551,1,1));
  stream.add(m, box, () => new THREE.BoxGeometry());
  stream.update();
  for (let i=0;i<6;i++) stream.prepareNearby();
  assert.equal(m.visible,false);
  sun.position.x = sun.target.position.x = 550;
  stream.update();
  assert.equal(m.visible,true);
  assert.equal(stream.stats.hits,1);
});
