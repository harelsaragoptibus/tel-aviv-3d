import test from 'node:test';
import assert from 'node:assert/strict';
import {reportRange2,boarding} from '../boarding.mjs';
import {createDrivers} from '../drivers.js';
import {driverField} from '../driver-field.mjs';

test('closest scheduled bus follows the report clock even on a long route',()=>{
  const reports=[{x:3,y:4,t:18},{x:9,y:4,t:24},{x:9,y:-2,t:36}];
  const dist=(x,y)=>x*x+y*y;
  for(const [t,expected] of [[-5,25],[18,25],[21,52],[24,97],[32,81],[36,85],[38,85]])
    assert.equal(reportRange2(reports,t,dist),expected);
});
test('fresh routes take turns in distance order without starving a remote journey',()=>{
  const q=boarding({focused:r=>r.id===3,distance2:x=>x*x});
  const rows=[3000,320,321,7000,9999,900,50,1100,2200,0,40].map((x,id)=>({
    id,p:[{t:0,x,y:0},{t:2,x,y:0}],rail:id===4,back:id===6?1:0
  }));
  const keys=[];
  for(let frame=0;frame<4;frame++){
    q.begin(frame);rows.forEach((r,i)=>q.offer(r,0,i));
    keys.push(q.pending().map(r=>r.id));
  }
  assert.deepEqual(keys,[[3,4,0,8],[1,3,4,9,5],[3,4,10,2],[3,4,7]]);
  q.begin(6);q.offer(rows[6],1,6);assert.deepEqual(q.pending(),[rows[6]]);
});
test('cold wall cells and evicted entries cannot hide a building from the bus outline',()=>{
  let calls=0;
  const roads=[[-200,0,12000,0,100]],agrid=new Map();
  for(let i=-1;i<10;i++)for(let j=-1;j<2;j++)agrid.set(i*100003+j,roads);
  const f=driverField({agrid,ACELL:1000,solid:(x,y)=>{calls++;return x>26&&x<49&&y>2&&y<22;}});
  assert.equal(f.clearFootprint(12,12),false);
  assert.equal(calls,0);
  f.solid(2,2);
  assert.ok(f.clearFootprint(12,12));
  assert.equal(f.clearFootprint(21,12),false);
  assert.equal(f.solid(30,11),true);
  assert.equal(f.clearFootprint(21,12),false);
  assert.equal(f.clearFootprint(5,5),false);
  f.walls(0,0);
  assert.ok(f.clearFootprint(0,0));
  f.solid(12+25*256,12);
  assert.equal(f.clearFootprint(12,12),false);
});
test('real-time entry yields to a followed coach and train, protects wall time and checks expiry on skipped ticks',()=>{
  const path=y=>({pts:[[0,y],[375,y],[750,y]],len:750,
    path:[{X:[0,375,750],Y:[y,y,y],E:[-1,-1,-1],V:[0,375,750],U:[[0,0],[750,750]],L:750}]});
  const roads=[0,17,34].map(y=>[0,y,750,y,5]), agrid=new Map([[-1,roads],[0,roads]]);
  const rides=roads.map(([,y],i)=>({id:i+1,rail:i===2,rt:{sh:i,sd:[94,260]},
    p:[0,10,20,30].map(t=>({t,x:32+t*7,y,v:7,b:90}))}));
  let cars=[];
  const driver=createDrivers({shapes:[path(0),path(17),path(34)],agrid,ACELL:1000,
    long:r=>r.id===2,under:()=>false,ec:[],classes:[],nearEdges:()=>[],
    focused:r=>r.id===2,distance2:()=>1800**2,seen:()=>true,
    treeNear:()=>Infinity,solid:()=>false,cars:()=>cars,lev:()=>0,level:(r,x)=>x/100});
  for(let tick=1;tick<=80;tick++){
    const dt=[.016,.032,.083,.029,.012][tick%5];
    const out=driver.step(rides,tick*.04,dt,500);
    if(tick===1)assert.deepEqual(out.map(a=>a.r.id),[2,3,1]);
    if(tick>=4)assert.equal(out.length,3);
    for(const {r,d} of out){
      assert.equal(d.planPeriod,r.id===1&&tick>1?.198:0);
      const shown=driver.display(d,dt);
      assert.ok(shown.every(Number.isFinite));
      assert.ok(d.drawS<=d.s+1e-6);
    }
  }
  rides[0].drv.planLeft=.15;
  assert.equal(driver.step(rides,106,.016,500).length,0);
  assert.ok(rides.every(r=>!r.drv));
});
