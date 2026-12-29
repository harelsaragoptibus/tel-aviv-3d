import test from 'node:test';
import assert from 'node:assert/strict';
import { bare, withBare, weigh, arrange, goodView, placeOf, PLACES, openAtView } from '../find.js';

test('words for the kind of way do not have to match', () => {
  assert.equal(bare('שדרות רוטשילד 10'), 'רוטשילד 10');
  assert.equal(bare('derech begin 5'), 'begin 5');
  assert.equal(bare('שדרות'), 'שדרות', 'a query of such a word alone stays');
  assert.deepEqual(withBare(['כיכר דיזנגופ', '']), ['כיכר דיזנגופ', 'דיזנגופ']);
});
test('a place stands before the stops of its name, a number before both', () => {
  const none = { digits: false, long: true, stop: false, street: false }, place = { k: 'place', star: {}, he: 'a' }, stop = { k: 'stop', he: 'a' }, line = { k: 'line', he: '5' };
  assert.equal(arrange([[weigh(stop, 100, none), stop], [weigh(place, 80, none), place]])[0], place);
  assert.equal(arrange([[weigh(stop, 100, none), stop], [weigh(place, 80, none), place]]).length, 2, 'the stop is still found');
  const num = { ...none, digits: true, long: false }; assert.equal(arrange([[weigh(place, 80, num), { k: 'place', he: '5b' }], [weigh(line, 100, num), line]])[0], line);
  assert.equal(arrange([[weigh(stop, 100, { ...none, stop: true }), stop], [weigh(place, 90, none), place]])[0], stop);
});
test('the eye stands where nothing hides the target', () => {
  const wall = (x, y) => (y < -10 && y > -20 ? 60 : 0), v = goodView({ x: 0, y: 0, dist: 90, sun: [0, -1], blocks: wall });
  assert.equal(v.bad, 0); assert.ok(-Math.cos(v.az) > -0.2, 'not from behind the wall in the south');
  const open = goodView({ x: 0, y: 0, dist: 90, sun: [0, -1], blocks: () => 0 }); assert.equal(open.az, 0, 'the sunny side when all is open');
});
test('every named place has a view the controls allow', () => {
  for (const p of PLACES) { assert.ok(p.v[2] < 1.38 && p.v[2] > 0.5, p.en); assert.equal(placeOf(p.p), p); }
  for (const a of [0.46, 2.2]) assert.ok(openAtView(a)[4] < 1.38);
});
