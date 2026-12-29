import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from 'three';
import {tramPath} from '../tram-path.mjs';
import {tramIsland,tramStation} from '../tram-platform.mjs';
import {lineDistance} from '../driver-field.mjs';
import {createDrivers} from '../drivers.js';
import {StreetSolids} from '../street-solids.mjs';

const get=name=>JSON.parse(readFileSync(name+'.json','utf8'));
const {rails}=get('meta'),{shapes,routes,stops}=get('transit'),{tram}=get('places');
function pairs(flat){
  const p=[];
  for(let i=0;i<flat.length;i+=2)p.push([flat[i],flat[i+1]]);
  return p;
}
function shape(pts){
  const cum=[0];
  for(let i=1;i<pts.length;++i)cum.push(cum.at(-1)+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));
  return {pts,cum,len:cum.at(-1)};
}
const services=Object.values(routes).filter(r=>r.t===0);
const paths=Object.fromEntries(services.map(r=>[r.sh,shape(pairs(shapes[r.sh]))]));
const drv=createDrivers({tramTracks:rails,shapes:paths,zebras:[]});
function drive(r) {
  const p=r.st.map((k,j)=>({x:stops[k][0],y:stops[k][1],t:r.sd[j]/10,v:0}));
  return drv.ride({rail:true,rt:r,p});
}
function at(U,s){
  const k=U.findIndex(q=>q[0]>=s);
  if(k<1)return k===0?0:U.at(-1)[1];
  const [a,b]=U[k-1],[x,y]=U[k];
  return b+(s-a)/(x-a)*(y-b);
}

test('the four through-services use monotonic physical tracks and retain GTFS distances',()=>{
  let n=0;
  for(const r of services){
    const s=paths[r.sh],raw=JSON.stringify(s.pts);
    const {P:[p]}=drive(r);
    if(r.s==='3'){
      assert.equal(p.U.length,2);
      assert.equal(tramPath(s,rails),undefined);
      continue;
    }
    n++;
    assert.ok(p.U.length>100);
    assert.equal(JSON.stringify(s.pts),raw);
    for(let i=1;i<p.U.length;++i) {
      assert.ok(p.U[i][0]>p.U[i-1][0]);
      assert.ok(p.U[i][1]>p.U[i-1][1]);
    }
    for (const sd of r.sd)if(sd>=0 && sd<s.len)
      assert.ok(Math.abs(lineDistance({},p.U,at(p.U,sd))-sd)<.001);
    assert.ok(p.X.some((x,i)=>x===-3203.6 && p.Y[i]===-3611.4)===(r.dir==="0"));
    assert.ok(p.X.some((x,i)=>x===-3125.9 && p.Y[i]===-3304.8)===(r.dir==="1"));
    // Stop and terminal control points in the tunnel remain GTFS points.
    assert.deepEqual(p.X.filter(x=>x>-2700),s.pts.filter(q=>q[0]>-2700).map(q=>q[0]));
  }
  assert.equal(n,4);
});
test('a repeated passage, missing rail or ambiguous branch falls back to the original route',()=>{
  const s=paths[routes[34445].sh];
  assert.equal(tramPath(shape([...s.pts,...s.pts.slice(0,-1).reverse()]),rails),undefined);
  const idx=rails.findIndex(r=>r.p[0]===-3203.6 && r.p[1]===-3611.4);
  assert.ok(idx>=0);
  assert.equal(tramPath(s,rails.filter((_,i)=>i!==idx)),undefined);
  assert.equal(tramPath(s,[...rails,rails[idx]]),undefined);
});

function gapAt([x,y]){
  const segments=[];
  for(const r of rails){
    if(r.tunnel || r.t==='construction')continue;
    const p=r.p;
    for(let i=2;i<p.length;i+=2){
      const ax=p[i-2],ay=p[i-1],dx=p[i]-ax,dy=p[i+1]-ay;
      if(Math.hypot(x-ax,y-ay)<300)segments.push({ax,ay,dx,dy,L:dx*dx+dy*dy||1});
    }
  }
  return (u,v)=>{
    let best=99*99;
    for(const {ax,ay,dx,dy,L} of segments){
      const a=u-ax,b=v-ay,t=Math.max(0,Math.min(1,(a*dx+b*dy)/L));
      best=Math.min(best,(a-dx*t)**2+(b-dy*t)**2);
    }
    return Math.sqrt(best);
  };
}
const stations=tram.filter(s=>s.l[0]>=-4300).map(s=>{
  const p=pairs(s.l),axis=tramIsland(p,s.w,gapAt(p[0]));
  const cuts=axis.cuts.map(c=>[c.lo,c.hi].map(d=>[c.x+c.nx*d,c.y+c.ny*d]));
  const sections=cuts.slice(1).map(([a,b],i)=>[...cuts[i],b,a]);
  return {s,axis,sections};
});

// Separating axes for the full rectangular tram body and a four-sided slab.
// A positive value certifies clearance, including through the curved ends.
function gap(part,ax,ay,bx,by,len) {
  const x=(ax+bx)/2,y=(ay+by)/2,dx=bx-ax,dy=by-ay,L=Math.hypot(dx,dy);
  const ux=dx/L,uy=dy/L;
  let best=-Infinity;
  function testAxis(a,b){
    const d=Math.hypot(a,b);
    const width=(len*.5*Math.abs(ux*a+uy*b)+1.325*Math.abs(ux*b-uy*a));
    let lo=Infinity,hi=-Infinity;
    for(let j=0;j<4;++j){
      const v=(part[j][0]-x)*a+(part[j][1]-y)*b;
      lo=Math.min(lo,v);hi=Math.max(hi,v);
    }
    best=Math.max(best,(Math.max(lo,-hi)-width)/d);
  }
  testAxis(ux,uy);testAxis(-uy,ux);
  for(let i=0;i<4;++i){
    const a=part[i],b=part[(i+1)%4];
    testAxis(a[1]-b[1],b[0]-a[0]);
  }
  return best;
}
function envelope(R,axis,sections){
  const p=R.P[0],q=axis.cuts[Math.floor(axis.cuts.length/2)];
  let best=Infinity,k;
  for(let i=0;i<p.X.length;++i){
    const d=(p.X[i]-q.cx)**2+(p.Y[i]-q.cy)**2;
    if(d<best){best=d;k=i;}
  }
  const a=Math.max(0,k-1),b=Math.min(p.X.length-1,k+1);
  const heading=Math.atan2(p.Y[b]-p.Y[a],p.X[b]-p.X[a]);
  const v=p.V[k]+(q.cx-p.X[k])*Math.cos(heading)+(q.cy-p.Y[k])*Math.sin(heading)-105;
  const j=p.V.findIndex(t=>t>v),f=(v-p.V[j-1])/(p.V[j]-p.V[j-1]);
  const x=p.X[j-1]*(1-f)+p.X[j]*f,y=p.Y[j-1]*(1-f)+p.Y[j]*f;
  const d={F:[{x,y,v}],rail:true,i0:0,s:0,pc:0,v:12};
  for(let i=0;i<4;++i)drv.grow(d,R,true);
  let min=Infinity;
  // Real articulated carriage locations, offsets and dimensions from app.js.
  for(let s=22;s<=188;s+=.5)for(const [off,len] of [[-12.8,7.4],[-6.45,4.9],[0,7.6],[6.45,4.9],[12.8,7.4]]){
    const [ax,ay]=drv.at(d,s+off-len/2),[bx,by]=drv.at(d,s+off+len/2);
    for(const part of sections) {
      if(Math.abs(part[0][0]-ax)>15 || Math.abs(part[0][1]-ay)>15)continue;
      min=Math.min(min,gap(part,ax,ay,bx,by,len));
    }
  }
  return min;
}
test('all five carriages clear every platform in both directions',()=>{
  assert.equal(stations.length,7);
  for(const r of services.filter(r=>r.s!=='3')){
    const R=drive(r);
    for(const {s,axis,sections} of stations){
      const min=envelope(R,axis,sections);
      assert.ok(min>.055 && min<.20,s.en+' gap '+min);
    }
  }
});

test('every segment shares its edge and has slopes to both pedestrian approaches',()=>{
  for(const {s,axis:{cuts,shelters}} of stations){
    assert.deepEqual([cuts[0].x,cuts[0].y],s.l.slice(0,2));
    assert.deepEqual([cuts.at(-1).x,cuts.at(-1).y],s.l.slice(-2));
    assert.equal(shelters.length,4);
    assert.equal(cuts[0].z,.003);
    assert.equal(cuts.at(-1).z,.003);
    const start=cuts.find(c=>c.z===.30),end=cuts.findLast(c=>c.z===.30);
    assert.ok(start && end);
    assert.ok(Math.abs(start.s-6.25)<.0001);
    assert.ok(Math.abs(cuts.at(-1).s-end.s-6.25)<.0001);
    for (const q of shelters) {
      for (const [cut,dir] of [[start,1],[end,-1]]) {
        const d=((q.x-cut.cx)*Math.cos(q.angle)+(q.y-cut.cy)*Math.sin(q.angle))*dir;
        assert.ok(d>3.23, s.en+' shelter post on ramp');
      }
    }
    for(let i=1;i<cuts.length;++i){
      const a=cuts[i-1],b=cuts[i];
      assert.ok(b.hi-b.lo>=2.6);
      const h=b.z-a.z;
      assert.ok(h===0 || (h>0 && b.s<=start.s) || (h<0 && a.s>=end.s));
      for(const key of ['lo','hi']){
        const span=Math.hypot(b.x+b.nx*b[key]-a.x-a.nx*a[key],b.y+b.ny*b[key]-a.y-a.ny*a[key]);
        assert.ok(Math.abs(h/span)<.05,s.en+' approach angle');
      }
    }
  }
});
test('glass and multilingual boards fit between actual posts with a solid backing and two legible sides',()=>{
  class Bin extends StreetSolids {
    panes=[];panels=[];posts=[];
    glass(...q){this.panes.push(q);}
    box(...q){
      if(q[7]===0x1b2644)this.panels.push(q);
      if(q[7]===0x262a31)this.posts.push(q);
      return super.box(...q);
    }
  }
  let triangles=0;
  for(const {axis} of stations) {
    const B=new Bin(),world=new THREE.Group(),groups=[];
    tramStation(axis,B,()=>{},new THREE.MeshLambertMaterial(),world,groups);
    assert.equal(B.panels.length,4);
    assert.equal(B.panes.length,6);
    assert.equal(groups.length,1);
    for(const [x,y,z0,z1,len,a] of B.panes){
      for(const sign of [-1,1]){
        const u=x+sign*Math.cos(a)*len/2,v=y+sign*Math.sin(a)*len/2;
        assert.ok(B.posts.some(([px,py])=>Math.hypot(px-u,py-v)<.125));
      }
      for (const [px,py,bottom] of B.panels)
        if(Math.hypot(x-px,y-py)<.1)assert.ok(z1-bottom>=0 && z1-bottom<.02);
    }
    const [{geometry:g,material}]=world.children;
    assert.equal(material.side,THREE.FrontSide);
    const {position,normal,uv}=g.attributes;
    assert.equal(position.count,32);
    for(let k=0;k<position.count;k+=8) {
      const [x,y,z0,z1]=B.panels[k/8];
      for(const j of [k,k+4]){
        const n=new THREE.Vector3().fromBufferAttribute(normal,j);
        const q=new THREE.Vector3().fromBufferAttribute(position,j);
        const p=new THREE.Vector3().fromBufferAttribute(position,j+1);
        assert.ok(Math.abs(n.dot(q.clone().sub(new THREE.Vector3(x,0,-y)))-.045)<.001);
        assert.ok(q.y<z1 && q.y-.8>z0);
        assert.ok(p.sub(q).cross(new THREE.Vector3(0,1,0)).dot(n)>0);
        assert.ok(uv.getX(j)<uv.getX(j+1));
      }
    }
    triangles+=B.triangles;
  }
  assert.ok(triangles<14000);
});

test('the modelled roof and bench shift around mature trees sharing the station island',()=>{
  const {s,axis}=stations[0],p=pairs(s.l);
  const trees=axis.shelters.map(q=>[q.x,q.y]);
  const fitted=tramIsland(p,s.w,gapAt(p[0]),()=>trees);
  assert.equal(fitted.wells.length,4);
  assert.equal(fitted.shelters.length,4);
  for(const q of fitted.shelters) for(const [x,y] of trees){
    const a=x-q.x,b=y-q.y,c=Math.cos(q.angle),sn=Math.sin(q.angle);
    assert.ok(Math.abs(a*c+b*sn)>4.3+.84 || Math.abs(b*c-a*sn)>q.width*.5+.84);
  }
  class Bin extends StreetSolids {glass(){}}
  const mesh=new Bin();
  tramStation(fitted,mesh,()=>{},new THREE.MeshLambertMaterial(),new THREE.Group(),[]);
  assert.ok(mesh.triangles<2100);
});

test('two real services reporting one Shalma stop stay on opposite tracks when the driver steps',()=>{
  const zero=()=>0, no=()=>false, yes=()=>true;
  const sim=createDrivers({tramTracks:rails,shapes:paths,zebras:[],seen:yes,under:no,level:zero,
    lev:zero,light:no,solid:no,bodyFits:yes,depth:()=>99,nearEdges:()=>[],cars:()=>[],treeNear:()=>99});
  // Synthetic paired reports from the actual shared GTFS stop. Include an
  // approach, a pause and a departure so the driver's dwell logic is used.
  const active=[34447,34448].map(id=>{
    const rt=routes[id],i=rt.st.findIndex(j=>+stops[j][2]===20546);
    const [x,y]=stops[rt.st[i]],yaw=1.46+(id===34447?Math.PI:0);
    const p=[[0,-100],[20,-24],[28,0],[70,0],[78,24],[98,100]].map(([t,d])=>({
      t,x:x+d*Math.cos(yaw),y:y+d*Math.sin(yaw),b:(450-yaw*180/Math.PI)%360,v:d?4:0
    }));
    return {id,p,rt,rail:true,stopAlong:rt.sd[i]};
  });
  let result;
  for(let i=0;i<4;++i) result=sim.step(active,31+i/60,1/60,1e7);
  assert.equal(result.length,2);
  const [west,east]=result.sort((a,b)=>a.p[0]-b.p[0]);
  assert.ok(east.p[0]-west.p[0]>9.7);
  assert.ok(west.p[2]<-1.5 && east.p[2]>1.3);
  for(const {p,r,s} of result) {
    assert.ok(gapAt(p)(p[0],p[1])<.1);
    assert.ok(Math.abs(s.sAlong-r.stopAlong)<1);
    assert.equal(s.kmh,0);
  }
});
