import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {shelterKit} from '../stopkit.js';

function shelter(lowq) {
  // Only the support geometry is being tested. The kit also paints a poster atlas.
  const ctx=new Proxy({}, {get:()=>()=>ctx});
  const previous=globalThis.document;
  globalThis.document={createElement:()=>({getContext:()=>ctx})};
  try {return shelterKit(THREE.MeshStandardMaterial,lowq);}
  finally {
    if(previous===undefined) delete globalThis.document;
    else globalThis.document=previous;
  }
}

function bounds(g,start,count) {
  const b=new THREE.Box3(),v=new THREE.Vector3();
  for(let i=0;i<count;++i) b.expandByPoint(v.fromBufferAttribute(g.attributes.position,start+i));
  return b;
}
function overlap(a,b,axis) {
  return Math.min(a.max[axis],b.max[axis])-Math.max(a.min[axis],b.min[axis]);
}
for(const low of [false,true])test((low?'phone':'desktop')+' shelter has supported panes and uprights',()=>{
  const {frame,glass,panes}=shelter(low);
  assert.ok(panes.transparent && !panes.depthWrite);
  // The merged frame starts with seven roof boxes. Four post assemblies
  // follow, each a ten-sided closed cylinder, plate and bracket.
  let start=0;
  const part=(n=36)=>{const b=bounds(frame,start,n);start+=n;return b;};
  const roof=Array.from({length:7},()=>part());
  const posts=Array.from({length:4},()=>{
    const post=part(120),plate=part();
    part();
    assert.ok(Math.abs(plate.min.y)<1e-6);
    assert.ok(overlap(post,plate,'y')>.003);
    assert.ok(overlap(post,roof[5],'y')>.003);
    assert.ok(plate.intersectsBox(post) && roof[5].intersectsBox(post));
    return post;
  });
  const [bottom,top,left,right,sideBottom,sideTop]=Array.from({length:6},()=>part());
  const supports=[[posts[0],left,bottom,top],[left,right,bottom,top],[posts[0],posts[2],sideBottom,sideTop]];
  assert.equal(glass.attributes.position.count,108);
  for(const [i,arr] of supports.entries()){
    const pane=bounds(glass,i*36,36);
    for(const [j,part] of arr.entries()) {
      assert.ok(part.intersectsBox(pane));
      assert.ok(overlap(pane,part,j>1?'y':i===2?'z':'x')>.003);
    }
  }
  const b=bounds(frame,0,frame.attributes.position.count);
  assert.ok(Math.abs(b.max.x-2.86)<.001 && Math.abs(b.min.x+2.15)<.001);
  assert.ok(Math.abs(b.max.y-3.37)<.001 && Math.abs(b.min.y)<1e-6);
});
