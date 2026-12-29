import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { decodePlan, encodePlan, offsetTree, surveyId, lampLayoutId, lampClearance, lampChecks } from '../tree-plan.mjs';
import { roadClearance, kerbClearance, bikePathGrid } from '../clearance.mjs';
import { treeInventory } from './scenes.mjs';

test('all kerb search steps reproduce the original double-precision coordinates', () => {
  const x = -1372.5, y = -4693.75;
  assert.deepEqual(offsetTree(x, y, 1), [x, y]);
  let step = 2;
  for (let r = .5; r <= 5.5; r += .5) for (let k = 0; k < 16; k++) {
    assert.deepEqual(offsetTree(x, y, step++), [x + Math.cos(k * .3927) * r, y + Math.sin(k * .3927) * r]);
  }
  assert.equal(step, 178);
});

test('placement plan preserves tile order, scales and audit counts and detects stale inputs', () => {
  const data = { trees: Uint8Array.of(1), roads: Uint8Array.of(2), buildings: Uint8Array.of(3), kerbs: Uint8Array.of(4), graph: Uint8Array.of(5) };
  const id = surveyId(data), counts = [1, 2, 3, 4, 5], steps = Uint8Array.of(1, 0, 177);
  const trees = [1, .8, .62, .46, .33, 0].map(fit => ({ 15: fit }));
  const bytes = encodePlan(id, steps, [{ trees: trees.slice(0, 2) }, { trees: trees.slice(2) }], counts, [1, 0], [1, 1, 0]);
  const plan = decodePlan(bytes.buffer, id, 3);
  assert.deepEqual([...plan.edges], [1, 0]);
  assert.deepEqual([...plan.lamps], [1, 1, 0]);
  assert.deepEqual(plan.counts, counts);
  assert.deepEqual(plan.steps, steps);
  assert.deepEqual([...plan.crowns].map(c => c / 100), trees.map(t => t[15]));
  assert.equal(decodePlan(null, id, 3), null);
  assert.equal(decodePlan(bytes.buffer, surveyId(data, 'next-release'), 3), null);
  plan.crowns[0] = 52;
  assert.equal(decodePlan(bytes.buffer, id, 3), null);
  plan.crowns[0] = 100;
  plan.lamps[1] = 3;
  assert.equal(decodePlan(bytes.buffer, id, 3), null);
  plan.lamps[1] = 1;
  assert.equal(decodePlan(bytes.buffer.slice(0, -1), id, 3), null);
  assert.equal(decodePlan(bytes.buffer, id, 4), null);
  data.kerbs[0]++;
  assert.equal(decodePlan(bytes.buffer, surveyId(data), 3), null);
  plan.steps[1] = 178;
  assert.equal(decodePlan(bytes.buffer, id, 3), null);
  assert.throws(() => encodePlan(id, steps, [{ trees: [{ 15: .321 }] }], counts), /losslessly/);
});

test('checked-in tree plan decompresses and contains valid survey and crown codes', () => {
  const raw = gunzipSync(readFileSync('tree-plan.bin'));
  const buf = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length);
  const plan = decodePlan(buf, raw.readUInt32LE(4), raw.readUInt32LE(8));
  assert.ok(plan.steps.length > 300000 && plan.crowns.length > 300000);
  assert.ok(plan.edges.length && plan.lamps.length);
  assert.deepEqual([...new Set(plan.crowns)].sort((a,b) => a-b), [0,33,46,62,80,100]);
});

test('tree inventory detects changes outside the rendered views and broken picking indices', async t => {
  const tr = Array(16).fill(0);
  tr[5] = { userData: { list: [tr] } };
  globalThis.window = { __city: { tiles: [{ trees: [tr] }] } };
  t.after(() => { delete globalThis.window; });
  const a = await treeInventory();
  tr[15] = .8;
  assert.notDeepEqual(await treeInventory(), a);
  tr[6] = 1;
  await assert.rejects(treeInventory, /picking/);
});

test('road clearance matches the full neighbour search at corners and across wide ribbons', () => {
  const grid = new Map(), size = 16;
  for (const row of [[-30,-2,22,15,3], [35,20,-19,20,8], [5,-30,9,9,2], [-4,0,-4,0,1]]) {
    const [x,y,u,v,w] = row;
    for (let i = Math.floor((Math.min(x,u)-w)/size); i <= Math.floor((Math.max(x,u)+w)/size); i++) {
      for (let j = Math.floor((Math.min(y,v)-w)/size); j <= Math.floor((Math.max(y,v)+w)/size); j++) {
        const key = i * 100003 + j;
        if (!grid.has(key)) grid.set(key, []);
        grid.get(key).push(row);
      }
    }
  }
  const gap = roadClearance(grid, size);
  for (let x = -50; x <= 50; x++) for (let y = -50; y <= 50; y++) {
    let best = 99;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const key = (Math.floor(x/size)+i)*100003 + Math.floor(y/size)+j;
      for (const [ax,ay,bx,by,w] of grid.get(key) || []) {
        const dx = bx-ax, dy = by-ay;
        const u = Math.max(0, Math.min(1, ((x-ax)*dx + (y-ay)*dy)/(dx*dx + dy*dy || 1e-6)));
        best = Math.min(best, Math.hypot(x-ax-dx*u, y-ay-dy*u) - w);
      }
    }
    assert.equal(gap(x, y), best);
  }
});

test('kerb checks preserve side, open boundary, duplicate points and search radius', () => {
  const make = pts => kerbClearance(new Map([[0, new Set([{ w: 4, pts }])]]), 40,
    () => ({ s: [0, 10] }), (_, s, side) => side === 1 && s >= 5 ? 3 : 2);
  const clear = make([[0,0],[10,0]]);
  assert.equal(clear(5, 3.25, .25), true);
  assert.equal(clear(5, 3.24, .25), false);
  assert.equal(clear(5, -3, .25), true);
  assert.equal(clear(4, 3, .25), true);
  const repeated = make([[0,0],[0,0]]);
  assert.equal(repeated(56, 54), false);
  assert.equal(repeated(80, 54), true);
});

test('cycleway masks match all 25 offsets across signed word boundaries', () => {
  for (const x of [-16.25, -0.75, 0, 15.99, 16.5, 256.625]) {
    const y = -x, { markPath, onBikePath } = bikePathGrid(), expected = new Set();
    markPath(x, y);
    for (let u = -.75; u <= .75; u += .375) for (let v = -.75; v <= .75; v += .375) {
      expected.add(Math.floor((x + u) * 2) * 100003 + Math.floor((y + v) * 2));
    }
    for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) {
      const a = x + i / 4, b = y + j / 4;
      assert.equal(onBikePath(a, b), expected.has(Math.floor(a * 2) * 100003 + Math.floor(b * 2)));
    }
  }
});

test('route and footpath samples retain their distinct strides, endpoints and directions', async () => {
  const { streetGrids } = await import('../street-grids.mjs');
  const shapes = [{ pts: [[0, 0], [16, 0], [0, 0], [0, 0]] }];
  const roads = [{ pts: [[0, -1], [0, 3]], cls: 'footway' }];
  const prepare = low => streetGrids(shapes, roads, r => r.cls, low, async () => {});
  const { busCells, lanes, foot } = await prepare(false);
  assert.deepEqual([...busCells], [0, 100003]);
  assert.equal(lanes.get(0), 1 | 16);
  assert.equal(lanes.get(200006), 16);
  assert.deepEqual([...foot.values()], [[[0, -1, Math.PI / 2]], [[0, 1, Math.PI / 2]]]);
  assert.equal((await prepare(true)).foot.size, 0);
});

test('reusing lamp clearance requires the same generated obstacles in order',()=>{
  const s=[{x:-32.22,y:91.3,rot:2.13},{x:33.7,y:22.21,rot:1.03}];
  const stops=[{x:88.72,y:101.52,rot:1.5}];
  const id=lampLayoutId(s,stops);
  const packed=encodePlan(56,new Uint8Array(0),[],[0,0,0,0,0],[],[1,0],id);
  const plan=decodePlan(packed.buffer,56,0);
  assert.deepEqual([...lampClearance(plan,id).lamps],[1,0]);
  assert.equal(lampClearance(plan,lampLayoutId(s.slice().reverse(),stops)),undefined);
  assert.equal(lampClearance(plan,lampLayoutId(s,[])),undefined);
  stops[0].rot+=.3;
  assert.equal(lampClearance(plan,lampLayoutId(s,stops)),undefined);
  stops[0].rot-=.3;
  stops[0].poleOnly=true;
  assert.equal(lampClearance(plan,lampLayoutId(s,stops)),undefined);
  assert.equal(lampClearance(null,id),undefined);
});


test('a missing, extra or displaced candidate invalidates every cached lamp before display', () => {
  const route = [[-1512.5,1687.4],[-1514.125,1670.2],[115,410]];
  const record = {lamps: []};
  const live = lampChecks(null, x => x > -1513, record);
  route.forEach(p => live.ok(...p));
  assert.equal(live.valid(), true);
  assert.deepEqual(record.lamps, [1,0,1]);
  const packed = encodePlan(56,[],[],[0,0,0,0,0],[],record.lamps,5,record.trace);
  const plan = decodePlan(packed.buffer,56,0);
  function run(rows) {
    const verify = lampChecks(plan, () => false);
    rows.forEach(p => verify.ok(...p));
    return verify.valid();
  }
  assert.ok(run(route));
  assert.ok(!run(route.slice(1)));
  assert.ok(!run([...route,route[2]]));
  assert.ok(!run([[-1512.5,1687.401], ...route.slice(1)]));
  assert.ok(!run(route.slice().reverse()));
  plan.lamps[2] = 0;
  assert.ok(!run(route));
  const quay = {P: route, T: [8,1,1]};
  const before = surveyId({}, 'port', quay);
  quay.T[0] = 2;
  assert.notEqual(before, surveyId({}, 'port', quay));
  quay.T[0] = 8;
  quay.P[2][1]++;
  assert.notEqual(before, surveyId({}, 'port', quay));
});
