import {test} from 'node:test';
import assert from 'node:assert/strict';
import {neighbourhoodWork,splitPath,widen} from '../pavement-paths.mjs';
import {neighborhood} from '../neighborhood.mjs';

test('subdivision preserves the walking line and the total population',()=>{
  const p=Array.from({length:150},(_,i)=>[i*2,3]);
  p.dist=Float64Array.from(p,([x])=>x);
  const out=splitPath(p,17);
  assert.equal(out.length,4);
  assert.equal(out.reduce((n,q)=>n+q.n,0),17);
  assert.equal(out.reduce((n,q)=>n+q.L,0),298);
  for(const [i,{bounds,p:part,L}] of out.entries()){
    if(i) assert.equal(part[0],out[i-1].p.at(-1));
    assert.equal(part.dist[0],0);
    assert.equal(part.dist.at(-1),L);
    assert.ok(bounds[0]===part[0][0]-3 && bounds[2]===part.at(-1)[0]+3);
  }
});

test('work respects its budget, starts at the camera and can change direction',()=>{
  let t=0,seen=[];
  const jobs=neighbourhoodWork(()=>t);
  const push=(d,n=1)=>({d,step(){t++;seen.push(d);return --n===0;}});
  jobs.set([push(1),push(5),push(2,5)]);
  jobs.next(3);
  assert.equal(jobs.pending,2);
  assert.deepEqual(seen,[1,2,2]);
  jobs.next(3);
  assert.equal(jobs.pending,1);
  jobs.set([push(3)]);jobs.next(2);
  assert.deepEqual(seen,[1,2,2,2,2,2,3]);
  assert.equal(jobs.pending,0);
});

test('admit a walking route only with both sides of a district boundary loaded',async()=>{
  const region=neighborhood(['0_0','1_0'],async()=>({plots:[],barriers:[]}),()=>{});
  assert.equal(region.contains(6,5,10,9),false);
  await region.update(100,100,30);
  assert.equal(region.contains(6,5,10,9),true);
  assert.equal(region.contains(955,5,967,9),false);
  await region.update(945,100,30);
  assert.equal(region.contains(955,5,967,9),true);
});


test('walkers can spread out again after a pinch point on either side',()=>{
  const f=(x,y)=>Math.abs(x-26)<1 && y>.12 || Math.abs(x-25)<.24 && y<-.52;
  const p=Array.from({length:44},(_,i)=>[i*2,0]);
  const reverse=p.slice().reverse();
  widen(p,f);
  widen(reverse,f);
  assert.ok(p.lo[13]===0 && p.hi[13]<=.5);
  for(const k of [0,5,21,32,43])assert.ok(p.lo[k]>1.8 && p.hi[k]>1.8);
  assert.deepEqual(reverse.lo,p.hi.slice().reverse());
  assert.deepEqual(reverse.hi,p.lo.slice().reverse());
});
