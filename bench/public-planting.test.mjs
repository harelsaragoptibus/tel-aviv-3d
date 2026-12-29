import test from 'node:test';
import assert from 'node:assert/strict';
import {verge,refugeWalk,refugeSoil,stationApproach} from '../rokach.mjs';
import {bluffScatter,banks,spans} from '../park-bluffs.mjs';
import {readFileSync} from 'node:fs';
import {createStreets} from '../streets.js';

test('the northern bluff clears the real kerb of 11944 before any ground tiles load',async()=>{
  const bytes=name=>readFileSync(new URL('../'+name,import.meta.url));
  const raw=Buffer.from(bytes('roads.b64.txt').toString(),'base64'), i=11944, head=8+i*12;
  let pos=8+raw.readUInt32LE()*12;
  for (let j=0;j<i;j++) pos+=raw.readUInt16LE(8+j*12+8)*4;
  const pts=Array.from({length:raw.readUInt16LE(head+8)},(_,j)=>
    [raw.readInt16LE(pos+j*4)/4,raw.readInt16LE(pos+j*4+2)/4]);
  const road={i,pts,w:raw[head+1]/4};
  const streets=await createStreets({
    kerbs:Uint8Array.from(bytes('kerbs.bin')).buffer,gaps:Uint8Array.from(bytes('kgap.bin')).buffer,
    R:{list:[road]},rcls:()=>'living_street',street:()=>true,
    ways:{hide:[],bike:[]},tiles:[],strips:{},Strip:class {},yieldBatch:()=>{}
  });
  assert.equal(streets.clear(-2130.08,478.50,0),false);
  const ctx={openPaving:streets.clear,pathFree:()=>true,treeNear:()=>5,roadGap:()=>3,
    inside:()=>false,freePole:()=>true,level:()=>0};
  for (const lowq of [false,true]) {
    const {rocks,plants}=bluffScatter({...ctx,lowq});
    for (const group of [rocks,plants]) {
      const bend=group.filter(([,y])=>y>445 && y<490);
      assert.ok(bend.length>12);
      for(const [x,y] of bend) assert.ok(streets.clear(x,y,1));
    }
  }
});

test('Rokach paving remains within the divided road with a break at the crossing',()=>{
  const strips=refugeWalk().concat(refugeSoil());
  let count=0;
  for(const ring of strips)for(let j=0;j<ring.length;j+=2){
    const x=ring[j],y=ring[j+1],[a,b]=verge(x);
    assert.ok(a-1e-7<=y&&y<=b+1e-7);
    assert.ok(x<=1065||x>=1102);
    count++;
  }
  assert.ok(count>320);
});
test('the station approach has a stop bar and two sets of arrows inside the three lanes',()=>{
  const stop=[],arrow=[],r={w:9.75,i:31753,flags:1,lanes:3};
  const paint=way=>stationApproach(way,()=>({L:67,at:x=>({x,y:0,dx:1,dy:0})}),
    (...v)=>stop.push(v),(...v)=>arrow.push(v));
  paint(r);paint({...r,i:1});paint({...r,flags:0});
  assert.equal(stop.length,1);
  assert.ok(stop[0][4]<r.w);
  assert.equal(arrow.length,6);
  assert.deepEqual(new Set(arrow.map(v=>v[1])),new Set([-3.25,0,3.25]));
  for(const [x,y,,,kind] of arrow){
    assert.ok(x>0&&x+7<stop[0][0]);
    assert.equal(kind,y<0?'SR':'S');
  }
});
test('coastal scrub leaves paths, trees, roads, poles and the lower beach free on both tiers',()=>{
  const open={pathFree:()=>true,openPaving:()=>true,treeNear:()=>5,roadGap:()=>3,inside:()=>false,freePole:()=>true,level:()=>0};
  const full=bluffScatter(open),low=bluffScatter({...open,lowq:true});
  for(const k of ['rocks','plants']){
    assert.ok(low[k].length>30&&low[k].length<full[k].length);
    const p=new Set(full[k].map(x=>x.join()));
    for(const item of low[k])assert.ok(p.has(item.join()));
    for(const [x,y] of full[k]){
      const bounds=banks.map(a=>spans(a,y)).find(Boolean);
      assert.ok(bounds&&x>=bounds[0]&&x<=bounds[1]);
    }
  }
  for(const [key,value] of Object.entries({pathFree:false,openPaving:false,roadGap:1.61,inside:true,freePole:false,treeNear:1.1,level:-1})){
    const p=bluffScatter({...open,[key]:()=>value});
    assert.equal(p.rocks.length+p.plants.length,0);
  }
});
