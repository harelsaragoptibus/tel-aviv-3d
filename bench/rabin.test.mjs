import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {rabinSquare} from '../rabin-square.mjs';
import {station,publicShade,plaza,northLawn,southLawn} from '../rabin-plan.mjs';

function inside(r,x,y){
  let yes=false;
  for(let j=r.length-2,i=0;i<r.length;j=i,i+=2){
    if((r[i+1]>y)!==(r[j+1]>y)&&x<(r[j]-r[i])*(y-r[i+1])/(r[j+1]-r[i+1])+r[i])yes=!yes;
  }
  return yes;
}
test('Rabin Square keeps both gardens and the public shaded walk outside the worksite',()=>{
  for(const lawn of [northLawn,southLawn]){
    for(let i=0;i<lawn.length;i+=2)assert.equal(inside(station,lawn[i],lawn[i+1]),false);
  }
  for(const [x,y] of publicShade){
    assert.ok(inside(plaza,x,y)&&!inside(northLawn,x,y));
    for(let j=0;j<24;j++){
      const a=j*Math.PI/12;
      assert.ok(!inside(station,x+1.34*Math.cos(a),y+1.34*Math.sin(a)));
    }
    for(const [u,v] of publicShade)if(x!==u||y!==v)assert.ok(Math.hypot(x-u,y-v)>2.65);
  }
  assert.ok(inside(station,-1208.5,-811.2));
  assert.ok(!inside(station,-1192,-699));
});
test('site plant, gantry and guard rails are inside the cordon on both tiers',()=>{
  for(const lowq of [false,true]){
    const world=new T.Group(),levels=[];
    const {fence,triangles}=rabinSquare({
      world,lowq,Lit:T.MeshStandardMaterial,SURF:{},surface:m=>m,flatLayer:(_,a)=>levels.push(a),
      roadGap:()=>30,treeNear:()=>100,
    });
    assert.ok(fence>100&&triangles<(lowq?17000:40000));
    assert.deepEqual(levels,[.102,.096,.105]);
    const [,,,{geometry:g}]=world.children;
    const p=g.attributes.position;
    assert.equal(g.attributes.aLift,undefined);
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=-p.getZ(i),z=p.getY(i);
      assert.ok(Number.isFinite(z)&&z>-.08&&z<7.3);
      if(z<2.125||publicShade.some(([u,v])=>Math.hypot(u-x,v-y)<1.35))continue;
      assert.ok(inside(station,x,y),[x,y,z].join(','));
    }
  }
});
