import test from 'node:test';
import assert from 'node:assert/strict';
import { Color, InstancedMesh, Matrix4, MeshStandardMaterial, Scene, SphereGeometry, Vector3 } from 'three';
import { createFarTrees, loadFarTrees } from '../fartrees.js';
import { KIND } from '../trees.js';
import { formOf } from '../grow.js';

function samples(length) {
  const info={kinds:Array.from({length},()=>[1,1,.5]),cols:21,rows:Math.ceil(16*length/21),el:[4,30,56,84]};
  const solid=new SphereGeometry(1,6,5),world=new Scene();
  const cards=createFarTrees({Lit:MeshStandardMaterial,KIND,pictures:{info},sunDir:new Vector3(1,1,0),solid});
  const ids=[28,27,1,7,999];
  const prior=new InstancedMesh(solid,cards.mat,ids.length);
  prior.userData.list=ids.map((id,i)=>{
    prior.setMatrixAt(i,new Matrix4().makeTranslation(i*10,0,-i));
    return [i*10,i,id,4,0,prior,i,1,1,.25,.98];
  });
  world.add(prior);
  const tile={treeMeshes:[prior]};
  cards.dress(tile,world);
  assert.equal(cards.trees,ids.length);
  const m=tile.treeMeshes[0], col=new Color(), kinds=[];
  for(const tr of m.userData.list) {
    assert.equal(tr[5],m);
    m.getColorAt(tr[6],col);
    const id=Math.floor(col.r/4);
    assert.equal(id%4,formOf(tr[0],tr[1]));
    assert.ok(Math.abs(col.g-.98)<1e-6);
    assert.ok(Math.abs(col.r-4*id-.98*.965)<1e-4);
    assert.ok(Math.abs(col.b-.98*1.035)<1e-6);
    kinds.push(Math.floor(id/4));
  }
  return kinds;
}

test('the short fan palm has its own frame when available, with a legacy fallback',()=>{
  assert.deepEqual(samples(29),[28,27,1,7,0]);
  assert.deepEqual(samples(28),[1,27,1,7,0]);
});

test('both tiers request layout, colour and lighting from the same atlas release',async t=>{
  const requests=[], previous=globalThis.createImageBitmap;
  t.mock.method(globalThis,'fetch',async url=>{
    requests.push(url);
    return {json:async()=>({}),blob:async()=>({})};
  });
  globalThis.createImageBitmap=async()=>({width:1,height:1});
  t.after(()=>{
    if(previous)globalThis.createImageBitmap=previous;
    else delete globalThis.createImageBitmap;
  });
  for(const low of [false,true]){
    const {colour,normal}=await loadFarTrees(low);
    const s=low?'_s':'';
    assert.deepEqual(requests.splice(0).sort(),[
      'fartrees.json?v=2',`tex/fartree_colour${s}.webp?v=2`,`tex/fartree_normal${s}.webp?v=2`
    ]);
    colour.dispose();normal.dispose();
  }
});
