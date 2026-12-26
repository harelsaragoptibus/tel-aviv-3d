import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { registerRoads } from '../road-surfaces.mjs';
import { preparePart, updateLayer } from '../road-layer.mjs';
import { spatialStream } from '../spatial-stream.mjs';

const levels = { touches: x => x < 0, cut() {} };
const material = new THREE.MeshBasicMaterial({ side:THREE.DoubleSide });
const make = g => new THREE.Mesh(g, material);
const update = (mesh, parts) => updateLayer(mesh, parts, make, levels, 2.4);

function part(order, n, x) {
  const p = { n, pos:new Float32Array(n*3), rid:new Float32Array(n).fill(order),
    ka:new Float32Array(n*2).fill(order+1), idx:new Uint32Array([0,1,n-1]),
    runs:[{ order, start:0, end:3 }] };
  for (let i = 0; i < n; i++) p.pos[3*i] = x;
  p.pos[3] = x+1;
  p.pos[3*n-2] = 1;
  preparePart(p, levels);
  return p;
}
function roads(mesh) {
  const g = mesh.geometry;
  return Array.from(g.index.array.subarray(0, g.drawRange.count))
    .filter((_,i)=>i%3===0).map(i=>g.attributes.rid.getX(i));
}

test('swapping cells reuses road buffers and writes only new vertex slots, keeping lower paint ordered', () => {
  const a = part(4,12,-20), b = part(2,9,-8), c = part(1,6,-4);
  const mesh = update(null,[a,b]);
  const { position, normal, ka } = mesh.geometry.attributes;
  const beach = mesh.children[0];
  assert.deepEqual(roads(mesh), [2,4]);
  assert.deepEqual(roads(beach), [2,4]);
  assert.equal(beach.geometry.attributes.position,position);
  assert.equal(beach.position.y, -2.4);
  assert.equal(update(mesh,[a,c]), mesh);
  assert.equal(c.offset,b.offset);
  assert.equal(mesh.geometry.attributes.position,position);
  assert.deepEqual(position.updateRanges, [{start:c.offset*3, count:c.n*3}]);
  assert.equal(ka.getX(c.offset),2);
  assert.equal(normal.version,0);
  assert.deepEqual(roads(mesh), [1,4]);
  assert.deepEqual(roads(beach), [1,4]);
  assert.equal(update(mesh,[a]),mesh);
  assert.equal(mesh.geometry.boundingBox.max.x,-19);
  assert.deepEqual(roads(mesh),[4]);
  assert.deepEqual(roads(beach),[4]);
  const ray = new THREE.Raycaster(new THREE.Vector3(-3.8,.2,10),new THREE.Vector3(0,0,-1));
  assert.deepEqual(ray.intersectObject(mesh),[]);
  ray.ray.origin.x = -19.8;
  assert.equal(ray.intersectObject(mesh).length,1);
});

test('fragmented slots repack without allocating and growth promotes indices without wrapping', () => {
  const a = part(3,12,0), b = part(8,12,10), c = part(2,12,20);
  const mesh = update(null,[a,b,c]);
  const d = part(5,25,30);
  assert.equal(update(mesh,[b,d]),mesh);
  assert.deepEqual(roads(mesh), [5,8]);
  assert.equal(mesh.geometry.attributes.position.getX(b.offset),10);
  let disposed = 0;
  mesh.geometry.addEventListener('dispose',()=>disposed++);
  const big = update(mesh,[part(9,65538,40)]);
  assert.equal(disposed,1);
  assert.ok(big.geometry.index.array instanceof Uint32Array);
  assert.equal(big.geometry.index.getX(2),65537);
  assert.ok(update(big,[a]).geometry.index.array instanceof Uint16Array);
});

test('warmup yields within a road cell and prefetch stays off screen until entry', async () => {
  const camera = new THREE.OrthographicCamera(-5,5,5,-5,.1,100);
  camera.position.z = 10;
  const world = new THREE.Group(), roadMeshes = new Set();
  const stream = spatialStream(camera, new THREE.DirectionalLight());
  const cells = [0,90,500].map(x => ({ box:[x,0,x+1,1], ends:[], ids:Array.from({length:32},(_,i)=>x+i) }));
  let calls = 0, ticks = 0;
  const pages = registerRoads(cells, { stream, world, roadMeshes, materials:new Map([['asphalt',material]]),
    styles:{ asphalt:[0,.13] }, flatLayer(){}, drawRoad(id,{asphalt:s}) {
      calls++;
      s.idx.push(s.n,s.n+1,s.n+2);
      s.pos.push(id,0,0,id+1,0,0,id,1,0);
      s.rid.push(id,id,id);
      s.n += 3;
    } });
  await stream.warm([null],async()=>{ ticks++; });
  pages.flush();
  assert.ok(ticks>=3);
  assert.equal(calls,32);
  for (let i=0;i<12;i++) stream.prepareNearby();
  assert.equal(calls,64);
  assert.equal(roads([...roadMeshes][0]).length,32);
  camera.position.x = 90;
  stream.update(); pages.flush();
  assert.equal(calls,64);
  assert.equal(roads([...roadMeshes][0]).length,64);
  camera.position.x = 500;
  stream.update(); pages.flush();
  assert.equal(calls,96);
  assert.deepEqual(roads([...roadMeshes][0]),cells[2].ids);
});

test('equal-distance picks preserve layer priority after independent buffer growth', () => {
  const camera = new THREE.OrthographicCamera(-5,5,5,-5,.1,100);
  camera.position.z = 10;
  const world = new THREE.Group(), roadMeshes = new Set();
  const stream = spatialStream(camera, new THREE.DirectionalLight());
  const cells = [0,80].map(x => ({ box:[x,0,x+1,1], ends:[], ids:[x] }));
  const materials = new Map(['sidewalk','asphalt'].map(name => [name,new THREE.MeshBasicMaterial()]));
  const pages = registerRoads(cells, { stream, world, roadMeshes, materials,
    styles:{sidewalk:[0,.08],asphalt:[0,.13]}, flatLayer(){}, drawRoad(id,layers) {
      for (const s of id ? [layers.sidewalk] : [layers.sidewalk,layers.asphalt]) {
        s.idx.push(0,1,2);
        s.pos.push(id,0,0,id+1,0,0,id,1,0);
        s.rid.push(id,id,id);
        s.n = 3;
      }
    } });
  for (const x of [0,80]) {
    camera.position.x = x;
    stream.update(); pages.flush();
    assert.deepEqual([...roadMeshes].map(m=>m.material.uuid),[...materials.values()].map(m=>m.uuid));
  }
});

test('repeated layer churn keeps survey, beach and picking indices aligned', () => {
  let seed = 3, mesh;
  const next = () => (seed = (Math.imul(seed,1664525)+1013904223)>>>0);
  const active = new Map();
  for (let frame=0; frame<300; frame++) {
    const id = next()%19;
    if (active.has(id) && active.size>1) active.delete(id);
    else active.set(id,part(id,3+next()%160, (id-9)*8));
    mesh = update(mesh,[...active.values()]);
    const expected = [...active.keys()].sort((a,b)=>a-b);
    assert.deepEqual(roads(mesh),expected);
    const lower = mesh.children[0];
    assert.deepEqual(lower?.visible ? roads(lower) : [],expected.filter(id=>id<9));
    const { index, attributes, drawRange, boundingBox } = mesh.geometry;
    for (let i=0; i<drawRange.count; i++) {
      const vertex = index.getX(i), owner = expected[Math.floor(i/3)];
      const x = attributes.position.getX(vertex);
      assert.equal(x,(owner-9)*8+(i%3===1 ? 1 : 0));
      assert.ok(x>=boundingBox.min.x && x<=boundingBox.max.x);
      assert.equal(attributes.rid.getX(vertex),owner);
      assert.equal(attributes.ka.getY(vertex),owner+1);
    }
  }
});

test('pooled deck paint retains all four shader inputs per vertex', () => {
  const deck = part(2,3,80);
  deck.ka = new Float32Array([1,-4,2,4,1,4,2,4,3,4,2,4]);
  const mesh = update(null,[deck]);
  assert.equal(mesh.geometry.attributes.ka.itemSize,4);
  assert.deepEqual(mesh.geometry.attributes.ka.array.slice(0,12),deck.ka);
});
