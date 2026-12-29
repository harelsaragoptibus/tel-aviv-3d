import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { WebGLAttributes } from 'three/src/renderers/webgl/WebGLAttributes.js';
import { uploadInstances, uploadPrefix, uploadSpan } from '../dynamic-buffers.mjs';
import { closeVisibility } from '../close-visibility.mjs';

// Use the installed Three upload path. A mock GPU keeps the exact bytes written
// by bufferData and bufferSubData, including WebGL2's count=0 convention.
function gpu() {
  let bound, bytes = 0;
  const attrs = WebGLAttributes({
    createBuffer: () => ({}),
    bindBuffer(target, buffer) { bound = buffer; },
    bufferData(target, src) { bound.data = src.slice(); },
    bufferSubData(target, offset, src, start = 0, count = 0) {
      const data = src.subarray(start, count ? start + count : undefined);
      bytes += data.byteLength;
      bound.data.set(data, offset / data.BYTES_PER_ELEMENT);
    },
  }, { isWebGL2:true });
  return {
    get bytes() { return bytes; },
    draw(a, n = a.count) {
      attrs.update(a, 1);
      const visible = n * a.itemSize;
      assert.deepEqual(attrs.get(a).buffer.data.slice(0, visible), a.array.slice(0, visible));
    },
  };
}

test('packed batches skip empty writes and cover newly visible rows after a shrink or skipped frame', () => {
  const device = gpu();
  const m = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 2000);
  m.setColorAt(0, new THREE.Color());
  const extra = new THREE.InstancedBufferAttribute(new Float32Array(2000*4), 4);
  const attrs = [m.instanceMatrix, m.instanceColor, extra];
  for (const a of attrs) device.draw(a);
  for (const [i,count] of [7, 2, 0, 39, 2000, 1].entries()) {
    m.count = count;
    for (const a of attrs) a.array.fill(i+1, 0, count * a.itemSize);
    uploadInstances(m,extra);
    if (i === 0) continue;
    const before = device.bytes;
    for (const a of attrs) device.draw(a,count);
    assert.equal(device.bytes-before, count*(16+3+4)*4);
  }
});

test('sparse changes on a hidden tile survive repeated edits in either order', () => {
  const device = gpu();
  const a = new THREE.BufferAttribute(new Float32Array(100*3), 3);
  device.draw(a);
  for (const i of [60, 21, 70, 39, 21]) {
    a.setXYZ(i, 1, 2, 3);
    uploadSpan(a, i, i+1);
  }
  assert.equal(a.updateRanges.length,1);
  device.draw(a);
  assert.equal(device.bytes, 50*3*4);
  assert.equal(a.updateRanges.length,0);
  uploadPrefix(a,0);
  uploadSpan(a,0,0);
  device.draw(a);
  assert.equal(device.bytes, 50*3*4);
});

test('compaction preserves picking order, skips unchanged attributes and refreshes newly revealed rows', () => {
  const world = new THREE.Group();
  const camera = new THREE.PerspectiveCamera(45, 1, .1, 200);
  camera.position.z = 10;
  const sun = new THREE.DirectionalLight();
  sun.position.set(20,100,30);
  const m = new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial(),10);
  m.userData.kind = 'furniture';
  m.frustumCulled = false;
  for (let i=0;i<10;i++) {
    m.setMatrixAt(i,new THREE.Matrix4().makeTranslation(i%2 ? 100 : i/4,0,0));
    m.setColorAt(i,new THREE.Color(i/10,.1,.2));
  }
  world.add(m);
  const draw = closeVisibility(world,camera,sun);
  const matrix = m.instanceMatrix, colour = m.instanceColor, device = gpu();
  function check(rows) {
    draw(() => {
      assert.equal(m.count, rows.length);
      for (const [src,dst] of [[matrix,m.instanceMatrix],[colour,m.instanceColor]]) {
        const n = src.itemSize;
        for (const [j,i] of rows.entries()) assert.deepEqual(dst.array.slice(j*n,j*n+n),src.array.slice(i*n,i*n+n));
        device.draw(dst,rows.length);
      }
    });
    assert.equal(m.instanceMatrix,matrix);
    assert.equal(m.instanceColor,colour);
    assert.equal(m.count,10);
  }
  check([0,2,4,6,8]);
  camera.position.x += .01;
  check([0,2,4,6,8]);
  assert.equal(device.bytes,0);
  m.setColorAt(4,new THREE.Color(.3,.7,.2));
  uploadInstances(m);
  check([0,2,4,6,8]);
  assert.equal(device.bytes,12);
  m.setMatrixAt(3,new THREE.Matrix4());
  uploadInstances(m);
  check([0,2,3,4,6,8]);
  for (let i=0;i<10;i++) m.setMatrixAt(i,new THREE.Matrix4());
  uploadInstances(m);
  check([0,1,2,3,4,5,6,7,8,9]);
  m.setMatrixAt(1,new THREE.Matrix4().makeTranslation(200,0,0));
  uploadInstances(m);
  check([0,2,3,4,5,6,7,8,9]);
});

test('rewritten instances upload only changed rows, including edits made while hidden', async () => {
  const { uploadChangedInstances } = await import('../instance-updates.mjs');
  const m = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(),32);
  m.setColorAt(0,new THREE.Color());
  const extra = new THREE.InstancedBufferAttribute(new Float32Array(32*4),4);
  const attrs = [m.instanceMatrix,m.instanceColor,extra];
  const device = gpu();
  const flush = () => uploadChangedInstances(m,extra);
  const draw = () => { for (const a of attrs) device.draw(a,m.count); };
  m.count = 3;
  flush(); draw();
  const before = device.bytes;
  flush(); draw();
  assert.equal(device.bytes,before);
  m.count = 27;
  flush(); draw();
  const grown = device.bytes;
  extra.setX(3,1);
  flush();
  const range = extra.updateRanges[0];
  draw();
  assert.equal(device.bytes-grown,16);
  extra.setY(9,1);
  flush();
  assert.equal(extra.updateRanges[0],range);
  assert.deepEqual(range,{ start:36, count:4 });
  draw();
  m.instanceMatrix.setX(20,31);
  m.instanceColor.setZ(18,.125);
  flush();
  m.count = 2;
  m.instanceMatrix.setX(0,-0);
  flush();
  m.count = 0;
  flush();
  m.count = 27;
  flush(); draw();
  const final = device.bytes;
  flush(); draw();
  assert.equal(device.bytes,final);
});

test('empty leaves skip draw setup and restore visibility even after a render failure', async () => {
  const { skipEmptyBatches } = await import('../instance-updates.mjs');
  const world = new THREE.Group();
  function batch() {
    const m = new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial(),1);
    m.frustumCulled = false;
    m.count = 0;
    world.add(m);
    return m;
  }
  const leaf = batch(), parent = batch(), hidden = batch();
  hidden.visible = false;
  const draw = skipEmptyBatches(world, () => {
    assert.equal(leaf.visible,leaf.count > 0);
    assert.equal(parent.visible,true);
    assert.equal(hidden.visible,false);
    assert.equal(late.visible,false);
    throw new Error('render failed');
  });
  const late = batch();
  draw.refresh();
  parent.add(new THREE.Group());
  for (const count of [0,1]) {
    leaf.count = count;
    assert.throws(draw,/render failed/);
    assert.ok(leaf.visible && late.visible && parent.visible);
    assert.equal(hidden.visible,false);
  }
});

test('tree tile reuses rows while panning and invalidates on source edits without changing picking IDs', () => {
  const camera = new THREE.OrthographicCamera(-2,2,2,-2,1,20);
  camera.position.z = 10;
  const sun = new THREE.DirectionalLight();
  const tile = new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial(),3);
  tile.userData.kind = 'tree';
  [100,0,6].forEach((x,i) => {
    tile.setMatrixAt(i,new THREE.Matrix4().makeTranslation(x,0,0));
    tile.setColorAt(i,new THREE.Color(i,0,0));
  });
  tile.computeBoundingSphere();
  const source = tile.instanceMatrix, colors = tile.instanceColor;
  const draw = closeVisibility(tile,camera,sun);
  let packed;
  draw(() => {
    assert.equal(tile.count,2);
    assert.equal(tile.instanceColor.getX(0),1);
    packed = tile.instanceMatrix;
  });
  camera.position.x = 6;
  draw(() => {
    assert.equal(tile.instanceMatrix,packed);
    assert.equal(packed.version,0);
  });
  tile.setMatrixAt(2,new THREE.Matrix4().makeTranslation(98,0,0));
  uploadSpan(source,2,3);
  draw(() => assert.equal(tile.count,1));
  camera.position.x = 99;
  draw(() => {
    assert.equal(tile.count,2);
    assert.equal(tile.instanceColor.getX(0),0);
    assert.equal(tile.instanceColor.getX(1),2);
  });
  assert.equal(tile.count,3);
  assert.equal(tile.instanceMatrix,source);
  assert.equal(tile.instanceColor,colors);
});

test('late fleet variants are skipped on empty frames without hiding the first active bus',async()=>{
  const {skipEmptyBatches}=await import('../instance-updates.mjs');
  const city=new THREE.Group(),fleet=new THREE.Group();
  const seen=[];
  const draw=skipEmptyBatches(city,()=>seen.push(fleet.children.filter(m=>m.visible).length),fleet);
  const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial(),1);
  mesh.count=0;
  fleet.add(mesh);
  draw();
  assert.ok(mesh.visible);
  mesh.count=1;draw();
  mesh.count=0;draw();
  mesh.add(new THREE.Group());draw();
  assert.deepEqual(seen,[0,1,0,1]);
});
