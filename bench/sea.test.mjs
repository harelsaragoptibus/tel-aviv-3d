import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as KIT from '../beachkit.js';
import { rockGeometry } from '../rocks.js';

const book = JSON.parse(readFileSync(new URL('../bathers.json', import.meta.url)));
const files = ['bathers.bin', 'bathers_far.bin'].map((f) => { const b = readFileSync(new URL('../' + f, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); });

test('every bather lies inside its file, and its triangles name corners that exist', () => {
  assert.ok(Object.keys(book).length >= 20);
  for (const [name, lods] of Object.entries(book)) lods.forEach((q, l) => {
    assert.ok(q.p + q.n * 8 <= files[l].byteLength && q.m + q.n <= files[l].byteLength && q.x + q.i * 2 <= files[l].byteLength, name);
    assert.ok(new Uint16Array(files[l], q.x, q.i).every((v) => v < q.n), name);
    assert.ok(new Uint8Array(files[l], q.m, q.n).every((v) => v < 5), name);
    if (l) assert.ok(q.i < lods[0].i / 3, name + ' has a light copy');
  });
});

test('bathers stand and lie on the ground, not above or below it', () => {
  for (const [name, [q]] of Object.entries(book)) {
    if (/^(swim|float|bed|row)/.test(name)) continue;
    const p = new Int16Array(files[0], q.p, q.n * 4); let low = 9;
    for (let i = 1; i < p.length; i += 4) low = Math.min(low, p[i] / 10000);
    assert.ok(low > -.05 && low < .06, `${name} touches the sand at ${low}`);
  }
});

test('the models of the shore are whole and light enough to be drawn many times', () => {
  const most = { parasol: 400, lounger: 420, setOfFour: 1500, barRoof: 800, towel: 340, bag: 320, cooler: 80, scull: 400, rowBoat: 400, pedalBoat: 700, reeds: 260, yacht: 1200, motorYacht: 900, fishingBoat: 1200 };
  for (const [name, limit] of Object.entries(most)) {
    const g = KIT[name](), p = g.attributes.position;
    assert.ok(p.array.every(Number.isFinite), name); assert.ok(p.count / 3 <= limit, `${name}: ${p.count / 3}`);
    assert.ok(g.attributes.normal.array.every(Number.isFinite) && g.attributes.color.count === p.count, name);
  }
});

test('stones are closed blocks of about their nominal size', () => {
  for (let k = 0; k < 5; k++) { const p = rockGeometry(k, 5).attributes.position; for (let i = 0; i < p.count; i++) { const r = Math.hypot(p.getX(i), p.getY(i), p.getZ(i)); assert.ok(r > .55 && r < 1.2, String(r)); } }
});
