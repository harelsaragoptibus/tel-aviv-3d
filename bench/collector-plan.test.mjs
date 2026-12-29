import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {readCollectors} from '../collector-plan.mjs';
import {ordinaryRoofs} from '../beyond.mjs';
import {homeRoofs,roofRect,roofFits,roofSeparation,stairSpan} from '../roof-layout.mjs';

const small=[[-10,-10],[10,-10],[10,10],[-10,10]];
const sample=[[-2015,-1436.25],[-2022.5,-1432.75],[-2011.75,-1410.5],[-2004.25,-1414]];
const read=()=>Uint8Array.from(readFileSync('roof-observations.bin')).buffer;

test('field in the municipal orthophoto has two rows of three and a separate unit',()=>{
  const b={i:17612,pts:sample,style:3,cx:-2013,cy:-1423,floors:5};
  const data=read(),list={17612:b};
  const sites=readCollectors(data,list);
  b.collectors=sites.get(b.i);
  assert.equal(b.collectors.length,7);
  const layout=homeRoofs([{b,h:16.25,A:210}]);
  assert.equal(layout.heaters.length,7);
  assert.equal(layout.rooms.length,1);
  assert.equal(b.hot.filter(p=>p[1]>-1421).length,3);
  assert.equal(b.hot.filter(p=>p[1]<-1429).length,3);
  assert.ok(b.hot.every(([x,y,a,q])=>q>165&&roofFits(sample,roofRect(x,y,a,.803,1.283))));
  for(const flag of ['nohome','listed','hidden','oldTown','onRoad','kind','lm','tw']){
    assert.equal(readCollectors(data,{17612:{...b,[flag]:true}}).size,0);
  }
  assert.equal(readCollectors(data.slice(0,23),list).size,0);
  assert.equal(readCollectors(data.slice(0,6),list).size,0);
  new DataView(data).setUint8(0,0);
  assert.equal(readCollectors(data,list).size,0);
});

test('collector corners stay outside roof notches and back-to-back tilted units leave a gap',()=>{
  const notch=[[-5,-5],[5,-5],[5,5],[.55,5],[.55,.24],[.43,.24],[.43,5],[-5,5]];
  const m=roofRect(0,0,.01,.81,1.3);
  assert.ok(!roofFits(notch,m));
  assert.ok(roofFits(notch,roofRect(-.51,0,0,.81,1.3)));
  for(const t of [-.67,.215,1.2]){
    const r=roofRect(0,0,t,.8,1.3);
    const q=d=>roofRect(d*Math.cos(t),d*Math.sin(t),t,.8,1.3);
    assert.ok(roofSeparation(r,q(1.599))<0);
    assert.ok(roofSeparation(r,q(1.601))>0);
    assert.ok(roofSeparation(r,roofRect(0,0,t+1,.6,.2))<0);
  }
});
test('layout and rendering use the same stair and heater footprints, also on a split roof',()=>{
  const houses=Array.from({length:250},(_,i)=>{
    const pts=i%3?[[-8,-6],[9,-6],[9,7],[-3,7],[-3,2],[-8,2]]:small;
    const split=i%2?{ring:[[-7,-5],[6,-5],[6,1],[-7,1]]}:null;
    return {b:{i,pts,split,style:i%6,floors:3+i%5},h:14,A:186};
  });
  const {rooms,heaters}=homeRoofs(houses);
  assert.ok(rooms.length>210&&heaters.length>600);
  const placed=new Map();
  function place(i,rect){
    const b=houses[i].b,p=b.split?.ring||b.pts;
    assert.ok(roofFits(p,rect),String(i));
    if(!placed.has(i))placed.set(i,[]);
    for(const other of placed.get(i))assert.ok(roofSeparation(rect,other)>=0,String(i));
    placed.get(i).push(rect);
  }
  for(const [x,,y,s,a,,i] of rooms){
    const [w,d]=stairSpan(i,s);
    place(i,roofRect(x,y,a,w*.5+.184,d*.5+.184));
  }
  for(const [x,,y,a,,i] of heaters)place(i,roofRect(x,y,a,.803,1.283));
});
test('a detected pair wins over a synthetic cluster, outliers and duplicates are discarded',()=>{
  const b={i:741,pts:small,style:3,floors:6,
    collectors:[[0,0,0,219],[.5,0,.3,217],[200,8,0,206],[2.15,.31,.02,202]]};
  const {heaters}=homeRoofs([{b,h:21,A:400}]);
  assert.deepEqual(heaters.map(r=>r[4]),[219,202]);
});
test('context estimates leave reported dates, total heights and observed colours untouched',()=>{
  const blank={style:0,pts:small,flags:8,year:0,cx:3263,cy:-1200,floors:6,h:20};
  const list=Array.from({length:84},(_,i)=>({...blank,i}));
  list[0].observedPaint=[120,160,187];list[0].paint=list[0].observedPaint;
  list[1].kind='factory';list[2].nohome=true;list[3].lm='water tower';
  const roof=new Uint8Array(4*list.length);
  roof[19]=1;
  const s=ordinaryRoofs(list,roof,new Map([[5,[]]]));
  assert.ok(s.terraces>8&&s.terraces<69);
  assert.equal(list[0].observedPaint,list[0].paint);
  assert.ok(!list[1].contextHome&&!list[2].contextHome&&!list[3].contextHome);
  assert.ok(!list[4].top&&!list[5].top);
  for(const b of list){
    assert.equal(b.year,0);
    assert.equal(b.top?.y1??b.h,20);
    assert.equal(b.floors+(b.top?1:0),6);
    assert.equal(b.flags,8);
  }
});
