import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { fixtureTiles } from '../fixture-tiles.mjs';
import { closeVisibility } from '../close-visibility.mjs';

test('partitioning keeps whole solids and their vertex data across cell boundaries', () => {
  const parts = [-10, 2000, -50].map(x => new THREE.BoxGeometry(100,5,10).translate(x,0,0));
  const tiles = fixtureTiles(parts,true);
  assert.equal(tiles.length,2);
  for (const key of ['position','normal','uv']) {
    const data = g => Array.from(g.attributes[key].array);
    assert.deepEqual(tiles.flatMap(data), [parts[0],parts[2],parts[1]].flatMap(data));
  }
  assert.equal(fixtureTiles(parts,false).length,1);
  assert.deepEqual(fixtureTiles([],true),[]);
});

test('large city-wide batches get locally cullable bounds on desktop too', () => {
  const a = new THREE.PlaneGeometry(12, 8, 120, 100);
  const b = a.clone().translate(2500, 0, 0);
  const tiles = fixtureTiles([a, b], false);
  assert.equal(tiles.length, 2);
  for (const tile of tiles) {
    tile.computeBoundingSphere();
    assert.ok(tile.boundingSphere.radius < 8);
    assert.equal(tile.index.count, a.index.count);
  }
});

test('uncoloured fixtures keep shadow-only rows out of the camera pass and restore picking IDs', () => {
  const camera = new THREE.OrthographicCamera(-2,2,2,-2,1,20);
  camera.position.z = 10;
  const sun = new THREE.DirectionalLight();
  sun.position.set(100,0,10);
  sun.target.position.set(100,0,0);
  const m = new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial(),4);
  m.castShadow = true;
  [100,1,190,0].forEach((x,i) => m.setMatrixAt(i,new THREE.Matrix4().makeTranslation(x,0,0)));
  const { instanceMatrix, onBeforeRender } = m;
  const draw = closeVisibility(m,camera,sun,[],[m]);
  const positions = () => Array.from({length:m.count}, (_,i) => m.instanceMatrix.array[i*16+12]);
  const check = () => {
    assert.deepEqual(positions(),[1,0,100]);
    m.onBeforeRender();
    assert.deepEqual(positions(),[1,0]);
  };
  draw(check);
  assert.throws(() => draw(() => { check(); throw Error('interrupted'); }), /interrupted/);
  assert.equal(m.instanceMatrix,instanceMatrix);
  assert.equal(m.onBeforeRender,onBeforeRender);
  assert.deepEqual(positions(),[100,1,190,0]);
});

test('a small pan reuses cached rows and a large pan reveals newly visible fixtures', () => {
  const camera = new THREE.OrthographicCamera(-2,2,2,-2,1,20);
  camera.position.z = 10;
  const sun = new THREE.DirectionalLight();
  sun.position.set(0,10,10);
  const m = new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial(),3);
  [0,30,200].forEach((x,i) => {
    m.setMatrixAt(i,new THREE.Matrix4().makeTranslation(x,0,0));
    m.setColorAt(i,new THREE.Color(i,0,0));
  });
  const draw = closeVisibility(m,camera,sun,[],[m]);
  let packed;
  draw(() => {
    packed = m.instanceMatrix;
    assert.equal(m.count,2);
  });
  camera.position.x = 30;
  draw(() => {
    assert.equal(m.instanceMatrix,packed);
    assert.equal(packed.version,0);
    assert.equal(m.instanceColor.getX(1),1);
  });
  camera.position.x = 200;
  draw(() => {
    assert.equal(m.count,1);
    assert.equal(m.instanceMatrix.array[12],200);
    assert.equal(m.instanceColor.getX(0),2);
    assert.ok(packed.version>0);
  });
});

test('camera turns and changing shadow bounds retain every visible row across cached draws', () => {
  const camera = new THREE.PerspectiveCamera(50,.5,1,1500);
  const sun = new THREE.DirectionalLight();
  const m = new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial(),256);
  m.castShadow = true;
  const centers = Array.from({length:m.count},(_,i) =>
    new THREE.Vector3((i%16-8)*30,i%7*5,(Math.floor(i/16)-8)*30));
  centers.forEach((c,i) => {
    m.setMatrixAt(i,new THREE.Matrix4().makeTranslation(c.x,c.y,c.z));
    m.setColorAt(i,new THREE.Color(i,0,0));
  });
  const draw = closeVisibility(m,camera,sun,[],[m]);
  draw(() => assert.equal(m.count,256),true,true);
  let reduced = false;
  for (let j=0; j<120; j++) {
    const a = j/30;
    camera.position.set(Math.sin(a)*120,80,Math.cos(a)*150);
    camera.lookAt(0,0,0);
    const light = sun.shadow.camera;
    light.right = light.top = 60+j;
    light.left = light.bottom = -light.right;
    light.updateProjectionMatrix();
    sun.position.set(-100,220,100+j);
    draw(() => {
      const ids = () => new Set(Array.from({length:m.visible ? m.count : 0}, (_,i)=>m.instanceColor.getX(i)));
      const depth = ids();
      m.onBeforeRender();
      const color = ids();
      reduced ||= color.size < 256;
      const view = new THREE.Frustum().setFromProjectionMatrix(
        new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      centers.forEach((c,i) => {
        const ball = new THREE.Sphere(c,Math.sqrt(.75));
        if (view.intersectsSphere(ball)) assert.ok(color.has(i));
        if (sun.shadow.getFrustum().intersectsSphere(ball)) assert.ok(depth.has(i));
      });
    }, j%10<5);
  }
  assert.ok(reduced);
});
