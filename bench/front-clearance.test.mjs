import {test} from 'node:test';
import assert from 'node:assert/strict';
import {downpipeBase,displayFits} from '../front-clearance.mjs';
import {marmorekFronts} from '../street-frontage.mjs';
test('An eave is not a footprint at Marmorek 1 and below pilotis',()=>{
  const list=[],b=list[22156]={pts:[[-1262,-1758.25],[-1259.25,-1750.25],[-1258.25,-1750.75],[-1256.25,-1744.75],[-1246.75,-1746.75],[-1251.75,-1762]]};
  marmorekFronts(list);
  const x=-1261.6713,y=-1758.3703,clear=()=>true;
  assert.equal(downpipeBase(b,x,y,-.34358,-.93912,3.1,clear),3.1);
  assert.equal(downpipeBase(b,-1259,-1750.375,.447,.894,3.1,clear),0);
  assert.equal(downpipeBase({openG:true},0,0,0,1,3,clear),3);
  let at;
  assert.equal(downpipeBase({},0,0,1,0,4,(...q)=>{at=q;return false}),4);
  assert.deepEqual(at,[.07,0,.102]);
});
test('A recessed lane cutting one corner of a display takes precedence',()=>{
  const at=(x,y)=>[x,-y],blocked=()=>false;
  assert.ok(displayFits(at,0,1,blocked,()=>true));
  assert.ok(!displayFits(at,0,1,blocked,(x,y)=>x+y<1.8));
});
