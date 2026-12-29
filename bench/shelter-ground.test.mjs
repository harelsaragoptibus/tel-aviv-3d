import test from 'node:test';
import assert from 'node:assert/strict';
import {gardenPaths} from '../plant-clearance.mjs';
import {shelterGround} from '../shelter-ground.mjs';

const stop={x:0,y:0,rot:0},far=()=>20,clear=()=>true;
function patch(prepare,label=11,x=-4,top=4,n=80,metres=8) {
  const map=new Uint8Array(n*n).fill(label);
  prepare(map,x,top,n,metres);
  return (u,v)=>map[Math.floor((top-v)*n/metres)*n+Math.floor((u-x)*n/metres)];
}

test('a full shelter covers the installed posts, bench, timetable and a bounded boarding strip',()=>{
  for(const rot of [0,.81,Math.PI/2,-2.33]){
    const c=Math.cos(rot),s=Math.sin(rot);
    const sample=patch(shelterGround([{...stop,rot}],far,clear));
    const at=(u,z)=>sample(c*u+s*z,s*u-c*z);
    for(const x of [-2.05,2.05])for(const z of [-.85,.60])assert.equal(at(x,z),3);
    for(const [x,z] of [[-1.7,-.5],[.3,-.5],[2.55,.75],[0,1.99]])assert.equal(at(x,z),3);
    for(const [x,z] of [[0,-1.18],[-2.43,0],[0,2.33],[2.84,0]])assert.equal(at(x,z),11);
  }
});

test('existing paving, unidentified ground, hidden stops and bare timetable poles stay as surveyed',()=>{
  for(const q of [{hidden:true},{poleOnly:true},{found:true},{rot:undefined}]){
    const at=patch(shelterGround([{...stop,...q}],far,clear));
    assert.equal(at(0,0),11);
  }
  const prepare=shelterGround([stop],far,clear);
  for(const k of [0,1,2,3,4,5,8,9,10,12,13,14,15])assert.equal(patch(prepare,k)(0,0),k);
  for(const k of [6,7,11])assert.equal(patch(prepare,k)(0,0),3);
});

test('whole ground cells clear a kerb, a passing cycleway, a footpath and a tree well',()=>{
  const gap=(x,y)=>1.2+y;
  const safe=(x,y,r)=>x> -1+r && x<2-r && Math.hypot(x-1,y)>.98+r;
  const paint=shelterGround([stop],gap,safe);
  const at=patch(paint,7);
  assert.equal(at(-.5,-.95),3);
  assert.equal(at(-.5,-1.15),7);
  assert.equal(at(-.95,0),7);
  assert.equal(at(2.04,-1),7);
  assert.equal(at(1,0),7);
  assert.equal(at(0,0),7);
  assert.equal(at(-.5,0),3);
});

test('a diagonal shelter across tile edges gives identical cells regardless of tile load order',()=>{
  const prepare=shelterGround([{...stop,rot:1.35}],far,clear);
  const whole=patch(prepare,6);
  for(const x of [0,-4])for(const top of [4,0]){
    const piece=patch(prepare,6,x,top,40,4);
    for(let j=0;j<40;j++)for(let i=0;i<40;i++){
      const u=x+(i+.5)*.1,v=top-(j+.5)*.1;
      assert.equal(piece(u,v),whole(u,v));
    }
  }
});

test('the Reading stop uses corrected cycleway 20793 and still preserves every other path',async()=>{
  const moved={i:20793,pts:[[96.5,2370.25],[125.75,2403.75]],w:2.5,flags:0};
  const free=await gardenPaths([moved],async()=>{},p=>p.i===20793);
  const p={x:117.57821544,y:2395.14933259,rot:3.9312102};
  const px=118.792101,py=2395.706003;
  const gap=(x,y)=>2-(x-p.x)*Math.sin(p.rot)+(y-p.y)*Math.cos(p.rot);
  const cycle=(x,y)=>Math.abs((x-98.75)*32.5-(y-2369)*28.5)/Math.hypot(32.5,28.5);
  assert.ok(!free(px,py,.05) && cycle(px,py)>2.5);
  assert.ok(free.withoutRedrawn(px,py,.05));
  const at=path=>shelterGround([p],gap,(x,y,r)=>
    path(x,y,r) && gap(x,y)>.15+r && cycle(x,y)>1.25+r);
  for(const n of [8,16]){
    const before=patch(at(free),11,114,2399,n,8);
    const after=patch(at(free.withoutRedrawn),11,114,2399,n,8);
    assert.equal(before(px,py),11);
    assert.equal(after(px,py),3);
    assert.equal(after(px-.32,py+.32),3);
    const cell=8/n,r=cell*Math.SQRT1_2;
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const x=114+(i+.5)*cell,y=2399-(j+.5)*cell;
      if(after(x,y)===3)assert.ok(gap(x,y)>.15+r&&cycle(x,y)>1.25+r);
    }
  }
  // A coincident pedestrian path or uncorrected cycleway still wins.
  const overlap=await gardenPaths([moved,{...moved,i:9}],async()=>{},p=>p.i===20793);
  assert.ok(!overlap.withoutRedrawn(px,py,.45));
  assert.ok(!overlap.withoutRedrawn(px,py,3));
});
