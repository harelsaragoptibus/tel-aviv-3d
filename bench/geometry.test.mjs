import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildTile, fitCrowns, packFootprints } from '../geometry.mjs';
import { loadingStats } from './loading.mjs';

test('building buffers survive structured cloning and transfer without losing pick ranges or door attributes', () => {
  const pts = [[0, 0], [20, 0], [20, 20], [0, 20]];
  const b = { pts, volumes: [{ pts, y0: 0, y1: 12 }], style: 3, year: 1980, floors: 4, seed: 90,
    doors: [{ e: 0, c: 2 }], roof: [190, 191, 192, 1], front: -1 };
  const rows = [b, { ...b, volumes: [{ pts, y0: 3, y1: 12, open: true }] }];
  const result = buildTile(structuredClone(rows), THREE);
  const transferred = structuredClone(result, {
    transfer: Object.values(result).filter(ArrayBuffer.isView).map(a => a.buffer),
  });
  assert.equal(result.pos.byteLength, 0);
  assert.deepEqual(transferred, buildTile(rows, THREE));
  assert.deepEqual([...transferred.starts], [0, 20, 44]);
  assert.deepEqual([...transferred.door.slice(0, 4)], [3, 0, 0, 1]);
  assert.deepEqual([...transferred.tint.slice(16 * 4, 17 * 4)], [190, 191, 192, 0]);
  assert.equal(transferred.idx.length, 66);
  assert.equal(transferred.metadata[0].roofY, 11.25);
});

test('the packed grid preserves shared buildings and fits crowns across a cell boundary', async () => {
  const box = { pts: [[-1, 0], [2, 0], [2, 2], [-1, 2]], bb: [-1, 0, 2, 2] };
  const grid = packFootprints(new Map([[-100003, [box]], [0, [box]]]), 50);
  assert.equal(grid.data.length, 13);
  const input = { grid, trees: new Float64Array([-5, 1, 1, -2.8, 1, 2, 1, 1, .25]) };
  const expected = [1, .8, 0];
  assert.deepEqual([...(await fitCrowns(structuredClone(input))).scales], expected);
  assert.deepEqual([...(await fitCrowns(input, async () => {})).scales], expected);
});

test('loading statistics account for late input and missed deadlines during a blocked handoff', () => {
  const stats = loadingStats({ first: 0, end: 760, interval: 100,
    frames: [0, 100, 200, 300, 400, 500, 760].map(ms => ({ ms })),
    probes: [100, 200, 300, 400, 500].map(due => ({ due, dispatched: due + 30, ms: due + 50 })),
  });
  assert.equal(stats.missed, 2);
  assert.equal(stats.wheelMs.p95, 50);
  assert.equal(stats.worstGapMs, 260);
  assert.equal(stats.blockedMs, 460);
  assert.ok(stats.frameWaitMs.p95 > 200);
});

test('shared lighting and façade modules resolve to a single URL across the application', async () => {
  const { readFile } = await import('node:fs/promises');
  const urls = new Map();
  async function check(file) {
    const previous = urls.get(file.pathname);
    if (previous) {
      assert.equal(file.href, previous, 'Duplicate module state in ' + file.pathname);
      return;
    }
    urls.set(file.pathname, file.href);
    const source = await readFile(file, 'utf8');
    for (const [, specifier] of source.matchAll(/from\s+['"](\.\/[^'"]+\.m?js(?:\?[^'"]*)?)['"]/g)) {
      await check(new URL(specifier, file));
    }
  }
  for (const [, path] of (await readFile(new URL('../index.html', import.meta.url), 'utf8'))
    .matchAll(/<script type="module" src="([^"]+)"/g)) {
    await check(new URL('../' + path, import.meta.url));
  }
  assert.ok([...urls.keys()].some(path => path.endsWith('/entrances.js')));
});

test('wall work yields on dense survey tiles and preserves ceilings, roof colour and pick ranges', async () => {
  const { buildTileSteps } = await import('../geometry.mjs');
  const pts = [[0,0],[8,0],[8,6],[0,6]];
  const rows = Array.from({length:80},(_,i)=>({
    pts, volumes:[{pts, open:true, y0:2, y1:12, tint:[4,5,6], variant:3}],
    year:1988, wear:1, style:2, flags:0, seed:i, floors:3, front:-1, roof:[1,2,3,255],
  }));
  const job = buildTileSteps(rows, THREE);
  let yields = 0, step;
  while (!(step = job.next()).done) yields++;
  assert.ok(yields >= 6);
  const { tint, pos, nrm, starts, idx, year } = step.value;
  assert.equal(starts[80],24*80);
  assert.deepEqual([...tint.slice(16*4,17*4)],[0,0,0,0]);
  assert.deepEqual([...tint.slice(20*4,21*4)],[4,5,6,3]);
  assert.equal(pos[20*3+1],2);
  assert.equal(year[20],1988.5);
  assert.equal(nrm[20*4+1],-127);
  assert.ok(idx.slice(-6).every(i=>i>=starts[80]-4 && i<starts[80]));
});
