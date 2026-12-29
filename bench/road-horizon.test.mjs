import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {spatialStream, roadHorizon} from '../spatial-stream.mjs';

test('at eye level only the distant road detail is deferred, with margin on return',()=>{
  const c=new THREE.PerspectiveCamera(55,1,.1,10000);
  const sun=new THREE.DirectionalLight();
  const stream=spatialStream(c,sun);
  c.position.set(0,1.6,0);
  const box=new THREE.Box3(new THREE.Vector3(-5,0,-1270),new THREE.Vector3(5,4,-1250));
  const visible=new Set();
  for(const [label,band] of [['road',1],['land',0]]){
    stream.watch(box,()=>label,value=>visible.add(value),()=>visible.delete(label),null,band);
  }
  stream.update();
  assert.deepEqual([...visible],['land']);
  c.position.y=23;
  stream.update();
  assert.ok(visible.has('road'));
  c.position.y=9;
  stream.update();
  assert.ok(visible.has('road'),'hold the same cell during a small zoom');
  c.position.y=1.6;
  stream.update();
  assert.deepEqual([...visible],['land']);
  c.fov=24;
  c.updateProjectionMatrix();
  stream.update();
  assert.ok(visible.has('road'));
});

test('the opening view and phone retain more road detail when the street is visible from above',()=>{
  const c=new THREE.PerspectiveCamera(55,1,.1,16000);
  c.position.y=165;
  assert.ok(roadHorizon(c)>3000);
  assert.ok(roadHorizon(c,true)>2000);
  assert.ok(roadHorizon(c,true)<roadHorizon(c));
});
