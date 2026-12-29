import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { W as BW,H as BH,inBluff } from '../spiegel-profile.mjs';
import { aboveDatum } from '../city-field.mjs';
import { hillBlock, REACH, hillAt, raised, splitPart, splitFlat, throughHill, eyeLift, HILL_GLSL, setHouses, houseLift } from '../hill.js';

test('nothing outside the area is raised, and the edge has no step and no slope', () => {
  let n = 0; const o = [0, 0, 0];
  for (let x = -7000; x <= 7000; x += 97) for (let y = -7600; y <= 7600; y += 89) {
    if (inBluff(x,y,x,y) || aboveDatum(x,y,x,y) || (x > REACH.x0 && x < REACH.x1 && y > REACH.y0 && y < REACH.y1)) continue;
    assert.equal(hillAt(x, y, o), 0); assert.equal(Math.abs(o[1]) + Math.abs(o[2]), 0); n++;
  }
  assert.ok(n > 13000);
  let edge = 0, slope = 0;
  for (let t = 0; t <= 1; t += .002) for (const [x, y] of [[REACH.x0 + .5, REACH.y0 + t * (REACH.y1 - REACH.y0)], [REACH.x1 - .5, REACH.y0 + t * (REACH.y1 - REACH.y0)], [REACH.x0 + t * (REACH.x1 - REACH.x0), REACH.y0 + .5], [REACH.x0 + t * (REACH.x1 - REACH.x0), REACH.y1 - .5]]) { edge = Math.max(edge, hillAt(x, y, o)); slope = Math.max(slope, Math.hypot(o[1], o[2])); }
  assert.ok(edge < .001 && slope < .002, `${edge} ${slope}`);
});

test('the heights are those of the survey', () => {
  for (const [name, x, y, asl, off] of [['HaPisga garden', -3890, -3765, 32, 2.5], ['Kedumim Square', -3868, -3700, 28, 3], ['clock tower', -3511, -3600, 8.4, 1.2], ['Yefet, south', -3700, -3900, 22, 3], ['quay', -4060, -3850, 4, 2.6], ['flea market', -3500, -3800, 10.3, 2]]) assert.ok(Math.abs(hillAt(x, y) + 6.3 - asl) < off, `${name}: ${hillAt(x, y) + 6.3}`);
});

test('slope and height agree, and the slope is one a street can have', () => {
  const o = [0, 0, 0]; let worst = 0;
  for (let x = REACH.x0; x < REACH.x1; x += 7.3) for (let y = REACH.y0; y < REACH.y1; y += 6.1) { hillAt(x, y, o); const e = .05, gx = (hillAt(x + e, y) - hillAt(x - e, y)) / (2 * e); hillAt(x, y, o); assert.ok(Math.abs(gx - o[1]) < .004); worst = Math.max(worst, Math.hypot(o[1], o[2])); }
  assert.ok(worst < .4, worst);
});

const patch = (x, y, s) => ({ pos: new Float32Array([x, 0, -y, x + s, 0, -y, x + s, 0, -y - s, x, 0, -y - s]), idx: new Uint32Array([0, 1, 2, 0, 2, 3]), rid: new Float32Array([5, 5, 5, 5]), n: 4, runs: [{ order: 0, start: 0, end: 6 }], box: new THREE.Box3(new THREE.Vector3(x, 0, -y - s), new THREE.Vector3(x + s, 0, -y)) });
const areaOf = (p, I) => { let a = 0; for (let i = 0; i < I.length; i += 3) { const [q, r, s] = [I[i], I[i + 1], I[i + 2]].map(k => [p[k * 3], -p[k * 3 + 2]]); a += Math.abs((r[0] - q[0]) * (s[1] - q[1]) - (r[1] - q[1]) * (s[0] - q[0])) / 2; } return a; };

test('ground pages: no piece is lost, the pieces lie on the hill, the owner stays', () => {
  const part = patch(-4100, -4000, 400); splitPart(part);
  assert.ok(part.hill.length > 3000); assert.ok(Math.abs(areaOf(part.pos, part.idx) + areaOf(part.pos, part.hill) - 160000) < 60);
  assert.ok(part.rid.every(v => v === 5)); assert.equal(part.pos.length / 3, part.n); assert.deepEqual([part.runs[0].end, part.runs[0].hillEnd], [part.idx.length, part.hill.length]);
  let off = 0; for (let i = 0; i < part.hill.length; i += 3) { const q = [0, 1, 2].map(k => part.hill[i + k]), P = q.map(k => [part.pos[k * 3], -part.pos[k * 3 + 2]]); for (const w of [[1 / 3, 1 / 3, 1 / 3], [.5, .5, 0], [0, .5, .5]]) { const x = P[0][0] * w[0] + P[1][0] * w[1] + P[2][0] * w[2], y = P[0][1] * w[0] + P[1][1] * w[1] + P[2][1] * w[2], z = P.reduce((s, p, k) => s + hillAt(...p) * w[k], 0); off = Math.max(off, Math.abs(z - hillAt(x, y))); } }
  assert.ok(off < .06, `feet and wheels are off the ground by at most ${off} m`);
});

test('pages away from the hill are left alone', () => { const part = patch(-5900, -1100, 400), before = [part.pos, part.idx, part.rid]; splitPart(part); assert.equal(part.hill, null); assert.ok(part.pos === before[0] && part.idx === before[1] && part.rid === before[2]); });

test('other flat layers get a copy on the hill that is painted after everything flat', () => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshBasicMaterial()); m.rotation.x = -Math.PI / 2; m.position.set(-3900, 0, 3900); m.renderOrder = -915; splitFlat(m); assert.equal(m.children.length, 1); assert.equal(m.children[0].renderOrder, -415); m.renderOrder = -900; assert.equal(m.children[0].renderOrder, -400);
  const k = m.children[0], mat = m.material; mat.depthTest = false; k.onBeforeRender(null, null, null, null, mat); assert.equal(mat.depthTest, true); k.onAfterRender(null, null, null, null, mat); assert.equal(mat.depthTest, false);
});

test('a click finds the place under the pointer', () => {
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0); for (const [x, y] of [[-3868, -3760], [-3700, -3700], [-3560, -3650], [-1900, -1100]]) { const to = new THREE.Vector3(x, hillAt(x, y), -y), from = new THREE.Vector3(x + 60, hillAt(x, y) + 70, -y + 40); ray.set(from, to.clone().sub(from).normalize()); const hit = throughHill(ray, () => ray.ray.intersectPlane(plane, new THREE.Vector3()), p => p); assert.ok(Math.hypot(hit.x - x, hit.z + y) < .5, `${x},${y}: ${hit.x},${-hit.z}`); assert.deepEqual(ray.ray.origin, from); }
});

test('the eye keeps its height above the ground and never sinks into the hill', () => {
  for (let x = REACH.x0; x < REACH.x1; x += 31) for (let y = REACH.y0; y < REACH.y1; y += 37) for (const h of [1.65, 8, 20, 45, 80]) { const l = eyeLift({ x, y: h, z: -y }, { x: x + h, y: 0, z: -y + h }); assert.ok(l + h - hillAt(x, y) > 1.19); if (h < 12) assert.ok(Math.abs(l - hillAt(x, y)) < 1e-9); }
  assert.equal(eyeLift({ x: -1900, y: 2, z: 1100 }, { x: -1890, y: 2, z: 1100 }), hillAt(-1900,-1100));
});

test('a house has one height; its doors are not under the street', () => {
  const b = { pts: [[-3700, -3800], [-3685, -3800], [-3685, -3788], [-3700, -3788]], doors: [{ e: 0, c: 1 }, { e: 1, c: 0 }], style: 1 }; setHouses([b], (st, L) => Math.max(1, Math.floor(L / 3 + .35))); assert.ok(b.hl > hillAt(-3692, -3801) - .01); assert.ok(b.hl >= hillAt(-3684.2, -3798) - .3); assert.equal(houseLift(-3690, -3795), b.hl); assert.equal(houseLift(-3690, -3786.5), b.hl); assert.equal(houseLift(-3690, -3770), 0);
});

test('shader and page read the same table', () => { const words = [...HILL_GLSL.matchAll(/(\d+)u[,)]/g)].map(m => +m[1]); assert.ok(words.length >= 484); assert.ok(readFileSync(new URL('../hill.js', import.meta.url), 'utf8').includes("fitted to the ground levels")); assert.ok(raised(-3870, -3710, -3860, -3700)); });

test('every packed terrain sample agrees with the fallback, with room in a WebGL 2 block',()=>{
  const expected=[...HILL_GLSL.split(";")[0].matchAll(/(\d+)u[,)]/g)].map(m=>+m[1]);
  const data=hillBlock();
  assert.ok(data.byteLength<=16384 && data.byteLength%16===0);
  assert.deepEqual([...data].slice(0,expected.length),expected);
  assert.equal(expected.length,(84*140+BW*BH)/4);
});
