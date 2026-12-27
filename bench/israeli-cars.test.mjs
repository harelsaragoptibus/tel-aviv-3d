import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decodeCar, movingCarGeometry } from "../streetlife.js?v=21";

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
