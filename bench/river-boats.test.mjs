import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {afloat,berths,fleet,riverFleet,stroke} from '../river-boats.mjs';
import {createBeach} from '../beach.js';
import {riverWake} from '../river-wake.mjs';

const read=f=>readFileSync(new URL('../'+f,import.meta.url));
const areas=JSON.parse(read('areas.json'));
const near=(a,b,epsilon=.0003)=>assert.ok(Math.abs(a-b)<epsilon,`${a} vs ${b}`);
const limits={scull:[4,3.25],row:[2.1,2.8],pedal:[1.65,.95]};

test('every complete circuit keeps both ends and extended blades on deep water',async t=>{
  const before=globalThis.location;
  globalThis.location={search:''};
  t.after(()=>{if(before)globalThis.location=before;else delete globalThis.location;});
  const {riverWater,buildRiver,SLOPE}=await import('../river.js');
  riverWater(new T.MeshStandardMaterial(),{uWaves:{}},false,{},areas.filter(a=>a.k==='water'));
  const {boats,at}=await buildRiver({many:()=>{},Lit:T.MeshStandardMaterial,world:new T.Group(),chunks:[],
    lowq:false,roadGap:()=>9,pathGap:()=>9,yieldBatch:()=>{}});
  // Clear reaches between the surveyed bridge centre lines and pier heads.
  // The gaps include Wauchope, r549, r355/458, r1068/59 and r241/242.
  const open=[[-1420,-985],[-900,-55],[47,507],[930,1060]];
  for(const b of boats) {
    const [h,w]=limits[b.kind], probes=[[-h,0],[h,0],[1,w],[1,-w],[-1,w],[-1,-w],[0,w],[0,-w]];
    const start=afloat(b,0),end=afloat(b,b.route.length/b.speed);
    near(start.x,end.x); near(start.y,end.y);
    let prev=start;
    for(let d=.35;d<b.route.length+.35;d+=.35) {
      const pose=afloat(b,d/b.speed), {x,y,yaw}=pose, c=Math.cos(yaw),s=Math.sin(yaw);
      near(Math.hypot(x-prev.x,y-prev.y),.35,.001);
      assert.ok(Math.cos(yaw-prev.yaw)>.995);
      prev=pose;
      for(const [a,v] of probes) {
        const X=x+a*c-v*s,Y=y+a*s+v*c;
        assert.ok(at(X,Y)>SLOPE+.55);
        assert.ok(open.some(([lo,hi])=>X>lo && X<hi));
      }
    }
  }
  const ripples=riverWake(new T.Group(),boats,false,-.8,afloat);
  const geometry=ripples.mesh.geometry;
  const {position,color}=geometry.attributes;
  for(const b of boats){
    for(let d=0;d<b.route.length;d+=1.2) {
      const t=d/b.speed,{x,y,yaw}=afloat(b,t);
      const phase=t*(b.kind==='scull' ? 2.65 : 2.24)+1.67*b.id;
      b.matrix.makeRotationY(yaw).setPosition(x,-.8,-y);
      if(b.oars)stroke(b,phase,false);
      ripples.begin(); ripples.draw(b,t,phase,0); ripples.end(0,0);
      const n=geometry.index.array[geometry.drawRange.count-1]+1;
      assert.ok(n>0 && n<=position.count);
      for(let i=0;i<n;i++){
        assert.ok(position.getY(i)>-.8 && position.getY(i)<-.77);
        assert.ok(at(position.getX(i),-position.getZ(i))>SLOPE+.5);
        assert.ok(color.getW(i)<=.28);
      }
    }
  }
});

test('boats passing and turning together maintain blade clearance through four hours',()=>{
  const boats=fleet(), mobile=fleet(true);
  assert.equal(boats.length,7);
  assert.equal(mobile.length,4);
  for(const b of mobile)assert.deepEqual(b,boats[b.id]);
  const points=boats.map(()=>({}));
  for(let t=0;t<14400;t+=.25)for(let i=0;i<boats.length;i++) {
    const b=boats[i], {x,y}=afloat(b,t,points[i]);
    for(let j=0;j<i;j++){
      const gap=limits[b.kind][1]+limits[boats[j].kind][1]+.25;
      assert.ok((x-points[j].x)**2+(y-points[j].y)**2>gap*gap);
    }
  }
});

const matrix=(mesh,i=0)=>{const m=new T.Matrix4();mesh.getMatrixAt(i,m);return m;};
function checkStroke(b,lowq) {
  const scull=b.kind==='scull',base=b.matrix.clone().invert();
  assert.equal(b.oars.count,2*b.men.length);
  const v=new T.Vector3();
  for(let i=0;i<16;i++) {
    stroke(b,i*Math.PI/8);
    for(let j=0;j<b.oars.count;j++) {
      const rider=b.men[j>>1],p=rider.m.geometry.attributes.position;
      const seat=rider.seat.clone().invert(),pin=matrix(b.oars,j).premultiply(base);
      near(pin.elements[12],scull ? -.15 : j<2 ? -.58 : .50);
      near(pin.elements[13],scull ? .417:.654);
      near(pin.elements[14],(j%2===0?-1:1)*(scull ? .825:.72));
      const tip=v.set(scull?1.91:1.8,0,0).applyMatrix4(pin);
      if(i===0)near(tip.y,-.053);
      if(i===8)near(tip.y,.213);
      const grip=new T.Vector3(scull?-.752:-.662,0,0).applyMatrix4(pin).applyMatrix4(seat);
      let d=Infinity;
      for(let k=0;k<p.count;k++)d=Math.min(d,v.fromBufferAttribute(p,k).distanceToSquared(grip));
      assert.ok(d<(lowq ? .04:.025)**2);
    }
  }
}

for(const lowq of [true,false])test((lowq?'phone':'desktop')+' crew, fixed oarlocks, mooring and culling', async t=>{
  const world=new T.Scene(), chunks=[],Lit=lowq?T.MeshLambertMaterial:T.MeshStandardMaterial;
  const beach=createBeach({world,Lit:T.MeshStandardMaterial,lowq,areas:[],groundKind:()=>null});
  const {boats,tick,wake}=riverFleet({world,Lit,chunks,lowq},.8),level=lowq?0:-.8;
  const files=[];
  t.mock.method(globalThis,'fetch',async url=>{
    const name=url.split('?')[0],b=read(name);
    files.push(name);
    return {ok:true,json:()=>JSON.parse(b),arrayBuffer:()=>Uint8Array.from(b).buffer};
  });
  const shells=chunks.find(q=>q.m.isInstancedMesh).m;
  assert.equal(shells.count,3);
  for(const [i,[x0,x1,y0,y1]] of berths.entries()){
    const m=matrix(shells,i).elements, ring=areas[496+i].r[0];
    const ys=ring.filter((_,k)=>k%2);
    near(x0,ring[0],.1);near(y0,Math.min(...ys),.1);near(y1,Math.max(...ys),.1);
    assert.ok(m[12]-4>x0 && m[12]+4<x1 && -m[14]>y1+.25);
    near(m[13],level);
  }
  const step=()=>new Promise(resolve=>setImmediate(resolve));
  tick(10,-432,1030,true,beach);
  tick(10,-432,1030,false,beach);
  await step();
  assert.ok(world.children.every(m=>!m.visible));
  for(const b of boats){
    const {x,y}=afloat(b,10);
    tick(10,x,y,true,beach); await step(); tick(10,x,y,true,beach);
    assert.ok(b.m.visible);
    near(matrix(b.m).elements[13],level,.01);
    assert.equal(b.men.length,b.kind==='scull'?1:2);
    for(const {m,seat} of b.men) {
      assert.ok(m.visible);
      const p=m.geometry.attributes.position;
      let hip=Infinity,heel=Infinity;
      for(let k=0;k<p.count;k++) {
        const x=p.getX(k), y=p.getY(k)+seat.elements[13];
        if(Math.abs(x)<.10)hip=Math.min(hip,y);
        if(x>.45)heel=Math.min(heel,y);
      }
      near(heel,{scull:.122,row:.400,pedal:.531}[b.kind]);
      near(hip,{scull:.1655,row:.445,pedal:.59}[b.kind],.006);
    }
    if(b.oars)checkStroke(b,lowq);
  }
  assert.deepEqual(files,['bathers.json',lowq?'bathers_far.bin':'bathers.bin']);
  tick(11,-432,1030,true,beach,0,0,18);
  assert.ok(wake.visible && wake.material.transparent);
  assert.ok(wake.material.depthTest && !wake.material.depthWrite);
  assert.equal(wake.material.opacity,1);
  near(wake.material.color.g,.59);
  const g=wake.geometry, n=g.index.array[g.drawRange.count-1]+1;
  assert.ok(g.drawRange.count/3<=(lowq ? 512 : 1120));
  for(let i=0;i<n;i++){
    const h=g.attributes.position.getY(i)-level;
    assert.ok(h>0 && h<.03);
  }
  tick(11,-432,1030,true,beach,.5,.16,18);
  assert.ok(wake.visible && wake.material.opacity>0 && wake.material.opacity<.5);
  for(const [night,drops,dist] of [[1,0,18],[0,.25,18],[0,0,120]]){
    tick(11,-432,1030,true,beach,night,drops,dist);
    assert.ok(!wake.visible);
  }
  tick(10,0,-2000,true,beach);
  assert.ok(world.children.every(m=>!m.visible));
  tick(11,-432,1030,true,beach);
  tick(11,-432,1030,false,beach);
  assert.ok(world.children.every(m=>!m.visible));
});
