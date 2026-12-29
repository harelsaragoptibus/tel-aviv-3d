import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from 'three';
import {level,setLevel,DROP} from '../level.js';
import {seat} from '../hill.js';
import {faces,harbourLevels,berthWater,breakwaterLevels,mole} from '../harbour.mjs';
import {makeRoundabout,byRide,rideCentre} from '../roundabout.mjs';
import {oldCrane,craneAt} from '../quay-crane.mjs';
import {portRim,deckLights} from '../deck.mjs';

const raw=JSON.parse(readFileSync('coast.json'));
const areas=JSON.parse(readFileSync('areas.json'));
const Lit=THREE.MeshStandardMaterial;
const near=(x,y,tol=.0001)=>assert.ok(Math.abs(x-y)<tol,x+' vs '+y);

test('both sides of the inner basin follow the vector quay and keep the sea under the coping',()=>{
  const src=areas[0].r[0],pts=[];
  for(let i=0;i<src.length;i+=2)pts.push([src[i],src[i+1]]);
  for(const [x,y] of [...mole,...faces.slice(1,-1).map(q=>q.slice(1))])
    assert.ok(pts.some(([u,v])=>Math.hypot(x-u,y-v)<.16),[x,y].join(','));
  const {p,t}=raw.low,T=[...t].map(Number);
  const P=T.map((_,i)=>[p[i*2]/10,p[i*2+1]/10]);
  const ring=raw.sea[0].map(c=>c/10);
  assert.ok(harbourLevels(P,T));
  for(const [i,x,y] of faces)assert.deepEqual(P[i],[x,y]);
  assert.ok(breakwaterLevels(P,T));
  assert.equal(P.length,T.length);
  for(const [x,y] of mole)assert.ok(P.some(([u,v])=>u===x&&v===y));
  assert.ok(berthWater(ring));
  assert.ok(ring.includes(-1956.86)&&ring.includes(-1880.58));
  assert.equal(harbourLevels([],[]),false);
  assert.equal(breakwaterLevels([],[]),false);
  assert.equal(berthWater(ring),false);
});
test('both paths and the historic pivot are on dry ground, with water to either side',()=>{
  setLevel(raw.low);
  near(level(...craneAt),0);
  for(const p of [
    [[-1980,1057.75],[-1968.5,1113.75],[-1961.75,1123],[-1955.5,1156.25]],
    [[-1945.75,1168.25],[-1954.75,1122],[-1958.75,1117.5],[-1963,1109.5],[-1980.25,1035.25]]
  ])for(let i=1;i<p.length;i++){
    const [x,y]=p[i-1],[u,v]=p[i];
    for(let k=0;k<=20;k++)near(level(x+(u-x)*k/20,y+(v-y)*k/20),0);
  }
  for(const x of [-1980,-1956,-1931,-1900])near(level(x,1109),-DROP);
});
for(const lowq of [true,false]){
  test('timber rise is the interpolated height of the rendered triangle, lowq='+lowq,()=>{
    const rim=portRim(areas[1722],lowq);
    assert.ok(rim.inPlayArea(-1876,1319));
    assert.equal(rim.rise(-1876,1319),0);
    const {position:p,normal:n}=rim.geometry.attributes;
    assert.ok(p.array.every(Number.isFinite)&&n.array.every(Number.isFinite));
    const idx=rim.geometry.index.array;
    let peak=0;
    for(let i=0;i<idx.length;i+=3){
      const a=idx[i],b=idx[i+1],c=idx[i+2];
      const avg=key=>(p[key](a)+p[key](b)+p[key](c))/3;
      const h=avg('getY');
      near(rim.rise(avg('getX'),-avg('getZ')),h,.00035);
      peak=Math.max(peak,h);
      assert.ok(n.getY(a)>0);
    }
    assert.ok(peak>.604&&peak<.8);
    const post=[-1876,1319,0,1,1,4,'disc',-1];
    const L={list:[post],begin:()=>0,pos:[],size:[],move(i,x,y){this.list[i][0]=x;this.list[i][1]=y;}};
    assert.equal(deckLights(L,rim,areas[3967],()=>true),1);
    assert.equal(rim.inPlayArea(post[0],post[1],1.21),false);
    assert.ok(rim.rise(post[0],post[1])<=.018);
    assert.equal(post[6],'swan');
    assert.equal(deckLights(L,rim,areas[3967],()=>true),0);
  });
  test('the carousel stays on its local base and reports actual motion to temporal AA, lowq='+lowq,()=>{
    const {group,tick}=makeRoundabout({Lit,lowq});
    const here=group.position.clone(),objects=[];
    assert.ok(byRide(...rideCentre));
    assert.ok(!byRide(rideCentre[0]+4.7,rideCentre[1]));
    group.traverse(object=>{
      if(!object.isMesh)return;
      const {position:p}=object.geometry.attributes;
      const original=p.array.slice();
      seat(object);
      assert.ok(p.array.every((v,i)=>v===original[i]));
      if(object.isInstancedMesh)objects.push(object);
    });
    tick(11,here,.1);
    const before=objects.map(o=>o.instanceMatrix.array.slice());
    tick(11.016,here,.8);
    for(const kind of ['scooter','milk','pony','car','boat'])
      assert.ok(objects.some(o=>o.name===kind),kind);
    objects.forEach((o,i)=>{
      const m=o.instanceMatrix.array,a=o.geometry.attributes.gfM;
      for(let j=0;j<o.count;j++){
        const k=16*j;
        near(a.getX(j),m[k+12]-before[i][k+12]);
        near(a.getY(j),m[k+13]-before[i][k+13]);
        near(a.getZ(j),m[k+14]-before[i][k+14]);
        near(a.getW(j),1+.352*.016);
      }
    });
    tick(14,new THREE.Vector3(),1);assert.equal(group.visible,false);
    tick(15,here,1);
    for(const o of objects)near(o.geometry.attributes.gfM.getW(0),1);
  });
  test('the 1938 crane has braced feet and its wire sculpture clears the sea, lowq='+lowq,()=>{
    const {model,tick}=oldCrane({Lit,lowq});
    model.traverse(seat);
    const jib=model.getObjectByName('1938 / jib'),boat=model.getObjectByName('1938 / boat');
    for(const m of [jib,boat]){
      m.geometry.computeBoundingBox();
      assert.ok(m.geometry.attributes.position.array.every(Number.isFinite));
    }
    const box=jib.geometry.boundingBox;
    assert.ok(box.min.y>=0&&box.min.y<.034&&box.max.y>9);
    assert.ok(boat.geometry.boundingBox.min.x>4&&boat.geometry.boundingBox.min.y>3);
    tick(model.position,0);
    const idle=boat.material.emissiveIntensity;
    tick(model.position,1);
    assert.ok(boat.material.emissiveIntensity>idle+2);
    tick(new THREE.Vector3(),1);
    assert.equal(model.visible,false);
  });
}
