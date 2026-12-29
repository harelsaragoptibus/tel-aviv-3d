import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {coverIndex,canopies,shadeAt} from '../soil-cover.mjs';
import {understory,reservedBeds} from '../bed-planting.mjs';
import {palmWalks,walkwayAxis,nordauWalk} from '../nordau-walk.mjs';
import {walkwayClearance} from '../walkway-clearance.mjs';

test('4 m shadow samples span adjacent tiles, negative coordinates and both ground scales',()=>{
  const g=new Map();
  for(const [x,y,k,s] of [[.1,-16.9,6,1],[-75,-.5,1,1],[-48,-19,4,0],[-28,-21,25,1]]){
    const tr=[x,y,k];tr[7]=s;tr[11]=5;
    g.set(Math.floor(x/8)*100003+Math.floor(y/8),[tr]);
  }
  for(const n of [1024,2048]){
    const tile=(x,y)=>{
      const out=new Uint8Array(n*(n+128));
      for(let i=n;i<n+128;i++)out.fill(61,i*n,i*n+128);
      canopies(out,n,x,y,g,8);
      for(let i=n;i<n+128;i++)assert.ok(out.subarray(i*n,i*n+128).every(v=>v===61));
      assert.equal(out[n*n-1],0);
      return out;
    };
    const nw=tile(-1024,1024),sw=tile(-1024,0),se=tile(0,0);
    assert.ok(coverIndex(n,257,257)<nw.length);
    for(let t=0;t<=96;t+=.25){
      assert.equal(shadeAt(sw,n,1024,t),shadeAt(se,n,0,t));
      assert.equal(shadeAt(sw,n,1024-t,0),shadeAt(nw,n,1024-t,1024));
    }
    assert.ok(shadeAt(sw,n,1024,17)>.7);
    const palm=shadeAt(sw,n,949,.5);
    assert.ok(palm>.3&&palm<.46);
    assert.equal(shadeAt(sw,n,976,19),0);
    assert.equal(shadeAt(sw,n,996,21),0);
  }
});

const garden={
  cls:(x,y)=>x<0?7:11,cover:()=>.1,inside:(x,y)=>y< -15,
  wallNear:(x,y,r)=>y< -15+r?{x,y:-15}:null,treeNear:(x,y)=>Math.hypot(x+7,y-4),
  gap:(x,y)=>y+15,clear:(x,y,r)=>Math.abs(x-4)>r+1,pathFree:(x,y,r)=>Math.abs(y-2)>r+2,
  reserved:reservedBeds(new Map([[-100003,[[-6,9,0,3,1,1]]]]),new Map([[0,[[6,8,3]]]]),16)
};
test('plants stay in the bed and clear the wall, trunk, traffic, hedges, flowers and paths',()=>{
  const plants=understory(garden,0,0,22,9999);
  assert.ok(plants.length>63);
  assert.equal(new Set(plants.map(p=>p.variant)).size,3);
  for(const {x,y,r,variant,dry,height} of plants){
    assert.ok(y> -15+r&&Math.abs(y-2)>2+r&&Math.abs(x-4)>1+r);
    assert.ok(Math.hypot(x+7,y-4)>r+.41);
    assert.ok(Math.hypot(x-6,y-8)>r+1.65);
    assert.ok(Math.abs(x+6)>r+1.5||Math.abs(y-9)>r+.5);
    assert.ok(dry?x>0:x<0);
    if(dry)assert.ok(height<=.208&&variant>0);
  }
  assert.equal(understory({...garden,cover:()=>1},0,0).length,0);
  assert.equal(understory({...garden,cls:()=>2},0,0).length,0);
  assert.equal(understory(garden,0,0,22,10).length,10);
  const moved=understory(garden,1,1,25,9999);
  const key=p=>[p.x,p.y,p.width,p.angle,p.height,p.variant].join('/');
  const sites=new Set(moved.map(key));
  assert.ok(plants.every(p=>sites.has(key(p))));
});

test('Nordau walks leave room for the central planting and the surveyed monument',()=>{
  const {p}=JSON.parse(readFileSync(new URL('../places.json',import.meta.url))).boul.find(a=>a.s.k==='nordau');
  const L={s:p.filter((_,i)=>i%2===0).map((_,i)=>i),at:i=>({x:p[i*2],y:p[i*2+1],nx:.12,ny:.993})};
  const q=walkwayClearance();
  nordauWalk({},L,()=>{},q);
  for(let k=0;k<palmWalks.length;k++){
    const [a,b,,w]=palmWalks[k];
    for(let x=a+.5;x<b-.5;x+=3){
      const y=walkwayAxis(x,k);
      assert.ok(q.has(x,y+w/2-.06,0));
      assert.ok(!q.has(x,y+w/2+.18,0));
    }
  }
  assert.ok(!q.has(-1645.3,546.2,.34));
  assert.ok(!q.has(-1645.25,550.5,.6));
  assert.ok(!q.has(-1640,549.5,.55));
  for(let x=-1669;x<-1623;x++)assert.ok(q.has(x,547.65-(x+1646.5)*.112,0));
});
