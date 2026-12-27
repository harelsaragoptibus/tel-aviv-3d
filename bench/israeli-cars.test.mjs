import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decodeCar, movingCarGeometry, parkingVolumes } from "../streetlife.js?v=25";

const cars = JSON.parse(readFileSync('mdl/cars.json'));
const bytes = readFileSync('mdl/cars.bin');

test('street fleet weights and variants', () => {
  assert.equal(
    cars.reduce((n, car) => n + car.weight, 0),
    100,
  );
  assert.equal(new Set(cars.map((car) => car.n)).size, 14);
  for (const name of ['taxi', 'berlingo']) assert.ok(cars.some((car) => car.n === name));
});

for (const car of cars)
  test(car.n + ' body and wheels in both packed levels', () => {
    assert.equal(car.lod.length, 2);
    for (const { o, v, i } of car.lod) {
      const normals = o + Math.ceil((v * 6) / 4) * 4;
      const indices = normals + v * 8;
      const wheels = [[], [], [], []];
      const xs = [],
        ys = [],
        body = [];
      const lights = new Set();
      for (let j = 0; j < v; j++) {
        const [x, y, z] = [0, 2, 4].map((k) => bytes.readInt16LE(o + j * 6 + k) / 4000);
        const kind = bytes[normals + 4 * j + 3];
        xs.push(x);
        ys.push(y);
        // Exclude the mirrors above the beltline.
        if (y < 0.74) body.push(z);
        if (kind === 3) wheels[2 * Number(x > 0) + Number(z > 0)].push([x, y]);
        if (kind === 2) lights.add(Math.sign(x));
      }
      const span = (values) => Math.max(...values) - Math.min(...values);
      const close = (actual, target) => assert.ok(Math.abs(actual - target) <= 0.03, actual + ' outside tolerance of ' + target);
      close(span(xs), car.len);
      close(span(body), car.w);
      if (car.n !== 'taxi') close(span(ys), car.h);
      assert.deepEqual(lights, new Set([-1, 1]));
      for (const wheel of wheels) {
        const x = wheel.map((p) => p[0]),
          y = wheel.map((p) => p[1]);
        close(span(x), span(y));
        close(Math.min(...y), 0);
        close(Math.abs(Math.min(...x) + Math.max(...x)), car.wb);
        assert.ok(span(x) > 0.49);
      }
      for (let j = 0; j < i; j++) assert.ok(bytes.readUInt16LE(indices + 2 * j) < v);
    }
  });

test('packed records are shared between parked and moving cars with one axle record per batch', () => {
  const raw = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  for (const car of cars) for (const lod of car.lod) {
    const parked = decodeCar(lod, raw);
    const moving = movingCarGeometry(parked, 64);
    const { normal, aKind, axle } = moving.attributes;
    assert.equal(normal.data, aKind.data);
    assert.equal(normal.data.stride, 4);
    assert.equal(normal.normalized, true);
    assert.equal(aKind.normalized, false);
    assert.equal(axle.count, 1);
    assert.equal(axle.meshPerAttribute, 64);
    assert.ok(Math.abs(2 * axle.getY(0) - car.wb) < .005);
    assert.ok(Math.abs(axle.getZ(0) - axle.getX(0)) < .005);
    assert.ok(axle.getW(0) > .5 && axle.getW(0) < car.w / 2);
    for (const key of Object.keys(parked.attributes)) assert.equal(parked.attributes[key], moving.attributes[key]);
  }
});

test('glass UVs carry the model envelope at both resolutions', () => {
  for (const car of cars) {
    for (const {o,v} of car.lod) {
      const normals = o + Math.ceil(v*6/4)*4;
      const uv = normals+v*4;
      let panes = 0;
      for (let j=0; j<v; j++) {
        if (bytes[normals+4*j+3] !== 1) continue;
        assert.equal(bytes.readUInt16LE(uv+4*j), Math.round(car.w*32000), car.n);
        assert.equal(bytes.readUInt16LE(uv+4*j+2), Math.round(car.h*32000), car.n);
        panes++;
      }
      assert.ok(panes > 0, car.n);
    }
  }
});

test('parking tests rotated bodies against extra ground-floor sections', () => {
  const ring = [[50.9,-6],[51.1,-6],[51.1,6],[50.9,6]];
  const check = parkingVolumes([{vols:[{pts:ring,y0:0,y1:12}]}]);
  const spec = {len:4.4,w:1.8,h:1.5};
  assert.ok(check([49.5,0,0],spec));
  assert.ok(!check([49.5,0,Math.PI/2],spec));
  assert.ok(!check([49.5,8.8,.5],spec));
  const overhead = parkingVolumes([{vols:[{pts:ring,y0:4,y1:12}]}]);
  assert.ok(!overhead([49.5,0,0],spec));
  const surround = parkingVolumes([{vols:[{pts:[[-5,-5],[5,-5],[5,5],[-5,5]],y0:0,y1:10}]}]);
  assert.ok(surround([0,0,0],spec));
});

test('packed body is connected from nose to tail with no exposed panel seams', () => {
  for (const car of cars) for (const {o,v,i} of car.lod) {
    // The generator appends the welded outer shell last. Visit that connected
    // surface only, excluding standalone lights, glass, trim and wheels.
    const ix = new Uint16Array(bytes.buffer,bytes.byteOffset+o+Math.ceil(6*v/4)*4+8*v,i);
    const parent = Array.from({length:v},(_,j)=>j);
    function root(a) {
      while (parent[a] !== a) {
        parent[a] = parent[parent[a]];
        a = parent[a];
      }
      return a;
    }
    for (let j=0; j<i; j+=3) {
      const a=root(ix[j]);
      parent[root(ix[j+1])]=a;
      parent[root(ix[j+2])]=a;
    }
    const end=root(v-1), edges=new Set();
    for (let j=0; j<i; j+=3) {
      if (root(ix[j]) !== end) continue;
      for (let k=0; k<3; k++) {
        const a=ix[j+k], b=ix[j+(k+1)%3];
        if (!edges.delete(b*v+a)) edges.add(a*v+b);
      }
    }
    const xs=[];
    for (const edge of edges) {
      const at=o+6*Math.floor(edge/v);
      const x=bytes.readInt16LE(at)/4000, y=bytes.readInt16LE(at+2)/4000;
      xs.push(x);
      // Only the open bottom and the wheel wells are allowed boundaries.
      assert.ok(y<.24 || (Math.abs(Math.abs(x)-car.wb/2)<.43 && y<.80),car.n+' exposed seam '+[x,y]);
    }
    assert.ok(Math.max(...xs)-Math.min(...xs)>car.len-.35,car.n+' disconnected bumper');
  }
});

test('both LODs retain paired optical surfaces and the same grille style', () => {
  const styles = new Set();
  for (const car of cars) {
    const kinds = car.lod.map(({o,v}) => {
      const normals = o + Math.ceil(6*v/4)*4;
      const uv = normals + v*4;
      const corners = [new Set(),new Set()];
      const grille = new Set();
      for (let j=0; j<v; j++) {
        const kind = bytes.readInt8(normals+4*j+3);
        if (kind >= 0) continue;
        assert.ok(bytes.readInt16LE(o+6*j)>0, car.n+' optical material behind centre');
        if (kind !== -1) {
          assert.ok(kind >= -5);
          grille.add(kind);
          styles.add(kind);
          continue;
        }
        const side = Number(bytes.readInt16LE(o+6*j+4)>0);
        const u = bytes.readUInt16LE(uv+4*j), t = bytes.readUInt16LE(uv+4*j+2);
        if ((u===0 || u===65535) && (t===0 || t===65535)) corners[side].add(u+','+t);
      }
      assert.equal(grille.size,1,car.n);
      for (const lens of corners) assert.equal(lens.size,4,car.n+' incomplete lens');
      return [...grille][0];
    });
    assert.equal(kinds[0],kinds[1],car.n);
  }
  assert.equal(styles.size,4);
});

test('paint palette stays clear of the upholstery half of the atlas', () => {
  for (const car of cars) for (const {o,v} of car.lod) {
    const normals = o + Math.ceil(v*6/4)*4;
    const uv = normals + v*4;
    for (let j=0; j<v; j++) {
      const kind = bytes.readInt8(normals+4*j+3);
      if (kind === 1 || kind === -1) continue; // cabin dimensions and lens coordinates
      assert.ok(bytes.readUInt16LE(uv+4*j+2) < 32768, car.n);
    }
  }
});

test('crossovers retain their shorter side glass, raised sills and larger tyres at both resolutions', () => {
  for (const name of ['tucson', 'sportage', 'atto3']) {
    const car = cars.find(c => c.n === name);
    for (const {o,v} of car.lod) {
      const normals = o + Math.ceil(v*6/4)*4;
      let tyreTop = 0, sill = Infinity, quarter = Infinity;
      for (let j=0; j<v; j++) {
        const pos = o+6*j;
        const x = bytes.readInt16LE(pos)/4000;
        const y = bytes.readInt16LE(pos+2)/4000;
        const z = bytes.readInt16LE(pos+4)/4000;
        const kind = bytes.readInt8(normals+4*j+3);
        if (kind === 3) tyreTop = Math.max(tyreTop,y);
        if (kind === 0 && Math.abs(x)<.8) sill = Math.min(sill,y);
        if (kind === 1 && Math.abs(z)>.74) quarter = Math.min(quarter,x);
      }
      assert.ok(tyreTop > .715 && tyreTop < .76, name+' tyre diameter');
      assert.ok(sill > .18 && sill < .23, name+' sill');
      assert.ok(quarter > -1.62 && quarter < -1.35, name+' quarter glass');
    }
  }
});
