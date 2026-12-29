import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {craftSections,length,craftAisle,craftFloor,craftLamp,craftYaw} from '../binyamin-row.mjs';
import {fairOpen,placeCraft,craftIndex,insidePitch,separate,half,depth} from '../fair-layout.mjs';
import {stall} from '../artisans.mjs';
import {StreetSolids} from '../street-solids.mjs';

const q=craftSections();
const clear=()=>true;
const blank={trees:()=>[],taken:()=>false,clear,free:clear};
test('Binyamin mitres preserve the metric cross section, continuous channel and painted limits',()=>{
  assert.ok(length>307 && length<334);
  assert.equal(q.at(-1).s,length);
  for(const [i,p] of q.entries()){
    assert.ok(craftFloor(p.x,p.y));
    assert.ok(craftAisle(p.x,p.y));
    assert.ok(!craftLamp(p.x,p.y,()=>10));
    assert.ok(Number.isFinite(craftYaw(p.y)));
    if(!i)continue;
    const a=q[i-1],l=p.s-a.s,dx=(p.x-a.x)/l,dy=(p.y-a.y)/l;
    assert.ok(l>0);
    assert.ok(Math.abs(p.nx*dy-p.ny*dx-1)<1e-9);
    for(let side of [-1,1]){
      const x=(p.x+a.x)/2,y=(p.y+a.y)/2;
      const d=(s,fn=craftAisle)=>fn(x+dy*side*s,y-dx*side*s);
      assert.ok(d(2.16)&&!d(2.18)&&d(2.18,craftFloor));
    }
  }
  assert.ok(!craftFloor(0,0));
});
test('Craft lights leave room at the trunk and on the aisle',()=>{
  assert.ok(!craftLamp(-2206,-2219.8,()=>.93));
  assert.ok(craftLamp(-2206,-2219.8,()=>1.5));
  assert.ok(!craftLamp(-2191,-2294,()=>2.12));
  assert.ok(craftLamp(0,0,()=>{throw Error('not in this street')}));
});
test('Craft market schedule including exact boundaries',()=>{
  for(let i=0;i<7;i++){
    const on=i===2||i===5;
    assert.equal(fairOpen(i,9.49),false);
    assert.equal(fairOpen(i,9.5),on);
    assert.equal(fairOpen(i,16.49),on);
    assert.equal(fairOpen(i,16.5),i===2);
    assert.equal(fairOpen(i,17),false);
  }
});
test('Each pitch clears trees at the corners, poles, other pitches and the pedestrian lane',()=>{
  const ref=placeCraft(blank);
  const sample=ref[17], a=ref[15];
  const trunk=[sample.x+half*sample.c-depth*sample.s,sample.y+half*sample.s+depth*sample.c];
  const sites=placeCraft({...blank,trees:()=>[trunk],taken:(x,y,r)=>Math.hypot(x-a.x,y-a.y)<.12+r});
  const near=craftIndex(sites);
  assert.ok(sites.length>90);
  for (const p of sites) {
    assert.ok(!insidePitch(p,...trunk,.75));
    assert.ok(!insidePitch(p,a.x,a.y));
    assert.ok(near(p.x,p.y));
    for(const s of [-1,1]){
      const x=p.x+half*p.c*s-depth*p.s,y=p.y+half*p.s*s+depth*p.c;
      assert.ok(!craftAisle(x,y,.21));
    }
    for(const other of sites)if(p!==other)assert.ok(separate(p,other));
  }
});
test('Main and near market geometry share coordinates, valid triangles and grounded feet',()=>{
  const seen=new Set(),C=hex=>new THREE.Color(hex);
  for(const p of placeCraft(blank)){
    const A=new StreetSolids(),D=new StreetSolids(),M=new StreetSolids();
    const type=stall(A,D,p,C);
    assert.equal(stall(M,null,p,C),type);
    if(seen.has(type))continue;
    seen.add(type);
    assert.ok(M.triangles<A.triangles+D.triangles);
    for(const b of [A,D,M]){
      const g=b.seal();g.computeBoundingBox();
      assert.ok(g.boundingBox.max.y<3.2 && g.boundingBox.min.y>=0);
      if(b!==D)assert.equal(g.boundingBox.min.y,0);
      for(const v of b.points)assert.ok(Number.isFinite(v));
      for(let i=0;i<b.normals.length;i+=3){
        assert.ok(Math.hypot(...b.normals.subarray(i,i+3))>.99);
      }
      g.dispose();
    }
    if(seen.size===4)break;
  }
  assert.equal(seen.size,4);
});
