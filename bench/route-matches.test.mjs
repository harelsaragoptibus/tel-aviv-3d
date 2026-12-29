import {test} from 'node:test';
import assert from 'node:assert/strict';
import {packMatches,packRoute,matchReader} from '../route-matches.mjs';

const graph={gx:Float32Array.of(0,4,7),gy:Float32Array.of(0,0,4),
  ea:Uint32Array.of(0,1), eb:Uint32Array.of(1,2),ed:Uint8Array.of(1,1)};
const S={index:0,len:13,pts:[[0,1],[13,1]]};
const point=(_,s)=>[s,1];

test('the packed decisions retain projecting, end clamping and unmatched spans',()=>{
  const rows=[packRoute(S,[0,0,1,-1,-1])];
  const read=matchReader(packMatches(graph,rows),graph,point);
  const route=read(S);
  assert.deepEqual(route.cum,[0,4,8,12,13]);
  assert.deepEqual(route.pts,[[0,0],[4,0],[4+3*16/25,4*16/25],[12,1],[13,1]]);
  assert.equal(read({...S,index:2}),null);
  assert.equal(read({...S,pts:[[0,1],[13,2]]}),null);
});
test('a changed graph or partial table must use the original matcher',()=>{
  const packed=packMatches(graph,[packRoute(S,[0,0,1,-1,-1])]);
  assert.equal(matchReader(packed,{...graph,ea:Uint32Array.of(1,2)},point),null);
  assert.equal(matchReader(packed.subarray(0,packed.length-1),graph,point),null);
  assert.throws(()=>packRoute(S,[1,-1]),/Incomplete/);
});
test('long unmatched legs may cross multiple packed runs',()=>{
  const far={...S,len:40000};
  const row=packRoute(far,Array(10001).fill(-1));
  assert.equal(row.length,4);
  const read=matchReader(packMatches(graph,[row]),graph,point);
  assert.deepEqual(read(far).pts.at(-1),[40000,1]);
});
