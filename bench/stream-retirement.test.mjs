import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { spatialStream } from '../spatial-stream.mjs';
import { registerRoads } from '../road-surfaces.mjs';

function view(progressive=true, span=5) {
  const camera = new T.OrthographicCamera(-span,span,5,-5,.1,4000);
  camera.position.z=15;
  const stream=spatialStream(camera,new T.DirectionalLight(),null,{progressive,diagnostics:true});
  const live=new Set();
  function add(x) {
    const box=new T.Box3(new T.Vector3(x-1,0,0),new T.Vector3(x+1,1,1));
    stream.watch(box,()=>({x}),q=>{
      assert.equal(q.x,x);
      assert.ok(!live.has(x));
      live.add(x);
    },()=>assert.ok(live.delete(x)),null,1);
  }
  function frame(x,z=15) {
    camera.position.set(x,0,z);
    stream.update();
    assert.equal(stream.stats.resident,live.size);
    assert.equal(stream.backlog,0);
    return [...live];
  }
  return {stream,frame,add,camera};
}

test('a new watched cell or a change on the horizon compacts the whole batch at once',()=>{
  const a=view();
  a.add(0);a.add(620);
  assert.deepEqual(a.frame(0),[0]);
  assert.deepEqual(a.frame(620),[620]);
  // One old cell is completely outside the view. Another is still
  // projected but beyond the road horizon. Do not upload the list twice.
  const b=view(true,360);
  b.add(-300);b.add(300);
  assert.deepEqual(b.frame(0),[-300,300]);
  assert.deepEqual(b.frame(590,1900),[]);
  assert.equal(b.stream.stats.evicted,2);
  const c=view();
  c.add(0);
  c.frame(0);
  assert.deepEqual(c.frame(240),[],'within the mirror band');
  const d=view(false);
  d.add(0);
  d.frame(0);
  assert.deepEqual(d.frame(620),[],'immediate stream');
});

test('rapid jumps cancel pending releases without growing the queue or missing the new view',()=>{
  const {stream,frame,add}=view();
  for(let i=0;i<12;i++)add(620*i);
  assert.deepEqual(frame(0),[0]);
  assert.deepEqual(frame(-620),[0]);
  assert.deepEqual(frame(-1240),[]);
  // Deliberately skip endFrame and repeat occasional updates to model
  // extra reflection draws. Every destination is complete immediately.
  for(let i=0;i<240;i++){
    const x=(i%12)*620;
    assert.deepEqual(frame(x),[x]);
    if(i%3===0)assert.deepEqual(frame(x),[x]);
    assert.ok(stream.stats.resident<=1);
  }
});

function roads(progressive) {
  const {camera,stream}=view(progressive,360);
  const meshSet = new Set(), world = new T.Group();
  const material=new T.MeshBasicMaterial({side:T.DoubleSide});
  const xs=[-300,300,0], cells=xs.map((x,id)=>({box:[x,0,x+1,1],ends:[],ids:[id]}));
  const pages=registerRoads(cells, {camera,stream,world,roadMeshes:meshSet,
    materials:new Map([['asphalt',material]]),styles:{asphalt:[0,.13]},
    levels:{touches:()=>true,cut(){}},drop:2.4,flatLayer(){},
    drawRoad(id,{asphalt:s}) {
      const x=xs[id];
      s.idx.push(s.n,s.n+1,s.n+2);
      s.pos.push(x,0,0,x+1,0,0,x,1,0);
      s.rid.push(id,id,id);
      s.n+=3;
    }});
  return x=>{
    camera.position.x=x;
    stream.update(); pages.flush(); world.updateMatrixWorld(true);
    const [m]=meshSet;
    const ray=new T.Raycaster(new T.Vector3(300.2,.2,10),new T.Vector3(0,0,-1));
    const pick=ray.intersectObjects([m,...m.children.filter(c=>c.userData.hill)],false)
      .map(h=>h.object.geometry.attributes.rid.getX(h.face.a));
    const lists=[m,...m.children].map(o=>{
      const g=o.geometry, a=g.attributes;
      return Array.from(g.index.array.slice(0,g.drawRange.count),
        v=>[a.rid.getX(v),a.position.getX(v),a.position.getY(v),a.position.getZ(v)]);
    });
    return {pick,lists,version:m.geometry.index.version,resident:stream.stats.resident};
  };
}

test('offscreen retirement preserves picks, ordering and lower road indices, then converges exactly',()=>{
  const progressive=roads(true), immediate=roads(false);
  const initial=progressive(0);
  assert.deepEqual(initial,immediate(0));
  assert.deepEqual(initial.pick,[1]);
  assert.ok(initial.lists.length>=2);
  for (let i=0;i<2;i++){
    const a=progressive(590),b=immediate(590);
    assert.equal(a.resident,3);
    assert.equal(a.version,initial.version);
    assert.deepEqual(a.pick,b.pick);
    assert.deepEqual(a.lists.map(list=>list.filter(([,x])=>x>=230)),b.lists);
  }
  const final=progressive(590);
  assert.equal(final.resident,1);
  assert.deepEqual(final,immediate(590));
});
