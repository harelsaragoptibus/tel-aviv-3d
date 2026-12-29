import test from 'node:test';
import assert from 'node:assert/strict';
import {fairPaint} from '../street-section.mjs';
test('paint bend fits the original lane and retains both ends',()=>{
 const p=[[0,0],[5,1],[10,0]],q=fairPaint(p);
 assert.deepEqual([q[0],q.at(-1)],[p[0],p[2]]);
 assert.ok(q.length>p.length);assert.ok(q[3][1]>.8&&q[3][1]<1);
});

import {crossings} from '../street-section.mjs';
test('zebras stay clear out to the tactile paving on both sides',()=>{
 const c=crossings();c.add(-1850,-1092,0,1,3,4,6);
 assert.ok(c.has(-1844,-1092));assert.ok(c.has(-1855,-1091));
 assert.equal(c.has(-1856,-1092),false);assert.equal(c.has(-1850,-1089),false);
});
