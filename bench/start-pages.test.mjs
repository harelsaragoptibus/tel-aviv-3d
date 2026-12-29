import {startPages} from '../start-pages.mjs';
import test from 'node:test';
import {strict as assert} from 'node:assert';

function room(kind,i) {
 return {key:i,...(kind ? {mesh:{userData:{kind}}} : {})};
}
const pages=Array.from({length:48},(_,i)=>room(i<20?null:i<40?'building':'grounds',i));
const workers=Array.from({length:3},(_,i)=>({available:true,i}));
function pull({queue}){return queue.pages[queue.next++]}
test('workers start with walls and local work starts without waiting for them',()=>{
 const lanes=startPages(pages,workers);
 assert.deepEqual(lanes.map(pull).map(p=>p.key),[20,21,22,0,1,2]);
 assert.equal(lanes.length,6);
 assert.equal(new Set(lanes.map(x=>x.queue)).size,2);
 assert.equal(lanes.filter(x=>x.worker).length,3);
});
test('lanes cannot overlap on one worker or publish a duplicate',async()=>{
 for(const size of [1,2,3]){
  const used=new Set(),seen=new Set();
  const serial=[],local=[];
  await Promise.all(startPages(pages,workers.slice(0,size)).map(async job=>{
   const {worker,queue}=job;
   while(queue.next<queue.pages.length){
    const p=pull(job);
    if(worker){assert(!used.has(worker));used.add(worker);serial.push(p.key)}
    else local.push(p.key);
    for(let k=0;k<p.key%4;k++)await Promise.resolve();
    if(worker)used.delete(worker);
    assert(!seen.has(p));seen.add(p);
   }
  }));
  assert.equal(used.size,0);assert.equal(seen.size,pages.length);
  for(const list of [serial,local])assert.deepEqual(list,list.slice().sort((a,b)=>a-b));
  assert.equal(serial.length,20);assert.equal(local.length,28);
 }
});
test('fallback warm calls retain the original queue and worker references',()=>{
 const broken={available:false};
 for(const lanes of [[null],[broken],[null,broken]]){
  const jobs=startPages(pages,lanes);
  assert.deepEqual(jobs.map(j=>j.worker),lanes);
  assert.strictEqual(jobs[0].queue.pages,pages);
 }
 for(const source of [[],pages.slice(0,20),pages.slice(20,40)]){
  const jobs=startPages(source,workers);
  assert.strictEqual(jobs[0].queue.pages,source);
  assert.deepEqual(jobs.map(j=>j.worker),workers);
 }
 const jobs=startPages(pages,[broken,workers[0]]);
 assert.deepEqual(jobs.filter(j=>!!j.worker).map(j=>j.worker),[workers[0]]);
});
