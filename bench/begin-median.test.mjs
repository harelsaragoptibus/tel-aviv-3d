import test from 'node:test';
import assert from 'node:assert/strict';
import { beginMedian,dividerGaps } from '../begin-median.mjs';

test('Begin has two continuous kerbs between, and gaps at, its junctions',()=>{
  const k=new Map([[473,{l:new Uint8Array(24).fill(100),m:24}],[14570,{m:18}]]);
  const source=k.get(473).l;
  assert.ok(beginMedian(k));
  assert.equal(source[8],100);
  const {median}=k.get(473);
  for(let s=40;s<168;s+=.25){
    assert.ok(Math.abs(median(s)-median(s+.25))<.016);
  }
  assert.deepEqual(dividerGaps(473,1,[[8,135.5],[135.5,171],[183,184]]),[[8,40],[168,171],[183,184]]);
  assert.deepEqual(dividerGaps(14570,-1,[[0,127.5],[127.5,149.5]]),[[0,20],[144,149.5]]);
  assert.deepEqual(dividerGaps(473,-1,[[8,135.5]]),[[8,135.5]]);
  // Separations between nominal asphalt edges at the centre of each
  // 8 m section, from the two mapped centrelines including the east gutter.
  const gap=[1.26,1.55,1.87,2.18,2.50,2.82,3.14,3.46,3.65,3.80,3.94,4.06,3.93,3.75,3.29,2.84];
  for(const [i,d] of gap.entries()){
    const w=d-k.get(473).l[5+i]/20;
    assert.ok(w>1 && w<1.85, 'divider at '+(44+8*i)+'m has width '+w);
  }
});
