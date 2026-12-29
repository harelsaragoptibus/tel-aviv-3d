import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {plazaEdges} from '../plaza-edges.mjs';

test('plaza boundary matching is independent of starting point, direction and survey rounding',()=>{
  const areas=[{k:'plaza',r:[[0,0,10,0,10,10,0,10],[4,4,6,4,6,6,4,6]]}];
  const P=[[10.15,0],[10,10],[0,10],[0,0],[10.15,0]],road={cls:'pedestrian',i:1,pts:P};
  const roads=[road,{...road,i:2,pts:P.slice().reverse()},
    {...road,i:3,pts:P.slice(0,-1)},{...road,i:4,flags:2},{...road,i:5,layer:1},
    {...road,i:6,cls:'footway'},{...road,i:7,pts:[P[0],P[2],P[1],P[3],P[0]]},
    {...road,i:8,pts:[P[0],P[1],[.181,10],P[3],P[0]]}];
  const edges=plazaEdges(areas,roads,r=>r.cls);
  assert.deepEqual([...edges.keys()],[1,2]);
  assert.ok(edges.get(1).offsets.every(x=>x<0));
  assert.ok(edges.get(2).offsets.every(x=>x>0));
  const {fits}=edges.get(1);
  assert.equal(fits(7,7,.8),true);
  for(const p of [[5,5],[5,3.55],[10.06,3],[.27,2]])assert.equal(fits(...p,.55),false);
});

test('the pier route is inside the square and cannot paint a strip in the Yarkon',()=>{
  const areas=JSON.parse(readFileSync('areas.json')),d=Buffer.from(readFileSync('roads.b64.txt','utf8'),'base64');
  const {roadClasses}=JSON.parse(readFileSync('meta.json')),n=d.readUInt32LE(0),roads=[];
  let p=8+n*12;
  for(let i=0;i<n;i++){
    const a=8+i*12,cls=roadClasses[d[a]],count=d.readUInt16LE(a+8);
    if(cls==='pedestrian')roads.push({i,cls,flags:d.readUInt16LE(a+4),layer:d.readInt8(a+3),
      pts:Array.from({length:count},(_,j)=>[d.readInt16LE(p+j*4)/4,d.readInt16LE(p+j*4+2)/4])});
    p+=count*4;
  }
  const edges=plazaEdges(areas,roads,r=>r.cls),old=new Set(JSON.parse(readFileSync('ways.json')).hide);
  assert.ok(edges.size>=245);
  assert.equal([...edges.keys()].filter(i=>!old.has(i)).length,68);
  const {fits}=edges.get(25174);
  assert.equal(fits(-1537.98,1688.81,0),false);
  assert.equal(fits(-1524,1690,.65),true);
  assert.ok(!edges.has(3),'HaCarmel through route remains available');
});
