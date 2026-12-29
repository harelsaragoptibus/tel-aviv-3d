import test from 'node:test';
import assert from 'node:assert/strict';
import {createLanes, laneU} from '../lanes.js';

const row = (id,y) => ({i:id,w:4,flags:1,pts:[[-64,y],[64,y]]});
function street(list) {
  return createLanes({list,use:()=>true,line:()=>({s:[0,128],L:128}),
    kerb:r=>r.i===1?{m:1,l:[50],r:[0]}:null,wide:()=>2});
}
function at(x,y) {
  const o=laneU.uLaneO.value,t=laneU.uLane.value.image;
  const n=(Math.floor((y-o.y)/2)*t.width + Math.floor((x-o.x)/2))*4;
  return Array.from(t.data.subarray(n,n+4));
}
test('parallel roads keep both kerb equations across a two-metre lane cell',()=>{
  const roads=street([row(1,0),row(2,5)]);
  roads.tick(0,0);
  const [seg,left,right,alt]=at(1,3);
  // At y=3 road 2 has its centre nearer but road 1's shoulder is wider.
  assert.equal(seg,0);
  assert.equal(left,2.5);
  assert.equal(right,0);
  assert.equal((alt>>8)-1,1);
  assert.equal(alt&255,255);
  const [, , ,other]=at(1,5);
  assert.equal((other>>8)-1,0);
  assert.equal(other&255,50);
  roads.tick(500,0);
  assert.deepEqual([at(500,0)[0],at(500,0)[3]],[-1,0]);
});
test('a second segment is kept when it ranks behind an earlier edge',()=>{
  const roads=street([row(1,0),row(2,5),row(3,6)]);
  roads.tick(0,0);
  const a=at(-4,3);
  assert.equal((a[3]>>8)-1,1);
  assert.equal(at(-4,12)[0],2);
  assert.equal(at(-4,120)[3],0);
});
