import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {bayPaint,canMark} from '../bay-paint.mjs';

test('the scooter stencil fits its survey frame with all faces up and non-metal paint',()=>{
  const p=bayPaint(T).attributes.position;
  assert.equal(p.count/3,66);
  for(let i=0;i<p.count;i+=3){
    const [a,b,c]=[0,1,2].map(k=>new T.Vector3().fromBufferAttribute(p,i+k));
    for(const v of [a,b,c])assert.ok(v.y===0&&Math.abs(v.x)<=.501&&Math.abs(v.z)<=.501);
    assert.ok(c.sub(a).cross(b.sub(a)).y<0);
  }
});

test('scooter paint stays entirely on the hard surface and off the cycleway and crossing',()=>{
  const ok=()=>false;
  const row=['frameS',-11,16,Math.PI/2,.004,2.4,1,1.5];
  const check=(ground,d=3,r=ok,l=ok)=>canMark(row,ground,()=>d,r,l);
  assert.ok(check(()=>2));
  assert.ok(check(()=>1,-1));
  assert.ok(!check(()=>11));
  assert.ok(!check((x,y)=>y>16.5?7:3));
  assert.ok(!check(()=>2,3,x=>x< -11.2));
  assert.ok(!check(()=>2,2,ok,()=>true));
});
