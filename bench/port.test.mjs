import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Kit} from '../towers.js';
import {halls,portBlocks,hallProfile,portDetails} from '../port-halls.mjs';
import {area,inPoly} from '../roof-layout.mjs';
import {outletEdge,outletLevels} from '../estuary.mjs';
import {worker} from '../worker.mjs';

function sample(){
  const ids=new Set(halls.map(h=>h[0])),list=[];
  const d=Buffer.from(readFileSync('buildings.b64.txt','utf8'),'base64'), n=d.readUInt32LE(0);
  let off=8+12*n;
  for(let i=0;i<n;i++){
    const size=d.readUInt16LE(8+12*i+4);
    if(ids.has(i)){
      const pts=Array.from({length:size},(_,j)=>[d.readInt16LE(off+j*4)/4,d.readInt16LE(off+j*4+2)/4]);
      list[i]={i,pts,h:6.3};
    }
    off+=4*size;
  }
  assert.equal(portBlocks(list,0),34);
  assert.equal(portBlocks(list,0),0);
  return list;
}

test('all port sheets close at their eaves, split at the ridge and preserve the footprint',()=>{
  const list=sample();
  for(const [i,h,rise] of halls){
    const b=list[i],f=hallProfile(b);
    assert.equal(b.h,h||6.3);
    const recorded=Math.abs(area(b.pts));
    let sum=0;
    for(const t of f.triangles){
      const a=area(t);
      assert.ok(a>=-1e-9,'reversed triangle '+i);
      sum+=a;
      const mid=k=>t.reduce((s,p)=>s+p[k],0)/3;
      if(a>1e-7)assert.ok(inPoly(...f.xy(mid(0),mid(1)),b.pts),'outside '+i);
      if(rise)assert.ok(t.every(p=>p[1]>=-1e-10)||t.every(p=>p[1]<=1e-10),'ridge '+i);
    }
    assert.ok(Math.abs(sum-recorded)<1e-6,'shed '+i+' covers '+sum+' vs '+recorded);
    if(rise){
      assert.ok(Math.abs(f.z(0)-h)<1e-7);
      assert.ok(f.runs.length>0);
      for(const [a,c] of f.runs)assert.ok(inPoly((a+c)/2,0,f.pts));
    }
    for(const e of f.edges)for(const [,v] of e)assert.ok(f.z(v)>=b.vols[0].y1+.1);
  }
});
test('a service court divides the ridge and leaves both wings connected',()=>{
  const b={pts:[[-6,-4],[6,-4],[6,4],[2,4],[2,-2],[-2,-2],[-2,4],[-6,4]],
    portRoof:{direction:0,eave:6,rise:2}};
  assert.deepEqual(hallProfile(b).runs,[[-6,-2],[2,6]]);
  b.pts.reverse();
  assert.deepEqual(hallProfile(b).runs,[[-6,-2],[2,6]]);
});
test('both qualities batch the same 34 roofs and reserve trim detail for desktop',()=>{
  const list=sample(),roofC=readFileSync('roofs.bin');
  const counts=[];
  for(const lowq of [false,true]){
    const batches=portDetails({list,Kit,lowq,roofC});
    assert.equal(batches.length,3);
    const [sheet]=batches;
    assert.equal(sheet.attributes.uv.count,sheet.attributes.position.count);
    counts.push(batches.map(g=>{
      for(const a of Object.values(g.attributes))assert.ok(a.array.every(Number.isFinite));
      assert.equal(g.attributes.color.count,g.attributes.position.count);
      return g.attributes.position.count/3;
    }));
  }
  assert.equal(counts[0][0],counts[1][0]);
  assert.ok(counts[1][1]<counts[0][1]*.62);
});
test('the memorial has its recorded elevation and an open stride',()=>{
  const parts=worker();
  for(const g of parts)g.computeBoundingBox();
  const high=Math.max(...parts.map(g=>g.boundingBox.max.y));
  const low=Math.min(...parts.map(g=>g.boundingBox.min.y));
  assert.ok(Math.abs(high-8)<.12 && low>=-.02 && low<.01);
  for(const g of parts)assert.ok(g.attributes.position.array.every(Number.isFinite));
});
test('sea and river share all five edge segments and the pedestrian bridge has no seawall underneath',()=>{
  const areas=JSON.parse(readFileSync('areas.json'));
  for(const id of [0,297]){
    const r=areas[id].r[0],P=[];
    for(let i=0;i<r.length;i+=2)P.push([r[i],r[i+1]]);
    assert.equal(P.filter((p,i)=>outletEdge(p,P[(i+1)%P.length])).length,5);
  }
  const {p,t}=JSON.parse(readFileSync('coast.json')).low,T=[...t].map(Number);
  const P=Array.from(T,(_,i)=>[p[2*i]/10,p[2*i+1]/10]);
  assert.ok(outletLevels(P,T));
  assert.ok(T.slice(3505,3540).every(t=>t===8));
  assert.ok(T.slice(3543,3583).every(t=>t===1));
  assert.deepEqual(P[3552],areas[4044].r[0].slice(0,2));
  assert.equal(outletLevels([],[]),false);
});
