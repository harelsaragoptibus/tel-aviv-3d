import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decodeCar, movingCarGeometry, parkingVolumes } from "../streetlife.js?v=141";

const cars = JSON.parse(readFileSync('mdl/cars.json'));
const bytes = readFileSync('mdl/cars.bin');

test('street fleet weights and variants', () => {
  assert.equal(
    cars.reduce((n, car) => n + car.weight, 0),
    100,
  );
  assert.equal(new Set(cars.map((car) => car.n)).size, cars.length);
  for (const name of ['taxi', 'sprinter']) assert.ok(cars.some((car) => car.n === name));
});

for (const car of cars)
  test(car.n + ' body and wheels in both packed levels', () => {
    assert.equal(car.lod.length, 3);
    for (const [level, { o, v, i }] of car.lod.entries()) {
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
        if (kind === 3 || kind === 4) wheels[2 * Number(x > 0) + Number(z > 0)].push([x, y]);
        if (kind === 2) lights.add(Math.sign(x));
      }
      const span = (values) => Math.max(...values) - Math.min(...values);
      const close = (actual, target, by = .03) => assert.ok(Math.abs(actual - target) <= by, car.n + ' ' + actual + ' outside tolerance of ' + target);
      close(span(xs), car.len, .07);
      close(span(body), car.w, .11);
      if (car.n !== 'taxi') assert.ok(span(ys) > car.h - .11 && span(ys) < car.h + .32, car.n + ' height ' + span(ys)); // an aerial may stand above the roof
      if (level < 2) assert.deepEqual(lights, new Set([-1, 1]), car.n + ' lamps'); // beyond 80 m the glow sprites do it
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
    assert.ok(Math.abs(2 * axle.getY(0) - car.wb) < .01, car.n + ' wheelbase');
    assert.ok(Math.abs(axle.getZ(0) - axle.getX(0)) < .01, car.n + ' wheel centre');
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
        assert.equal(bytes.readUInt16LE(uv+4*j), Math.min(65535, Math.round(car.w*32000)), car.n);
        assert.equal(bytes.readUInt16LE(uv+4*j+2), Math.min(65535, Math.round(car.h*32000)), car.n);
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

test('the distant version keeps the outline of the near one', () => {
  for (const car of cars) {
    const [near, far] = car.lod.map(({ o, v }) => { const b = [9, 9, 9, -9, -9, -9]; for (let j = 0; j < v; j++) for (let k = 0; k < 3; k++) { const q = bytes.readInt16LE(o + j * 6 + k * 2) / 4000; if (k === 1 && q > car.h) continue; b[k] = Math.min(b[k], q); b[k + 3] = Math.max(b[k + 3], q); } return b; });
    near.forEach((q, k) => assert.ok(Math.abs(q - far[k]) < .07, car.n + ' outline ' + k + ' ' + q + ' ' + far[k]));
  }
});

test('paint palette stays clear of the upholstery half of the atlas', () => {
  for (const car of cars) for (const {o,v} of car.lod) {
    const normals = o + Math.ceil(v*6/4)*4;
    const uv = normals + v*4;
    for (let j=0; j<v; j++) {
      const kind = bytes.readInt8(normals+4*j+3);
      if (kind === 1 || kind === -2 || kind === 4) continue; // cabin dimensions; plates and tyres carry places of their own
      assert.ok(bytes.readUInt16LE(uv+4*j+2) < 32768, car.n);
    }
  }
});

test('every car brings a light cabin and clear panes that stay inside its shell', () => {
  for (const car of cars) {
    assert.ok(car.cabin.i / 3 > 1200 && car.cabin.i / 3 <= 2600, car.n + ' cabin ' + car.cabin.i / 3);
    assert.ok(car.pane.i / 3 > 200 && car.pane.i / 3 <= 5200, car.n + ' panes ' + car.pane.i / 3);
    for (let j = 0; j < car.cabin.v; j++) {
      const [x, y, z] = [0, 2, 4].map((k) => bytes.readInt16LE(car.cabin.o + j * 6 + k) / 4000);
      assert.ok(Math.abs(x) < car.len / 2 + .1 && y > -.05 && y < car.h && Math.abs(z) < car.w / 2 + .03, car.n + ' cabin at ' + [x, y, z]);
    }
    const kinds = new Set(), at = car.pane.o + Math.ceil(car.pane.v * 6 / 4) * 4;
    for (let j = 0; j < car.pane.v; j++) kinds.add(bytes.readInt8(at + 4 * j + 3));
    assert.ok(kinds.has(1), car.n + ' windows');
  }
});
