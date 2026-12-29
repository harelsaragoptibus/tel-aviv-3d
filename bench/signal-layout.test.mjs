import { test } from 'node:test';
import assert from 'node:assert/strict';
import { approaching, signalLayout } from '../signal-layout.mjs';
import { makeSignals, signalLenses, SIGNAL_ARM } from '../signal-heads.js';
import * as T from 'three';

const streets = [
  {pts:[[-20,0],[0,0],[20,0]],w:7,flags:0},
  {pts:[[0,-20],[0,0],[0,20]],w:5,flags:1},
  {pts:[[-20,-20],[0,0],[20,20]],w:7,flags:4},
];
const p={x:0,y:0,w:7,a:0};
test('only incoming arms control direction, skipping the tunnel underneath',()=>{
  const legs=approaching([p],streets,()=>true).get(p);
  assert.equal(legs.length,3);
  assert.ok(!legs.some(q=>Math.sin(q.a)>.9));
});
test('signal posts search clear pavement and point up the lane, including the phone',async()=>{
  const opt={points:[p],roads:streets,street:()=>true,wide:r=>r.w>6,
    free:(x,y)=>Math.abs(x)>3.04 && Math.abs(y)>4.0,
    armFree:()=>true};
  const {placed}=await signalLayout(opt);
  assert.equal(placed.length,3);
  assert.equal(placed.filter(q=>q.arm).length,2);
  for(const pole of placed){
    assert.ok(opt.free(pole.x,pole.y));
    assert.ok(pole.x*Math.sin(pole.rot)-pole.y*Math.cos(pole.rot)>0);
  }
  assert.equal((await signalLayout({...opt,armFree:()=>false})).placed.filter(q=>q.arm).length,0);
  assert.equal((await signalLayout({...opt,free:()=>false})).placed.length,0);
});
test('cantilever and post show the same phase with an independent amber refuge',()=>{
  const lamps=[];
  signalLenses({arm:true},2,0,(x,h,d,k,on)=>{if(on)lamps.push([x,h,k]);});
  assert.equal(lamps.length,3);
  assert.equal(lamps[0][2],2);
  assert.equal(lamps[1][2],2);
  assert.equal(lamps[1][0],SIGNAL_ARM.x);
  assert.ok(lamps[1][1]>5.4);
  const flash=(t)=>{
    const on=[];
    signalLenses({beacon:true},2,t,(x,h,d,k,s)=>{assert.equal(k,1);if(s)on.push(x);});
    return on;
  };
  assert.notDeepEqual(flash(.01),flash(.55));
});
test('signal assemblies have a finite, lighter phone mesh',()=>{
  const triangles=low=>{
    const shapes=makeSignals(g=>{
      g=g.index?g.toNonIndexed():g;g.deleteAttribute('uv');return g;
    },(w,d,h)=>new T.BoxGeometry(w,d,h),low);
    for(const q of Object.values(shapes))assert.ok(q.attributes.position.array.every(Number.isFinite));
    return shapes.arm.attributes.position.count/3;
  };
  assert.ok(triangles(true)<triangles(false)*.8);
});
