import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {fixtureFinish,fitFixture} from '../fixture-finish.mjs';
import {KITS} from '../furniture-kits.js';
import {TYPICAL} from '../typical.js';
import {PLAYKITS} from '../playkit.js';

test('paint insulates iron, steel shines and rubber stays rough',()=>{
  const rim=fixtureFinish('bike',0xb4b9bc), paint=fixtureFinish('hydrant',0xd13e3a);
  const tyre=fixtureFinish('bike',0x222222);
  assert.ok(rim[1]>180);
  assert.equal(paint[1],0);
  assert.ok(tyre[0]>paint[0] && tyre[1]===0);
});
test('every solid furniture kit has a compact finish for each vertex',()=>{
  for(const [k,[build]] of Object.entries({...KITS,...PLAYKITS,...TYPICAL})){
    if(k==='pad') continue;
    const geo=fitFixture(build(),k,THREE), attr=geo.attributes.aFinish;
    assert.equal(attr?.count,geo.attributes.position.count,k);
    assert.ok(attr.normalized && attr.array.byteLength===attr.count*2,k);
    assert.ok(attr.getX(0)>0 && attr.getX(0)<1,k);
    geo.dispose();
  }
});
