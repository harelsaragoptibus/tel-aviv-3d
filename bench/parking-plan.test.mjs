import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import fs from 'node:fs';
import {lotJobs,insideLot,parkingLines,planLot} from '../parking-plan.mjs';
import {distantParking,parkingBody} from '../distant-parking.mjs';

function data(){
 const raw=Buffer.from(fs.readFileSync('roads.b64.txt','utf8'),'base64');
 const cls=JSON.parse(fs.readFileSync('meta.json','utf8')).roadClasses;
 const lots=JSON.parse(fs.readFileSync('areas.json','utf8')).filter(a=>a.k==='parking');
 const n=raw.readUInt32LE(),roads=[];
 for(let i=0,pos=8+12*n;i<n;i++){
   const at=8+i*12,m=raw.readUInt16LE(at+8),pts=[];
   if(m&&raw.readInt16LE(pos)>3000&&raw.readInt16LE(pos+2)>3000)for(let j=0;j<m;j++)pts.push([raw.readInt16LE(pos+j*4)/4,raw.readInt16LE(pos+j*4+2)/4]);
   if(pts.length)roads.push({w:raw[at+1]/4,pts,flags:raw.readInt16LE(at+4),kind:cls[raw[at]]});
   pos+=m*4;
 }
 return {roads,lots};
}

test('both large car parks use the service network, with bay centres halfway between painted lines',()=>{
  const {roads,lots}=data();
  for(const id of [84,539]){
    const a=lots[id],plan=planLot(a,roads,r=>r.kind);
    assert.equal(plan.large,true);
    const marks=[...parkingLines(a,true)],bays=[...parkingLines(a,false)];
    assert.ok(bays.length>620);
    assert.equal(marks.length,bays.length+plan.rows.length);
    let mi=0,bi=0;
    for(const row of plan.rows){
      for(let i=0;i<row.n;i++){
        const [x,y,vx,vy]=bays[bi++],[p,q]=marks[mi],[r,s]=marks[mi+1];mi++;
        assert.ok(insideLot(a,x,y));
        assert.ok(Math.abs(Math.hypot(p-r,q-s)-2.6)<1e-5);
        assert.ok(Math.abs((r-p)*vx+(s-q)*vy)<1e-5);
        assert.ok(Math.hypot((p+r)*.5-x,(q+s)*.5-y)<1e-5);
        assert.ok(Math.abs(Math.abs((x-row.axis.a)*vx+(y-row.axis.b)*vy)-5.29)<.001);
      }
      mi++;
    }
  }
});
test('lot paint respects islands and the unloaded task can be continued by the other view',()=>{
  const a={r:[[0,0,26,0,26,21,0,21],[5,4,10,4,10,17,5,17]]};
  assert.ok(!insideLot(a,6,12));
  const marks=[...parkingLines(a,true)];
  assert.ok(marks.length>9);
  for(const [x,y,vx,vy] of marks)for(const s of [-2.4,2.4])assert.ok(insideLot(a,x+s*vx,y+s*vy));
  const out=[1,2,3];
  let runs=0;
  const tasks=lotJobs(function*(o){runs++;assert.equal(o,a);yield;yield;return out;});
  assert.equal(tasks.step(a),false);
  assert.equal(a._cars,undefined);
  assert.equal(tasks.get(a),out);assert.equal(tasks.step(a),true);
  assert.equal(tasks.get(a),a._cars);assert.equal(runs,1);
});
test('roof-height proxy has the same footprint, contact, colour and direction and no duplicate on transition',()=>{
  const model=parkingBody();
  model.computeBoundingBox();
  const {min,max}=model.boundingBox;
  assert.deepEqual(min.toArray(),[-.5,0,-.5]);assert.deepEqual(max.toArray(),[.5,1,.5]);
  for(const lowq of [false,true]){
    const batch=distantParking({areas:[],lowq,world:new T.Scene(),Lit:T.MeshStandardMaterial},[{len:4.3,w:1.8,h:1.6}]);
    const c=[41,14,.71,0,[.41,.72,.79]];
    batch.add(c);batch.tick(41,14);
    const m=batch.mesh,mat=new T.Matrix4(),tone=new T.Color();
    assert.equal(m.count,1);
    m.getColorAt(0,tone);m.getMatrixAt(0,mat);
    assert.ok(Math.abs(tone.b-c[4][2])<.001);
    const pt=new T.Vector3(.5,0,0).applyMatrix4(mat);
    assert.ok(pt.distanceTo(new T.Vector3(41+2.15*Math.cos(.71),0,-14-2.15*Math.sin(.71)))<1e-4);
    batch.clearDetail();batch.detail(c);batch.tick(41,14);
    assert.equal(m.count,0);
    batch.clearDetail();batch.tick(42,14);
    assert.equal(m.count,1);
    batch.tick(10000,11223);assert.equal(m.count,0);
    batch.tick(41,14);assert.equal(m.count,1);
    batch.reset();batch.tick(41,14);assert.equal(m.count,0);
  }
});


test('two-row courts keep a central drive between the stripe and vehicle centres',async()=>{
  const {seaCourt}=await import('../coastal-blocks.mjs');
  const a={k:'parking',r:[seaCourt]};
  for(const mark of [false,true]){
    const samples=[...parkingLines(a,mark)];
    assert.ok(samples.length>16);
    const lateral=[...new Set(samples.map(([x,y,u,v])=>(x*u+y*v).toFixed(2)))].map(Number);
    assert.equal(lateral.length,2);
    assert.ok(Math.abs(lateral[0]-lateral[1])-4.8>5.5);
  }
});
