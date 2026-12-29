import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { buildListed, LISTED } from '../listed.js';
import { readFileSync } from 'node:fs';

const ids=[17446,12921,36753,1892];
function sample(){
  const src=Buffer.from(readFileSync('buildings.b64.txt','utf8'),'base64');
  const n=src.readUInt32LE(0),houses=[];
  let j=8+12*n;
  for(let i=0;i<n;i++){
    const v=8+12*i,k=src.readUInt16LE(v+4);
    if(ids.includes(i)){
      const pts=Array.from({length:k},(_,u)=>[src.readInt16LE(j+u*4)*.25,src.readInt16LE(j+u*4+2)*.25]);
      const area=pts.reduce((s,[x,y],l)=>s+x*pts[(l+1)%k][1]-y*pts[(l+1)%k][0],0);
      if(area<0)pts.reverse();
      houses[i]={i,pts,h:LISTED[i].h|| (i===17446?10.05:src.readUInt16LE(v)*.1)};
    }
    j+=k*4;
  }
  return houses;
}
test('surveyed frontages stay attached to the correct side of their own footprint',()=>{
  const houses=sample();
  for(const [i,e,l] of [[12921,5,45],[17446,9,10.9],[36753,1,16],[1892,7,13.5]]){
    const p=houses[i].pts, [x,y]=p[e],[u,v]=p[(e+1)%p.length];
    assert.ok(Math.abs(Math.hypot(u-x,v-y)-l)<.62);
  }
  for(const i of ids){
    const b=houses[i],only=[];only[i]=b;
    let full;
    for(const low of [false,true]){
      const wrap=new T.Group();
      const meshes=buildListed(only,new T.MeshBasicMaterial(),wrap,new T.MeshBasicMaterial(),low);
      assert.equal(meshes.length,2);
      let triangles=0;
      for(const mesh of meshes){
        const geometry=mesh.geometry;
        assert.ok(geometry.attributes.position.array.every(Number.isFinite));
        geometry.computeBoundingBox();
        const {min,max}=geometry.boundingBox;
        assert.ok(min.y>=-.13);
        assert.ok(max.y<(i===36753?6.73:b.h+1.5));
        assert.ok(geometry.boundingSphere.radius<28);
        triangles+=geometry.attributes.position.count/3;
      }
      if(low)assert.ok(triangles<full,i+' uses lighter detail at phone widths');
      else full=triangles;
    }
  }
});
