import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {KIND, oldModel, leafSheet} from '../trees.js';

// Exercise the actual leaf atlas choice on both paths without decoding
// images or asking Node for a browser canvas.
function sheet(tall) {
  const draw = () => {};
  const ctx = {
    createLinearGradient: () => ({addColorStop:draw}),
    beginPath:draw, bezierCurveTo:draw, clip:draw, fill:draw, fillRect:draw,
    lineTo:draw, moveTo:draw, quadraticCurveTo:draw, rect:draw, restore:draw,
    rotate:draw, save:draw, stroke:draw, translate:draw
  };
  const previous=globalThis.document;
  try {
    globalThis.document = {createElement: () => ({getContext:() => ctx})};
    leafSheet(tall ? draw : null).dispose();
  } finally {
    if (previous) globalThis.document=previous;
    else delete globalThis.document;
  }
}

function check(density, tall) {
  const {H, R, U} = KIND[27];
  const g = oldModel(27, density);
  const {position:p, uv, normal:n} = g.attributes;
  const axis = new Vector3(), b = new Vector3(), c = new Vector3(), normal = new Vector3();
  const tip = new Vector3(), tiers = new Set();
  let crown = 0, top = 0, stem = 0, leaves = 0;
  assert.ok(p.count / 3 <= (density > .6 ? 858 : 474));
  for (let i = 0; i < p.count; i += 3) {
    axis.fromBufferAttribute(p,i);
    b.fromBufferAttribute(p,i+1).sub(axis);
    c.fromBufferAttribute(p,i+2).sub(axis);
    normal.fromBufferAttribute(n,i)
      .add(axis.fromBufferAttribute(n,i+1))
      .add(tip.fromBufferAttribute(n,i+2));
    assert.ok(b.cross(c).dot(normal) > 0);
    for (let j = i; j < i + 3; j++) {
      const r = Math.hypot(p.getX(j),p.getZ(j)), y = p.getY(j);
      top=Math.max(top,y);
      if (y < U) stem=Math.max(stem,r);
      if (uv.getX(j) < 0) continue;
      const cell = Math.floor(uv.getX(j)*4) + Math.floor((1 - uv.getY(j))*(tall ? 4 : 2))*4;
      assert.equal(cell, tall ? 13 : 3);
      assert.ok(y >= U);
      crown=Math.max(crown,r);
      // Sample the inner sprays in metre bands. At the widest tier
      // the two edges of a new spray are almost half a metre from the axis.
      if (r < .55) tiers.add(Math.round(y));
      leaves++;
    }
  }
  assert.ok(leaves > 600 && tiers.size === 13);
  assert.ok(crown > .95*R && crown <= R);
  assert.ok(Math.abs(top-H) < .0001);
  assert.ok(stem > .29 && stem <= .322);
  g.dispose();
  return [...tiers];
}

test('Norfolk pine keeps its surveyed envelope and needle sprays on both atlas sizes', () => {
  for (const tall of [true, false]) {
    sheet(tall);
    const near=check(1,tall);
    assert.deepEqual(check(.22,tall),near);
  }
});
