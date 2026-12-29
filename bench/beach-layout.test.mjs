import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Matrix4, MeshStandardMaterial, Scene } from 'three';
import { createBeach } from '../beach.js';
import { setLevel } from '../level.js?v=142';
import { beachFurniture, beachSpace, chairSpace, footprint, hireParasols, loungerLayout, onSand, overlaps } from '../beach-space.mjs';

const read = name => readFileSync(new URL('../' + name, import.meta.url));
const coast = JSON.parse(read('coast.json'));
setLevel(coast.low);
const [x, y] = coast.mat[2][0];

test('rental poles and their sand heaps clear access mats without moving the surviving anchors', () => {
  const rows = [[x,y,0,.4,1], [-2794.7,-1567,0,.1,1], [-2780.1,-1573.25,0,.9,1],
    [x,y+4,0,.3,1], [x,y+7,0,.8,1], [x+1,y+7,0,.7,1], [x-1,y+8,0,.9,1]];
  assert.deepEqual(hireParasols(rows, coast.mat, false), rows.slice(3));
  assert.deepEqual(hireParasols(rows, coast.mat, true), [rows[3],rows[6]]);
  const bases = [[5,1.2,0,0,1], [5,1.4,0,0,1], [10.19,.96,0,0,1]];
  assert.deepEqual(hireParasols(bases, [[[0,0],[10,0]]], false), [bases[1]]);
});

test('a slanting wheelchair mat, café chairs and public shade posts retain their true footprints', () => {
  const f = beachFurniture({mat: [[[0, 0], [30, 30]]], shade: [[-20, -20, 1]], guard: []},
    [[-7, 8, 0, Math.PI / 2, 1]]);
  const box = (x, y) => footprint(x, y, 0, .1, .1);
  assert.ok(f.blocked(box(17, 18.3)));
  assert.ok(!f.blocked(box(17, 19)));
  assert.ok(f.blocked(box(30, 30)));
  assert.ok(!f.blocked(box(30.5, 30.5)));
  assert.ok(f.blocked(box(-7, 10.27)));
  assert.ok(!f.blocked(box(-7, 10.6)));
  assert.ok(f.blocked(box(-15.8, -20)));
  assert.ok(!f.blocked(box(-17.7, -20)));
  const seat = chairSpace(-5, -5, .6);
  assert.ok(!onSand(seat, (a,b) => a + b < -9));
});

test('rental chairs clear one another, nearby poles, mats and the sand boundary independently of pan order', () => {
  const grid = new Map(), fixed = beachSpace();
  const anchors = [[0,0],[0,.74],[5,2],[10,0],[16,4],[25,0]];
  for (const p of anchors) {
    const key = Math.floor(p[0]/20)*100003 + Math.floor(p[1]/20);
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push(p);
  }
  fixed.add(footprint(5, 2, .3, 2, 2));
  const seats = loungerLayout(grid, fixed, (a,b) => a < 16, () => .5);
  const rows = x => seats(x, 0, 40).map(({seat}) => seat).sort((a,b) => a.px - b.px);
  const list = rows(7);
  assert.ok(list.length >= 3);
  assert.deepEqual(rows(-3), list);
  assert.ok(list.every(({room}) => !fixed.blocked(room) && room.x < 15.01));
  for (const [i, a] of list.entries()) {
    for (const b of list.slice(i+1)) assert.ok(!overlaps(a.room, b.room));
    for (const [x, y] of anchors) assert.ok(!overlaps(a.room, footprint(x, y, 0, .05, .05)));
  }
});

for (const lowq of [false, true]) test(`personal beach groups clear the mat, chairs and adjacent groups, lowq=${lowq}`, async t => {
  t.mock.method(globalThis, 'fetch', async url => {
    const name = url.split('?')[0];
    assert.ok(['bathers.json', 'bathers.bin', 'bathers_far.bin'].includes(name));
    const b = read(name);
    return {ok: true, json: () => JSON.parse(b), arrayBuffer: () => Uint8Array.from(b).buffer};
  });
  const furniture = beachFurniture(coast, [[x-4,y-5,0,.8,1]]), world = new Scene();
  const beach = createBeach({
    world, Lit: MeshStandardMaterial, lowq, furniture,
    areas: [{k: 'beach', r: [[x-30,y-60, x,y-60, x+30,y-60, x+30,y, x+30,y+60, x,y+60, x-30,y+60, x-30,y]]}],
    groundKind: a => a < x-22 ? 'water' : null,
    roadGap: () => 90, pathGap: (a,b) => Math.abs(b-y-11), inside: () => false,
    para: (a,b,r) => Math.hypot(a-x-5, b-y+8) < r
  });
  const beds = [[x-5, y+5, .9], [x+2, y-3, .3]];
  beach.beds(beds);
  beach.tick(x, y, true, 13);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(beach.ready, 2);
  const draw = (rain, eye = x) => {
    for (let k = 0; k < 20; k++) beach.tick(eye, y, true, 13, rain);
    const rooms = beds.map(([x,y,a]) => chairSpace(x,y,a)), mats = [];
    for (const [kind, m] of world.children.slice(0,4).entries()) {
      const matrix = new Matrix4();
      for (let i = 0; i < m.count; i++) {
        m.getMatrixAt(i, matrix);
        const e = matrix.elements, px = e[12], py = -e[14], yaw = Math.atan2(e[8], e[10]);
        const room = kind === 0 ? footprint(px, py, yaw, .89, .46) :
          kind === 1 ? footprint(px + .15*e[0] - .08*e[8], py - .15*e[2] + .08*e[10], yaw, .385, .30) :
          kind === 2 ? footprint(px, py, yaw, .26, .16) : footprint(px, py, yaw, .12, .12);
        assert.ok(onSand(room, beach.sand));
        assert.ok(!furniture.blocked(room));
        assert.ok(!rooms.some(other => overlaps(room, other)));
        rooms.push(room);
        if (!kind) mats.push([px,py]);
        else assert.ok(mats.some(([a,b]) => Math.hypot(px-a,py-b) < 1.5));
      }
    }
    const bodyMeshes = world.children.filter(m => m.geometry.attributes.aSuit);
    const poses = Object.keys(JSON.parse(read('bathers.json')));
    let resting = 0;
    bodyMeshes.forEach((m, i) => {
      const pose = poses[Math.floor(i / (lowq ? 1 : 3))];
      if (!/^(back|front|sit|hug)/.test(pose)) return;
      const matrix = new Matrix4();
      for (let k = 0; k < m.count; k++) {
        m.getMatrixAt(k, matrix);
        const e = matrix.elements;
        assert.ok(mats.some(([a,b]) => a === e[12] && b === -e[14]), 'bather without a towel');
        resting++;
      }
    });
    if (mats.length) assert.ok(resting > 0);
    return mats;
  };
  const sunny = draw(0);
  assert.ok(sunny.length >= 20);
  assert.ok(world.children.slice(1,4).every(m => m.count > 0));
  if (lowq) assert.equal(sunny.length, 40);
  draw(0, x + 10);
  assert.deepEqual(draw(0), sunny);
  assert.equal(draw(.9).length, 0);
  assert.equal(beach.count, 0);
  assert.deepEqual(draw(0), sunny);
});
