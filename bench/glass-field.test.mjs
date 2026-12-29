import { test } from 'node:test';
import assert from 'node:assert/strict';
import { glassField, heightByte, stampBuilding, stampCrown } from '../glass-field.mjs';
import { reflectedCity } from '../reflected-city.mjs';

const page=()=>new Uint8Array(320*320*4);
const at=(data,i,j)=>[...data.subarray((j*320+i)*4,(j*320+i)*4+4)];
const square=[[-10,-10],[10,-10],[10,10],[-10,10]];
const city=(b={})=>[{cx:0,cy:0,buildings:[{i:6,cx:0,cy:0,pts:square,h:37,...b}]}];
const empty={tiles:city(),width:128,palette:[],grid:new Map(),cell:8,kinds:[{R:2.1,H:12,U:3}],terrain:()=>4};

test('height encoding accommodates low quays and tall buildings',()=>{
  const height=b=>b-12+Math.max(0,b-192)*3;
  for(let h=-11;h<=432;h+=.25) {
    const err=Math.abs(height(heightByte(h))-h);
    assert.ok(err<=(h<180 ? .5 : 2));
  }
  assert.equal(heightByte(500),255);
  assert.equal(heightByte(-32),1);
});

test('concave and cropped footprints leave the courtyard open in either winding',()=>{
  const ring=[[-4,0],[20,0],[20,10],[14,10],[14,4],[6,4],[6,10],[-4,10]];
  for(const contour of [ring,ring.slice().reverse()]){
    const p=page();
    stampBuilding(p,contour,0,0,18,1,90,68);
    for(let j=0;j<6;j++) for(let i=0;i<11;i++){
      const filled=j<5 && i<10 && (j<2||i<3||i>=7);
      assert.deepEqual(at(p,i,j),filled?[30,13,90,68]:[0,0,0,0]);
    }
    assert.equal(p.at(-1),0);
  }
});

test('coincident podium and tower block the whole column, open parts leave clearance',()=>{
  for(const reverse of [false,true]){
    const p=page(), podium=()=>stampBuilding(p,square,0,0,9,0,123,92);
    if(reverse)podium();
    stampBuilding(p,square,0,0,56,9,205,160);
    if(!reverse)podium();
    assert.deepEqual(at(p,1,2),[68,12,205,160]);
    stampCrown(p,5,5,3,9,0);
    assert.deepEqual(at(p,1,2),[68,12,205,160]);
  }
  const tile=city({hl:6,shoreLevel:-2,vols:[{y0:3.5,y1:20,pts:square}]});
  const [[ring,top,,,part,bottom]]=reflectedCity(tile,128,0,0,320,true);
  assert.equal(ring,square);
  assert.equal(part.y0,3.5);
  assert.equal(top,24);
  assert.equal(bottom,7.5);
  assert.equal([...reflectedCity(tile,128,0,0,320)][0].length,3);
});

test('crown candidates point back to the tree, preserve the space below and leave the building alone',()=>{
  const p=page();
  stampCrown(p,12.3,13.3,3.26,12,5,.6);
  for(let j=5;j<=7;j++) for(let i=5;i<=7;i++) {
    const [high,low,b,r]=at(p,i,j);
    assert.equal(high,29);
    assert.equal(low,24);
    assert.equal(r,33);
    assert.ok(Math.abs(i*2+1+(b%16-8)*.75-12.3)<=.3751);
    assert.ok(Math.abs(j*2+1+((b>>4)-8)*.75-13.3)<=.3751);
  }
  assert.deepEqual(at(p,4,4),[0,0,0,0]);
});

test('camera jumps cancel incomplete jobs and never reuse the old neighbourhood',()=>{
  const f=glassField(),area=f.uniforms.uBlockArea.value,tex=f.uniforms.uBlockMap.value;
  f.setup(empty);
  let tick=0;
  const step=(x,rise=1.5)=>f.step(x,0,rise,true,true,.30,()=>tick+=.5);
  const finish=x=>{for(let n=0;n<400 && f.stats().pending;n++)step(x);};
  step(0);
  assert.ok(f.stats().pending);
  assert.equal(f.stats().active,0);
  step(500);
  finish(500);
  assert.equal(f.stats().builds,1);
  assert.equal(area.x,512-320);
  assert.equal(at(tex.image.data,160,160)[0],0);
  const original=tex.image.data;
  step(0);
  assert.equal(area.w,0);
  assert.equal(tex.image.data,original);
  finish(0);
  assert.equal(f.stats().builds,2);
  assert.notEqual(original,tex.image.data);
  assert.equal(at(tex.image.data,160,160)[0],49);
  step(0,400);
  assert.equal(area.w,0);
  step(0);
  assert.ok(area.w>0 && area.w<1);
  assert.equal(f.stats().builds,2);
  assert.equal(f.stats().bytes,409600);
});

test('survey reads real floor clearances, bridge levels, crowns, garden and pavement classes',()=>{
  const f=glassField(),tex=f.uniforms.uBlockMap.value;
  const b={arc:{y:3,ring:[[0,0],[10,0],[10,10],[0,10]]}};
  const p=city(b),blocks=new Uint8Array(1024*1024/2);
  const ground=new Map([['0_0',{m:{},ready:false,packed:blocks}]]);
  const cell=(x,y)=>at(tex.image.data,160+Math.floor(x/2),160+Math.floor(y/2));
  const set=(x,y,h)=>{const i=x+1024*(1023-y);blocks[i>>1]=h<<(i%2*4);};
  set(31,31,3);set(41,41,11);
  const grid=new Map([[2*100003+2,[[17,17,0,0,1,null,0,1,1]]]]);
  let version=0;
  f.setup({...empty,tiles:p,ground,grid,version:()=>version,floorHeight:()=>4.6});
  const step=(trees=true,generated=true)=>f.step(0,0,1,trees,generated,1000,()=>0);
  step();
  assert.equal(cell(-5,-5)[1],15);
  assert.equal(cell(5,5)[1],12);
  assert.deepEqual(cell(31,31),[0,3,0,0]);
  assert.deepEqual(cell(41,41),[0,11,0,0]);
  assert.deepEqual(cell(17,17),[28,19,136,21]);
  step(true,false);
  assert.equal(cell(17,17)[3],0);
  step(false);
  assert.equal(cell(17,17)[3],0);
  const count=f.stats().builds;
  step(false);assert.equal(f.stats().builds,count);
  set(31,31,10);version++;
  step(false);assert.equal(cell(31,31)[1],10);
  assert.equal(f.stats().builds,count+1);
});

test('street bodies and changing daylight are shared with glass and wet roads without a self reflection on paint',()=>{
  const f=glassField(),make=()=>({uniforms:{},fragmentShader:'void main(){}'});
  const glass=make(),road=make(),paint=make();
  f.attach(glass,true);f.attach(road,true);f.attach(paint);
  assert.equal(paint.uniforms.uBlockMap,road.uniforms.uBlockMap);
  assert.equal(glass.uniforms.mrVehicles,road.uniforms.mrVehicles);
  assert.equal(paint.uniforms.mrVehicles,undefined);
  const cars=Array.from({length:7},(_,i)=>({mi:0,x:2+i,y:0,yaw:.6}));
  const opts={cars,specs:[{len:4,w:2,h:1.5}],eye:{x:0,y:2,z:0},lights:.7,base:()=>-.1,limit:3};
  f.illuminate({x:1,y:0,z:0},.45,opts);
  assert.equal(f.stats().cars,3);
  assert.equal(road.uniforms.mrVehicles.value[0],2);
  assert.deepEqual(paint.uniforms.uBlockSun.value.toArray(),[1,0,0,.45]);
  cars[0].x=75;
  f.illuminate({x:0,y:1,z:0},0,opts);
  assert.equal(glass.uniforms.mrVehicles.value[0],3);
  assert.equal(glass.uniforms.uBlockSun.value.w,0);
  opts.eye.y=63;
  f.illuminate({x:0,y:1,z:0},0,opts);
  assert.equal(f.stats().cars,0);
});
