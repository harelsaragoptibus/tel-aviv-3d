import test from 'node:test';
import assert from 'node:assert/strict';
import { tileClass,tileMemory,putAway,restoreTile } from '../tile-memory.mjs';
import { shadeAt,coverIndex } from '../soil-cover.mjs';

function sample(size=16) {
  return {
    m:{visible:false,userData:{cls:Uint8Array.from({length:256},(_,i)=>(i*5)%12)}},
    texture:{image:{width:size,data:new Uint8Array(size*(size+128))},dispose(){ this.count=(this.count||0)+1; }},
    ready:true
  };
}
for (const n of [1024,2048]) test('retain exact labels and canopy with decoded raster discarded, '+n,()=>{
  const t=sample(n), c=t.m.userData.cls;
  const original=t.texture.image.data;
  for(let y=0;y<258;y++)for(let x=0;x<258;x++)original[coverIndex(n,x,y)]=(x+13*y)%256;
  t.m.visible=true;
  assert.equal(putAway(t),false);
  t.m.visible=false;
  assert.equal(putAway(t),true);
  assert.equal(putAway(t),false);
  assert.equal(t.texture.count,1);
  assert.equal(t.texture.image.data,null);
  assert.notEqual(t.tail.buffer,original.buffer);
  for(let i=0;i<c.length;i++)assert.equal(tileClass(t,i),c[i]);
  for(let x=0;x<=1024;x+=8) for(let y=0;y<=1024;y+=8){
    assert.equal(shadeAt(original,n,x,y),shadeAt(t.tail,n,x,y,n*n));
  }
  const mesh=t.m;
  t.wanted=true;
  restoreTile(t,c,original);
  assert.equal(t.texture.image.data,original);
  assert.ok(t.texture.needsUpdate&&t.m.visible);
  assert.equal(t.m,mesh);
  assert.equal(t.tail,null);
  for(let i=0;i<c.length;i++)assert.equal(tileClass(t,i),c[i]);
});

for(const mobile of [true,false])test('out-and-back cross-city tour reloads from memory, '+mobile,()=>{
  const tiles=new Map(), keys=Array.from({length:64},(_,i)=>i+'_0');
  const cache=tileMemory(keys,tiles,mobile,1024,key=>{
    const t=tiles.get(key);
    if(!t.m)Object.assign(t,sample());
    else {
      const prior=t.m;
      const fresh=sample();
      restoreTile(t,fresh.m.userData.cls,fresh.texture.image.data);
      assert.equal(prior,t.m);
    }
    cache.complete(t);
  });
  for(let i of [...keys,...keys.slice().reverse()]){
    const x=Number(i.split('_')[0])*1024+512;
    for(let j=0;j<3;j++)cache.tick(x,512,18);
    assert.ok(tiles.get(i).m.visible);
    assert.ok(tiles.get(i).ready);
    assert.equal(tileClass(tiles.get('0_0'),17),1);
  }
  const {limit,ready,retired,restored,pending}=cache.stats();
  assert.ok(ready<=limit+1);
  assert.ok(retired>0 && restored>0);
  assert.equal(pending,0);
  assert.ok(cache.revision()>0);
});

test('a jump keeps at most two fetches and never promotes a late arrival outside the view',()=>{
  const tiles=new Map(), jobs=[];
  const cache=tileMemory(['0_0','5_0','8_0'],tiles,false,1024,k=>jobs.push(k));
  for(const x of [20,5200,8300])cache.tick(x,0,0);
  assert.equal(jobs.length,2);
  const t=Object.assign(tiles.get(jobs[0]),sample());
  cache.complete(t);
  assert.equal(t.m.visible,false);
  assert.equal(cache.revision(),0);
  cache.tick(8300,0,0);
  assert.equal(jobs.at(-1),'8_0');
});
