import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {rampCrossings,crossingBars,shoulder} from '../ramp-crossings.mjs';
import {setDecks} from '../level.js';

function ramps(){
  const b=Buffer.from(readFileSync('roads.b64.txt','utf8'),'base64');
  const n=b.readUInt32LE(0),roads=[];
  const J=JSON.parse(readFileSync('bridges.json'));
  J.ways=J.ways.filter(([key,k])=>key[0]==='r'&&k===1);
  const ids=new Set(J.ways.map(([k])=>Number(k.slice(1))));
  let offset=8+n*12;
  for(let i=0;i<n;i++){
    const start=8+12*i,l=b.readUInt16LE(start+8);
    if(ids.has(i)){
      const pts=[];
      for(let j=0;j<l;j++)pts.push([b.readInt16LE(offset+j*4)/4,b.readInt16LE(offset+j*4+2)/4]);
      roads[i]={pts,w:b[start+1]*.25};
    }
    offset+=4*l;
  }
  const data=Buffer.from(readFileSync('points.b64.txt','utf8'),'base64');
  const classes=JSON.parse(readFileSync('meta.json')).pointKinds;
  const points=[];
  for(let i=4;i<data.length;i+=10){
    if(classes[data[i]]!=='crossing')continue;
    points.push({k:'crossing',x:data.readInt16LE(i+1)*.25,y:data.readInt16LE(i+3)*.25,a:data[i+5]*Math.PI/255,w:data[i+6]*.25});
  }
  const H=setDecks(J,roads,[],()=>false);
  const before=H.ways.map(w=>w.z.slice());
  const report=rampCrossings(H.ways,points);
  return {H,points,report,before};
}
const {H,points,report,before}=ramps();
test('Rokach crosswalk, ramp and pavement share a grade and paint fits both slip-road widths',()=>{
  const a=H.byRoad.get(12933),b=H.byRoad.get(17778);
  assert.ok(a.z.every(z=>z===0));
  assert.equal(b.z[0],0); assert.equal(b.z[1],0);
  assert.equal(shoulder(a,a.z.length-1),2);
  assert.equal(shoulder(b,0),1.625);
  assert.equal(shoulder(b,10),b.hw);
  const p=points.find(q=>q.x===1049.25&&q.y===1619.5);
  assert.equal(p.rampRoad,undefined);
  assert.equal(p.rampPaint.width,3.25);
  const {dx,dy,offsets}=crossingBars(p.rampPaint);
  for(const [u,v] of [a.d.at(-1),b.d[0]]){
    for(const s of offsets)for(const t of [-1.5,1.5])for(const l of [s-.235,s+.235]){
      const lateral=(t*dx-l*dy)*v-(t*dy+l*dx)*u;
      assert.ok(Math.abs(lateral)<1.625);
    }
  }
});

test('ramp controls keep separated roads intact and preserve bounded slopes and deck joints',t=>{
  let changed=0,peak=0;
  const violations=[];
  const tips=new Map();
  for(const w of H.ways){
    const orig=before[w.i];
    for(const j of [0,w.z.length-1]){
      const key=w.pts[j].join(',')+','+orig[j].toFixed(3);
      if(tips.has(key)&&Math.abs(tips.get(key)-w.z[j])>.005)violations.push([w.id,'joint',key,w.z[j],tips.get(key)]);
      tips.set(key,w.z[j]);
    }
    for(const [i,[,,distance]] of w.d.entries()){
      if(w.z[i]===orig[i]&&w.z[i+1]===orig[i+1])continue;
      changed++;
      assert.equal(w.br,0);
      const slope=Math.abs(w.z[i+1]-w.z[i])/distance;
      peak=Math.max(slope,peak);
      if(slope>.075)violations.push([w.id,i,slope]);
    }
  }
  t.diagnostic(JSON.stringify({report,changed,peak}));
  assert.deepEqual(violations,[]);
  assert.ok(report.tied>=50&&report.raised>=30&&changed>60);
  for(const p of points)if(p.rampPaint){
    const {offsets,dx,dy}=crossingBars(p.rampPaint);
    assert.ok(Math.abs(Math.hypot(dx,dy)-1)<1e-6);
    assert.ok(offsets.at(-1)+.235<p.rampPaint.width/2);
  }
});
