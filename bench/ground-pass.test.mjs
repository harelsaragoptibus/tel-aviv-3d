import test from 'node:test';
import assert from 'node:assert/strict';
import {Mesh,MeshStandardMaterial,AlwaysDepth,LessEqualDepth,EqualStencilFunc,ReplaceStencilOp} from 'three';
import {shellOrder,earlyShells,surfaceDepth} from '../ground-pass.mjs';

test('all ground respects the highway cut, and only inset water tests the building mask',()=>{
  const house=new MeshStandardMaterial();
  earlyShells(house);
  assert.ok(-4900<shellOrder&&shellOrder<-4000);
  assert.equal(house.stencilZPass,ReplaceStencilOp);
  const write=n=>(n&~house.stencilWriteMask)|(house.stencilRef&house.stencilWriteMask);
  assert.equal(write(1)&1,1);
  const land=new Mesh(),river=new Mesh();
  river.material.userData.insetRiver=true;
  surfaceDepth(land,true);
  surfaceDepth(river,true);
  const check=(o,n)=>((n&o.material.stencilFuncMask)===o.material.stencilRef);
  for(const o of [land,river]){
    assert.equal(o.material.stencilFunc,EqualStencilFunc);
    assert.ok(check(o,0)&&!check(o,1)&&!check(o,write(1)));
    assert.ok(o.material.depthTest);
  }
  assert.ok(!check(river,write(0))&&check(land,write(0)));
  assert.ok(river.material.depthWrite&&river.material.depthFunc===AlwaysDepth);
  assert.ok(!land.material.depthWrite&&land.material.depthFunc===LessEqualDepth);
});

test('plain and phone layers keep the original paint ordering and height',()=>{
  const o=new Mesh();
  surfaceDepth(o,false);
  assert.ok(!o.material.depthTest&&!o.material.depthWrite&&o.userData.flatLayer);
  assert.equal(o.material.stencilFuncMask,1);
  assert.equal(o.position.y,0);
});
