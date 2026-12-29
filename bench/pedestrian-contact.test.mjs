import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {seatWalkCycle} from '../contact.mjs';
import {contactFrames,pedestrianContact} from '../pedestrian-contact.mjs';

const read=name=>readFileSync('mdl/'+name);
const p=JSON.parse(read('people.json')),q=JSON.parse(read('poses.json'));
const a=read('people.bin'),b=read('poses.bin');
const feet=p.map(({v,o},i)=>{
  const walk=new Float32Array(v*16*4),fixed=new Float32Array(v*2*4);
  for(let j=0;j<walk.length;j++)walk[j]=a.readInt16LE(o+2*j)/12000;
  for(const [row,pose] of ['wait','phone'].entries()){
    for(let j=0;j<v*4;j++)fixed[v*4*row+j]=b.readInt16LE(q[i][pose].o+2*j)/12000;
  }
  return contactFrames(fixed,seatWalkCycle(walk,v),v,{wait:0,phone:1});
});
test('both shoes follow the actual walking, waiting and phone models',()=>{
  let stages=0,airborne=0;
  for(const {cycle,fixed} of feet){
    for(const [l,r] of [...fixed,...cycle]){
      stages++;
      assert.ok(Math.abs(Math.min(l.lift,r.lift))<.001);
      for(const sole of [l,r]){
        assert.ok(sole.length>=.17&&sole.length<=.44);
        assert.ok(Number.isFinite(sole.x)&&Number.isFinite(sole.z));
        assert.ok(sole.lift>=-.001&&sole.lift<.14);
        if(sole.lift>.04)airborne++;
      }
    }
    for(const [l,r] of fixed)assert.ok(l.x<-.04&&r.x>.04);
  }
  assert.equal(stages,p.length*18);assert.ok(airborne>12);
});

test('contact follows the same phase, yaw, instance scale and elevated platform',()=>{
  const calls=[],eye={x:0,y:1,z:0},src=feet[0],n=new T.Matrix4();
  const batch={instanceMatrix:{count:10},setMatrixAt(i,m){calls[i]=m.clone();}};
  const actor=new T.Matrix4().makeRotationY(-.71).scale(new T.Vector3(.86,.69,.86));
  actor.setPosition(2,.32,-6);
  const obj={count:1,getMatrixAt(i,m){m.copy(actor);},instanceMatrix:{array:actor.elements},userData:{ia:{array:[15.5/16]}}};
  const stand={m:obj,at:{array:[0]}};
  batch.count=0;
  pedestrianContact([obj],[stand],[src],eye,batch,n,false);
  assert.equal(batch.count,4);
  for(let i=0;i<4;i++){
    const side=i%2,left=(i<2?src.cycle[15]:src.fixed[0])[side];
    const right=(i<2?src.cycle[0]:src.fixed[0])[side];
    const expected=new T.Vector3((left.x+right.x)/2,0,(left.z+right.z)/2).applyMatrix4(actor);
    const m=calls[i].elements;
    assert.ok(Math.abs(expected.x-m[12])+Math.abs(expected.z-m[14])<1.e-7);
    assert.ok(Math.abs(m[13]-.323)<.0001);
    assert.ok(m[5]>.035&&m[5]<=1);
    assert.ok(calls[i].determinant()>0);
  }
  batch.count=0;
  stand.at.array[0]=2;
  pedestrianContact([obj],[stand],[src],eye,batch,n,true);
  assert.equal(batch.count,2);
  batch.count=0;eye.x=24;
  pedestrianContact([obj],[stand],[src],eye,batch,n,true);
  assert.equal(batch.count,0);
  pedestrianContact([obj],[stand],[src],eye,batch,n,false);
  assert.equal(batch.count,2);
  eye.x=0;batch.count=9;
  pedestrianContact([obj],[stand],[src],eye,batch,n,false);
  assert.equal(batch.count,9);
});

test('a sole on the lower beach or on a raised deck uses the level exactly once',()=>{
  for(const h of [-2.4,4.2]){
    const m=new T.Matrix4().makeTranslation(11,h+.12,-9);
    const mesh={count:1,instanceMatrix:{array:m.elements},userData:{ia:{array:[0]}},
      getMatrixAt(i,temp){temp.copy(m);temp.elements[13]-=h;}};
    const batch={count:0,instanceMatrix:{count:6},setMatrixAt(i,t){
      assert.ok(Math.abs(t.elements[13]+h-(h+.123))<1e-6);
    }};
    const view={x:11,y:1.6+h,z:-9};
    pedestrianContact([mesh],[{m:{count:0}}],[feet[0]],view,batch,new T.Matrix4(),false);
    assert.ok(batch.count>=1);
    m.elements[5]=0;batch.count=0;
    pedestrianContact([mesh],[{m:{count:0}}],[feet[0]],view,batch,new T.Matrix4(),false);
    assert.equal(batch.count,0);
  }
});
