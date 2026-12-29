import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {controlId,controlBlocks,controlDetail,heights} from '../sde-tower.mjs';
import {tower,wings,gradedStreets} from '../sde-survey.mjs';
import {airfieldMask,roadbeds,airportPlots} from '../sde-ground.mjs';
import {sites,siteAt,inZone,fieldUV,fieldXY,excavations,fieldLevel,coveredPermit} from '../eshkol-plan.mjs';
import {buildEshkol} from '../eshkol.mjs';
import {pilePlan,pileGeometry} from '../spoil-banks.mjs';
import {seatOwned} from '../hill.js';
import {broadAt} from '../city-field.mjs';
const areas=JSON.parse(readFileSync('areas.json','utf8'));
const opts=lowq=>({lowq,Lit:T.MeshStandardMaterial,LAYER:{},SURF:{},surface:m=>m,world:new T.Group(),grain:m=>m,
  seat:seatOwned,hillAt:(x,y)=>broadAt(x,y,[0,0,0])});
const toPairs=a=>Array.from({length:a.length>>1},(_,i)=>[a[i*2],a[i*2+1]]);

test('Sde Dov pairs one-storey wings with the surveyed control shaft at the same record',()=>{
  const list=[];
  list[controlId]={cx:-1203,cy:2332,pts:[...wings[2]],h:5.4,hl:.19};
  const b=controlBlocks(list,1);
  assert.equal(heights.peak,27.6);
  assert.equal(b.h,heights.peak);
  assert.deepEqual(b.vols[0].pts,wings[2]);
  assert.deepEqual(b.vols[1].pts,tower[2]);
  assert.deepEqual([wings[1],tower[1]],[1,7]);
  assert.ok(b.vols[0].y1<heights.wings&&b.vols[1].y1>22);
  for(const lowq of [true,false]){
    const ctx=opts(lowq),n=controlDetail(ctx,b);
    assert.ok(n<4500&&n>400);
    assert.equal(ctx.world.children.length,2);
    assert.equal(ctx.world.children[1].material.userData.mirror,!lowq);
    const [walls,glass]=ctx.world.children;
    assert.ok(Math.max(...walls.geometry.attributes.position.array.filter((v,i)=>i%3===1))>29);
    const g=glass.geometry.attributes;
    assert.ok(g.aLift.array.every(x=>Math.abs(x-b.hl)<.00001));
    assert.ok(g.position.array.every(Number.isFinite));
  }
});
test('the old runway is cleared only inside present construction boundaries on both ground maps',()=>{
  const erase=airfieldMask(areas);
  const shapes=[...airportPlots].map(i=>toPairs(areas[i].r[0]));
  for(const n of [128,256]){
    for(const [left,top] of [[-1504,2392],[-832,1876],[-903,2860],[-1045,3503],[-777,2796],[-1196,1943]]){
      const pixels=new Uint8Array(n*(n+12)).fill(9);
      erase(pixels,left,top,n,128);
      for(let i=0;i<n*n;i+=19){
        const x=left+(i%n+.5)*128/n,y=top-((i/n|0)+.5)*128/n;
        assert.equal(pixels[i],shapes.some(r=>inZone(r,x,y))?0:9);
      }
      assert.ok(pixels.subarray(n*n).every(x=>x===9));
    }
  }
  const {gravel,edge}=roadbeds();
  assert.equal(gradedStreets.length,18);
  assert.equal(gravel.length,edge.length);
  assert.ok(gravel.length>65);
  for(const r of gravel){
    assert.equal(r.length,8);
    assert.ok(r.every((a,j)=>j%2?a>=1664&&a<=3448:a> -1228&&a< -540));
  }
});
test('district lots and every permit replaced by a full site remain inside mapped construction land',()=>{
  const zone=toPairs(areas[4618].r[0]);
  const permits=JSON.parse(readFileSync('kinds.json','utf8'));
  for(const s of sites){
    for(let i=0;i<s.fence.length;i++){
      const [u,v]=s.fence[i],[a,b]=s.fence[(i+1)%s.fence.length];
      for(let t=0;t<1;t+=.02)assert.ok(inZone(zone,...fieldXY(u+t*(a-u),v+t*(b-v))));
    }
    for(const p of s.pit||[])assert.ok(inZone(s.fence,...p));
  }
  assert.deepEqual(permits.frames.flatMap(([p],i)=>coveredPermit(p)?[i]:[]),[56,67]);
  assert.deepEqual(permits.pits.flatMap((p,i)=>coveredPermit(p)?[i]:[]),[7,28,31]);
  assert.equal(siteAt(-790,1814),undefined);
});
test('pit stencil, surveyed lot and grade at every vertex of the access ramp agree',()=>{
  let n=0;
  excavations((a,b,c)=>{
    assert.ok((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])>0);
    const centre=a.map((p,i)=>(p+b[i]+c[i])/3);
    const zone=siteAt(...centre);
    assert.ok(zone.pit&&fieldLevel(...centre)<0);
    n++;
  });
  assert.equal(n,sites.reduce((s,z)=>s+(z.pit?z.pit.length-2:0),0));
  for(const z of sites)if(z.ramp){
    const [x,y,a,b]=z.ramp;
    for(let j=1;j<=100;j++){
      const level=fieldLevel(...fieldXY(x+(a-x)*j/100,(y+b)/2));
      assert.ok(Math.abs(level-z.bottom*j/100)<.001);
    }
  }
});
test('all site structures stand inside their own fence on mobile and desktop',()=>{
  for(const lowq of [true,false]){
    const o=opts(lowq),counts=buildEshkol(o);
    assert.ok(counts.reduce((a,b)=>a+b,0)<(lowq?19000:75000));
    assert.equal(counts.length,sites.length);
    for(let i=0;i<sites.length;i++){
      const p=o.world.children[i].geometry.attributes.position;
      const z=sites[i];
      let bottom=99,top=0;
      for(let j=0;j<p.count;j++){
        const h=p.getY(j),u=fieldUV(p.getX(j),-p.getZ(j));
        assert.ok(u.every(Number.isFinite)&&Number.isFinite(h));
        bottom=Math.min(bottom,h);top=Math.max(top,h);
        if(h>2.61&&h<21.01)assert.ok(inZone(z.fence,...u));
      }
      if(z.lot===109)assert.ok(top>91&&top<124);
      if(z.pit)assert.ok(Math.abs(bottom-z.bottom)<.3);
    }
  }
});


test('the access ramp and formation are compacted earth on both quality tiers',()=>{
  for(const lowq of [true,false]){
    const o=opts(lowq);
    buildEshkol(o);
    const g=o.world.getObjectByName('Eshkol / haul road and pit').geometry;
    const {color,position}=g.attributes;
    assert.ok(color.array.every(x=>x>.045&&x<.43));
    const z=sites.find(s=>s.lot===107);
    const [u,v,a,b]=z.ramp;
    for(const [j,x,y] of [[4,u,v],[3,u,b],[2,a,b],[1,a,v]]){
      const pt=fieldUV(position.getX(position.count-j),-position.getZ(position.count-j));
      assert.ok(Math.hypot(pt[0]-x,pt[1]-y)<.001);
    }
  }
});
test('both stockpile meshes stay on graded land and reject an obstructed haul area',()=>{
  const ctx={areas,inside:()=>false,treeNear:()=>99,roadGap:()=>99,pathFree:()=>true};
  const piles=pilePlan(ctx);
  const zones=[2936,4618].map(i=>toPairs(areas[i].r[0]));
  assert.ok(piles.length>72&&piles.some(h=>h.loose)&&piles.some(h=>!h.loose));
  for(const prop of ['inside','treeNear','pathFree','roadGap']){
    assert.equal(pilePlan({...ctx,[prop]:()=>prop==='inside'}).length,0);
  }
  for(const low of [true,false]){
    const g=pileGeometry(piles,low),{position:p,normal:n}=g.attributes;
    assert.ok(g.index.count/3<(low?13000:44000));
    assert.ok(p.array.every(Number.isFinite)&&n.array.every(Number.isFinite));
    for(let i=0;i<p.count;i++){
      assert.ok(n.getY(i)>0);
      const [x,y]=[p.getX(i),-p.getZ(i)];
      assert.ok(zones.some(r=>inZone(r,x,y)));
    }
  }
});
