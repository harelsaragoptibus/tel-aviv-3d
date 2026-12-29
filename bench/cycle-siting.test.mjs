import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {bikeLine,paintLimits,riderSamples,shelterInLane} from '../cycle-siting.mjs';
import {profiles} from '../cycle-profiles.mjs';
import {detour,footprints,offsetTo,groundRings} from '../scripts/cycle-solver.mjs';
import {streetPlan,streetLevels,marmorek,marmorekFronts,alonPodium} from '../street-frontage.mjs';

test('cycle profiles address existing ways in place and progress along source paint',()=>{
  const {bike}=JSON.parse(readFileSync(new URL('../ways.json',import.meta.url)));
  const positive=bike.map(q=>q[0]).filter(i=>i>=0);
  assert.equal(new Set(positive).size,positive.length);
  assert.ok(Object.keys(profiles).length>=65);
  for(const [index,row] of Object.entries(profiles)){
    const [id,width,x,y,total,cuts]=row;
    const [way,w,f]=bike[index];
    assert.deepEqual([id,width,x,y],[way,w,f[0],f[1]]);
    let j=-1,d=-1;
    for(const [a,b,p] of cuts){
      assert.ok(a>j&&b>a&&p.length>=8&&p.length%4===0);
      j=b;
      for(let k=0;k<p.length;k+=4){
        const r=p[k+2],s=p[k+3];
        assert.ok(s>d&&s<=total&&s>=0);
        assert.ok(r>=Math.min(73,w*12.5)&&r<=w*12.5+.51);
        d=s;
      }
    }
    const P=[[10,0],[14,0]];
    assert.equal(bikeLine(index,[id,w,[x+1,y]],P,()=>{}),P);
    assert.equal(bikeLine(index,bike[index],P,()=>({L:total*.01+1})),P);
  }
});

test('walls, open stands, platform covers and recessed arcade piers',()=>{
  const box=[[0,0],[4,0],[4,2],[0,2]];
  const base={i:0,pts:box,h:20};
  assert.equal(offsetTo(box,1,1),-1);
  assert.equal(offsetTo(box,1,3),1);
  assert.equal(footprints([base])(1,1),-1);
  assert.equal(footprints([{...base,vols:[{pts:box,y0:4}]}])(1,1),3);
  assert.equal(footprints([{...base,lm:'Canopy'}])(1,1),3);
  const arcade={...base,arc:{ring:[[1,1],[2,1],[2,2]],E:[{}]}};
  assert.equal(groundRings(arcade)[0],box);
  assert.equal(groundRings({...base,lm:'Elifelet Station'}).length,2);
  assert.equal(shelterInLane({...base,style:10,cx:2,cy:1},(x,y)=>x>3.8&&y<.31),true);
});

test('a taper avoids a corner and returns to the source on the same side of the road',()=>{
  const marks=Array.from({length:51},(_,s)=>({s,x:s,y:0,nx:0,ny:1}));
  const wall=[[19,-.6],[31,-.6],[31,6],[19,6]];
  const nearest=footprints([{i:11,pts:wall,h:6}]);
  const gap=(x,y)=>4+y,street={onStreet:()=>null};
  const {out}=detour(marks,1,nearest,gap,street,false,false);
  assert.equal(out.length,51);
  for(const [x,y,r] of out){
    assert.ok(nearest(x,y)>=r+.12);
    assert.ok(gap(x,y)>r);
  }
  assert.ok(out[25][1]<-1.5);
  for(const j of [0,50])assert.equal(out[j][1],0);
  assert.ok(Number.isInteger(detour(marks,1,nearest,(x,y)=>y+.5,street,false,false).fail));
});

test('riders keep two metre spacing across multiple short, duplicate and tapered edges',()=>{
  const trace=[];
  riderSamples([[0,0,1],[.2,0],[.2,0],[1,0],[1.3,0],[2,0,.76],[2,2,1],[2,3,1]],
    (x,y,yaw,off)=>trace.push([x,y,yaw,+off.toFixed(2)]));
  assert.deepEqual(trace,[[0,0,0,.5],[2,0,Math.PI/2,.44],[2,2,Math.PI/2,.5]]);
  assert.deepEqual(paintLimits(-1,'xxxxxppxx'),[80,112]);
  assert.deepEqual(paintLimits(-1,'xxpp'),[32,Infinity]);
  assert.deepEqual(paintLimits(-1,'xxxx'),[64,64]);
  assert.equal(paintLimits(19,'xxppxx'),null);
});

test('upper footprint stays on the register where a foyer is recessed',()=>{
  const p=[[31.75,-1169.75],[34,-1165],[10,-1156],[5.25,-1160]];
  const b={i:37837,pts:p,vols:[{pts:p,y0:0,y1:3.9},{pts:p,y0:3.9,y1:24}]};
  streetLevels({37837:b});
  assert.equal(b.vols[1].pts,p);
  assert.notDeepEqual(b.vols[0].pts,p);
  const m={pts:[[-1262,-1758.25],[-1251.75,-1762],[-1246.75,-1746.75],[-1256.25,-1744.75]]};
  marmorekFronts({22156:m});
  assert.notDeepEqual(m.pts,m.arc.ring);
  assert.deepEqual(m.arc.E,[]);
  assert.equal(streetPlan({i:64321},p),p);
  const r=Uint8Array.from([43,41,31,26,21,43,16,16,6,55,55,255]);
  const records=new Map([[6346,{m:12,r}]]);
  assert.ok(marmorek(records));
  assert.equal(records.get(6346).r.at(-1),255);
  assert.equal(r[0],43);
  assert.ok(!marmorek(records));
});

test('Alon base ends at the stem of each tower, keeping the crown',()=>{
  for(const i of [38047,41428]){
    const b={i,pts:[[0,0],[2,0],[1,1]],vols:[{y0:11.8,y1:153},{y0:153,y1:165},{y0:0,y1:163}]};
    assert.ok(alonPodium(b));
    assert.equal(b.h,165);
    assert.equal(b.vols[2].y1,b.vols[0].y0);
    assert.equal(b.vols[2].pts,b.pts);
    assert.ok(!alonPodium(b));
  }
});
