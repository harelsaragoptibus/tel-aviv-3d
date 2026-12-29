import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BoxGeometry, DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { DROP, level, setLevel } from '../level.js';
import { coastalBridges, mouthBanks, readingFences, readingRockHeight } from '../coastal-bridges.mjs';

const levels = setLevel(JSON.parse(readFileSync('coast.json', 'utf8')).low);
const spans = coastalBridges((w, h, d, x, y, z) =>
  new BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed());

test('the Wauchope and Reading bridges stay level above low water and meet both banks', () => {
  assert.equal(spans.length, 6);
  // At least one rail crosses the low mask on each of the two main spans.
  for (const i of [0, 2]) {
    const g = spans[i], p = g.attributes.position;
    let low = false;
    for (let j = 0; j < p.count && !low; j++) low = level(p.getX(j), -p.getZ(j)) < -2;
    assert.ok(low);
  }
  for (const [index, g] of spans.entries()) {
    assert.equal(g.userData.lv, 0);
    g.computeBoundingBox();
    assert.ok(Math.abs(g.boundingBox.min.y + .03) < .001);
    assert.ok(Math.abs(g.boundingBox.max.y - (index < 4 ? 1.4 : .07)) < .001);
    // Both ends of the timber and the kick rails rest on the high side.
    const p = g.attributes.position;
    for (let j = 0; j < p.count; j++)
      if (p.getY(j) < 0) assert.equal(level(p.getX(j), -p.getZ(j)), 0);
  }
});

test('deck and rail edges coincide across both bends at Reading', () => {
  for (const [i, x, y] of [[1, -1593, 2098.9], [2, -1613.5, 2033.8]]) {
    function edges(g) {
      const p = g.attributes.position, points = [];
      for (let j = 0; j < p.count; j++) {
        const h = p.getY(j);
        if ((Math.abs(h - .07) < .001 || Math.abs(h - .26) < .001 || Math.abs(h - 1.4) < .001)
          && Math.hypot(p.getX(j) - x, p.getZ(j) + y) < 3)
          points.push([p.getX(j), h, p.getZ(j)]);
      }
      return points;
    }
    const a = edges(spans[i]), b = edges(spans[i + 1]);
    assert.equal(new Set(a.map(p => p.join())).size, 10);
    assert.equal(new Set(b.map(p => p.join())).size, 10);
    for (const [x0, h0, z0] of a)
      assert.ok(b.some(([x1, h1, z1]) => Math.hypot(x1 - x0, h1 - h0, z1 - z0) < .001));
  }
});

test('the south end tapers to the 2 m footway and passes around the three retained trunks', () => {
  const path = [[-1614.2088, 2031.0442], [-1619.75, 2009.5], [-1622, 1994.2]];
  const mat = new MeshBasicMaterial({side: DoubleSide});
  const deck = spans.slice(3).map(g => new Mesh(g, mat));
  const hits = (x, y) => new Raycaster(new Vector3(x, 2, -y), new Vector3(0, -1, 0)).intersectObjects(deck);
  for (let i = 0; i < 2; i++) {
    const [ax, ay] = path[i], [bx, by] = path[i + 1];
    const join = g => {
      const p = g.attributes.position, ends = [];
      for (let j = 0; j < p.count; j++)
        if (Math.abs(p.getY(j) - .07) < .001 && Math.hypot(p.getX(j) - ax, p.getZ(j) + ay) < 1.1)
          ends.push([p.getX(j), p.getZ(j)]);
      return ends;
    };
    const before = join(spans[3 + i]), after = join(spans[4 + i]);
    for (const edge of [before, after]) assert.equal(new Set(edge.map(p => p.join())).size, 2);
    for (const [x, z] of before)
      assert.ok(after.some(([u, v]) => Math.hypot(x - u, z - v) < .001));
    const length = Math.hypot(bx - ax, by - ay);
    const x = (ax + bx) / 2, y = (ay + by) / 2;
    for (const d of [-1.01, -.99, .99, 1.01])
      assert.equal(hits(x + d * (by - ay) / length, y - d * (bx - ax) / length).length > 0, Math.abs(d) < 1);
  }
  // groundtrees.bin 7334, trees.b64.txt 38418 and groundtrees.bin 7363.
  for (const [x, y] of [[-1613, 2029.25], [-1615.5, 2019.25], [-1617.5, 2006.25]])
    for (let j = 0; j < 16; j++)
      assert.equal(hits(x + .55 * Math.cos(j * Math.PI / 8), y + .55 * Math.sin(j * Math.PI / 8)).length, 0);
});

test('the Reading landings clear boulders and retain the adjacent bank', () => {
  for (const [x, y, size, h] of [[-1593.3, 2095.75, .75, .95], [-1611.4, 2040.5, .92, .325]]) {
    const crest = 1.35 * size + level(x, y), original = h - .12 * size;
    assert.ok(original + crest > .07);
    assert.ok(readingRockHeight(x, y, size, original, level) + crest <= -.099);
  }
  assert.equal(readingRockHeight(-1601, 2089, 1, .8, level), .8);
});

test('only the two shore fences open at the Reading footway, ending against its rails', () => {
  const { barriers } = JSON.parse(readFileSync('entrances.json', 'utf8'));
  const crossings = new Map([
    [509, [-1572, 2148.9, -1593, 2098.9, 2.35]],
    [87, [-1613.5, 2033.8, -1619.75, 2009.5, 1.15]]
  ]);
  for (const [id, line] of barriers.entries()) {
    const pieces = readingFences(id, line);
    if (!crossings.has(id)) {
      assert.deepEqual(pieces, [line]);
      continue;
    }
    const [a, b] = pieces;
    assert.equal(pieces.length, 2);
    assert.deepEqual(a.slice(0, 4), line.slice(0, 4));
    assert.deepEqual(b.slice(-2), line.slice(-2));
    const [ax, ay, bx, by, rail] = crossings.get(id);
    const side = (x, y) => ((x - ax) * (by - ay) - (y - ay) * (bx - ax)) / Math.hypot(bx - ax, by - ay);
    const left = side(...a.slice(-2)), right = side(b[2], b[3]);
    assert.ok(Math.abs(Math.abs(left) - rail) < .001);
    assert.ok(Math.abs(left + right) < .001);
  }
});

test('low sightlines below Wauchope reach a bank across the width of the crossing', () => {
  const river = JSON.parse(readFileSync('areas.json', 'utf8'))[297];
  const banks = new Mesh(mouthBanks(river, DROP), new MeshBasicMaterial({side: DoubleSide}));
  const axis = new Vector3(98, 0, -74).normalize();
  // Look inland from just below the bridge, dropping 2 m in 350 m.
  const direction = new Vector3(-axis.z, -2 / 350, axis.x).normalize();
  for (let run = 4; run <= 118; run += 3) {
    const eye = new Vector3(-1613.5, -.4, -1590.2).addScaledVector(axis, run);
    const hits = new Raycaster(eye, direction, 0, 351).intersectObject(banks);
    assert.ok(hits.length, `bank gap ${run} m from the west end`);
  }
  // River triangles at the bend need the low copy as well. The ground
  // height at that location must stay at town level.
  assert.ok(levels.touches(-1480, 1435, -1479, 1436));
  assert.equal(level(-1480, 1435), 0);
});
