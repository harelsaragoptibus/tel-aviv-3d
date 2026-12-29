import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parkRoutes,parkPaths,parkSupports,sleepers} from '../park-rails.mjs';
import {parkGeometry,trackTreeScale,lunaOutline} from '../luna.js';
import {hillAt} from '../hill.js';

const routes=parkRoutes(hillAt);
function localPaths(){
  const raw=Buffer.from(readFileSync(new URL('../roads.b64.txt',import.meta.url),'utf8'),'base64');
  const count=raw.readUInt32LE(),out=[];
  let pos=8+12*count;
  for(let i=0;i<count;i++){
    const head=8+12*i,n=raw.readUInt16LE(head+8);
    if(n && Math.abs(raw.readInt16LE(pos)/4-1775)<600 && Math.abs(raw.readInt16LE(pos+2)/4-2100)<590){
      const pts=[];
      for(let j=0;j<n;j++)pts.push([raw.readInt16LE(pos+4*j)/4,raw.readInt16LE(pos+4*j+2)/4]);
      out.push({pts,w:raw[head+1]/4});
    }
    pos+=n*4;
  }
  return out;
}

test('different runs clear at crossovers and rail frames keep their gauge',()=>{
  routes.forEach(({curve,length},i)=>{
    assert.ok(Math.abs(length-[285,335,108][i])<1.55);
    const pts=curve.getSpacedPoints(Math.ceil(length*3));
    for(let j=0;j<pts.length;j++)for(let k=j+27;k<pts.length;k++){
      if(curve.closed && pts.length-1-k+j<27)continue;
      assert.ok(pts[j].distanceToSquared(pts[k])>=3.2**2);
    }
    for(const step of [1.92,1.04]){
      const f=sleepers(curve,Math.ceil(length/step));
      for(let j=0;j<f.length;j++){
        assert.ok(Math.abs(1-f[j].side.length())<1e-6);
        assert.ok(Math.abs(1-f[j].up.length())<1e-6);
        assert.ok(Math.abs(f[j].up.dot(f[j].side))<1e-6);
        if(j)assert.ok(f[j].side.dot(f[j-1].side)>0);
      }
      if(curve.closed)assert.deepEqual(f.at(-1),f[0]);
    }
  });
});

test('park supports avoid footways, clear the tracks and stop on the terrain',()=>{
  const blocked=parkPaths(localPaths());
  assert.ok(blocked(1839,2089.5));
  for(const route of routes){
    const piers=parkSupports(route,routes,hillAt,blocked);
    assert.ok(piers.length>=route.length/12);
    for(const {foot,head} of piers){
      assert.ok(!blocked(foot.x,-foot.z));
      assert.ok(Math.abs(foot.y+route.base-hillAt(foot.x,-foot.z))<1e-6);
      assert.ok(head.y>foot.y);
      for(const r of routes)for(const {p} of r.samples){
        if(p.y+r.base>head.y+route.base-2.3)continue;
        const at=foot.clone().lerp(head,(p.y+r.base-route.base-foot.y)/(head.y-foot.y));
        assert.ok((p.x-at.x)**2+(p.z-at.z)**2>1.51**2);
      }
    }
  }
});

test('a tree cannot pass through a rail and the solid station shapes are retired',()=>{
  const p=routes[0].samples[182].p;
  assert.equal(trackTreeScale(routes,hillAt,p.x,-p.z,3,12),0);
  assert.equal(trackTreeScale(routes,hillAt,1656,2118,2,8),1);
  for(const i of [21387,78311,78276,78324])assert.equal(lunaOutline({i}),true);
  assert.equal(lunaOutline({i:22027}),false);
});

test('two batches carry heights for all connected parts including every gondola',async()=>{
  for(const low of [false,true]){
    const ctx={hillAt,low,roads:[],inside:()=>false,treeGap:()=>99,buildings:[],yieldBatch:async()=>{}};
    ctx.buildings[22027]={hl:2.88};
    const {model,lights}=await parkGeometry(ctx);
    let seen=0;
    for(const g of [model,lights]){
      const {position:p,aLift:h,normal:n}=g.attributes;
      assert.equal(p.count,h.count);
      assert.ok(p.array.every(Number.isFinite)&&n.array.every(Number.isFinite));
      for(let j=0;j<p.count;j++){
        if(Math.abs(p.getX(j)-1789)<18&&Math.abs(p.getZ(j)+2050.5)<18&&p.getY(j)>16){
          assert.ok(Math.abs(h.getX(j)-2.88)<1e-5);
          seen++;
        }
      }
    }
    assert.ok(seen>1500);
    assert.ok((model.index.count+lights.index.count)/3<(low?37000:49000));
  }
});
