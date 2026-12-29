import test from 'node:test';
import assert from 'node:assert/strict';
import {applyTowers,Kit,skinTable} from '../towers.js';
import {KKL,ramatBlocks,atFountain,ramatDetails} from '../ramat-aviv.mjs';
import {frameOf} from '../coastal-blocks.mjs';
import {layBeds,plantBeds} from '../road-gardens.mjs';
import {gardenPaths,gardenFit} from '../plant-clearance.mjs';

test('street planting tests both ends, the centre and the radius of a flower bed',async()=>{
  const p=(y,flags=0)=>({pts:[[-12,y],[12,y]],w:2,flags});
  const open=await gardenPaths([p(0),p(6,2),p(12,4)],async()=>{});
  const fit=gardenFit(open);
  assert.equal(open(0,1.3,.31),false);
  assert.equal(open(0,6),true);
  assert.equal(open(0,12),true);
  assert.equal(fit([0,0,0,1,.61,0]),false);
  assert.equal(fit([0,1.63,Math.PI/2,1.2,.9,.85]),false);
  assert.equal(fit([0,1.63,0,1.2,.9,.85]),true);
  assert.equal(fit([0,1.36,.8,1],true),false);
  assert.equal(fit([0,1.36,.42,1],true),true);
});

test('the roads have separate bounded beds with gaps at hard fixtures',()=>{
  const data=()=>({pos:[],idx:[],n:0});
  const cover=data(),slabs=data();
  layBeds(cover,slabs);
  for(const mesh of [cover,slabs]){
    assert.ok(mesh.n&&mesh.idx.length);
    assert.equal(mesh.n*3,mesh.pos.length);
    assert.ok(mesh.idx.every(i=>i>=0&&i<mesh.n));
    assert.ok(mesh.pos.every(Number.isFinite));
    for(let i=0;i<mesh.idx.length;i+=3){
      const [a,b,c]=mesh.idx.slice(i,i+3).map(k=>k*3),p=mesh.pos;
      const area=(p[b]-p[a])*(p[c+2]-p[a+2])-(p[b+2]-p[a+2])*(p[c]-p[a]);
      assert.ok(area<0);
    }
  }
  const beds=[];
  const count=plantBeds({addHedge(...e){beds.push(e);}},(x,y)=>x>406||x<-754);
  assert.equal(count,beds.length);
  assert.ok(count>100);
  for(const e of beds){
    assert.ok(e[0]>406||e[0]<-754);
    assert.ok(e.every(Number.isFinite)&&e[4]>0);
  }
});

test('KKL wings have continuous storeys and equipment rooms with the measured summit heights',()=>{
  const plan={skins:{},towers:[]};
  ramatBlocks(plan);
  ramatBlocks(plan);
  assert.equal(plan.towers.length,2);
  const list=[];
  for(const q of KKL)list[q.i]={i:q.i,pts:[[0,0],[30,0],[30,20],[0,20]],
    cx:q.i===40117?437.708:423.688,cy:q.i===40117?3870.5:3891.75,hl:q.i===40117?18:21};
  applyTowers(plan,list,[],skinTable(plan));
  for(const q of KKL){
    const b=list[q.i],v=b.vols;
    assert.equal(b.floors,q.floors);
    assert.equal(v[0].y0,0);
    assert.equal(v[0].y1,v[2].y0);
    assert.equal(v[2].y1,v[4].y0);
    assert.equal(v[4].y1,v.at(-1).y0);
    assert.equal(v.at(-1).y1,q.h);
    assert.ok(v.every(s=>s.pts.length>=3&&s.y1>s.y0));
  }
  function check(lowq){
    const meshes=ramatDetails({Kit,list,lowq,frameOf,terrain:()=>17,seat:(g,lifts)=>{
      assert.equal(lifts.length,g.attributes.position.count);
      assert.ok(lifts.every(k=>k===17||k===18||k===21));
      return g;
    }});
    let n=0;
    for(const mesh of meshes){
      assert.ok(mesh.attributes.position.array.every(Number.isFinite));
      assert.ok(mesh.attributes.normal.array.every(Number.isFinite));
      n+=mesh.attributes.position.count;
      mesh.dispose();
    }
    return n;
  }
  assert.ok(check(true)<check(false)*.7);
  assert.ok(atFountain(407.4,3867.54));
  assert.equal(atFountain(401,3868,.35),false);
});
