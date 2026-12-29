import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {channelStrip,bedOffset,waterEdge} from '../channel-section.mjs';
import {fence,trench,siteCut,digLevel,base,lot,position} from '../site-plan.mjs';
import {siteWorks} from '../vertical-city.mjs';
import {insideLot} from '../parking-plan.mjs';
const raw=JSON.parse(readFileSync('bridges.json')).strips.find(s=>s.n==='main');
const q={name:'main',n:raw.f.length,f:[],b:[],nx:[],ny:[],x:[],y:[],ch:[...raw.c].map(Number)};
for(let i=0;i<q.n;i++){
  q.x.push(raw.p[i*2]*.1);q.y.push(raw.p[i*2+1]*.1);
  q.nx.push(raw.o[i*2]*.001);q.ny.push(raw.o[i*2+1]*.001);
  q.b.push(raw.b.slice(i*8,i*8+8).map(v=>v*.1));
  q.f.push(raw.f[i]*.01);
}

test('seasonal channel fits between bank toes and below rail and road at every station',()=>{
  const {position,delta,index}=channelStrip([q]);
  assert.ok(position.length===delta.length&&index.length>3500);
  assert.ok(index.every(k=>k*3<position.length));
  let run=0,dry=0;
  for(let i=0;i<q.n;i++)if(q.ch[i]){
    let prev=-1;
    for(const t of [0,.15,.5,.85,1]){
      const p=waterEdge(q,i,0,t),r=waterEdge(q,i,1,t);
      const width=Math.hypot(p[0]-r[0],p[2]-r[2]);
      assert.ok(width>=prev-1e-5);prev=width;
      if(t===0)width<.05?dry++:run++;
      for(const [x,z,y] of [p,r]){
        const o=((x-q.x[i])*q.nx[i]+(-y-q.y[i])*q.ny[i])/(q.nx[i]**2+q.ny[i]**2);
        assert.ok(o<q.b[i][4]-1.1&&o>q.b[i][5]+1.1);
        assert.ok(z<q.f[i]-1&&z>q.f[i]-1.56);
      }
    }
    if(i+1<q.n){
      const f={band:3,s:q,i,t:0,o:(q.b[i][4]+q.b[i][5])*.5};
      assert.equal(bedOffset(f),-1.5);
      assert.equal(Math.abs(bedOffset({...f,o:q.b[i][4]})),0);
      assert.equal(bedOffset({...f,band:2}),0);
    }
  }
  assert.ok(run>120&&dry>240);
});

test('earthworks stay inside the mapped construction site, including low detail',()=>{
  const area=JSON.parse(readFileSync('areas.json','utf8'))[lot];
  assert.equal(area.k,'construction');
  for(const r of [fence,trench])for(let i=0;i<r.length;i++)for(let t=0;t<1;t+=.025){
    const [x,y]=r[i],[u,v]=r[(i+1)%r.length];
    assert.ok(insideLot(area,...position(x+t*(u-x),y+t*(v-y))));
  }
  for(const lowq of [true,false]){
    const world=new T.Group();
    const n=siteWorks({lowq,world,Lit:T.MeshStandardMaterial,LAYER:{},SURF:{},grain:m=>m,surface:m=>m});
    assert.ok(n>1000&&n<20000);
    assert.equal(world.children[0].children.length,3);
    world.traverse(m=>{
      if(!m.geometry)return;
      const a=m.geometry.attributes.position;
      for(let i=0;i<a.count;i++){
        assert.ok(insideLot(area,a.getX(i),-a.getZ(i)));
        assert.ok(Number.isFinite(a.getY(i)));
      }
    });
  }
});

test('same terrain cut on the mesh and at both ends of the access ramp',()=>{
  let n=0;
  siteCut((a,b,c)=>{
    n++;
    assert.ok((b[1]-a[1])*(c[0]-a[0])-(b[0]-a[0])*(c[1]-a[1])>0);
    const h=digLevel((a[0]+b[0]+c[0])/3,(a[1]+b[1]+c[1])/3);
    assert.ok(h<0);
  });
  assert.equal(n,trench.length-2);
  assert.equal(digLevel(...position(12,12)),0);
  assert.equal(digLevel(...position(95,12)),base);
  for(let i=1;i<=64;i++)assert.ok(Math.abs(digLevel(...position(15+i,12))-i*base/64)<.0001);
});
