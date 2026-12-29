import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {wavePatch,waterBody} from '../water-base.mjs';
import {setHouses,watch,hillAt} from '../hill.js';

test('camera-relative breakers never inherit foundations from the map origin',()=>{
  const house={pts:[[-20,-11],[0,-11],[0,5],[-20,5]],style:3,h:28};
  setHouses([house],()=>1);
  assert.ok(house.hl>10);
  const group=new THREE.Group();
  watch(group);
  const water=wavePatch(waterBody(false));
  group.add(water);
  for(const [x,y] of [[-2909,-1261],[-2700,-905],[-3013,-1053]]){
    water.position.set(x,-2.4,-y);
    assert.ok(hillAt(x,y)<.1);
    assert.equal(water.geometry.attributes.aLift,undefined);
    assert.equal(water.material.defines.LOCAL_SPACE,1);
    const p=water.geometry.attributes.position;
    for(let i=0;i<p.count;i++)assert.ok(Math.abs(p.getY(i))<1e-5);
  }
});
test('sea surface keeps water dielectric on desktop and has a mobile fallback',()=>{
 const sea=waterBody(false);
 assert.equal(sea.metalness,0);assert.ok(sea.roughness>0&&sea.roughness<.3);
 assert.ok(waterBody(true).isMeshLambertMaterial);
});
