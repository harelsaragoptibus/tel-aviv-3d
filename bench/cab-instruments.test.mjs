import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createCab} from '../cab.js';

// Canvas paint is immaterial here. Trace the real geometry in both
// dashboard meshes, with the driver at either extreme of the seat motion.
function model(low){
  const original=globalThis.document;
  const ctx=new Proxy({},{get:(o,k)=>o[k]??(()=>{})});
  globalThis.document={createElement:()=>({getContext:()=>ctx})};
  try{return createCab(low);}
  finally{if(original)globalThis.document=original;else delete globalThis.document;}
}
for(const low of [true,false]){
  test('instruments clear the visor, binnacle, wheel and spokes on '+(low?'phone':'desktop'),()=>{
    const {scene,wheel,eye,update}=model(low),screen=scene.getObjectByName('instruments');
    eye.fov=low?85:68;eye.aspect=low?375/812:16/9;eye.updateProjectionMatrix();
    const ray=new T.Raycaster();
    for(const s of [-1,1]){
      update({yaw:0,pitch:-.242,turn:0,speed:32,night:0,rain:0,
        time:s*Math.PI/16,dt:1/60,sun:new T.Vector3(.6,.8,0),heading:0,cloud:0});
      eye.updateMatrixWorld();
      scene.updateMatrixWorld(true);
      const objects=scene.children.filter(m=>m.visible&&m.isMesh&&m!==screen&&m!==wheel);
      // Outer scales and units, speed at centre and the indicator at the top.
      for(const u of [-.93,-.67,-.25,0,.25,.67,.93])for(const v of [-.88,0,.88]){
        const q=screen.localToWorld(new T.Vector3(u*.275,v*.0935,0));
        const ndc=q.clone().project(eye);
        if(!low || Math.abs(u)<=.67)assert.ok(Math.max(Math.abs(ndc.x),Math.abs(ndc.y))<1);
        const dir=q.clone().sub(eye.position);
        ray.far=dir.length()-.0001;
        ray.set(eye.position,dir.normalize());
        assert.equal(ray.intersectObjects(objects,false).length,0,'shroud at '+[s,u,v]);
        const original=wheel.quaternion.clone();
        for(let i=0;i<8;i++){
          wheel.quaternion.copy(original);wheel.rotateZ(i*Math.PI/4);wheel.updateMatrixWorld();
          assert.equal(ray.intersectObject(wheel,false).length,0,'rim at '+[s,u,v,i]);
        }
        wheel.quaternion.copy(original);
      }
    }
  });
}
