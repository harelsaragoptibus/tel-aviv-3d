import test from 'node:test';
import assert from 'node:assert/strict';
import {kerbClearance} from '../clearance.mjs';
import {pinskerApproach, upFacing} from '../approach.mjs';

function clear(pts, width, offset){
  const dx=pts[1][0],dy=pts[1][1],s=[0,Math.hypot(dx-pts[0][0],dy-pts[0][1])];
  return kerbClearance(new Map([[0,new Set([{w:width,pts}])]]),10000,()=>({s}),offset);
}
test('neither a left nor a right outside bend leaves an open wedge',()=>{
  for(const sign of [1,-1]){
    const test=clear([[1,0],[11,0],[11,sign*9]],4,()=>3);
    assert.equal(test(12,-sign,0),false);
    assert.equal(test(14,-3*sign,0),true);
    assert.equal(test(11,sign*10,.1),true);
    assert.equal(test(10,sign,.2),false);
  }
});
test('Dizengoff landing is outside traffic and through the tree gap',()=>{
  const pts=[[-1851.5,-1087.5],[-1852.25,-1088.5],[-1873.5,-1110]];
  const k={m:37,l:new Uint8Array(37).fill(130)}, records=new Map([[11728,k]]);
  const at=(x,y,m)=>clear(pts,3.25,()=>1.625+records.get(11728).l[1]*.05)(x,y,m);
  assert.equal(at(-1847.97836,-1092.1019,0),false);
  assert.ok(pinskerApproach(records));
  assert.ok(at(-1847.97836,-1092.1019,.6));
  assert.equal(k.l[1],130);
  assert.equal(at(-1849.25,-1091.2,.1),false);
});
test('both sheets of a drop kerb face upwards',()=>{
  const left=[0,-.11,0, 0,0,-1, 1,0,-1], right=[0,-.11,0, 1,0,-1, 0,0,-1];
  assert.deepEqual(upFacing(left.slice()),right);
  assert.deepEqual(upFacing(right.slice()),right);
});


import {rideSections} from '../approach.mjs';
test('split a dropped kerb at the exact width of a crossing without losing the ramp',()=>{
  const a=rideSections(2,4,s=>s>2.53&&s<3.81);
  assert.deepEqual(a.map(x=>x[2]),[false,true,false]);
  assert.ok(Math.abs(a[1][0]-2.53)<.004 && Math.abs(a[1][1]-3.81)<.004);
  assert.equal(a.reduce((n,[s,t])=>n+t-s,0),2);
  assert.deepEqual(rideSections(10,11,()=>true),[[10,11,true]]);
});
