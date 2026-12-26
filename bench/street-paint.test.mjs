import test from 'node:test';
import assert from 'node:assert/strict';
import {area, markingPlan, ownership, rectangle} from '../street-paint.mjs';

function strip(y) {
  return [[0,y,0,0],[0,y+.27,0,.27],[8,y+.27,8,.27],[8,y,8,0]];
}
const size = parts => parts.reduce((sum,p) => sum+Math.abs(area(p)),0);

test('identical stones belong to the lower road ID in either input order', () => {
  for (const ids of [[7,3],[3,7]]) {
    const plan = ownership();
    for (const id of ids) plan.claim(id,id,strip(0));
    const cuts = plan.finish();
    assert.deepEqual(cuts.get(7),[]);
    assert.equal(cuts.has(3),false);
  }
});

test('only the shared portion is cut, by distance to the measured edge', () => {
  const plan = ownership();
  plan.claim(1,1,strip(0));
  plan.claim(2,2,strip(.2));
  plan.claim(3,3,strip(1));
  const cuts = plan.finish();
  assert.ok(Math.abs(size(cuts.get(1))-1.6)<1e-9);
  assert.equal(cuts.has(2),false);
  assert.equal(cuts.has(3),false);
  for (const p of cuts.get(1).flat()) assert.ok(Math.abs(p[0]-p[2])<1e-9);
});

test('a long line crossing a stop bar keeps both clear ends', () => {
  const paint = markingPlan(new Map());
  paint.block(rectangle(0,0,0,1,7,.4),'stop');
  const layer = {pos:[],idx:[],n:0};
  paint.dash(layer,0,0,1,0,40,.14);
  assert.equal(layer.idx.length,12);
  assert.equal(layer.pos[0],-20);
  assert.ok(layer.pos[3]<-.2 && layer.pos[12]>.2);
  assert.equal(layer.pos[15],20);
});
