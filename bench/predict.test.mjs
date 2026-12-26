import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { flatNormals, finishBounds, positionBox } from '../geometry-steps.mjs';
import { spatialStream } from '../spatial-stream.mjs';

function drain(job) {
  let step, pauses = 0;
  while (!(step = job.next()).done) pauses++;
  assert.ok(pauses >= 2);
  return step.value;
}

test('flat normals and culling bounds match Three after multiple yields', () => {
  const points = new Float32Array(9 * 2500);
  for (let i=9; i<points.length; i++) points[i] = Math.sin(i)*300 + Math.cos(i*2);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(points, 3));
  const ref = g.clone();
  ref.computeVertexNormals();
  ref.computeBoundingBox();
  ref.computeBoundingSphere();
  drain(flatNormals(g));
  assert.deepEqual(g.attributes.normal.array, ref.attributes.normal.array);
  drain(finishBounds(g));
  assert.deepEqual(g.boundingSphere, ref.boundingSphere);
  assert.deepEqual(drain(positionBox(points)), ref.boundingBox);
  const normal = ref.attributes.normal;
  for (let i=0; i<normal.count; i++) {
    if (normal.getY(i)<0) normal.setXYZ(i,-normal.getX(i),-normal.getY(i),-normal.getZ(i));
  }
  drain(flatNormals(g,true));
  assert.deepEqual(g.attributes.normal.array, normal.array);
});

function zoom(run) {
  const camera = new THREE.PerspectiveCamera(90,1,1,3000);
  const sun = new THREE.DirectionalLight();
  const scene = new THREE.Scene();
  const stream = spatialStream(camera, sun, scene, { diagnostics: true });
  const original = performance.now;
  let time = 10;
  function move(z) {
    time += 32;
    camera.position.z = z;
    stream.update();
    stream.prepareNearby();
  }
  try {
    performance.now = () => time;
    run(stream, scene, move);
  } finally {
    performance.now = original;
  }
}

function bounds(x) {
  return new THREE.Box3(new THREE.Vector3(x,0,0), new THREE.Vector3(x+1,1,1));
}

test('zoom-out predicts beyond 160 m, stages vertices without a draw and disposes on reversal', () => {
  zoom((stream,scene,move) => {
    let disposed = 0, published = 0;
    const mesh = new THREE.Mesh();
    stream.add(mesh,bounds(500),() => {
      const g = new THREE.BoxGeometry(10,10,10,20,20,20);
      g.addEventListener('dispose', () => disposed++);
      return g;
    },null,null,() => published++);
    for (let z=100; z<160; z+=10) move(z);
    assert.equal(stream.stats.predicted,0);
    move(160);
    assert.equal(stream.stats.predicted,1);
    assert.equal(stream.stats.uploads,0);
    for (let z=170; z<=430; z+=10) move(z);
    assert.equal(stream.stats.uploads,1);
    assert.equal(mesh.visible,false);
    assert.equal(published,0);
    assert.equal(scene.children.length,1);
    assert.equal(scene.children[0].material.visible,false);
    stream.endFrame();
    assert.equal(scene.children.length,0);
    for (let i=0; i<4; i++) move(90);
    assert.equal(disposed,1);
    assert.equal(stream.stats.readyBytes,0);
  });
});

test('approaching merged layers activate one per frame and do not rebuild on entry', () => {
  zoom((stream,scene,move) => {
    const active = [];
    for (const x of [182,187,192]) stream.watch(bounds(x),() => x,value => active.push(value),()=>{});
    for (let z=100; z<=160; z+=10) move(z);
    assert.deepEqual(active,[]);
    move(170); assert.deepEqual(active,[182]);
    move(175); assert.deepEqual(active,[182,187]);
    move(180); assert.deepEqual(active,[182,187,192]);
    assert.equal(stream.stats.early,3);
    move(240);
    assert.equal(stream.stats.misses,0);
    assert.equal(active.length,3);
  });
});

test('batch limit interrupts preparation even when the timer stands still', () => {
  zoom((stream,scene,move) => {
    let steps=0, installed=0;
    stream.watch(bounds(190),function* () {
      while (steps<500) { steps++; yield; }
      return 1;
    }, value => installed+=value,()=>{});
    move(100);
    assert.ok(steps>0 && steps<500);
    assert.equal(installed,0);
    move(220);
    assert.equal(steps,500);
    assert.equal(installed,1);
  });
});

test('a predicted mesh reuses the staged geometry and releases it once after leaving', () => {
  zoom((stream,scene,move) => {
    const mesh = new THREE.Mesh();
    let builds = 0, published = 0, disposed = 0, staged;
    stream.add(mesh,bounds(500),() => {
      builds++;
      const g = new THREE.BoxGeometry(10,10,10,20,20,20);
      g.addEventListener('dispose', () => disposed++);
      return g;
    }, null, null, () => published++);
    for (let z=100; z<=480; z+=10) {
      move(z);
      if (scene.children.length) staged = scene.children[0].geometry;
      stream.endFrame();
      assert.equal(mesh.visible,false);
    }
    assert.ok(staged);
    move(510);
    assert.equal(mesh.geometry,staged);
    assert.equal(mesh.visible,true);
    assert.equal(builds,1);
    assert.equal(published,1);
    assert.equal(stream.stats.hits,1);
    assert.equal(stream.stats.readyBytes,0);
    move(50);
    move(50);
    assert.equal(disposed,1);
  });
});
