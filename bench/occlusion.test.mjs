import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { occlusion } from '../occlusion.mjs';
import { shadowShape, notNear, drawCasters } from '../casters.mjs';

// A card that answers each query on the next picture with seen(box).
function setup(seen) {
  let box = {}, last;
  const gl = new Proxy({
    getProgramParameter: () => true, getUniformLocation: (p, n) => n, createQuery: () => ({}),
    uniform3f(name, x, y, z) { box[name] = new THREE.Vector3(x, y, z); },
    beginQuery(target, query) { last = query; query.box = new THREE.Box3(box.a.clone(), box.b.clone()); },
    getQueryParameter: (query, what) => what === 'QUERY_RESULT_AVAILABLE' ? true : seen(query.box),
  }, { get: (o, k) => o[k] ?? (/^[A-Z_0-9]+$/.test(k) ? k : () => ({})) });
  const drawn = [], renderer = { getContext: () => gl, resetState() {}, shadowMap: { render() { drawn.push(scene.children.filter(m => m.visible).length); } } };
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 2, .5, 2000);
  camera.position.set(0, 2, 0);
  camera.lookAt(0, 2, -10);
  for (const [x, z] of [[0, -50], [0, -300], [0, 400]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), new THREE.MeshBasicMaterial());
    m.position.set(x, 5, z);
    scene.add(m);
  }
  scene.updateMatrixWorld();
  const o = occlusion(renderer, scene, camera);
  const picture = () => { o.hide(); const list = scene.children.map(m => m.visible); renderer.shadowMap.render(); o.show(); o.ask(); return list; };
  return { o, camera, scene, drawn, picture };
}

test('a hidden batch leaves the picture after two answers, but never a shadow map', () => {
  const { picture, drawn, scene } = setup(box => box.max.z > -100);
  assert.deepEqual(picture(), [true, true, true], 'nothing is hidden before it was asked');
  let list;
  for (let i = 0; i < 40; i++) list = picture();
  assert.deepEqual(list, [true, false, true]);
  assert.ok(drawn.every(n => n === 3));
  assert.ok(scene.children.every(m => m.visible), 'visible again after each picture');
});

test('a batch that comes back into view, and any after a jump, is drawn at once', () => {
  const { picture, camera } = setup(box => box.max.z > -100);
  for (let i = 0; i < 40; i++) picture();
  camera.lookAt(0, 2, 10);
  picture();
  camera.lookAt(0, 2, -10);
  assert.equal(picture()[1], true);
  for (let i = 0; i < 40; i++) picture();
  assert.equal(picture()[1], false);
  camera.position.x = 30;
  camera.lookAt(0, 2, -300);
  assert.equal(picture()[1], true);
});

test('shadow maps borrow lighter bodies and give everything back, also after a failure', () => {
  const scene = new THREE.Scene(), rich = new THREE.BoxGeometry(), plain = new THREE.BoxGeometry(), empty = new THREE.BufferGeometry();
  const mesh = new THREE.InstancedMesh(rich, new THREE.MeshBasicMaterial(), 2), far = new THREE.Mesh(plain);
  mesh.castShadow = far.castShadow = true;
  scene.add(mesh, far);
  shadowShape(mesh, pass => pass === 'sun' ? plain : pass === 'still' ? empty : null);
  notNear(far);
  drawCasters('sun', () => { assert.equal(mesh.geometry, plain); assert.ok(far.castShadow); });
  drawCasters('still', () => assert.equal(mesh.geometry, rich, 'a model that has not arrived is not borrowed'));
  assert.throws(() => drawCasters('near', () => { assert.equal(mesh.geometry, rich); assert.equal(far.castShadow, false); throw Error('lost'); }), /lost/);
  assert.equal(mesh.geometry, rich);
  assert.ok(far.castShadow);
});

test('query selection reflects the visibility restored after the primary draw', () => {
  const asked = [];
  const { picture, scene, o } = setup(box => { asked.push(box.max.z); return true; });
  for (let i = 0; i < 13; i++) picture();
  assert.equal(o.size, 3);
  const [near, far] = scene.children;
  near.visible = false;
  o.hide();
  o.show();
  near.visible = true;
  far.visible = false;
  o.ask();
  picture();
  assert.equal(asked.length, 1);
  assert.ok(asked[0] > -100);
  far.visible = true;
  picture();
  picture();
  assert.equal(asked.length, 2);
  assert.ok(asked[1] < -100);
});

test('a new batch replaces a retired one on recollection and starts visible', () => {
  const { picture, o, scene } = setup(() => false);
  for (let i = 0; i < 91; i++) picture();
  assert.equal(o.hidden, 2);
  const retired = scene.children[1], next = retired.clone();
  scene.remove(retired);
  scene.add(next);
  scene.updateMatrixWorld();
  assert.deepEqual(picture(), [false, true, true]);
  assert.equal(o.size, 3);
  for (let i = 0; i < 5; i++) picture();
  assert.deepEqual(picture(), [false, true, false]);
  assert.ok(retired.visible);
});

test('balconies outside the camera still cast shadows and return on the first frame of a turn', () => {
  const {picture, scene, camera, drawn} = setup(() => true);
  const m = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 1);
  m.setMatrixAt(0,new THREE.Matrix4().makeTranslation(0,2,60));
  m.userData.kind = 'relief';
  m.userData.page = {box:new THREE.Box3(new THREE.Vector3(-4,0,55),new THREE.Vector3(4,36,65))};
  scene.add(m);
  assert.equal(picture()[3],false);
  assert.ok(m.visible);
  camera.lookAt(0,2,60);
  assert.equal(picture()[3],true);
  camera.lookAt(0,2,-60);
  assert.equal(picture()[3],false);
  assert.ok(drawn.every(n=>n===4));
});
