import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { parkingLayout } from '../vehicle-layout.mjs';
import { expandAsset } from '../packed-assets.mjs';
import { trafficCells } from '../traffic-cells.mjs';
import { residency } from '../simulation-assets.mjs';

test('all mobile parking meshes exactly match their original LOD', () => {
  const models = JSON.parse(readFileSync('mdl/cars.json'));
  const original = readFileSync('mdl/cars.bin');
  const raw = gunzipSync(readFileSync('districts/cars-parked.bin'));
  const small = Buffer.from(expandAsset(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.length)));
  let offset = 0;
  for (const [i, entry] of parkingLayout(models).entries()) {
    const start = models[i].lod[1].o;
    const end = models[i+1]?.lod[0].o ?? original.length;
    assert.equal(offset, entry.o);
    assert.ok(original.subarray(start,end).equals(small.subarray(offset,offset+entry.length)));
    offset += entry.length;
  }
  assert.equal(offset,small.length);
});

test('sparse ownership preserves queue order, overlapping cars, crossings and ramps', () => {
  const width = 64, length = width*width*3;
  const grid = trafficCells(width,3);
  const owner = new Int32Array(length), last = new Int32Array(length), want = new Float32Array(length);
  let seed = 42;
  const next = () => (seed = Math.imul(seed,1664525)+1013904223 >>> 0) >>> 8;
  assert.equal(grid.bytes,0);
  for (let n=0; n<35000; n++) {
    const k = next()%length, id = 1 + next()%12, q = next()%100, now = n/60;
    switch (next()%6) {
      case 0:
        owner[k] = id;
        last[k] = q;
        grid.take(k,id,q);
        break;
      case 1:
        owner[k] = -id;
        last[k] = 1e9;
        want[k] = 0;
        grid.take(k,-id,1e9,true);
        break;
      case 2:
        if (owner[k] === id && last[k] <= q) owner[k] = 0;
        grid.drop(k,id,q);
        break;
      case 3:
        if (owner[k] === -id) owner[k] = 0;
        grid.drop(k,-id);
        break;
      case 4:
        want[k] = now+q/10;
        grid.reserve(k,now+q/10);
        break;
      default: grid.sweep(now);
    }
    assert.equal(grid.owner(k),owner[k]);
    assert.equal(grid.waiting(k,now),want[k]>now);
    if (!(n%1000)) assert.deepEqual(grid.snapshot(),owner);
  }
  grid.clear();
  assert.equal(grid.bytes,0);
  assert.deepEqual(grid.snapshot(),new Int32Array(length));
});

test('sweeping does not drop an active reservation after a vehicle leaves', () => {
  const grid = trafficCells(1600,3);
  const k = 1600*1600*2 + 1599;
  grid.take(k,1,42);
  grid.reserve(k,15);
  grid.drop(k,1,41);
  assert.equal(grid.owner(k),1);
  grid.drop(k,1,42);
  grid.sweep(14);
  assert.equal(grid.waiting(k,14),true);
  grid.sweep(15);
  assert.equal(grid.bytes,0);
});

test('models stream once per approach and release on sustained zoom out', async () => {
  let now = 0, loads = 0, releases = 0;
  const page = residency(async () => loads++, () => releases++, () => now);
  page.update(879);
  assert.equal(loads,0);
  page.update(600);
  page.update(350);
  await page.ready;
  assert.equal(page.loaded,true);
  assert.equal(loads,1);
  page.update(870);
  now += 3000;
  page.update(400);
  page.update(870);
  now += 7999;
  page.update(870);
  assert.equal(releases,0);
  now++;
  page.update(870);
  page.update(870);
  assert.equal(page.loaded,false);
  assert.equal(releases,1);
  page.update(95);
  await page.ready;
  assert.equal(loads,2);
  assert.equal(page.loaded,true);
});

test('a late model download cannot resurrect an evicted page', async () => {
  let complete, now = 0, releases = 0;
  const page = residency(() => new Promise(resolve => complete = resolve), () => releases++, () => now);
  page.update(120);
  page.update(1400);
  now = 9000;
  page.update(1400);
  complete();
  await page.ready;
  assert.equal(releases,1);
  assert.equal(page.loaded,false);
});
