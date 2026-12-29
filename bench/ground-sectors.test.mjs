import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {sectors,sectorise} from '../ground-sectors.mjs';

test('a border crossing, including every lifted vertex, stays in the exact face partition',()=>{
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute([-850,0,20,300,1,-40,40,0,500,1600,0,80,1630,1,270],3));
  g.setAttribute('aLift',new T.Float32BufferAttribute([13,4,24,11,31],1));
  g.setIndex([0,1,2,1,2,3,3,2,4]);
  const parts=sectors(g,500);
  assert.ok(parts.length>1);
  const seen=[];
  for(const part of parts){
    assert.equal(part.attributes.position,g.attributes.position);
    for(const id of part.index.array){
      const p=new T.Vector3().fromBufferAttribute(g.attributes.position,id);
      p.y+=g.attributes.aLift.getX(id);
      assert.ok(part.boundingBox.containsPoint(p)&&part.boundingSphere.containsPoint(p));
    }
    for(let k=0;k<part.index.count;k+=3)seen.push([...part.index.array.slice(k,k+3)].join());
  }
  assert.deepEqual(seen.sort(),['0,1,2','1,2,3','3,2,4']);
});

test('terrain sectors inherit render state and one copy of the vertical transform',()=>{
  const m=new T.Mesh(new T.PlaneGeometry(5100,2000,115,101).rotateX(-Math.PI/2));
  m.position.y=-.3;m.castShadow=true;m.renderOrder=-302;m.onBeforeRender=()=>{};
  const n=m.geometry.index.count;
  sectorise(m,1000);
  m.updateMatrixWorld();
  let total=0;
  m.traverse(o=>{
    assert.equal(o.onBeforeRender,m.onBeforeRender);assert.equal(o.renderOrder,-302);
    assert.equal(o.castShadow,true);assert.equal(o.matrixWorld.elements[13],-.3);
    assert.ok(o.geometry.boundingBox.max.y>=48);
    total+=o.geometry.index.count;
  });
  assert.ok(m.children.length>10);assert.equal(total,n);
});
