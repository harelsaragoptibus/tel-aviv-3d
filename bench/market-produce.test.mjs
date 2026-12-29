import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from 'three';
import {produceModels,produceKind,stockTable,cardGeometry,olivePail} from '../market-produce.mjs';
import {createCarmel} from '../carmel.js';
import {canvasFrame} from '../market-row.mjs';
import {tags} from '../market-tags.js';
import {createWild,phoneMarket} from '../wild.js';

const all=['round','small','pepper','long','banana','grape','leafy','melon','bread'];
const food=all.map(k=>[k,0x7fa04d]);
const C=c=>new THREE.Color(c);
for (const low of [true,false])test((low?'phone':'desktop')+' keeps a bounded indexed mesh for every type of produce',()=>{
  const models=produceModels(low);
  assert.equal(Object.keys(models).length,low?5:9);
  for(const key of all) assert.ok(models[produceKind(key,low)]);
  let bytes=0;
  for(const [kind,[make,capacity]] of Object.entries(models)){
    const g=make(),p=g.attributes.position,n=g.attributes.normal;
    assert.ok(capacity>=24);
    assert.ok(g.index.count/3<(low?1000:3400));
    assert.equal(p.count,g.attributes.aT.count);
    for(let k=0;k<p.count;k++){
      assert.ok(Math.abs(Math.hypot(n.getX(k),n.getY(k),n.getZ(k))-1)<.001,kind);
      assert.ok(Math.abs(p.getX(k))<.28 && Math.abs(p.getZ(k))<.201,kind);
    }
    g.computeBoundingBox();
    assert.equal(g.boundingBox.min.y,0);
    assert.ok(g.boundingBox.max.y>.117);
    bytes+=Object.values(g.attributes).reduce((a,b)=>a+b.array.byteLength,0)+g.index.array.byteLength;
  }
  assert.ok(bytes<(low?105000:440000),bytes);
});

test('every visible price is clipped to the stock, every scale has its own surface',()=>{
  const g=cardGeometry(),p=g.attributes.position;
  assert.equal(p.getY(4),p.getY(1));
  assert.equal(p.getZ(4),p.getZ(1));
  const tip=new THREE.Vector3().fromBufferAttribute(p,5).applyAxisAngle(new THREE.Vector3(1,0,0),-.25);
  assert.ok(Math.abs(tip.z)<1e-5);
  for(const kind of ['food','olive','spice']){
    const items=[],columns=[];
    stockTable(kind,(_, ...a)=>columns.push(a),null,items,()=>.11,1,false,food,[0x995522],[0x314912],C);
    const delivered=items.filter(([k])=>k!=='card'&&k!=='scale');
    const cards=items.filter(([k])=>k==='card');
    assert.equal(cards.length,delivered.length);
    const [,u,v,z]=items.find(([k])=>k==='scale');
    assert.equal(z,.74);
    assert.ok(v+.165<=.55 && Math.abs(u)+.165<1.225);
    for(const [i,[name,x,y,b]] of delivered.entries()){
      const [hw,hd,fill]=name==='tub'?[.14,.14,.16]:name==='sack'?[.194,.194,.34]:[.277,.201,.107];
      assert.ok(Math.abs(u-x)>hw+.165 || Math.abs(v-y)>hd+.165,kind+' scale');
      assert.ok(b>=.74 && columns.some(([a,c,d,e])=>a===x && c===y && d===.74 && e>=b));
      const [,cx,cy,h]=cards[i];
      assert.ok(Math.abs(cx-x)<hw && Math.abs(cy-y)<hd);
      assert.ok(h+tip.y>=b && h+tip.y<b+fill,kind+' stem');
    }
  }
});

test('HaCarmel traders and customers use ground height with the existing standing poses',()=>{
  const raw=readFileSync('mdl/poses.bin');
  const rows=JSON.parse(readFileSync('mdl/poses.json')).flatMap(p=>Object.entries(p));
  rows.sort((a,b)=>a[1].o-b[1].o);
  for(const [j,[name,{o}]] of rows.entries()){
    if(!['wait','phone'].includes(name))continue;
    let min=Infinity;
    for(let i=o+2;i<(rows[j+1]?.[1].o??raw.length);i+=8)min=Math.min(min,raw.readInt16LE(i));
    assert.equal(min,0);
  }
  const stall={x:-2349,y:-2120,id:14,nx:1,ny:0,trader:[-2348,-2120],buyers:[[-2350,-2120],[-2350,-2119]]};
  let open=true;
  const crowd=createWild({market:()=>open,stalls:[stall]});
  const called=[];
  const draw=()=>crowd.still(1,stall.x,stall.y,(...args)=>called.push(args));
  draw();
  assert.equal(called.length,3);
  for(const q of called)assert.equal(q[4],0);
  open=false;draw();
  assert.equal(called.length,3);
});

function overlaps([x,y,z,h,l,w],[u,v,a,b,m,n]) {
  return Math.abs(x-u)<(l+m)/2 && Math.abs(y-v)<(w+n)/2 && z<=b && h>=a;
}

test('both fixture stays and both textile clips engage the supporting structure',()=>{
  for(const low of [true,false]){
    const parts=[],box=(_, ...args)=>parts.push(args);
    const fixture=canvasFrame({quad(){}},box,(u,v)=>[u,v],3.2,3.11,1,5.11,low,C);
    const [,v]=fixture;
    const batten=parts.find(p=>p[1]===v && p[4]===2.52);
    const body=parts.find(p=>p[4]===1.33);
    for(const s of [-1,1]){
      const arm=parts.find(p=>p[0]===s*1.18 && p[4]===.046);
      const stay=parts.find(p=>p[0]===s*.51 && p[4]===.014);
      assert.ok(overlaps(batten,arm) && overlaps(batten,stay) && overlaps(stay,body));
    }
  }
  const parts=[],things=[];
  tags('bags',(_, ...args)=>parts.push(args),null,things,()=>.5,1);
  const [back,...clips]=parts;
  assert.equal(clips.length,2);
  for(const clip of clips)
    assert.ok(overlaps(back,clip) && overlaps(clip,[0,0,.70,.74,2.45,1.10]));
});

test('display bags rest on the counter or hang from the steel rail by their handles',async()=>{
  const ctx={world:new THREE.Group(),Lit:THREE.MeshStandardMaterial,
    yieldBatch:async()=>{},trees:()=>[],inside:()=>false};
  const parts=[];
  class Bin {
    box(...args){parts.push(args);}
    quad(){}
    done(){}
  }
  const walk=(p,step,fn)=>fn(-2229.02,-2008,0,77.75);
  const prior=globalThis.document;
  globalThis.document={createElement:()=>({getContext:()=>({fillText(){},fillRect(){}})})};
  let market;
  try {
    market=await createCarmel({Bin,C,ctx,walk,free:()=>true,solid:()=>{},log:{},market:()=>true,named:()=>[{pts:[]}]});
  } finally {
    if(prior===undefined)delete globalThis.document;
    else globalThis.document=prior;
  }
  const s=market.stalls.find(b=>b.kind==='bags');
  market.near(s.x,s.y,true);
  const bags=s.things.filter(([kind])=>kind==='purse');
  const mesh=ctx.world.children.find(m=>m.visible && m.count===bags.length);
  const g=mesh.geometry;
  g.computeBoundingBox();
  const rail=parts.find(p=>p[7]===0x8d9296 && Math.abs(p[1]-s.y-.5)<.001);
  const counter=parts.find(p=>p[7]===0x6f5a40 && Math.abs(p[1]-s.y)<.001);
  let hung=0,rest=0;
  for(let i=0;i<mesh.count;i++){
    const m=new THREE.Matrix4();mesh.getMatrixAt(i,m);
    const bb=g.boundingBox.clone().applyMatrix4(m);
    if(bb.min.y>1){
      assert.ok(bb.max.y>=rail[2] && bb.max.y<rail[3]);
      assert.ok(Math.abs(-m.elements[14]-rail[1])<rail[5]*.5);
      hung++;
    }else{
      assert.ok(Math.abs(bb.min.y-counter[3])<1e-5);
      rest++;
    }
  }
  assert.equal(hung,7);
  assert.equal(rest,12);
});

test('olive pails keep colour, a level base, brine, scoop and bounded detail',()=>{
  for(const low of [true,false]){
    const g=olivePail(low),p=g.attributes.position,t=g.attributes.aT;
    assert.equal(g.index.count/3<=(low?540:980),true);
    let olives=0;
    for(let k=0;k<p.count;k++){
      assert.ok(Math.hypot(p.getX(k),p.getZ(k))<.141);
      if(t.getX(k)){
        assert.ok(p.getY(k)>.153 && p.getY(k)<.184);
        olives++;
      }
    }
    g.computeBoundingBox();
    assert.ok(olives>180);
    assert.equal(g.boundingBox.min.y,0);
    assert.ok(g.boundingBox.max.y>.30);
  }
});

test('phone market uses spare poses, respects reservations and drops distant or closed stalls',()=>{
  const stalls=Array.from({length:27},(_,i)=>({
    id:6.72*i,x:i,y:0,nx:0,ny:1,trader:[i,1],buyers:[[i,-1]]
  }));
  let open=true;
  const crowd=phoneMarket(stalls,()=>open);
  const request=()=>crowd.still(1,0,0,(i,p,x)=>x!==2);
  const current=[[0,'sit',3,1,.42,0]];
  const shown=[];
  const cap=Array(8).fill(0);
  cap[2]=10;
  function place(i,pose,x,y,z) {
    if(cap[i]>=10)return;
    cap[i]++;
    shown.push({i,x,y,z});
  }
  request();
  crowd.supplement(place,current,0,0);
  assert.ok(shown.length>=6 && shown.length<=20);
  for(const p of shown){
    assert.ok(p.x<12 && p.x!==2 && p.i!==2);
    assert.ok(p.x!==3||p.y!==1);
    assert.equal(p.z,0);
  }
  assert.equal(cap[2],10);
  assert.ok(cap.every((n,i)=>i===2||n<=3));
  const total=shown.length;
  crowd.supplement(place,current,300,0);
  open=false;crowd.supplement(place,current,0,0);
  request();
  open=true;crowd.supplement(place,current,0,0);
  assert.equal(shown.length,total);
});

test('groups and individuals stand directly on flat pedestrian plaza paving',()=>{
  const plaza={k:'plaza',r:[[0,0,72,0,72,66,0,66]]};
  const crowd=createWild({plazas:[plaza],cell:120,cellOf:()=>({}),onWalk:()=>false,
    free:()=>true,market:()=>false});
  crowd.gather(36,33);
  const widths=new Set(crowd.groups().map(g=>g.size));
  assert.ok(widths.has(1) && widths.size>1);
  const people=[];
  crowd.still(1,36,33,(...p)=>people.push(p));
  assert.ok(people.length>16);
  for(const [,pose,,,y] of people){
    assert.ok(pose==='wait'||pose==='phone');
    assert.equal(y,0);
  }
});
