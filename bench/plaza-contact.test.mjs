import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createWild} from '../wild.js';

test('paving order never lifts a plaza visitor or a street animal', () => {
  const visitors=[], animals=[];
  const wild=createWild({
    cell:100, plazas:[{r:[[-24,-24,24,-24,24,24,-24,24]]}],
    cellOf:(x,y)=>x||y?{}:{cats:[[6,3,0,1,6]]},
    dry:()=>true, free:()=>true, seen:()=>true,
    onWalk:()=>false, market:()=>false,
    fauna:()=>({BIRD:{pigeon:[[0]],crow:[[0]]},add:(...a)=>animals.push(a)})
  });
  wild.gather(0,0);
  wild.still(1,0,0,(...a)=>visitors.push(a));
  wild.animals(0,{x:0,z:0},0);
  assert.ok(visitors.length>10);
  assert.ok(animals.some(([k])=>k==='catSit'||k==='catLoaf'));
  assert.ok(animals.some(([k])=>k==='crow'||k==='pigeon'));
  // Height of a type 9 plaza tile is zero in model space. flatLayer()
  // uses the old vertical offsets as a sorting key, not a coordinate.
  for(const [,,x,y,z] of visitors){
    assert.ok(Number.isFinite(x+y));
    assert.equal(z,0);
  }
  const index=JSON.parse(readFileSync(new URL('../mdl/fauna.json',import.meta.url)));
  const raw=readFileSync(new URL('../mdl/fauna.bin',import.meta.url));
  const bottom=new Map();
  for(const [k,,,z,,scale] of animals){
    if(!bottom.has(k)){
      const {o,v}=index[k];
      let lo=Infinity;
      for(let i=0;i<v;i++)lo=Math.min(lo,raw.readInt16LE(o+i*8+2)/4000);
      bottom.set(k,lo);
    }
    const y=z+scale*bottom.get(k);
    assert.ok(y>=-.0091 && y<=.002,k+' contacts paving at '+y);
  }
});
