import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { motionRows } from '../motion-rows.mjs?v=143';
import { shadowShape, forgetCaster } from '../casters.mjs?v=143';

function put(m, i, x, y, z, angle = 0) {
  m[16*i] = Math.cos(angle); m[16*i+2] = -Math.sin(angle);
  m[16*i+12] = x; m[16*i+13] = y; m[16*i+14] = z;
}

test('packed motion agrees with a full search after reordering, resizing and crossing cells', () => {
  const write = motionRows();
  let seed = 37429;
  const rand = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 2**32;
  for (const [n, reach] of [[41, .6], [64, 1], [135, 10], [557, .8], [65, 1.7]]) {
    const p = Float32Array.from({length:4*n}, () => (rand()-.5)*60);
    const m = new Float32Array(16*n), out = new Float32Array(4*n), q = new Float32Array(4*n);
    for (let i = 0; i < n; i++) {
      const j = (n-1-i)*4;
      put(m, i, p[j]+(rand()-.5)*reach*2, p[j+1], p[j+2]+(rand()-.5)*reach, rand()*6-3);
    }
    assert.equal(write(m, n, p, n, q, out, reach), true);
    let shift = 0;
    for (let i = 0; i < n; i++) {
      const x = m[i*16+12], y = m[i*16+13], z = m[i*16+14];
      const angle = Math.atan2(-m[i*16+2], m[i*16]);
      let row = -1, best = reach*reach;
      function tryRow(j) {
        const d = (p[4*j]-x)**2 + (p[4*j+1]-y)**2 + (p[4*j+2]-z)**2;
        if (d < best) { row = j; best = d; }
      }
      tryRow(i);
      if (best > .09 && i+shift >= 0 && i+shift < n) tryRow(i+shift);
      if (best > .09) for (let j=0; j<n; j++) tryRow(j);
      const expected = [0,0,0,1];
      if (row >= 0) {
        shift = row-i;
        const turn = angle-p[4*row+3], t = Math.atan2(Math.sin(turn), Math.cos(turn));
        expected[0]=x-p[4*row]; expected[1]=y-p[4*row+1]; expected[2]=z-p[4*row+2];
        if (Math.abs(t) <= .5) expected[3]+=t;
      }
      assert.deepEqual(out.subarray(4*i, 4*i+4), Float32Array.from(expected));
      assert.deepEqual(q.subarray(4*i, 4*i+4), Float32Array.of(x,y,z,angle));
    }
  }
});

test('motion preserves tie priority, strict reach, vertical separation and yaw wrapping', () => {
  const p = new Float32Array(4*70).fill(50), m = new Float32Array(16*6);
  const q = new Float32Array(4*6), out = new Float32Array(4*6);
  p.set([-.5,0,0,3.1, .5,0,0,0, 0,5,0,0], 28*4);
  p.set([2.5,0,0,0], 4*4);
  p.set([3.5,0,0,0], 7*4);
  put(m,0,80,0,0); put(m,1,80,0,0); put(m,2,80,0,0);
  put(m,3,0,0,0,-3.1); put(m,4,3,0,0); put(m,5,4.5,0,0);
  motionRows()(m,6,p,70,q,out,1);
  assert.equal(out[12], .5); // equidistant rows 28 and 29
  assert.ok(Math.abs(out[15]-1.0831853) < 1e-6);
  assert.equal(out[16], .5); // same row wins ties
  assert.deepEqual(out.slice(20), Float32Array.of(0,0,0,1)); // exactly one metre
});

test('empty and frozen shadow passes leave the city queue and cached sun untouched', async t => {
  const original = globalThis.location;
  globalThis.location = { search: '' };
  t.after(() => { if (original === undefined) delete globalThis.location; else globalThis.location = original; });
  const { createPlace, extras } = await import('../place.js?v=143');
  const scene = new THREE.Scene(), sun = new THREE.DirectionalLight(), extra = new THREE.DirectionalLight();
  const moving = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 1);
  const fixed = new THREE.InstancedMesh(moving.geometry, moving.material, 1);
  moving.castShadow = fixed.castShadow = true;
  scene.add(moving, fixed);
  const calls = [], picks = [];
  shadowShape(fixed, pass => { picks.push(pass); });
  t.after(() => { forgetCaster(fixed); extras.length = 0; });
  const shadowMap = { enabled:true, autoUpdate:true, needsUpdate:false,
    render(lights) { calls.push([lights[0] === sun ? 'sun' : 'extra', moving.castShadow]); } };
  const place = createPlace({shadowMap}, {sun});
  let done = 0, checks = 0;
  place.drawn = () => done++;
  place.before({moving() { checks++; return [moving]; }});
  extras.push({l:extra, still:true});
  shadowMap.render([], scene);
  shadowMap.autoUpdate = false;
  shadowMap.render([sun], scene);
  assert.equal(done,0); assert.equal(checks,0);
  assert.equal(extras.length,1); assert.deepEqual(calls,[]); assert.deepEqual(picks,[]);
  shadowMap.needsUpdate = true;
  sun.shadow.autoUpdate = false;
  shadowMap.render([sun], scene);
  assert.equal(done,1); assert.equal(checks,1);
  assert.equal(extras.length,0); assert.deepEqual(calls,[['sun',true],['extra',false]]);
  assert.deepEqual(picks,['still']);
  assert.equal(shadowMap.autoUpdate,false); assert.equal(moving.castShadow,true);
  sun.shadow.needsUpdate = true;
  shadowMap.render([sun], scene);
  assert.deepEqual(picks,['still','sun']); assert.equal(done,2);
});
