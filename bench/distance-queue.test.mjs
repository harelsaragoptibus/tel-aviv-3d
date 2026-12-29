import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { distanceQueue } from '../distance-queue.mjs';
import { spatialStream } from '../spatial-stream.mjs';
import { roadStroke, distantRoads } from '../road-distance.mjs';

test('the mask has the survey orientation, blends narrow streets and clips long diagonals',()=>{
  const m=new Uint8Array(64*64);
  roadStroke(m,64,[[-400,10],[400,10]],3,64);
  assert.equal(m[21*64+31],255);
  assert.equal(m[42*64+31],0);
  roadStroke(m,64,[[0,-12],[7,-19]],.7,64);
  assert.ok(m[44*64+32]>0 && m[44*64+32]<255);
  const first=m.slice();
  roadStroke(m,64,[[7,-19],[0,-12]],.7,64);
  assert.deepEqual(m,first);
});
test('a tunnel stays under the ground and a route outside the road classes is omitted',async()=>{
  const street={i:15,w:12,pts:[[-200,0],[200,0]]};
  const tex=await distantRoads([{...street,flags:4},{...street,i:22}],r=>r.i!==22,true,async()=>{});
  assert.equal(tex.image.data.some(Boolean),false);
  assert.equal(tex.magFilter,T.LinearFilter);
  assert.ok(tex.generateMipmaps);
});
test('expanding the view finishes the near field first and resumes paused jobs in order',()=>{
  const q=distanceQueue(false,new T.Vector3(),()=>0);
  const page=(d,scale,steps)=>({bounds:new T.Box3(new T.Vector3(-1,0,d),new T.Vector3(1,1,d+1)),
    roadScale:scale,*build(){for(let i=0;i<steps;i++)yield;return d;}});
  const a=page(1200,1,135), b=page(3200,1,3), c=page(250,1,21), d=page(5000,0,12);
  assert.deepEqual(q.order([b,a,c,d]),[c,d]);
  const staged=new Map(), actual=[];
  const process=()=>q.fill(staged,()=>false,(p,result)=>{staged.delete(p);actual.push(result);return 10;});
  process();
  assert.equal(staged.size,1);
  assert.equal(actual.length,0);
  assert.deepEqual(q.order([a,b]),[]);
  process();
  assert.deepEqual(actual,[1200,3200]);
  assert.equal(q.queued.size,0);
});
test('moving away mid-build never publishes stale geometry or evicts an unfinished object',()=>{
  const camera=new T.PerspectiveCamera(55,1,.1,6000), sun=new T.DirectionalLight();
  camera.position.y=55;
  const stream=spatialStream(camera,sun,null,{progressive:true, diagnostics:true});
  const box=new T.Box3(new T.Vector3(-20,0,-1600),new T.Vector3(20,2,-1560));
  const events=[];
  stream.watch(box,function*(){for(let i=0;i<280;i++)yield;return 15;},v=>events.push(v),()=>events.push('gone'),null,1);
  stream.update();
  assert.equal(stream.backlog,1);
  camera.position.x=6000;
  stream.update();stream.prepareNearby();
  assert.equal(stream.backlog,0);
  assert.deepEqual(events,[]);
  camera.position.x=0;
  for(let j=0;j<10;j++){stream.update();stream.prepareNearby();}
  assert.deepEqual(events,[15]);
  assert.equal(stream.backlog,0);
});
