import * as T from 'three';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {stopRange} from '../stop-range.mjs';
import {station,shortBack,frontEnd,hingeX,rearSlip,seatPlan,saloonPose} from '../saloon.mjs';
test('clicking a shelter returns its real stop before and after a level change',()=>{
  const stops=[50,-180,-600,200,1025].map((x,i)=>({x,y:-2,code:90+i}));
  const batches=[false,true,false].map(distant=>{
    const m=new T.InstancedMesh(new T.BoxGeometry(4.28,2.6,1.7),new T.MeshBasicMaterial(),stops.length);
    m.userData={distant,list:stops};
    stops.forEach((p,i)=>m.setMatrixAt(i,new T.Matrix4().makeTranslation(p.x,1.3,-p.y)));
    return m;
  });
  const update=stopRange(batches,false);
  const ray=new T.Raycaster();
  for(const x of [0,220,320,700,-280,-560,0,1190,0]){
    update({x,y:1.7,z:2});
    for(const p of stops){
      ray.set(new T.Vector3(p.x,12,2),new T.Vector3(0,-1,0));
      const hits=ray.intersectObjects(batches,false);
      assert.equal(Boolean(hits.length),Math.abs(p.x-x)<865);
      for(const h of hits){
        assert.equal(h.object.userData.list[h.instanceId],p);
        assert.equal(h.object.userData.distant,Math.abs(p.x-x)>=127);
      }
    }
  }
  assert.deepEqual(stops.map(p=>p.code),[90,91,92,93,94]);
});
test('interior follows the rigid and articulated floor plans and leaves boarding bays open',()=>{
  assert.ok(Math.abs(station+shortBack+6)<1e-10);
  for(const bend of [-.96,-.46,0,.61,.96]){
    const {x,z}=saloonPose(bend);
    assert.ok(Math.abs(x+rearSlip*Math.cos(bend)-hingeX)<1e-7);
    assert.ok(Math.abs(z-rearSlip*Math.sin(bend))<1e-7);
  }
  const rows=seatPlan(-.55,frontEnd,7,[3]);
  assert.ok(rows.some(q=>q.door)&&rows.filter(q=>q.door).every(q=>q.open&&q.side>0));
  assert.ok(rows.every(q=>q.x>frontEnd&&q.x<-.55));
});
