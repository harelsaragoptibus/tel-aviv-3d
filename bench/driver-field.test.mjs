import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createDrivers} from '../drivers.js';
import {driverField, reportAt, advanceReport, lineDistance, attachedCoach} from '../driver-field.mjs';
import {InstancedBufferAttribute} from 'three';

test('driver grid keeps full shoulder distances and a conservative threshold across slot collisions',()=>{
  const agrid=new Map();
  for(const i of [0,-256,256,1,-1,2]){
    const x=i*16;
    agrid.set(i*100003,[[x,0,x+16,0,2],[x,-2,x+16,14,1.7],[x,7,x+16,7,3]]);
  }
  const field=driverField({ACELL:16,agrid,solid:(x,y)=>x>=5&&x<=12&&y>3&&y<14});
  for (const i of [0,-256,256,0,1,-1,2]){
    for(let u=0;u<16;u+=.3)for(let y=0;y<16;y+=.4) {
      const x=i*16+u,k=Math.min(16,(x-i*16+y+2)/2);
      const d=Math.max(2-y,3-Math.abs(y-7),1.7-Math.hypot(x-i*16-Math.max(0,k),y+2-Math.max(0,k)));
      assert.ok(Math.abs(field.depth(x,y)-d)<1e-9);
      for(const limit of [0,.13,-.5])assert.equal(field.depth(x,y,limit)>=limit,field.depth(x,y)>=limit);
    }
  }
  assert.equal(field.solid(7,6),true);
  assert.equal(field.solid(10,1),false);
  assert.equal(field.walls(8,6),true);
  assert.equal(field.walls(-200,6),false);
  assert.equal(field.solid(7-25*256,6),false);
  assert.equal(field.solid(7,6),true);
  assert.equal(field.depth(-200,6),-99);
});

test('bus reports and route brackets stay correct across duplicate times, stops and jumps',()=>{
  const T=[[3,0],[7,10],[10,22],[10,25],[12,25],[15,55]];
  assert.deepEqual(reportAt(T,-9),{w:0,v:0});
  assert.deepEqual(reportAt(T,8),{w:14,v:4,last:7});
  assert.deepEqual(reportAt(T,10),{w:25,v:0,last:10});
  assert.deepEqual(reportAt(T,90),{w:55,v:0,end:true});
  const d={},U=[[3,0],[4,3],[6,4],[8,4],[10,6],[12,8]];
  for(const [v,x] of [[1,3+1/3],[3,4],[4,8],[5,9],[7,11],[35,12],[-5,3],[4,8],[3.5,5]]){
    assert.equal(lineDistance(d,U,v),x);
  }
  assert.equal(lineDistance(d,[[12,1],[20,5]],3),16);
});

test('sign and chassis copy the complete posed body, preserving the next destination slot',()=>{
  const mock=()=>({instanceMatrix:new InstancedBufferAttribute(new Float32Array(48),16),count:2});
  const to=mock(),from=mock();
  for(let i=0;i<16;i++)from.instanceMatrix.array[16+i]=1+i/16;
  attachedCoach(to,0,from);
  assert.deepEqual(to.instanceMatrix.array.slice(0,16),from.instanceMatrix.array.slice(16,32));
  assert.ok(to.instanceMatrix.array.slice(16).every(x=>x===0));
});

test('independent driver cursors preserve stops, duplicate times, clock jumps and replacement feeds',()=>{
  const now={}, lead={};
  function check(T,t,cursor){
    const p=advanceReport(T,t,cursor);
    assert.equal(p,cursor);
    if(t<=T[0][0]) return assert.deepEqual([p.w,p.v,p.last,p.end],[T[0][1],0,undefined,false]);
    if(t>=T.at(-1)[0]) return assert.deepEqual([p.w,p.v,p.last,p.end],[T.at(-1)[1],0,undefined,true]);
    let i=0;
    while(T[i+1][0]<=t)i++;
    const [time,w]=T[i], v=(T[i+1][1]-w)/Math.max(1,T[i+1][0]-time);
    assert.deepEqual([p.w,p.v,p.last,p.end],[w+v*(t-time),v,time,false]);
  }
  for(const T of [
    [[0,4],[0,6],[2,12],[2,13],[2.5,18],[4,28],[8,30],[11,30],[20,100]],
    [[0,1],[3,7],[4,10],[8,10]],
    [[3,2],[3,6]],
  ]) for(const t of [-1,0,.13,1.99,2,2.25,3,4,4.01,7,8,11,17.5,21,4,1,18,3]) {
    check(T,t,now);
    const sample={...now};
    for(const offset of [6,2]) check(T,t+offset,lead);
    assert.deepEqual(now,sample);
  }
});

test('rigid, articulated and rail poses preserve clamped axle interpolation on the moving path',()=>{
  const driver=createDrivers({});
  const d={F:Array.from({length:52},(_,i)=>({x:Math.sin(i/5)*11,y:i*.95,v:i*1.01})),
    i0:230,R:{T:{base:[11]}},pc:0};
  const before=driver.poseAt(d,240), copy=before.slice();
  for(const [rail,long] of [[false,false],[false,true],[true,false]]) {
    Object.assign(d,{rail,long});
    const h=rail?8:3.6;
    for(let i=-12;i<63;i+=.625) {
      d.s=d.i0+i;
      const a=driver.at(d,d.s+h), b=driver.at(d,d.s-h);
      assert.deepEqual(driver.poseAt(d,d.s),[(a[0]+b[0])/2,(a[1]+b[1])/2,Math.atan2(a[1]-b[1],a[0]-b[0])]);
      assert.equal(driver.place(d),11+driver.at(d,d.s)[2]);
    }
  }
  assert.deepEqual(before,copy);
});

test('driver steps keep the route until the report count, final time or shape changes',()=>{
  const path=()=>({pts:[[0,0],[375,0],[750,0]],len:750});
  const driver=createDrivers({shapes:[path(),path()],under:()=>false,seen:()=>true,level:()=>0});
  const p=(t,x)=>({t,x,y:0,v:8,b:90});
  const r={id:5,rail:true,rt:{sh:0},p:[p(0,20),p(10,100),p(20,180)]};
  const first=driver.ride(r);
  for(let i=0;i<8;i++){
    const [out]=driver.step([r],1+i/30,1/30,1e9);
    assert.equal(out.d.R,first);
    assert.equal(driver.ride(r),first);
    assert.equal(out.s.last,0);
    assert.equal(first.now.w,driver.target(first.T,1+i/30).w);
  }
  r.p.push(p(20,180));
  const second=driver.ride(r);
  assert.notEqual(second,first);
  r.p.at(-1).t=21;
  const third=driver.ride(r);
  assert.notEqual(third,second);
  r.rt.sh=1;
  assert.notEqual(driver.ride(r),third);
  assert.equal(driver.step([r],97,1/30,1e9).length,0);
});

test('wall windows follow the exact survey edges and never cross driver fields',()=>{
  const agrid = new Map();
  for (let i=-3; i<=3; i++) for (let j=-2; j<=2; j++)
    agrid.set(i*100003+j,[[-100,0,100,0,70]]);
  const occupied = driverField({ACELL:25,agrid,solid:(x,y)=>x>30 && x<38 && y>3 && y<8});
  const vacant = driverField({ACELL:25,agrid,solid:()=>false});
  const d={};
  for(const x of [17.999,18,18.001,32,56.999,57,57.001,-8,18,32]) {
    for(const y of [-7.001,-7,6,18,31.999,32]) {
      const expected=x>=18 && x<57 && y>=-7 && y<32;
      assert.equal(occupied.walls(x,y,d),expected);
      assert.equal(occupied.walls(x,y,d),occupied.walls(x,y));
      assert.equal(vacant.walls(x,y,d),false);
      assert.equal(occupied.walls(x,y,d),expected);
    }
  }
});

test('live body boxes never overwrite a reserved lane, another body or the rendered pose',()=>{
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
  const occupied=new Map(),reserved=new WeakMap();
  let claims=0,rigid=0,hinged=0,tram=0,stopped=0;
  for(let frame=0;frame<200;frame++){
    if(frame===15)cars=[{x:64,y:0,yaw:0,hl:2,hw:1}];
    if(frame===117)cars=[];
    const list=driver.step(rides,frame*.05,.05,1e6);
    assert.equal(list.length,3);
    const records=new Set();
    for(const {r,d} of list){
      if(d.why==='car')stopped++;
      const offsets=d.rail?[-11,0,11]:d.long?[0,-9]:[0];
      if(occupied.has(r))assert.equal(d.B,occupied.get(r));
      occupied.set(r,d.B);
      assert.equal(d.B.length,offsets.length);
      assert.equal(d.C.length%offsets.length,0);
      const p=d.out.p.slice();
      driver.display(d,.05);
      assert.deepEqual(d.out.p,p);
      for(const group of [d.B,d.C])for(let i=0;i<group.length;i++){
        const b=group[i];
        assert.equal(records.has(b),false); records.add(b);
        assert.equal(b[6],d);
        assert.ok(b[8].includes(b));
        assert.equal(b[3],b[0]/100);
        if(group===d.C) {
          claims++;
          if(reserved.has(b))assert.deepEqual(b.slice(0,8),reserved.get(b));
          else reserved.set(b,b.slice(0,8));
        }
      }
      if(d.rail)tram+=d.C.length;
      else if(d.long)hinged+=d.C.length;
      else rigid+=d.C.length;
    }
  }
  assert.ok(claims>0 && rigid>0 && hinged>0 && tram>0 && stopped>0);
});
