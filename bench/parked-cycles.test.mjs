import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import * as K from '../rides.js';
import { KITS } from '../furniture-kits.js';
import { PLAYKITS } from '../playkit.js';
import { TYPICAL } from '../typical.js';
import { seatFixture, parkedCycle, tyreContact } from '../parked-cycles.mjs';

test('standing street fixtures rest on the supporting surface with no positive air gap', () => {
  for (const [name,[make]] of Object.entries({...KITS,...PLAYKITS,...TYPICAL})) {
    if (name==='papers') continue; // notices on walls
    const g = seatFixture(make(),name);
    g.computeBoundingBox();
    assert.ok(g.boundingBox.min.y < .004,name+' '+g.boundingBox.min.y);
    g.dispose();
  }
});
test('parked models retain the tyre contact points and separate paint from hardware', () => {
  for (const [name,make,width] of [['moped',K.scooter,.36],['bike',K.bicycle,.31],['kick',K.kick,.225]]) {
    const original=make(false), prior=original.attributes.position.array.slice();
    const g=parkedCycle(name,original), {position:p,aPaint,aFinish}=g.attributes;
    assert.deepEqual(original.attributes.position.array,prior);
    assert.equal(p.count,aPaint.count);
    assert.equal(p.count,aFinish.count);
    assert.ok(aPaint.array.includes(255) && aPaint.array.includes(0));
    assert.ok(!g.attributes.aKit && !g.attributes.aWheel);
    g.computeBoundingBox();
    assert.ok(Math.abs(g.boundingBox.min.y)<.002);
    assert.ok(g.boundingBox.max.z<=width+.002 && g.boundingBox.min.z>=-width-.002);
    const touches=new Set();
    for(let i=0;i<p.count;i++)if(p.getY(i)<.003) {
      assert.equal(aPaint.getX(i),0);
      if(p.getX(i)>.35)touches.add('front');
      if(p.getX(i)<-.35)touches.add('rear');
      if(p.getZ(i)>.09)touches.add('stand');
    }
    assert.equal(touches.size,3,name);
  }
});
test('wheel patches face along the frame and share the existing bounded batch', () => {
  const mat=new THREE.Matrix4(),size=new THREE.Vector3();
  const batch=new THREE.InstancedMesh(new THREE.PlaneGeometry(),new THREE.MeshBasicMaterial(),3);
  batch.count=1;
  tyreContact([['moped',0,200,0],['kick',0,0,Math.PI/2],['bike',0,0,0]],0,0,batch,mat,size);
  assert.equal(batch.count,3);
  for(const [i,z] of [[1,.42],[2,-.44]]) {
    batch.getMatrixAt(i,mat);
    assert.ok(Math.abs(mat.elements[12])<1e-6 && Math.abs(mat.elements[14]-z)<1e-6);
  }
});
