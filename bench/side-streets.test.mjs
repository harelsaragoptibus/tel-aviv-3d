import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {edgeRuns} from '../edge-runs.mjs';
import {sideStreets} from '../side-streets.mjs';
import {pinskerApproach} from '../approach.mjs';
import {beginMedian} from '../begin-median.mjs';
import {marmorek} from '../street-frontage.mjs';
import {SECTION,WIDE,kerbHeight,paveHeight} from '../kerb-profile.mjs';
import {ownership,area} from '../street-paint.mjs';

function survey(){
  const data=readFileSync('kerbs.bin'),k=new Map();
  let pos=4;
  for(let n=data.readUInt32LE(0);n--;){
    const id=data.readUInt16LE(pos),m=data[pos+2];pos+=3;
    const side=j=>Uint8Array.from(data.subarray(pos+j*m,pos+(j+1)*m));
    k.set(id,{m,l:side(0),r:side(1),p:side(2)});
    pos+=3*m;
  }
  pinskerApproach(k);marmorek(k);beginMedian(k);
  const gaps=new Map(),g=readFileSync('kgap.bin');
  pos=4;
  for(let j=0;j<2;j++)for(let n=g.readUInt16LE(j*2);n--;){
    const id=g.readUInt16LE(pos),m=g[pos+2],list=[];
    pos+=3;
    for(let t=0;t<m;t++){
      const s=g.readUInt16LE(pos);
      list.push([s,s+g[pos+2]]);pos+=3;
    }
    gaps.set(id*2+j,list);
  }
  return {k,gaps};
}

function lengths(ids){
  const b=Buffer.from(readFileSync('roads.b64.txt','utf8'),'base64');
  const n=b.readUInt32LE(),change=JSON.parse(readFileSync('roadfix.json'));
  assert.equal(change.n,n);
  const roads=[];
  let pos=8+12*n;
  function add(id,w,xy){
    let l=0;
    for(let j=2;j<xy.length;j+=2)l+=Math.hypot(xy[j]-xy[j-2],xy[j+1]-xy[j-1]);
    roads[id]={w:w/4,L:l/4};
  }
  for(let i=0;i<n;i++){
    const a=8+12*i,m=b.readUInt16LE(a+8);
    if(ids.has(i))add(i,b[a+1],Array.from({length:2*m},(_,j)=>b.readInt16LE(pos+2*j)));
    pos+=4*m;
  }
  for(const [id,w,q] of change.fix)if(ids.has(id))add(id,w,q);
  change.more.forEach(([,w,q],i)=>{if(ids.has(n+i))add(n+i,w,q);});
  return roads;
}

test('inferred edges leave surveyed intervals, corrected streets and access cuts intact',t=>{
  const ids=new Set(edgeRuns.map(([key])=>key>>1));
  const roads=lengths(ids),{k,gaps}=survey();
  let prior=-1,count=0,metres=0,worst=0;
  for(const [key,...pairs] of edgeRuns){
    const id=key>>1,row=k.get(id),road=roads[id];
    assert.ok(key>prior && pairs.length%2===0);prior=key;
    assert.ok(road.w>0 && road.w<=11 && (row || road.w<5));
    const side=key&1?row?.r:row?.l;
    let end=-1;
    for(let j=0;j<pairs.length;j+=2){
      const a=pairs[j],b=pairs[j+1];
      assert.ok(a>end && a>=4 && b>=a+5 && b*.5<=road.L-2+1e-7,'range on road '+id);
      end=b;count++;metres+=(b-a)*.5;
      if(side)for(let u=a;u<b;u++)assert.equal(side[Math.min(side.length-1,u>>4)],255,'survey '+id);
      for(const [s,r] of gaps.get(key)||[])assert.ok(b<=s||a>=r,'driveway '+id);
      for(const up of [0,.25,.5,.75,1])for(const [d] of SECTION)
        worst=Math.max(worst,kerbHeight(d,up)-paveHeight(WIDE,up));
    }
  }
  assert.ok(ids.has(2799)&&ids.has(7024));
  assert.ok(ids.size>900 && count>3000 && metres>40000 && worst<1e-8);
  t.diagnostic(JSON.stringify({roads:ids.size,count,metres,worstMM:Math.round(worst*1000)}));
});

test('inferred strips use neutral paint, unique IDs, joined mitres and closed outer ends',()=>{
  const r={i:0,w:4,pts:[[0,0],[10,0],[10,12]]};
  const line=()=>({L:22,s:[0,10,22],at:s=>s<=10?
    {x:s,y:0,nx:-s/10,ny:1}:{x:10,y:s-10,nx:-1,ny:(22-s)/12}});
  const extra=sideStreets([r],line,[[0,6,38],[1,6,38],[9,10,13]]);
  const parts=[],keys=new Set();
  extra.visit(0,(key,p,ty,sign,gp)=>{
    assert.ok(key<0&&!keys.has(key));keys.add(key);
    assert.equal(ty,0);
    assert.deepEqual(gp,[[3,3],[19,19]]);
    assert.ok(Math.abs(area(p))>1);
    parts.push({sign,p});
  });
  assert.equal(parts.length,4);
  for(const [a,b] of [[0,1],[2,3]]){
    assert.deepEqual(parts[a].p[3],parts[b].p[0]);
    assert.deepEqual(parts[a].p[2],parts[b].p[1]);
    assert.equal(parts[a].p[0][1],2*parts[a].sign);
  }
  const near=new Set();extra.nearby(220,400,2,near);assert.equal(near.size,0);
  extra.nearby(10,10,2,near);assert.deepEqual([...near],[r]);
});

test('a surveyed kerb retains the entire footprint where an inferred run would overlap',()=>{
  const strip=y=>[[0,y,0,0],[0,y+WIDE,0,WIDE],[5,y+WIDE,5,WIDE],[5,y,5,0]];
  for(const ids of [[-1,37],[37,-1]]){
    const plan=ownership();
    for(const id of ids)plan.claim(Math.abs(id),id,strip(id<0 ? .08 : 0));
    const cuts=plan.finish();
    assert.equal(cuts.has(37),false);
    const surface=cuts.get(-1).reduce((sum,p)=>sum+Math.abs(area(p)),0);
    assert.ok(Math.abs(surface-5*.08)<1e-7);
  }
});
