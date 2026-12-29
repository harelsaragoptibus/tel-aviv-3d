import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shellDistance, coachAlpha } from '../lens-clearance.mjs';
test('camera inside a bus is clear, neighbouring lane and upper deck stay visible',()=>{
  const eye={x:3,y:1.6,z:-14};
  assert.equal(coachAlpha(3,10,Math.PI/2,null,eye,0),0);
  assert.equal(coachAlpha(6,10,Math.PI/2,null,eye,0),1);
  assert.equal(coachAlpha(3,10,Math.PI/2,null,eye,6),1);
  assert.equal(coachAlpha(3,10,Math.PI/2,null,{...eye,y:6},0),1);
  const a=coachAlpha(4.74,10,Math.PI/2,null,eye,0);
  assert.ok(a>.3 && a<.7);
  assert.ok(shellDistance(3,14,0,2.4,.94,eye)<0);
});
test('trailer clearance follows the hinge when an articulated bus turns',()=>{
  const joint={frontX:.8,frontY:0,ax:-5.2,ay:-3.8,angle:Math.PI/2};
  assert.equal(coachAlpha(0,0,0,joint,{x:-5.2,y:2,z:6},0),0);
  assert.equal(coachAlpha(0,0,0,joint,{x:-8,y:2,z:0},0),1);
});
