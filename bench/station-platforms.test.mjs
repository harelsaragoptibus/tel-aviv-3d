import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from 'three';
import {STATIONS, islands, platformGeometry, addStationPlatforms} from '../station-platforms.mjs';

// Reproduce the local centrelines and bridge interpolation used in level.js.
const {rails}=JSON.parse(readFileSync('meta.json','utf8'));
const {ways,step}=JSON.parse(readFileSync('bridges.json','utf8'));
const tracks={rails,byRail:new Map()};
for(const [key,,,dz] of ways) {
  if(key[0]!=='t')continue;
  const id=+key.slice(1), p=rails[id].p;
  const pts=[p.slice(0,2)];
  for(let j=2;j<p.length;j+=2) {
    const x=p[j-2],y=p[j-1],dx=p[j]-x,dy=p[j+1]-y;
    const n=Math.max(1,Math.ceil(Math.hypot(dx,dy)/step-1e-9));
    for(let k=1;k<=n;++k)pts.push([x+dx*k/n,y+dy*k/n]);
  }
  let value=0;
  if(pts.length===dz.length) tracks.byRail.set(id,{pts,z:dz.map(d=>(value+=d)/100)});
}

function near({a:[x,y]}) {
  const seg=[];
  for (const [id,{pts}] of tracks.byRail) {
    if(rails[id].t!=='rail'||rails[id].tunnel) continue;
    for (let i=1;i<pts.length;++i) {
      const [ax,ay]=pts[i-1],[bx,by]=pts[i],dx=bx-ax,dy=by-ay;
      if(Math.abs(x-ax)<220 && Math.abs(y-ay)<220) seg.push({ax,ay,dx,dy,d2:dx*dx+dy*dy || 1});
    }
  }
  return ([x,y])=>{
    let min=Infinity;
    for(const {ax,ay,dx,dy,d2} of seg) {
      const a=x-ax,b=y-ay,f=Math.max(0,Math.min(1,(a*dx+b*dy)/d2));
      min=Math.min(min,(a-dx*f)**2+(b-dy*f)**2);
    }
    return Math.sqrt(min);
  };
}
const vec=new THREE.Vector3();
const coord=(g,i)=>vec.fromBufferAttribute(g.attributes.position,i).toArray();
const normal=(g,i)=>vec.fromBufferAttribute(g.attributes.normal,i).clone();

for(const station of STATIONS) {
  const p=islands(station,tracks);
  test(station.name+' clears both adjacent tracks, including cross streets above the rails',()=>{
    const dist=near(station);
    assert.equal(p.length,station.offsets.length);
    for (const island of p) {
      assert.equal(island.runs.length,1);
      assert.ok(island.sec.length>=43);
      const cuts=island.runs[0];
      let gap=Infinity;
      for(let i=1;i<cuts.length;++i) {
        const a=cuts[i-1], b=cuts[i], [x,y,w,rail,slope]=island.sec[i-1];
        assert.ok(w>=1.25 && w<=station.width);
        assert.ok(Math.abs(slope)<.035);
        if(station.name==='Savidor')assert.equal(rail,-6.5);
        else assert.ok(rail>4 && rail<6.3);
        for(let step=0;step<=4;++step) {
          const f=step/4;
          for(const edge of ['lo','hi']) {
            const pt=island.at(a.s+(b.s-a.s)*f,a[edge]+(b[edge]-a[edge])*f);
            gap=Math.min(gap,dist(pt));
          }
        }
        assert.ok(dist([x,y])>3);
        assert.ok(Math.abs(rail+slope*(b.s-a.s)*.5-b.h)<1e-8);
      }
      assert.ok(gap>=1.759 && gap<3.1,'track clearance '+gap);
    }
  });
  test(station.name+' uses outward faces with welded spans and no overlapping stripe mesh',()=>{
    const g=platformGeometry(p);
    assert.ok(g.boundingSphere.radius>85 && g.boundingSphere.radius<140);
    assert.ok(g.index.count/3<2500);
    assert.ok(g.attributes.color.normalized);
    let j=0;
    for(const {runs,u,v} of p) for(const run of runs){
      const along=new THREE.Vector3(u[0],0,-u[1]), across=new THREE.Vector3(v[0],0,-v[1]);
      assert.ok(normal(g,j).dot(along)<-.999);
      j+=4;
      for(let i=1;i<run.length;++i) {
        for(let k=0;k<5;++k) {
          assert.ok(normal(g,j).y>.999);
          if(i>1)assert.deepEqual(coord(g,j-32+1),coord(g,j));
          if(k>0)assert.deepEqual(coord(g,j-1),coord(g,j));
          j+=4;
        }
        assert.ok(normal(g,j).dot(across)<-.95);
        assert.ok(normal(g,j+4).dot(across)>.95);
        assert.ok(normal(g,j+8).y<-.999);
        assert.ok(Math.abs(coord(g,j+3)[1]-coord(g,j)[1]-.95)<.0001);
        j+=12;
      }
      assert.ok(normal(g,j).dot(along)>.999);
      j+=4;
    }
    assert.equal(j,g.attributes.position.count);
  });
}

test('a diverging rail cuts the affected sections out and closes both ends',()=>{
  const station={a:[0,0],b:[60,0],start:0,end:60,offsets:[0],drift:0,width:4.6};
  const raw={rails:[],byRail:new Map()};
  function rail(pts) {
    const id=raw.rails.push({t:'rail'})-1;
    raw.byRail.set(id,{pts,z:pts.map(()=>-4)});
  }
  rail([[0,-5],[60,-5]]); rail([[0,5],[60,5]]);
  assert.equal(islands(station,raw)[0].runs.length,1);
  rail([[30,-12],[30,12]]);
  const [p]=islands(station,raw);
  assert.equal(p.runs.length,2);
  assert.ok(p.runs[0].at(-1).s<=28 && p.runs[1][0].s>=32);
  assert.equal(platformGeometry([p]).index.count/6,p.sec.length*8+4);
});

test('the same two stations are present on both tiers, with desktop crowds only',async()=>{
  for(const lowq of [true,false]){
    const world=new THREE.Group(),people=[];
    let marked=0;
    await addStationPlatforms({world,city:{stationTracks:tracks},lowq,Lit:THREE.MeshLambertMaterial,yieldBatch:()=>{}},people,()=>marked++);
    assert.deepEqual(world.children.map(m=>m.userData.station),STATIONS.map(s=>s.name));
    let bytes=0;
    for(const m of world.children) {
      assert.ok(m.frustumCulled && m.userData.flatBase && m.userData.bridge);
      const g=m.geometry;
      bytes+=g.index.array.byteLength;
      for(const a of Object.values(g.attributes))bytes+=a.array.byteLength;
    }
    assert.ok(bytes<260000);
    assert.equal(people.length,lowq?0:5);
    assert.equal(marked>0,!lowq);
  }
});
