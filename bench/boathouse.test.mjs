import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Kit} from '../towers.js';
import {setDecks} from '../level.js';
import {daniel,peak,housePlan,marinaApproach,clubBuilding,hall,shellHouse,bowPiers} from '../boathouse.mjs';

function points(file,index){
  const b=Buffer.from(readFileSync(file+'.b64.txt','utf8'),'base64');
  let off=8+b.readUInt32LE()*12;
  const pos=file==='roads'?8:4;
  for(let i=0;i<=index;i++){
    const n=b.readUInt16LE(8+12*i+pos);
    if(i===index)return Array.from({length:n},(_,j)=>[b.readInt16LE(off+j*4)/4,b.readInt16LE(off+j*4+2)/4]);
    off+=4*n;
  }
}

test('the marina approach only rises west of the club and meets the original bridge',()=>{
  const J=JSON.parse(readFileSync('bridges.json'));
  J.ways=J.ways.filter(w=>w[0]==='r546');J.strips=[];
  const {byRoad}=setDecks(J,{546:{pts:points('roads',546),w:1.5}},[],()=>false);
  const w=byRoad.get(546),top=w.z.at(-1);
  assert.ok(marinaApproach(w));
  assert.equal(w.z.at(-1),top);
  assert.ok(w.z.every((z,i)=>w.pts[i][0]< -1358||z===0));
  assert.ok(w.d.every((d,i)=>Math.abs(w.z[i+1]-w.z[i])/d[2]<.05));
});

test('the bow clears the public footpath, cycleway and stair court on both tiers',()=>{
  const p=points('buildings',daniel);
  const pts=housePlan({i:daniel},p),list={[daniel]:{pts}};
  clubBuilding(list);
  assert.equal(list[daniel].h,peak);
  assert.ok(pts.length>8&&pts.every(a=>a[1]>=hall));
  assert.equal(bowPiers.length,4);
  assert.ok(bowPiers.every(q=>q[1]<997.5));
  for(const lowq of [false,true]){
    let count=0,high=0;
    for(const g of shellHouse({Kit,list,lowq,seat:g=>g})){
      const {position:v,normal:n}=g.attributes;
      assert.ok(v.array.every(Number.isFinite)&&n.array.every(Number.isFinite));
      count+=v.count/3;
      for(let i=0;i<v.count;i+=3){
        const lo=Math.min(v.getY(i),v.getY(i+1),v.getY(i+2));
        const a=Math.min(-v.getZ(i),-v.getZ(i+1),-v.getZ(i+2));
        const b=Math.max(-v.getZ(i),-v.getZ(i+1),-v.getZ(i+2));
        high=Math.max(high,v.getY(i),v.getY(i+1),v.getY(i+2));
        if(b>997.98&&a<1003.32)assert.ok(lo>3.27,'headroom '+lo+' at '+a+'...'+b);
      }
    }
    assert.ok(Math.abs(high-peak)<.00001);
    assert.ok(count<(lowq?7200:11000));
  }
});
