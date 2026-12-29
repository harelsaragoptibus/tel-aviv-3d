import { test } from 'node:test';
import assert from 'node:assert/strict';
import { streetNear, inViewer, passViewer } from '../viewer-space.mjs';

test('Face clearance at eye height, retaining long-range depth precision',()=>{
  for(const h of [.2,1.62,2.85])assert.equal(streetNear(h),.12);
  for(const h of [4,6,15,140,2400])assert.equal(streetNear(h),Math.min(1.5,.4+(h-4)*.1));
  for(let h=0;h<20;h+=.01)assert.ok(streetNear(h+.01)-streetNear(h) <= .00245);
  const eye={x:110,z:-18,y:1.6};
  assert.ok(!inViewer(eye,110,18.52,0));
  assert.ok(inViewer(eye,110,18.21,0));
  assert.ok(!inViewer(eye,110,18,5));
  assert.ok(!inViewer({...eye,y:2.75},110,18,0));
});

const eye={x:0,y:1.65,z:0};
function pass(width,others=[],hz=60){
  const p=[[-8,0],[8,0]];
  p.lo=p.hi=[width,width];
  const w={p,i:0,x:0,y:0,dx:1,dy:0};
  let min=9, max=0, delta=0, last=0;
  for(let i=-4*hz;i<=4*hz;i++){
    w.x=i/hz*1.35;w.y=0;
    passViewer(w,eye,[w,...others],[],1/hz);
    min=Math.min(min, Math.hypot(w.x,w.y));
    max=Math.max(max,Math.abs(w.y));
    delta=Math.max(delta,Math.abs(w.y-last));last=w.y;
  }
  return {min,max,delta,last};
}
test('Pass a standing viewer smoothly, at 30 and 60 Hz, inside the pavement',()=>{
  for(const hz of [30,60]){
    const {min,delta,last}=pass(1.4,[],hz);
    assert.ok(min>=.74);assert.ok(delta<1/hz);assert.equal(last,0);
    assert.ok(pass(.24,[],hz).max<=.201);
    assert.ok(pass(1.4,[{x:0,y:-.69}],hz).min<=.091);
  }
});
