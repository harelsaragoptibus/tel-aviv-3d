import test from 'node:test';
import assert from 'node:assert/strict';
import { houseTone, prepareHouses, raiseHouses, zoneOf } from '../houses.js';

const house = (o) => ({ i: 1, style: 5, floors: 2, h: 7, year: 2010, cx: -1700, cy: -300, pts: [[0, 0], [16, 0], [16, 10], [0, 10]], doors: [{ e: 0, c: 3 }], ...o });
test('a low new house gets ordinary windows, its door stays at the same place on the wall, and the label keeps its age', () => {
  const b = house(), before = 3.5 / 4; assert.equal(prepareHouses([b], () => null), 1);
  assert.equal(b.style, 3); assert.equal(b.era, 5); const n = Math.floor(16 / 3.4 + .35); assert.ok(Math.abs((b.doors[0].c + .5) / n - before) < 1 / n);
});
test('tall, listed, named and working buildings keep their style', () => {
  const L = [house({ floors: 6, h: 20 }), house({ listed: {} }), house({ lm: 'x' }), house({ kind: 'office' })]; assert.equal(prepareHouses(L, () => null), 0);
});
test('tones are pale, repeatable and inside the range of a byte', () => {
  for (let i = 0; i < 400; i++) { const r = (k) => { const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s); }, b = house({ i, style: 1 + i % 5, cx: -4000 + i * 20, cy: -5000 + i * 20 }), c = houseTone(b, r, i % 7 === 0); assert.deepEqual(c, houseTone(b, r, i % 7 === 0)); for (const v of c) assert.ok(v >= 0 && v <= 253); assert.ok((c[0] + c[1] + c[2]) / 3 > 105); }
  assert.equal(zoneOf(-2600, -2900), 'neve');
});
test('measured heights only raise plain records', () => {
  const list = []; list[41532] = { pts: [[0, 0]], h: 4.3, floors: 1, style: 7, cx: -1866, cy: 1123 }; const n = raiseHouses(list); assert.equal(n.halls, 1); assert.equal(list[41532].h, 9); assert.equal(raiseHouses(list).halls, 0);
});
