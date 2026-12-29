import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {hillAt,raiseCamera,throughHill,splitFlat} from '../hill.js';
import {closeVisibility} from '../close-visibility.mjs';
import {preparePart,updateLayer} from '../road-layer.mjs';

test('a street seen at its real elevation keeps roadside trees and picks the correct carriageway',()=>{
  const x=-1320,y=-1710,grade=hillAt(x,y);
  assert.ok(grade>10);
  const camera=new THREE.OrthographicCamera(-2,2,2,-2,.1,20);
  camera.position.set(x,1,-y+10);
  const target=new THREE.Vector3(x,1,-y);
  raiseCamera(camera,target);camera.lookAt(target);
  const world=new THREE.Scene(),sun=new THREE.DirectionalLight();
  sun.position.set(50,90,0);sun.target.position.set(50,0,0);
  world.add(sun,sun.target);
  const trees=new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial(),8);
  trees.userData.kind='tree-near';trees.castShadow=true;
  for(let i=0;i<8;i++){
    trees.setMatrixAt(i,new THREE.Matrix4().makeTranslation(x+10*i,1,-y));
    trees.setColorAt(i,new THREE.Color(i/8,0,0));
  }
  world.add(trees);
  const render=closeVisibility(world,camera,sun,[],[],false,hillAt);
  render(()=>{trees.onBeforeRender();assert.equal(trees.count,1);});
  assert.equal(trees.count,8);
  const part={n:4,pos:Float32Array.of(x-3,0,-y+3,x+3,0,-y+3,x+3,0,-y-3,x-3,0,-y-3),
    rid:Float32Array.of(21,21,21,21),idx:Uint32Array.of(0,1,2,0,2,3),
    runs:[{order:21,start:0,end:6}]};
  const original=part.pos;
  preparePart(part);
  const make=g=>{
    const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial());
    assert.equal(g.drawRange.count,0);
    splitFlat(m);
    assert.equal(m.geometry,g);
    return m;
  };
  const road=updateLayer(null,[part],make);
  assert.equal(part.pos,original);
  assert.equal(road.geometry.drawRange.count,6);
  assert.equal(road.children.length,0);
  const ray=new THREE.Raycaster(new THREE.Vector3(x,grade+12,-y),new THREE.Vector3(0,-1,0));
  const hit=throughHill(ray,()=>ray.intersectObject(road,false)[0]);
  assert.equal(hit.object.geometry.attributes.rid.getX(hit.face.a),21);
  assert.equal(road.material.depthTest,true);
});
