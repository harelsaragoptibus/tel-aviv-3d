import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Group, MeshLambertMaterial} from 'three';
import {mobileBanks} from '../river-bank.mjs';
import {coastalPages} from '../coastal-pages.mjs';
import {onLanding} from '../boathouse.mjs';

const areas = JSON.parse(readFileSync(new URL('../areas.json', import.meta.url)));
const water = areas.filter(a => a.k === 'water');
const reaches = [297, 1115, 4997, 4734].map(i => areas[i].r);
const roadGap = x => Math.abs(x + 500), pathGap = (x,y) => Math.abs(y - 1000);
const yieldBatch = async () => {};

function inside(x, y, ring) {
  let hit = false;
  for (let i = 0, j = ring.length-2; i < ring.length; j = i, i += 2) {
    const a = ring[i+1], b = ring[j+1];
    if ((a > y) !== (b > y) && x < ring[i]+(ring[j]-ring[i])*(y-a)/(b-a)) hit = !hit;
  }
  return hit;
}
const wet = (x, y) => reaches.some(([shore, ...holes]) => inside(x,y,shore) && !holes.some(h => inside(x,y,h)));

test('the mobile Yarkon joins mapped water polygons and leaves the sea and club steps clear', async () => {
  const {pages, reeds} = await mobileBanks(water, {roadGap, pathGap, yieldBatch});
  const seams = new Map();
  let tris = 0;
  for (const {pos: p, col, idx} of pages.values()) {
    assert.equal(p.length, col.length);
    assert.ok(col.every(c => c >= 0 && c <= 255));
    for (let i = 0; i < p.length; i += 12) {
      const key = p[i]+','+(-p[i+2]), x = p[i+9], y = -p[i+11];
      assert.ok(p[i] > -1435 && wet(x,y));
      assert.equal(p[i+10], 0);
      assert.ok(p[i+4] > p[i+7] && p[i+7] > 0 && p[i+1] === 0);
      if (seams.has(key)) assert.deepEqual([x,y], seams.get(key));
      seams.set(key,[x,y]);
      for (let j = i; j < i+12; j += 3) assert.ok(!onLanding(p[j],-p[j+2]));
    }
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i]*3, b = idx[i+1]*3, c = idx[i+2]*3;
      const up = (p[b+2]-p[a+2])*(p[c]-p[a]) - (p[b]-p[a])*(p[c+2]-p[a+2]);
      assert.ok(up > 0, 'the bank folds over at a bend');
      tris++;
    }
  }
  assert.ok(tris < 30000 && tris > 20000);
  assert.ok(seams.has('801.2,1368') && seams.has('2997.6,1944.4'));
  assert.ok(reeds.length > 500 && reeds.length < 1800);
  for (const [x,y] of reeds) {
    assert.ok(wet(x,y) && !onLanding(x,y));
    assert.ok(roadGap(x,y) > 2.4 && pathGap(x,y) > 1.4);
  }
});

test('phone banks share coast visibility pages without desktop distance or reflection textures', async t => {
  // gfx.js reads the query at import time. Supply an empty local query.
  const previous = globalThis.location;
  globalThis.location = {search: ''};
  t.after(() => { if (previous) globalThis.location = previous; else delete globalThis.location; });
  const {riverWater,buildRiver} = await import('../river.js');
  const world = new Group(), chunks = coastalPages(world);
  const waterMat = riverWater(new MeshLambertMaterial(), {uWaves:{}}, true, {}, water);
  assert.ok(!waterMat.userData.insetRiver);
  let batches = 0;
  const many = (g, mat, list, reach, tint, shadow) => {
    assert.equal(g.name, 'reeds');
    assert.ok(list.length && !shadow && reach < 200);
    assert.ok(g.attributes.position.count <= 306);
    batches++;
  };
  const sim = await buildRiver({many, Lit: MeshLambertMaterial, world, lowq: true, chunks, roadGap, pathGap, yieldBatch});
  assert.equal(sim.boats.length,4);
  assert.equal(sim.heights,undefined);
  assert.equal(sim.at(-618,1004),-16);
  assert.equal(batches, 1);
  chunks.publish();
  function visible(x,y,dist) {
    chunks.tick(x,y,dist,true);
    let n = 0;
    world.traverseVisible(o => {
      if (!o.geometry) return;
      if(o.userData.coast==='rowing centre')return;
      assert.equal(o.userData.coast,'riverbank');
      n += o.geometry.index.count / 3;
    });
    return n;
  }
  assert.equal(visible(-1690,1740,12), 0);
  assert.equal(visible(-618,1004,700), 0);
  for (const [x,y] of [[-1332,997],[-618,1004],[750,1377]]) {
    const n = visible(x,y,15);
    assert.ok(n > 300 && n < 5000);
  }
});
