import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createCarmel} from '../carmel.js';
import {StreetSolids} from '../street-solids.mjs';
import {marketRow,blockCanvas} from '../market-row.mjs';

test('Carmel leaves the forecourt and the crossings open',()=>{
  for (const s of [14,23,30,80,179,249,359,425])assert.equal(marketRow(s,1,.1),null);
  assert.equal(marketRow(34,-1,.1).kind,'hats');
  assert.equal(marketRow(34,1,.38).kind,'cloth');
});

for (const low of [false,true])test('Carmel '+(low?'phone':'desktop')+' has supported lights, hanging stock and clear passage',async ()=>{
  const ctx={lowq:low,world:new T.Group(),Lit:T.MeshStandardMaterial,
    yieldBatch:async()=>{},trees:()=>[],inside:()=>false};
  const bins=[];
  class Bin extends StreetSolids{
    done(){this.seal();bins.push(this);}
  }
  const walk=(p,step,fn)=>{
    for(let s=step/2;s<436;s+=step)fn(-2171-.74*s,-1957.5-.6726*s,-2.402,s);
  };
  let active=true;
  const k={Bin,C:c=>new T.Color(c),free:()=>true,ctx,log:{},walk,
    named:()=>[{pts:[]}],market:()=>active,solid:()=>{}};
  const prior=globalThis.document;
  globalThis.document={createElement:()=>({getContext:()=>({fillText(){},fillRect(){}})})};
  try{
    const m=await createCarmel(k);
    assert.ok(k.log.carmel>=233 && k.log.carmel<323);
    for(const b of bins)for(const a of [b.colors,b.points,b.normals])assert.ok(a.every(Number.isFinite));
    const lights=m.stalls.filter(s=>s.fixture);
    assert.ok(lights.length>=70);
    for (const s of lights) {
      const [x,y,z]=s.fixture;
      assert.ok(z>2.28 && Math.abs(Math.hypot(x-s.x,y-s.y)-.92)<.001);
    }
    for (const s of m.stalls)for (const [x,y] of s.buyers) {
      const gx=x-s.x, gy=y-s.y;
      assert.ok(gx*s.nx+gy*s.ny<=-1.03);
      assert.ok(Math.abs(gx*Math.cos(s.a)+gy*Math.sin(s.a))<.81);
    }
    const [first]=m.stalls;
    m.near(first.x,first.y,true);
    const visible=()=>ctx.world.children.filter(o=>o.visible && o.count);
    assert.ok(visible().length>=5);
    for (const obj of visible()){
      const g=obj.geometry;
      for (const a of Object.values(g.attributes))assert.ok(a.array.every(Number.isFinite));
      assert.ok(obj.instanceMatrix.array.every(Number.isFinite));
      assert.ok(obj.count<=obj.instanceMatrix.count);
    }
    active=false;
    m.near(first.x,first.y,true);
    assert.equal(visible().length,0);
  } finally {if(prior===undefined)delete globalThis.document;else globalThis.document=prior;}
});


test('a tree at the centre seam and a tree behind a fixture each require a gap',()=>{
  for(const sd of [-1,1]){
    const roof=p=>blockCanvas(1,3,0,sd,3.2,()=>[p]);
    assert.equal(roof([1.9,3+sd*.32]),true);
    assert.equal(roof([1,3+sd*4.12]),true);
    assert.equal(roof([1,3-1.4*sd]),false);
    assert.equal(roof([3,3]),false);
  }
});
