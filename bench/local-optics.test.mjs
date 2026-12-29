import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from 'three';
import { opticalReach, crownDistance, frontRange } from '../local-optics.mjs';

test('the actual eye and crown height choose foliage, including on a hillside',()=>{
  const eye=new Vector3(10,10,-2);
  const tree=[10,2];tree[7]=tree[8]=1;tree[11]=3;tree[12]=9;
  assert.ok(crownDistance(tree,eye,3.88,1)<.01);
  eye.x=170;
  assert.equal(crownDistance(tree,eye,3.88,1),160);
  assert.ok(crownDistance(tree,eye,3.88,1.5)<110);
  tree[7]=tree[8]=.5;
  assert.ok(crownDistance(tree,eye,3.88,1)>200);
  eye.set(10,157,-2);
  assert.ok(crownDistance(tree,eye,0,1)>150);
});

test('a telephoto lens keeps more detail, and the foreground stays with the eye',()=>{
  const camera=new PerspectiveCamera(56);
  camera.position.set(10,38,15);
  assert.deepEqual(frontRange(20,-25,camera,35,150),[20,-25,150]);
  assert.deepEqual(frontRange(130,-15,camera,35,150),[55,-15,150]);
  const eye=frontRange(10,155,camera,10,55);
  assert.ok(eye[1]<11 && eye[1]>9);
  camera.position.y=153;
  assert.equal(frontRange(140,15,camera,0,150)[2],0);
  const wide=opticalReach(camera);
  camera.fov=25;
  assert.ok(opticalReach(camera)>wide);
  assert.ok(frontRange(140,15,camera,0,150)[2]>70);
  camera.fov=1;
  assert.ok(opticalReach(camera)<2);
  assert.deepEqual(frontRange(10,-2,null,0,70),[10,-2,70]);
});

test('full balcony range shrinks monotonically with height above the local ground',()=>{
  for(const max of [55,150]){
    const camera=new PerspectiveCamera(50);
    let last=max;
    for(let h=0;h<=305;h++){
      camera.position.y=h;
      const r=frontRange(0,0,camera,8,max)[2];
      assert.ok(r<=last && r>=0);
      last=r;
    }
    assert.equal(last,0);
  }
});
