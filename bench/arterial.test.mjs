import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {packArteries,readArteries} from '../arterial-plan.mjs';
import {eachCar,flowSections} from '../arterial-motion.mjs';
import {clearanceGrid} from '../vehicle-spacing.mjs';
import {surveyArteries,reduceLane,checkPath} from '../scripts/arterial-survey.mjs';
import {activity} from '../traffic.js';

const line=Array.from({length:701},(_,i)=>[-2048+i,-3105]);
const paths=[{id:332,kind:0,points:reduceLane(line)}];
const words=packArteries(paths,765);
test('route cache checks source, boundaries, deltas and quantisation',()=>{
  assert.equal(readArteries(words,766),null);
  for(let k=0;k<words.length;k++)assert.equal(readArteries(words.subarray(0,k),765),null);
  const bad=words.slice();bad[7]=0;
  assert.equal(readArteries(bad,765),null);
  const a=readArteries(words,765);
  assert.equal(a[0].length,700);
  assert.equal(a[0].P[0],-2048);
  assert.ok(a[0].P.length<50);
});

test('travel remains continuous, with the same body and direction across section joins',()=>{
  const sections=flowSections(readArteries(words,765));
  let prior=new Map(),seen=0,joins=0;
  for(let frame=0;frame<600;frame++){
    const now=new Map(),t=frame/30;
    for(const a of sections)eachCar(a,t,1,(x,y,dx,dy,kind,seed)=>{
      assert.equal(kind,0);assert.equal(y,-3105);assert.ok(dx>0);assert.equal(dy,0);
      assert.equal(now.has(seed),false);
      const p=prior.get(seed);
      if(p){
        assert.ok(Math.abs(x-p.x-a.stream.rate/30)<.0001);
        if(p.a!==a)joins++;
      }else if(frame>0)assert.ok(x< -2043);
      now.set(seed,{x,a});seen++;
    });
    const pos=[...now.values()].map(o=>o.x);
    for(let j=1;j<pos.length;j++)assert.ok(pos[j]-pos[j-1]>7);
    prior=now;
  }
  assert.ok(seen>14000&&joins>25);
  assert.ok(activity(8,true)>activity(2,true));
  assert.equal(activity(24,false),activity(0,false));
});

test('reserved public transport lanes, crosswalks and oncoming single track stay clear',()=>{
  const L={cls:'primary',n:2,len:258,w:8,id:17};
  const P=new Float32Array(4*259);
  for(let i=0;i<259;i++)P.set([i,0,0,Math.abs(i-130)>8?1:0],i*4);
  const net={links:[L],lo:()=>1,lane:(link,j)=>{
    assert.equal(j,1);return {P,n:259};
  }};
  const {routes}=surveyArteries(net,()=>0);
  assert.equal(routes.length,2);
  assert.ok(routes[0].points.at(-1)[0]<122&&routes[1].points[0][0]>138);
  L.single=true;assert.equal(surveyArteries(net,()=>0).routes.length,0);
  const [r]=readArteries(packArteries(routes,1),1);
  const clear={lev:()=>0,solid:()=>false};
  net.wheels=x=>x>31&&x<33?-.01:1;
  assert.equal(checkPath(r,net,clear),'wheels');
  net.wheels=()=>1;
  assert.equal(checkPath(r,net,clear),'');
  assert.equal(checkPath(r,net,{...clear,lev:x=>x<40?0:4}),'level');
});

test('tram ends, live buses and oncoming drivers have priority across bucket boundaries',()=>{
  const grid=clearanceGrid((x,y,w)=>w===1?-6.5:0);
  grid.reserve(31.5,-.5,0,16.5,1.45);
  assert.equal(grid.free(49.9,0,0,2.6,1),false);
  assert.equal(grid.free(50.9,0,0,2.6,1),true);
  assert.equal(grid.free(22,.1,1,2.6,1),true);
  assert.equal(grid.free(22,2,Math.PI,2.6,1),true);
  grid.reserve(-16,-31,Math.PI/2,6.75,1.55);
  assert.equal(grid.free(-15.5,-38,0,2.35,1),false);
  grid.clear();
  assert.equal(grid.free(-15.5,-38,0,2.35,1),true);
});

test('shipping routes match the lane survey and cover both urban and motorway corridors',()=>{
  function unpack(name){
    const b=gunzipSync(readFileSync(new URL('../'+name+'.bin',import.meta.url)));
    return new Uint32Array(b.buffer,b.byteOffset,b.length/4);
  }
  const net=unpack('lane-plan'),raw=unpack('arteries');
  const routes=readArteries(raw,net[1]);
  assert.ok(routes.length>800);
  const m=[0,0,0,0,0];
  for(const q of routes)m[q.kind]+=q.length;
  assert.ok(m[0]>75000&&m[2]+m[3]>120000);
});
