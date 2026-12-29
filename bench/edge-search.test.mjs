import test from 'node:test';
import assert from 'node:assert/strict';
import {edgeSearch} from '../edge-search.mjs';

test('one matching road for each edge, including endpoints, ties, and zero length',()=>{
  const egrid=new Map([[0,[1,0,2]],[-100003,[2,1]],[1,[0,1,2]]]);
  const edges=edgeSearch({gx:[-8,8,0,0],gy:[0,0,-8,8],ea:[0,2,3],eb:[1,3,3],egrid,cell:40});
  const rows=edges(0,0,8);
  assert.deepEqual(rows.map(p=>[p.e,p.px,p.py,p.d,p.t]),[[2,0,8,8,0],[1,0,0,0,.5],[0,0,0,0,.5]]);
  assert.deepEqual(edges(.5,.25,.25).map(p=>p.e),[0]);
  assert.equal(edges(0,0,0).length,2);
  assert.deepEqual(edges(-8,0,15).find(p=>p.e===0),{e:0,px:-8,py:0,d:0,t:0,dx:1,dy:0});
  assert.deepEqual(edges(0,0,8),rows);
});
