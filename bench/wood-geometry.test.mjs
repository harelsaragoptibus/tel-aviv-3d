import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {growTree} from '../grow.js';
import {KIND} from '../trees.js';

// Compare the triangles with the normals the two-sided material actually
// receives. A correct position with reversed winding lights from behind.
function checkWood(g, species, lod, budget) {
  const {position:p, normal:n, uv} = g.attributes;
  const {R, H, U} = KIND[species];
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), normal = new Vector3();
  let count = 0, top = -Infinity, low = Infinity, radius = 0;
  for (let i = 0; i < g.index.count; i += 3) {
    const u = g.index.getX(i), v = g.index.getX(i + 1), w = g.index.getX(i + 2);
    if (uv.getX(u) >= 0) continue;
    a.fromBufferAttribute(p, u);
    b.fromBufferAttribute(p, v).sub(a);
    c.fromBufferAttribute(p, w).sub(a);
    b.cross(c);
    normal.fromBufferAttribute(n, u)
      .add(a.fromBufferAttribute(n, v))
      .add(c.fromBufferAttribute(n, w));
    assert.ok(b.dot(normal) > 0, 'reversed or collapsed wood face ' + i / 3);
    count++;
  }
  assert.ok(count > 0);
  assert.ok(g.index.count / 3 <= budget);
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    top = Math.max(top, y);
    if (uv.getX(i) < 0) continue;
    low = Math.min(low, y);
    radius = Math.max(radius, Math.hypot(p.getX(i), p.getZ(i)));
  }
  assert.ok(Math.abs(top - H) < .0001);
  assert.ok(low >= U - .0001);
  assert.ok(radius <= R + .0001 && radius >= .9 * R);
  if (lod === 0) {
    // The trunk is first. Its entire base must meet the ground even on
    // the two most strongly leaning olive forms.
    const sides = species === 0 ? 11 : 16;
    for (let i = 0; i <= sides; i++) assert.ok(p.getY(i) < 0);
  }
}

// Upper bounds from the previous, open-ended models. Include all four
// olive forms in the western garden, a street broadleaf and a root flare.
for (const [species, form, budget] of [
  [0, 1, [8422, 1582, 610]],
  [3, 0, [8386, 1564, 646]],
  [3, 1, [8458, 1600, 670]],
  [3, 2, [8624, 1550, 628]],
  [3, 3, [8486, 1558, 640]],
  [6, 1, [14234, 3260, 1192]]
]) test(KIND[species].n + ' form ' + form + ' has outward wood and keeps its crown at all detail levels', () => {
  const gen = growTree(species, form);
  let step;
  do step = gen.next(); while (!step.done);
  assert.equal(step.value.length, 3);
  for (const [lod, g] of step.value.entries()) {
    try { checkWood(g, species, lod, budget[lod]); }
    finally { g.dispose(); }
  }
});
