import test from 'node:test';
import assert from 'node:assert/strict';
import {dateOfService,operatorFallback,routeSupplement} from '../route-supplement.mjs';

test('route dates and local operator labels do not depend on the viewer time zone',()=>{
  assert.equal(dateOfService(Date.UTC(2026,5,30,21,5)),'2026-07-01');
  assert.equal(dateOfService(Date.UTC(2026,11,31,21,5)),'2026-12-31');
  assert.equal(dateOfService(Date.UTC(2026,11,31,22,5)),'2027-01-01');
  const agencies={3:{he:'אגד',en:''}};
  assert.deepEqual(operatorFallback(3,agencies,{'אגד':'Egged'}),{op:'אגד',opEn:'Egged'});
  assert.deepEqual(operatorFallback(99,agencies,{}),{});
});
test('in-flight duplicates share one request and malformed responses back off',async()=>{
  let stamp=0,calls=0,count=0;
  const finish=()=>count++;
  const lookup=routeSupplement(async rows=>{
    calls++;
    assert.deepEqual(rows,['42']);
    if(calls===1)throw Error('offline');
    if(calls===2)return {detail:'busy'};
    return [null,{line_ref:9,route_short_name:'22'}, {line_ref:42,route_short_name:'4A',route_long_name:'a-b<->c-d'}];
  },()=>stamp);
  const update=()=>lookup.refresh(['42',42,undefined],'2026-12-13',finish);
  await Promise.all([update(),update(),update()]);
  await update();assert.equal(calls,1);
  stamp=15000;await update();stamp+=29000;await update();assert.equal(calls,2);
  stamp+=1000;await update();
  assert.equal(count,1);
  assert.deepEqual(lookup.get('42'),{line:'4A',to:'c',ends:['a','c']});
  assert.equal(lookup.get(9),undefined);
  await update();assert.equal(calls,3);
});
test('stale responses cannot change the next service day',async()=>{
  let resolve,callbacks=0;
  const first=new Promise(r=>{resolve=r});
  const service=routeSupplement((group,date)=>date==='a'?first:[{line_ref:1,route_short_name:25}]);
  const update=d=>service.refresh([1],d,()=>callbacks++);
  const pending=update('a');
  await update('b');
  resolve([{line_ref:1,route_short_name:22}]);await pending;
  assert.equal(service.get(1).line,'25');
  assert.equal(callbacks,1);
});
test('requests remain bounded and a missing line number never becomes NaN on the sign',async()=>{
  const sizes=[],refs=Array.from({length:165},(_,i)=>i+4);
  const q=routeSupplement(async g=>{
    sizes.push(g.length);
    return g.map(line_ref=>({line_ref,agency_name:'Agency',route_short_name:'NaN',route_long_name:'A<->B'}));
  });
  await q.refresh(refs,'a',()=>{});
  assert.deepEqual(sizes,[80,80,5]);
  assert.deepEqual(q.get(168),{op:'Agency',ends:['A','B'],to:'B'});
});
