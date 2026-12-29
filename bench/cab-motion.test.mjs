import test from 'node:test';
import assert from 'node:assert/strict';
import {panelMotion} from '../cab-motion.mjs';
test('the signed gauge responds to speed, rejects jumps and resets on boarding',()=>{
  const p=panelMotion();
  assert.equal(p.step(25,0,.025).accel,0);
  for(let i=1;i<=40;i++)p.step(25+3.6*i/40,0,.025);
  assert.ok(p.step(28.6,0,.025).accel>.8);
  for(let i=1;i<=40;i++)p.step(28.6-7.2*i/40,0,.025);
  assert.ok(p.step(21.4,0,.025).accel< -1.5);
  assert.equal(p.step(85,0,.025).accel,0);
  p.reset();
  assert.deepEqual(p.step(84,0,1/60),{accel:0,angle:0,signal:0});
});
test('steering and signals agree across phone and desktop frame intervals',()=>{
  for(const fps of [24,30,60,120]){
    const p=panelMotion();
    for(let i=0;i<fps;i++)p.step(19,-.045,1/fps);
    const left=p.step(19,-.045,1/fps);
    assert.ok(left.angle< -4 && left.angle>=-8.8);
    assert.equal(left.signal,-1);
    for(let i=0;i<fps*2;i++)p.step(19,0,1/fps);
    const ahead=p.step(19,0,1/fps);
    assert.ok(Math.abs(ahead.angle)<.002);
    assert.equal(ahead.signal,0);
  }
});
