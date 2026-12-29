import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BufferGeometry, BufferAttribute, Vector3, Box3 } from 'three';
import { BridgeTile } from '../bridge-tile.mjs';
import { tileFinish, chooseDetail, focalLength } from '../projected-detail.mjs';

const box=new Box3(new Vector3(1200,-2,-2),new Vector3(1450,30,56));

function roof(faces) {
  const g=new BufferGeometry(), uv=new Float32Array(faces.length*9);
  for (const [i,type] of faces.entries()) for (let j=0;j<3;j++) uv[i*9+j*3+2]=type;
  g.setAttribute('position',new BufferAttribute(new Float32Array(uv.length),3));
  g.setAttribute('aCourse',new BufferAttribute(uv,3));
  return tileFinish(g);
}

test('ridge caps retain their winding and order after the tile slopes',()=>{
  const g=roof([2,0,1,2,0]);
  assert.equal(g.userData.finish.first,9);
  assert.deepEqual(Array.from(g.index.array),[3,4,5,6,7,8,12,13,14,0,1,2,9,10,11]);
  assert.equal(g.index.version,0);
  const ordinary=roof([0,0,1]);
  assert.equal(ordinary.index,null);
  chooseDetail(ordinary,box,new Vector3(),500);
  assert.equal(ordinary.drawRange.count,Infinity);
});

test('the nearest page edge, lens and overlap control projected detail without replacing buffers',()=>{
  const g=roof([2,0,2]), idx=g.index;
  const near=new Vector3(1250,0,0), eye=new Vector3();
  chooseDetail(g,box,near,640);
  assert.equal(g.drawRange.count,9);
  chooseDetail(g,box,eye,1000);
  assert.equal(g.drawRange.count,9);
  chooseDetail(g,box,eye,800);
  assert.equal(g.drawRange.count,3);
  chooseDetail(g,box,eye,1000);
  assert.equal(g.drawRange.count,3);
  for(const f of [focalLength({fov:22}),focalLength({fov:50,zoom:2}),focalLength({fov:60},1600)]){
    chooseDetail(g,box,eye,f);
    assert.equal(g.drawRange.count,9);
    chooseDetail(g,box,eye,focalLength({fov:64}));
    assert.equal(g.drawRange.count,3);
  }
  assert.equal(g.index,idx);
  assert.equal(g.index.version,0);
});

test('complete bridge supports, flared cheeks, deck, near rails and paint survive distance changes',()=>{
  function make(m='solid',near=false) {
    const page=new BridgeTile(m,near);
    const add=(w,h,top=w)=>page.quad([0,0,0],[w,0,0],[top,0,h],[0,0,h],[.5,.3,.2]);
    add(.1,2); add(.1,9); add(5,2); add(.1,1,1); add(.1,1);
    page.seal();
    return page.expand().next().value;
  }
  const g=make();
  assert.equal(g.userData.finish.first,18);
  assert.deepEqual(Array.from(g.index.array),[...Array.from({length:18},(_,i)=>i+6),0,1,2,3,4,5,24,25,26,27,28,29]);
  assert.equal(g.attributes.color.count,30);
  for(const geometry of [make('solid',true),make('asphalt'),make('paint')]){
    assert.equal(geometry.index,null);
    assert.equal(geometry.attributes.position.count,30);
  }
});

test('large ridge pages retain indices above the 16-bit range',()=>{
  const faces=Array(21850).fill(1);
  faces[0]=2;
  const g=roof(faces);
  assert.ok(g.index.array instanceof Uint32Array);
  assert.equal(g.index.array[g.userData.finish.first-1],65549);
});
