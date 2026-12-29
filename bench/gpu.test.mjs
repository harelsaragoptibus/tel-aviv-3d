import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { closeVisibility } from '../close-visibility.mjs';
import { warmGPU } from '../gpu-warmup.mjs';

function setup() {
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-2, 2, 2, -2, 1, 20);
  camera.position.z = 10;
  const sun = new THREE.DirectionalLight();
  sun.position.set(10, 0, 10);
  sun.target.position.set(10, 0, 0);
  scene.add(sun, sun.target);
  return { scene, camera, sun };
}

test('tree draw puts what the camera sees first, then the shadow casters off camera, and restores the source', () => {
  const { scene, camera, sun } = setup();
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 8);
  mesh.userData.kind = 'tree-near';
  mesh.castShadow = true;
  scene.add(mesh);
  const xs = [30, 10, 40, 0, 50, 60, 70, 80];
  xs.forEach((x, i) => {
    mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 0, 0));
    mesh.setColorAt(i, new THREE.Color(i, 0, 0));
  });
  const { instanceMatrix, instanceColor } = mesh;
  const render = closeVisibility(scene, camera, sun);
  const check = indices => {
    assert.equal(mesh.count, indices.length);
    indices.forEach((id, n) => {
      assert.equal(mesh.instanceMatrix.array[n * 16 + 12], xs[id]);
      assert.equal(mesh.instanceColor.getX(n), id);
    });
  };
  render(() => {
    check([3, 1]);
    mesh.onBeforeRender(); // the picture itself draws only the first of them
    assert.equal(mesh.count, 1);
  });
  camera.position.x = 30;
  render(() => check([0, 1]));
  mesh.setMatrixAt(0, new THREE.Matrix4().makeTranslation(90, 0, 0));
  instanceMatrix.needsUpdate = true;
  render(() => check([1]));
  sun.position.x = sun.target.position.x = -30;
  assert.throws(() => render(() => {
    assert.equal(mesh.visible, false);
    throw Error('draw failure');
  }), /draw failure/);
  assert.equal(mesh.visible, true);
  assert.equal(mesh.count, 8);
  assert.equal(mesh.instanceMatrix, instanceMatrix);
  assert.equal(mesh.instanceColor, instanceColor);
});

for (const post of [false, true]) {
  test('GPU staging restores live state at yields and on failure, post=' + post, async () => {
    const { scene, camera, sun } = setup();
    const geometry = new THREE.BoxGeometry();
    geometry.setDrawRange(3, 12);
    const material = new THREE.MeshBasicMaterial();
    const meshes = Array.from({ length: 50 }, () => new THREE.Mesh(geometry, material));
    const empty = new THREE.InstancedMesh(geometry, material, 2);
    empty.frustumCulled = false;
    empty.count = 0;
    scene.add(...meshes, empty);
    const original = new THREE.WebGLRenderTarget();
    let target = original, batches = 0, compiled = 0;
    const renderer = {
      shadowMap: { autoUpdate: true },
      getRenderTarget: () => target,
      setRenderTarget: t => { target = t; },
      async compileAsync(group, eye, destination) {
        assert.equal(eye, camera);
        assert.equal(destination, scene);
        assert.equal(post ? target.width : target, post ? 1 : null);
        compiled += group.children.length;
      },
      render(stage) {
        assert.equal(geometry.drawRange.count, 0);
        assert.equal(target.width, 1);
        assert.equal(this.shadowMap.autoUpdate, false);
        assert.equal(!!stage.overrideMaterial, !post);
        assert.ok(stage.children.every(m => m.parent === scene && (!m.geometry || !m.frustumCulled)));
        if (++batches === 2) {
          assert.ok(stage.children.includes(empty));
          throw Error('upload failure');
        }
      },
    };
    function restored() {
      assert.deepEqual(geometry.drawRange, { start: 3, count: 12 });
      assert.equal(renderer.shadowMap.autoUpdate, true);
      assert.equal(target, original);
      assert.ok(meshes.every(m => m.frustumCulled && m.parent === scene));
      assert.equal(empty.frustumCulled, false);
    }
    await assert.rejects(warmGPU(renderer, scene, camera, sun, post, restored, []), /upload failure/);
    assert.equal(compiled, 2);
    assert.equal(batches, 2);
    restored();
  });
}

test('GPU staging isolates nested meshes and warms depth without drawing city triangles', async () => {
  const { scene, camera, sun } = setup();
  const material = new THREE.MeshBasicMaterial();
  const road = new THREE.Mesh(new THREE.BoxGeometry(), material);
  const beach = new THREE.Mesh(new THREE.PlaneGeometry(), material);
  road.castShadow = true;
  road.add(beach);
  scene.add(road);
  const texture = new THREE.Texture({ width: 1, height: 1 });
  const textures = [], passes = [];
  let target = null;
  function restored() {
    assert.equal(road.parent, scene);
    assert.equal(beach.parent, road);
    assert.equal(target, null);
    assert.equal(renderer.shadowMap.autoUpdate, true);
    for (const m of [road, beach]) assert.equal(m.geometry.drawRange.count, Infinity);
  }
  const renderer = {
    properties: { get: () => ({ uniforms: { custom: { value: texture } } }) },
    shadowMap: { autoUpdate: true },
    getRenderTarget: () => target,
    setRenderTarget: t => { target = t; },
    async compileAsync() {},
    initTexture(t) { textures.push(t); },
    render(stage) {
      const meshes = stage.children.filter(m => m.isMesh);
      assert.ok(meshes.every(m => !m.children.length && m.geometry.drawRange.count === 0));
      passes.push([this.shadowMap.autoUpdate, ...meshes.map(m => m.geometry.type)]);
    },
  };
  await warmGPU(renderer, scene, camera, sun, false, restored, []);
  restored();
  assert.deepEqual(textures, [texture]);
  assert.deepEqual(passes, [[false, 'BoxGeometry', 'PlaneGeometry'], [true, 'BoxGeometry']]);
});

test('wind margin retains near leaves just outside the camera', () => {
  const { scene, camera, sun } = setup();
  camera.position.y = 10;
  const geometry = new THREE.BoxGeometry(.1, .1, .1).translate(0, 10, 0);
  const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshBasicMaterial(), 8);
  mesh.userData.kind = 'tree-near';
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  scene.add(mesh);
  for (let i = 0; i < 8; ++i) {
    mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(-2.16 - i, 0, 0));
    mesh.setColorAt(i, new THREE.Color());
  }
  const render = closeVisibility(scene, camera, sun);
  render(() => assert.equal(mesh.count, 1));
  render(() => assert.equal(mesh.count, 1));
  assert.equal(mesh.count, 8);
});
