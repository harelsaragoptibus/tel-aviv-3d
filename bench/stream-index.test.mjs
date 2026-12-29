import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {spatialStream} from '../spatial-stream.mjs';
import {distanceQueue} from '../distance-queue.mjs';

test('aerial road staging only delays roads already present in the coarse mask',()=>{
  const eye=new T.Vector3(0,340,0);
  const page=(scale,d)=>({roadScale:scale,bounds:{distanceToPoint:()=>d}});
  const a=page(1,380),b=page(1,190),c=page(0,2000),d=page(.6,410),e=page(1,840);
  const q=distanceQueue(true,eye);
  assert.deepEqual(q.order([a,b,c,d,e]),[b,c,d]);
  assert.deepEqual([...q.queued],[a,e]);
  eye.y=1.6;
  assert.deepEqual(q.order([a,b,c,d,e]),[a,b,c,d]);
  eye.y=610;
  assert.deepEqual(distanceQueue(false,eye).order([a,b,c,d,e]),[a,b,c,d,e]);
});

test('block rejection agrees with a full frustum scan, including long pages and negative cell boundaries',()=>{
  const box=(x,z,w=17)=>new T.Box3(new T.Vector3(x-w,-20,z-16),new T.Vector3(x+w,240,z+16));
  const boxes=[];
  for(let i=1;i<=470;i++)boxes.push(box((i*149%6101)-3100,(i*313%5999)-3000,i%24===0?477:15));
  boxes.push(box(-512,0),box(512,0),box(0,-512),box(0,512));
  for(const angle of [0,.7,1.9,3,4.3,5.4]){
    const camera=new T.PerspectiveCamera(62,1.5,.1,1890),sun=new T.DirectionalLight();
    camera.position.set(-460,127,504);
    camera.lookAt(-460+Math.sin(angle),127,504-Math.cos(angle));
    camera.updateMatrixWorld();
    const view=new T.Frustum().setFromProjectionMatrix(
      new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    const events=[],visible=new Set();
    const stream=spatialStream(camera,sun,null);
    boxes.forEach((b,i)=>stream.watch(b,()=>i,j=>{events.push(j);visible.add(j);},()=>visible.delete(i)));
    stream.update();
    // Y is deliberately generous so city elevation cannot reject a page.
    const expected=boxes.flatMap((b,i)=>view.intersectsBox(b.clone().expandByScalar(.1))?[i]:[]);
    for(const i of expected)assert.ok(visible.has(i),'missed '+i+' at '+angle);
    assert.deepEqual(events,[...new Set(events)].sort((a,b)=>a-b));
    assert.ok(events.length<=expected.length+2);
    const n=events.length;
    stream.update();assert.equal(events.length,n);
    camera.position.x+=10000;camera.updateMatrixWorld();stream.update();
    camera.position.x-=10000;camera.updateMatrixWorld();stream.update();
    for(const i of expected)assert.ok(visible.has(i));
  }
});
