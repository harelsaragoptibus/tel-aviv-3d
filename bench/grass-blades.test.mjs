import test from 'node:test';
import assert from 'node:assert/strict';
import { bladeMaterial, wildBlades } from '../grass-blades.mjs';

function seed(i) {
  const s = Math.sin(i * 127.1 + 11.7) * 43758.5453;
  return s - Math.floor(s);
}
const blades = wildBlades(seed);
const point = k => blades.position.slice(k * 3, k * 3 + 3);

test('irregular blades share vertices and stay inside the cycle-lane clearance at maximum instance scale', () => {
  assert.deepEqual(blades, wildBlades(seed));
  const {position, normal, color, index} = blades;
  assert.equal(index.length, 46 * 3);
  assert.ok(position.length < index.length * 3);
  assert.equal(normal.length, position.length);
  assert.equal(color.length, position.length);
  let roots = 0;
  for (let k = 0; k < position.length / 3; k++) {
    const [x, y, z] = point(k);
    assert.ok(Math.hypot(x, z) * 1.4 <= .70);
    assert.ok(y >= 0 && y <= .64);
    if (!y) roots++;
    assert.ok(Math.abs(Math.hypot(...normal.slice(k * 3, k * 3 + 3)) - 1) < 1e-6);
  }
  assert.equal(roots, 18 * 2);
  for (let k = 0; k < index.length; k += 3) {
    const [a,b,c] = index.slice(k, k + 3).map(point);
    const [x,y,z] = b.map((v,i) => v-a[i]), [u,v,w] = c.map((m,i) => m-a[i]);
    assert.ok(Math.hypot(y*w-z*v, z*u-x*w, x*v-y*u) > 1e-6);
  }
});

test('the tallest leaves taper to an arch, with their tips bending back toward the ground', () => {
  const width = k => Math.hypot(...point(k).map((q,i) => q - point(k + 1)[i]));
  for (let k = 0; k < 28; k += 7) {
    assert.ok(width(k) > width(k+2) && width(k+2) > width(k+4));
    assert.ok(point(k+4)[1] > point(k+2)[1]);
    const tip=point(k+6)[1], bend=point(k+4)[1];
    assert.ok(tip<bend && tip>.92*bend);
  }
});

test('standing grass takes skylight from above on both faces', () => {
  const m = bladeMaterial(class { constructor(p) { Object.assign(this, p); } }, 2);
  const shader = {fragmentShader:'#include <normal_fragment_begin>'};
  m.onBeforeCompile(shader);
  assert.equal(m.side, 2);
  assert.ok(m.vertexColors);
  assert.match(shader.fragmentShader, /normal = normalize\(vNormal\)/);
});
