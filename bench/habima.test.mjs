// Habima Square: nobody may walk through, stand in or sit inside what is built there. Reads the numbers the drawing itself uses.
import test from 'node:test';
import assert from 'node:assert/strict';
import { OBJECTS, STAND, INDOOR, SIT_AT, DINERS, CHAIRS, RIMS, TABLES, BINS, planner, crowd, where, touches, room, inBounds } from '../habima-walks.js';

const flockOf = (low) => { const c = crowd(low, planner()); while (c.more()); return c.out; };

test('every way keeps clear of every object', () => {
  for (const low of [false, true]) { const folk = flockOf(low), hits = {}; assert.ok(folk.length >= (low ? 11 : 34), `only ${folk.length} ways found`); let n = 0;
    for (const [i, f] of folk.entries()) { const { p } = f.w; for (let k = 1; k < p.length; k++) { const a = p[k - 1], b = p[k], l = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.max(1, Math.ceil(l / .04)); for (let q = 0; q <= m; q++) { const u = a[0] + (b[0] - a[0]) * q / m, v = a[1] + (b[1] - a[1]) * q / m, t = touches(u, v, .3); n++; assert.ok(inBounds(u, v)); if (t) (hits[t] = hits[t] || new Set()).add(i); } } }
    assert.ok(n > 20000 || low); assert.deepEqual(Object.fromEntries(Object.entries(hits).map(([k, s]) => [k, [...s]])), {}); }
});
test('the place of a walker stays on his way, at any hour', () => { for (const f of flockOf(false)) for (let t = 0; t < 900; t += 1.7) { const [u, v, du, dv, m] = where(f, t); assert.equal(touches(u, v, .28), null); assert.ok(Math.abs(Math.hypot(du, dv) - 1) < 1e-6 && Number.isFinite(m)); } });
test('ways cover the square and are not all straight lines', () => { const folk = flockOf(false); assert.ok(folk.filter((f) => f.w.L > 40).length > 25); assert.ok(new Set(folk.map((f) => f.w.p[0].map((x) => x.toFixed(1)).join())).size > 30); });
test('nobody stands in anything', () => {
  for (const [u, v] of STAND) { const o = OBJECTS.filter((q) => !(q.n === 'standing' && q[1] === u && q[2] === v)); for (const q of o) if (q[0] === 'c') assert.ok(Math.hypot(u - q[1], v - q[2]) > q[3] + .2, `${u},${v} in ${q.n}`); else if (q[0] === 'r') assert.ok(u < q[1] - .2 || u > q[3] + .2 || v < q[2] - .2 || v > q[4] + .2, `${u},${v} in ${q.n}`); }
  for (const [u, v] of INDOOR) assert.ok((u > -46 && u < -35.2 && v > -1.4 && v < 57.6) || Math.hypot(u + 63.4, v - 2) < 18.2 || (u > -14 && u < 36.5 && v > 76 && v < 87) || (u > -14 && u < 42 && v > 75 && v < 88), `${u},${v} is not in a hall`);
});
test('those who sit have a seat', () => { assert.equal(SIT_AT.length, 24 + CHAIRS.filter((c) => c[4]).length + RIMS.length + DINERS.length); for (const [u, v] of BINS) assert.ok(room(u, v) < 0); for (const [u, v] of DINERS) assert.ok(TABLES.some(([a, b]) => Math.abs(a - u) < 1.4 && Math.abs(b - v) < 1.4)); });
