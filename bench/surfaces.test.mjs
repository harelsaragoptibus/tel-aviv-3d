import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { spatialStream } from '../spatial-stream.mjs';
import { partitionSurface, extractSurface, surfacePages, triangulateLand } from '../surface-pages.mjs';
import { StreetSolids } from '../street-solids.mjs';

const tick = async () => {};
function fixture(north=0) {
  const camera = new THREE.OrthographicCamera(-5, 5, 5, -5, .1, 100);
  camera.position.z = 10-north;
  const stream = spatialStream(camera, new THREE.DirectionalLight());
  const world = new THREE.Group(), pick = new Set();
  const pages = surfacePages(stream, world, pick, m => {
    assert.equal(m.userData.levels, true);
  }, 2.4, { touches:()=>true, cut(){} });
  function move(x) {
    camera.position.x = x;
    stream.update();
    pages.flush();
  }
  return { world, pick, stream, pages, move };
}

const source = {
  pos: new Float32Array([0,0,0, 1,1,0, 501,1,0, 1300,2,0, 1301,3,0, 1302,2,0]),
  idx: new Uint16Array([0,1,2, 3,4,5, 1,2,0]),
  rid: new Float32Array([1,2,3,4,5,6]),
  ka: new Float32Array([1,1,2,2,3,3,4,4,5,5,6,6]),
};

test('surface runs preserve order, shared corners and attributes across boundaries', async () => {
  const { cells, runs } = await partitionSurface(source, tick);
  const map = new Uint32Array(6);
  assert.equal(cells.size, 2);
  assert.equal(runs[0].cell.box.max.x, 501);
  runs[0].cell.active = true;
  const g = extractSurface(source, runs, true, map);
  assert.deepEqual([...g.index.array], [0,1,2,1,2,0]);
  assert.deepEqual([...g.attributes.ka.array], [1,1,2,2,3,3]);
  assert.equal(g.attributes.normal.getY(2), 1);
  assert.deepEqual([...extractSurface(source, runs, false, map).attributes.rid.array], [4,5,6]);
  for (const cell of cells.values()) cell.active = true;
  assert.deepEqual(extractSurface(source, runs, true, map).index.array, source.idx);
  assert.ok(map.every(x => x === 0));
});

test('road picking, hidden photo layers and lower copies survive leave and re-entry', async () => {
  const { world, pick, stream, pages, move } = fixture();
  const m = new THREE.Mesh();
  m.userData.kind = 'road';
  await pages.street(m, source, .12, tick);
  await stream.warm([{}], tick);
  await pages.warm(tick);
  assert.ok(pick.has(m));
  const root = world.children[0];
  root.visible = false;
  let disposed = 0;
  m.traverse(o => o.geometry.addEventListener('dispose', () => disposed++));
  const unseen = [];
  pages.visitUnloaded(o => unseen.push(...o.geometry.attributes.rid.array));
  assert.deepEqual(unseen, [4,5,6]);
  move(850);
  assert.equal(disposed, 2);
  assert.equal(pick.size, 0);
  assert.equal(root.children.length, 0);
  move(1300);
  assert.deepEqual([...m.geometry.attributes.rid.array.subarray(0,3)], [4,5,6]);
  move(500);
  assert.equal(root.children[0], m);
  assert.equal(root.visible, false);
  assert.deepEqual([...m.geometry.attributes.rid.array.subarray(0,3)], [1,2,3]);
  assert.equal(m.children.length, 1);
  assert.ok(pick.has(m));
});

test('land matches Three winding, holes, repeated corners and large closed outlines', () => {
  const outer = Array.from({length: 257}, (_, i) => [100*Math.cos(i/257*2*Math.PI), 100*Math.sin(i/257*2*Math.PI)]);
  outer.push(outer[0]);
  const hole = [[-1,-1],[-1,1],[1,1],[1,1],[1,-1]];
  const vectors = pairs => pairs.map(p => new THREE.Vector2(...p));
  const shape = new THREE.Shape(vectors(outer));
  shape.holes.push(new THREE.Path(vectors(hole)));
  const expected = new THREE.ShapeGeometry(shape);
  const g = triangulateLand({ r:[outer.flat(),hole.flat()] });
  assert.deepEqual(g.pos, expected.attributes.position.array);
  assert.deepEqual(g.idx, expected.index.array);
});

test('terrain enters by the far end of a ring and is rebuilt on return', () => {
  // Test a flat 900 m strip beyond the survey. An in-town strip is subdivided.
  const { pages, world, move } = fixture(8000);
  const m = new THREE.Mesh();
  pages.land(m, [{ r:[[900,8000, 0,8000, 0,8002, 900,8002]] }, { r:[[1800,8000, 1801,8000, 1801,8001]] }], .05);
  move(0);
  const first = m.geometry;
  const positions = first.attributes.position.array.slice();
  assert.equal(first.drawRange.count, 6);
  move(1800);
  assert.equal(m.geometry, first);
  assert.equal(m.geometry.drawRange.count, 3);
  move(2500);
  assert.equal(world.children[0].children.length, 0);
  move(0);
  assert.notEqual(m.geometry, first);
  assert.deepEqual(positions, m.geometry.attributes.position.array);
});

test('solid pages reuse adjusted corners while keeping original face normals and colours', () => {
  const solids = new StreetSolids();
  solids.box(0,0,1,4,6,2,0,0xff0000,1,.5);
  solids.box(0,0,0,1,6,2,0,0x00ff00);
  solids.tri([0,0,0],[1,0,0],[1,1,0],new THREE.Color(0x0000ff));
  solids.quad([0,0,0],[1,0,0],[1,1,0],[0,1,0],new THREE.Color(0x0000ff));
  const g = solids.seal();
  assert.equal(g.attributes.position.count, 8+8+3+4);
  const before = solids.expand(g.boundingSphere).next().value;
  g.attributes.position.setY(4, -2);
  const { position, normal, color } = solids.expand(g.boundingSphere).next().value.attributes;
  assert.equal(position.count, 3*(12+10+1+2));
  assert.deepEqual([position.getY(0),position.getY(3),position.getY(11)], [-2,-2,-2]);
  assert.deepEqual(normal.array, before.attributes.normal.array);
  assert.equal(color.getX(35), 1);
  assert.equal(color.getY(36), 1);
  assert.equal(color.getZ(66), 1);
  assert.deepEqual(position.array, solids.expand(g.boundingSphere).next().value.attributes.position.array);
});

test('every surveyed land polygon matches the original centroid-filtered ShapeGeometry', async () => {
  const { readFile } = await import('node:fs/promises');
  const areas = JSON.parse(await readFile(new URL('../areas.json', import.meta.url), 'utf8'));
  function points(ring) {
    const out = [];
    for (let i = 0; i < ring.length; i += 2) out.push(new THREE.Vector2(ring[i], ring[i+1]));
    return out;
  }
  for (const [id, polygon] of areas.entries()) {
    if (polygon.k === 'sea') continue;
    const [outer, ...holes] = polygon.r;
    const shape = new THREE.Shape(points(outer));
    for (const hole of holes) shape.holes.push(new THREE.Path(points(hole)));
    const g = new THREE.ShapeGeometry(shape);
    const p = g.attributes.position.array, indices = g.index.array;
    const expected = [];
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i], b = indices[i+1], c = indices[i+2];
      const x = (p[3*a]+p[3*b]+p[3*c])/3, y = (p[3*a+1]+p[3*b+1]+p[3*c+1])/3;
      let inside = false;
      for (let j = 0, k = outer.length-2; j < outer.length; k = j, j += 2) {
        const xi = outer[j], yi = outer[j+1], xj = outer[k], yj = outer[k+1];
        if ((yi > y) !== (yj > y) && x < ((xj-xi)*(y-yi))/(yj-yi)+xi) inside = !inside;
      }
      if (inside) expected.push(a,b,c);
    }
    const actual = triangulateLand(polygon);
    assert.deepEqual(actual.pos, p, 'positions at area ' + id);
    assert.deepEqual([...actual.idx], expected, 'triangles at area ' + id);
  }
});

test('a moved preview can populate new pages before the synchronous handoff', async () => {
  const camera = new THREE.OrthographicCamera(-5,5,5,-5,.1,100);
  camera.position.z = 10;
  const stream = spatialStream(camera, new THREE.DirectionalLight());
  const world = new THREE.Group(), pick = new Set();
  const pages = surfacePages(stream, world, pick, () => {}, 2.4);
  const m = new THREE.Mesh();
  m.userData.kind = 'road';
  await pages.street(m, source, .1, tick);
  await stream.warm([{}], tick);
  await pages.warm(tick);
  camera.position.x = 1300;
  let yields = 0;
  const count = async () => { yields++; };
  await stream.warm([null], count);
  await pages.warm(count);
  assert.ok(yields > 0);
  const prepared = m.geometry;
  stream.update();
  pages.flush();
  assert.equal(m.geometry, prepared);
  assert.deepEqual([...m.geometry.attributes.rid.array.subarray(0,3)], [4,5,6]);
});

test('pooled street cells retain survey order and dispose the shared beach copy at growth', async () => {
  const { move, pages } = fixture(8000);
  const m = new THREE.Mesh();
  m.userData.kind = 'road';
  const geometry = { ...source, pos:source.pos.slice() };
  for(let i=2;i<geometry.pos.length;i+=3) geometry.pos[i]-=8000;
  // The first triangle spans the grid seam, so both cells enter at 500.
  for (let i=9;i<18;i+=3) geometry.pos[i] -= 800;
  await pages.street(m,geometry,.1,tick);
  move(0);
  let disposed = 0;
  m.traverse(o=>o.geometry.addEventListener('dispose',()=>disposed++));
  move(500);
  assert.equal(disposed,2);
  function ids(g) {
    return [...g.index.array.slice(0,g.drawRange.count)].map(i=>g.attributes.rid.getX(i));
  }
  const ordered = [1,2,3,4,5,6,2,3,1];
  assert.deepEqual(ids(m.geometry),ordered);
  assert.deepEqual(ids(m.children[0].geometry),ordered);
  assert.equal(m.children[0].geometry.attributes.ka,m.geometry.attributes.ka);
  const g = m.geometry;
  move(0);
  assert.equal(g,m.geometry);
  assert.deepEqual(ids(g),[1,2,3,2,3,1]);
  move(500);
  assert.equal(g,m.geometry);
  assert.deepEqual(ids(g),ordered);
});
