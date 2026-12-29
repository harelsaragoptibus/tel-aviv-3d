import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Vector3} from 'three';
import {foregroundCrowns,opticalReach} from '../local-optics.mjs';

const pine=(x,y,r=6.8,h=22.5)=>[x,y,27,6,0,{},0,1,1,0,1,r,h];
function choices(rows,{x=0,y=0,h=30,yaw=0,travel=70,lowq=true,live=new Set(),regular=[],lift=0}={}){
  const camera=new PerspectiveCamera(62,lowq?375/812:1568/706,.1,10000);
  camera.position.set(x,h,-y);
  const X=x+Math.cos(yaw)*travel, Y=y+Math.sin(yaw)*travel;
  camera.lookAt(X,h+Math.tan(-.4)*travel,-Y);
  camera.updateMatrixWorld();
  // The controls keep a flat eye. The renderer seats both eye and trees.
  camera.matrixWorld.elements[13]+=lift;
  const eye=new Vector3().setFromMatrixPosition(camera.matrixWorld);
  const tgrid=new Map();
  for(const tr of rows){
    const key=Math.floor(tr[0]/8)*100003+Math.floor(tr[1]/8);
    if(!tgrid.has(key))tgrid.set(key,[]);
    tgrid.get(key).push(tr);
  }
  const ctx={camera,lowq,tgrid,TCELL:8,treeOk:tr=>tr[3]!==0,ground:()=>lift};
  const next=new Set(regular),D=new Map(regular.map(t=>[t,0]));
  foregroundCrowns(ctx,X,Y,eye,opticalReach(camera),live,next,D);
  assert.equal(next.size,D.size);
  return D;
}

test('Sarona keeps the large pine in front of the phone camera',()=>{
  const tr=pine(-764.25,-1610.5),focus=pine(-753.25,-1619.75,5.4,20.3);
  const pose={x:-780,y:-1600,yaw:-.8760580505981934,travel:67.5,regular:[focus]};
  const dx=pose.x+67.5*Math.cos(pose.yaw),dy=pose.y+67.5*Math.sin(pose.yaw);
  assert.ok(Math.hypot(tr[0]-dx,tr[1]-dy)>40);
  const D=choices([tr,focus],pose);
  assert.ok(D.get(tr)<26);
  assert.equal(D.get(focus),0);
  assert.equal(D.get(tr),choices([tr,focus],{...pose,lift:25}).get(tr));
});

test('hidden, tiny, outside, high and already covered street views add no models',()=>{
  const hidden=pine(25,1),gone=pine(25,-1),empty=pine(26,1);
  hidden[3]=0;gone[5]=null;empty[7]=0;
  const rows=[hidden,gone,empty,pine(45,0,.8,1.5),pine(-25,0),pine(25,45),pine(90,0)];
  assert.equal(choices(rows).size,0);
  assert.equal(choices([pine(25,0)],{travel:10,h:1.65}).size,0);
  assert.equal(choices([pine(25,0)],{travel:120,h:120}).size,0);
});

test('dense canopies retain the nearer trees as the camera advances',()=>{
  const rows=Array.from({length:18},(_,i)=>pine(24+i,0));
  for(const lowq of [true,false]){
    const n=lowq?12:8, regular=[pine(82,0)];
    const D=choices([...rows].reverse(),{lowq,travel:120,regular});
    assert.deepEqual([...D.keys()],[...regular,...rows.slice(0,n)]);
    const closer=pine(24+n-1.2,0);
    assert.ok(choices([closer,...rows],{lowq,travel:120,x:9}).has(closer));
    const next=choices([closer,...rows],{lowq,travel:120,regular,x:9,live:new Set(D.keys())});
    assert.deepEqual([...next.keys()],[...D.keys()]);
  }
});
