import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {hillAt,hillBlock,raised} from '../hill.js';
import {X,Y,C,W,H,STEP} from '../spiegel-profile.mjs';
import {broadAt} from '../city-field.mjs';
import {setLevel,level} from '../level.js';
import {Kit,skinTable,applyTowers} from '../towers.js';
import {tower,terrace,conference,deckRim,poolShape,hotelRow,gardenRow,balconyPlan,spiegelSeat,spiegelBlocks} from '../spiegel-hotel.mjs';
import {spiegelDetails,deckFurniture} from '../spiegel-details.mjs';
import {roofRect,roofFits,roofSeparation,edgeD,inPoly,area} from '../roof-layout.mjs';
const areas=JSON.parse(readFileSync('areas.json','utf8'));
const water=poolShape(areas);
test('the survey ridge above the promenade stays off the beach and has continuous normals',()=>{
  setLevel(JSON.parse(readFileSync('coast.json','utf8')).low);
  const grid=hillBlock(),out=[];
  let peak=0,raisedKnots=0;
  for(let j=0;j<H-2;j++)for(let i=0;i<W-2;i++){
    const k=84*140+j*W+i;
    const at=m=>((grid[m>>2]>>>((m&3)*8))&255)*STEP;
    const mean=(at(k)+at(k+1)+at(k+W)+at(k+W+1))*.25;
    const x=X+(i+.5)*C,y=Y+(j+.5)*C;
    const h=hillAt(x,y,out);
    assert.ok(Math.abs(broadAt(x,y)+mean-h)<1e-7);
    if(mean>0){
      assert.ok(raised(x-.01,y-.01,x+.01,y+.01));
      raisedKnots++;
    }
    const e=.002;
    const dx=(hillAt(x+e,y)-hillAt(x-e,y))/(2*e);
    const dy=(hillAt(x,y+e)-hillAt(x,y-e))/(2*e);
    assert.ok(Math.hypot(dx-out[1],dy-out[2])<.000022);
    peak=Math.max(peak,Math.hypot(out[1],out[2]));
  }
  assert.ok(peak<.35&&raisedKnots>1200);
  for(let y=Y;y<Y+C*H;y+=3)for(let x=X;x< -1974;x+=3){
    if(level(x,y)<-.01)assert.equal(hillAt(x,y),broadAt(x,y));
  }
});
test('the podium rises from the lower walk and retains the measured tower height',()=>{
  assert.ok(hillAt(-2141,182)>8&&hillAt(-2250,90)<.02);
  assert.ok(hillAt(-2123,352)>8);
  assert.ok(hillAt(-1969,688)<1.4);
  const T={towers:[],skins:{}};
  spiegelBlocks(T);
  const list=[];
  for(const i of [tower,terrace,conference])list[i]={i,pts:[[0,0],[1,0],[1,1],[0,1]],hl:i===tower?5.4:6};
  const all=applyTowers(T,list,[],skinTable(T));
  assert.equal(all.length,3);
  const b=list[tower];
  assert.equal(b.floors,15);
  assert.equal(b.h,69.04);
  for(const v of b.vols){
    assert.ok(v.y0<v.y1&&v.y1<=b.h);
    assert.ok(area(v.pts)>0);
  }
  spiegelSeat(list,hillAt);
  assert.ok(b.hl>8.88);
  assert.equal(b.hl,list[terrace].hl);assert.equal(b.hl,list[conference].hl);
  for(const sign of [-1,1]){
    for(let i=0;i<(sign===1?23:24);i++){
      const q=balconyPlan(sign,i);
      if(!q){assert.ok(sign===1&&i>=5&&i<=7);continue;}
      assert.ok(sign*(q.a-q.back)>.78&&sign*(q.b-q.back)>1.97);
      const [x,y]=gardenRow(...hotelRow(q.x,q.back));
      assert.ok(Math.hypot(x-q.x,y-q.back)<1e-6);
    }
  }
  for(const lowq of [true,false]){
    const meshes=spiegelDetails({areas,Kit,list,lowq,terrain:hillAt});
    let count=0;
    for(const g of meshes){
      const {position,aLift}=g.attributes;
      assert.ok(position.array.every(Number.isFinite));
      assert.ok(aLift.array.every(h=>Math.abs(h-b.hl)<1e-5));
      count+=position.count/3;
    }
    assert.ok(count<(lowq?16000:32500));
    const g=meshes[2].attributes.position;
    let high=-Infinity;
    for(let i=0;i<g.count;i++)high=Math.max(high,g.getY(i));
    for(const [x,y] of water){
      const [u,v]=hotelRow(x,y);
      assert.ok(inPoly(x,y,deckRim));
      assert.ok(hillAt(u,v)<b.hl+high);
      assert.ok(Array.from({length:g.count},(_,i)=>i).some(i=>Math.hypot(g.getX(i)-u,g.getZ(i)+v)<.001&&Math.abs(g.getY(i)-high)<.001));
    }
  }
});
test('staggered deck chairs and shade poles never share a footprint or cover the pool',()=>{
  const {chairs,umbrellas}=deckFurniture();
  const solids=[];
  for(const [x,y,a] of chairs)solids.push(roofRect(x,y,a,.949,.411));
  for(const [x,y] of umbrellas)solids.push(roofRect(x,y,0,.167,.167));
  for(const [i,r] of solids.entries()){
    assert.ok(roofFits(deckRim,r));
    assert.ok(!inPoly(r.x,r.y,water)&&edgeD(r.x,r.y,water)>1.24);
    for(const s of solids.slice(i+1))assert.ok(roofSeparation(r,s)>.003);
  }
  for(const [i,[x,y]] of umbrellas.entries())for(const [u,v] of umbrellas.slice(i+1)){
    assert.ok(Math.hypot(u-x,v-y)>3.69);
  }
});
