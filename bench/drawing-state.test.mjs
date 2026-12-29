import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {bindShape} from '../instance-bindings.mjs';
import {lookAhead,reflectPrograms} from '../gpu-warmup.mjs';
import {vehicleField} from '../reflected-traffic.mjs';

test('instance batches keep their own VAOs and release only the borrowed wrappers',()=>{
  const body=new T.BoxGeometry(1,2,3);
  const mat=new T.MeshBasicMaterial();
  const make=()=>bindShape(new T.InstancedMesh(body,mat,4));
  const a=make(),b=make();
  assert.notEqual(a.geometry.id,b.geometry.id);
  assert.equal(a.geometry.index,b.geometry.index);
  assert.equal(b.geometry.attributes.position,body.attributes.position);
  let released=0;
  a.geometry.addEventListener('dispose',e=>{
    assert.equal(e.target.index,null);
    assert.equal(Object.keys(e.target.attributes).length,0);
    released++;
  });
  a.geometry.drawRange.count=0;
  assert.equal(body.drawRange.count,Infinity);
  a.dispose();a.dispose();
  assert.equal(released,1);
  assert.equal(b.geometry.index.count,36);
  assert.equal(b.geometry.attributes.position.count,24);
});

test('prepare unloaded land pages but defer skin programs and released links',()=>{
  const group=new T.Group(),road=new T.Mesh(),person=new T.Mesh(new T.PlaneGeometry()),used=new T.Mesh(new T.PlaneGeometry());
  road.userData.kind='grounds';person.userData.deferredSkin=true;
  group.add(road,person,used);group.visible=false;
  const programs=[],variants=new Set();
  lookAhead(group,variants,programs);lookAhead(group,variants,programs);
  assert.deepEqual(programs,[road,used]);
  let checks=0;
  const p={program:{},usedTimes:1,getAttributes(){checks++;},getUniforms(){checks++;}};
  assert.equal(reflectPrograms([p,null,{...p,usedTimes:0},{...p,program:null}]),1);
  assert.equal(checks,2);
});

test('upload the moving reflection field again on return to street level',()=>{
  const {uniforms,tick}=vehicleField();
  const eye={x:0,y:1.7,z:0},car={mi:0,x:3,y:5,yaw:0};
  for(const h of [68,1.7,90,3.4]){
    eye.y=h;
    tick({eye,cars:[car],specs:[{w:1.9,len:4.2,h:1.78}],base:()=>0,lights:1});
    assert.equal(uniforms.mrCount.value,h>42?0:1);
    assert.equal(uniforms.mrVehicles.needsUpdate,h<=42);
  }
});
