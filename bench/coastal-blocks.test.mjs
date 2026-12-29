import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyTowers, Kit, skinTable } from '../towers.js';
import { coastalBlocks, COURT, courtX, courtY, buildCourt } from '../coastal-blocks.mjs';

import {kaufmannBlocks,hotelLevels,hotelDetails,hotelUV,kauDeck} from '../kaufmann.mjs';
import {beachSeats} from '../hotel-terrace.mjs';
import {roofRect,roofSeparation,edgeD,inPoly} from '../roof-layout.mjs';

function sample(){
  const src=JSON.parse(readFileSync('tw.json','utf8'));
  const ids=new Set([...kauDeck.flatMap(q=>q.anchor),38159,41689,9194,37879,19875,40960,38223,38044,41229,42729,42443,41183]);
  const t={skins:src.skins,towers:src.towers.filter(o=>ids.has(o.i))};
  const data=Buffer.from(readFileSync('buildings.b64.txt','utf8'),'base64');
  const list=[], count=data.readUInt32LE(0);
  let cursor=8+count*12;
  for(let i=0;i<count;i++){
    const n=data.readUInt16LE(8+12*i+4);
    if(ids.has(i)){
      const pts=Array.from({length:n},(_,k)=>[data.readInt16LE(cursor+4*k)/4,data.readInt16LE(cursor+4*k+2)/4]);
      const mean=j=>pts.reduce((a,p)=>a+p[j],0)/n;
      list[i]={i,pts,cx:mean(0),cy:mean(1)};
    }
    cursor+=n*4;
  }
  coastalBlocks(t);
  kaufmannBlocks(t);
  const tab=skinTable(t);
  applyTowers(t,list,[],tab);
  return {list,tab};
}

test('Geula keeps two unequal wings and a real opening above their shared lobby',()=>{
  const {list,tab}=sample(), g=list[37879];
  const wings=g.vols.filter(v=>v.y0===5.2);
  assert.equal(wings.length,2);
  const [west,east]=wings;
  const axis=([x,y])=>x*Math.cos(-17*Math.PI/180)+y*Math.sin(-17*Math.PI/180);
  assert.ok(Math.min(...east.pts.map(axis))-Math.max(...west.pts.map(axis))>7);
  assert.ok(Math.abs((east.y1-west.y1)-4*3.54)<.01);
  assert.ok(Math.abs(Math.max(...g.vols.map(v=>v.y1))-54.2)<.1);
  assert.ok(list[19875].vols.some(v=>v.p1 && v.p1.length===v.pts.length));
  const p=list[41689].vols[1];
  assert.equal(p.skE.length,4);
  const q=p.skE.findIndex(k=>tab.real(k).p>.62);
  assert.ok(q>=0 && p.pts[q][0]>list[41689].cx+9);
});

test('the canopy clears HaRav Kook parking bays, the garage arc and the corner rooms',()=>{
  const {list}=sample(), angle=-17.5*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
  for(const u of courtX)for(const v of courtY){
    const x=COURT.cx+u*c-v*s,y=COURT.cy+u*s+v*c;
    const dx=92.75,dy=-31;
    const kerb=Math.abs((x+2745)*dy-(y+1737.5)*dx)/Math.hypot(dx,dy)-8.25;
    assert.ok(kerb>.56,`parking clearance ${kerb}`);
    for(const i of [9194,38159]){
      const b=list[i];
      let inside=false;
      for(let j=0;j<b.pts.length;j++){
        const [a,h]=b.pts[j],[d,k]=b.pts[(j+1)%b.pts.length];
        if((h>y)!==(k>y)&&x<a+(d-a)*(y-h)/(k-h))inside=!inside;
        const t=Math.max(0,Math.min(1,((x-a)*(d-a)+(y-h)*(k-h))/((d-a)**2+(k-h)**2)));
        assert.ok(Math.hypot(x-a-t*(d-a),y-h-t*(k-h))>.49);
      }
      assert.equal(inside,false);
    }
  }
});

test('coastal detail keeps both pools and glass on phones with less geometry',()=>{
  const {list}=sample(), costs=[];
  for(const lowq of [false,true]){
    const kits=buildCourt({list,lowq,Kit});
    let size=0;
    for(const kit of kits){
      assert.ok(kit.P.length>0 && kit.P.length===kit.C.length);
      assert.ok(kit.P.every(Number.isFinite));
      size+=kit.P.length/9;
    }
    costs.push(size);
  }
  assert.ok(costs[1]<costs[0]*.8);
});


test('Opera arcade, main shaft and side wing have one connected vertical profile',()=>{
  const {list}=sample();
  const deck=list[42443].vols, wing=list[41183].vols, tower=list[42729].vols;
  assert.equal(Math.max(...deck.map(v=>v.y1)),14);
  assert.equal(Math.min(...tower.map(v=>v.y0)),14);
  assert.equal(Math.min(...wing.map(v=>v.y0)),14);
  assert.equal(Math.max(...tower.map(v=>v.y1)),82);
  assert.ok(Math.abs(Math.max(...wing.map(v=>v.y1))-42.8)<.001);
  const axis=p=> (p[0]+2603.9375)*Math.cos(-17*Math.PI/180)+(p[1]+1489.625)*Math.sin(-17*Math.PI/180);
  const steps=tower.filter(v=>v.y0>=42.79 && v.y1<=68.41);
  assert.equal(steps.length,8);
  let previous=-33.5;
  for(const v of steps){
    const left=Math.min(...v.pts.map(axis));
    assert.ok(Math.abs(left-previous-3.2)<.01);
    previous=left;
  }
  assert.ok(wing.slice(1).every((v,i)=>Math.abs(v.y0-wing[i].y1)<1e-5));
});

test('David towers retain the separate entrance drum, hotel recess and connecting terrace',()=>{
  const {list}=sample();
  const h=list[40960],r=list[38223];
  assert.equal(h.floors,34);
  assert.ok(h.vols.some(v=>v.y0===70.4 && v.y1===83.24));
  assert.equal(Math.max(...r.vols.map(v=>v.y1)),134.6);
  assert.equal(r.vols.filter(v=>v.pts.length===40).length,1);
  assert.equal(list[38044].h,11.2);
  assert.equal(list[41229].h,10.7);
});


test('the Kaufmann pools, stepped wings and tower shells share podium datum',()=>{
  const {list}=sample();
  list[42728].hl=.681; list[31666].hl=.178;
  hotelLevels(list);
  const areas=JSON.parse(readFileSync('areas.json','utf8'));
  for(const {pool,base,i,anchor} of kauDeck){
    assert.equal(list[i].h,base);
    for(const j of anchor)assert.equal(list[j].hl,list[i].hl);
    const r=areas[pool].r[0];
    const water=r.filter((_,j)=>j%2===0).map((x,j)=>hotelUV([x,r[2*j+1]]));
    const {seats,shade}=beachSeats(i===42728,water);
    assert.ok(seats.length>=40 && shade.length>=10);
    const used=[];
    for(const [x,y,a] of seats){
      const q=roofRect(x,y,a,1.01,.425);
      assert.ok(used.every(b=>roofSeparation(q,b)>0));
      assert.ok(!inPoly(x,y,water)&&edgeD(x,y,water)>1.34);
      used.push(q);
    }
    for(const [j,[x,y]] of shade.entries()){
      assert.ok(used.every(b=>roofSeparation(roofRect(x,y,0,.119,.119),b)>0));
      assert.ok(shade.slice(0,j).every(([u,v])=>Math.hypot(x-u,y-v)>3.72));
    }
  }
  assert.equal(list[42727].vols.filter(v=>v.y0>=6.6&&v.y1<28).length,12);
  assert.equal(list[41227].floors,18);
});

test('Kaufmann pool and terrace geometry stays aligned across detail levels',()=>{
  const {list}=sample();
  list[42728].hl=.28; list[31666].hl=.14;
  hotelLevels(list);
  const areas=JSON.parse(readFileSync('areas.json','utf8'));
  const seat=(g,lifts)=>{
    assert.equal(lifts.length,g.attributes.position.count);
    assert.ok(lifts.every(h=>h===.28||h===.14));
    return g;
  };
  let desktop=null;
  for(const lowq of [false,true]){
    const [solid,glass,water]=hotelDetails({list,areas,Kit,lowq,seat});
    let cost=0;
    for(const g of [solid,glass,water]){
      assert.ok(g.attributes.position.count>0);
      assert.equal(g.attributes.position.count,g.attributes.color.count);
      for(const a of Object.values(g.attributes))assert.ok(a.array.every(Number.isFinite));
      cost+=g.attributes.position.count/3;
    }
    const finishes=solid.attributes.aCourt;
    assert.equal(finishes.count,solid.attributes.position.count);
    assert.deepEqual([...new Set(finishes.array)].sort(),[0,1,2]);
    assert.ok(cost<(lowq?24000:38000));
    const pos=water.attributes.position.array;
    const levels=Array.from({length:pos.length/3},(_,j)=>pos[3*j+1]);
    for(const z of [6.6+.09+.197,3.6+.09+.141]){
      assert.ok(levels.some(y=>Math.abs(z-y)<.0001));
    }
    if(desktop)assert.deepEqual(pos,desktop);
    else desktop=pos;
  }
});
