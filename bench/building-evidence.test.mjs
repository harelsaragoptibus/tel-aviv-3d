import test from 'node:test';
import assert from 'node:assert/strict';
import {roofSampleMask,buildingEvidence} from '../building-evidence.mjs';

test('a roof filled after loading does not acquire a photo citation',()=>{
  const roof=new Uint8Array([100,80,78,255,224,211,205,0,188,112,80,1]);
  const mask=roofSampleMask(roof);
  roof[3]=1;
  assert.deepEqual([...mask],[0,1,1]);
  const rows=b=>Object.fromEntries(buildingEvidence(b,mask,false));
  assert.equal(rows({i:0})['Roof colour'],undefined);
  assert.equal(rows({i:0,taggedRoofColour:true})['Roof colour'],'OSM colour tag');
  assert.match(rows({i:1})['Roof colour'],/2022/);
  assert.equal(rows({i:0,flags:8})['Outline'],'OpenStreetMap');
  assert.equal(rows({i:0,roofForm:'gabled'})['Roof shape'],undefined);
  assert.equal(rows({i:0,roofForm:'gabled',roofed:true})['Roof shape'],'OpenStreetMap');
});
test('only final assigned colours and accepted heater positions have a source',()=>{
  const b={i:0,hot:[[1,2,0,185],[3,4,0,0],[1,2,0,166],[0,0]],observedPaint:[100,80,70]};
  const rows=Object.fromEntries(buildingEvidence(b,[],false));
  assert.equal(rows['Façade colour'],'Reconstructed');
  assert.equal(rows['Solar heaters'],'2 from imagery · 2 inferred');
  const glass=Object.fromEntries(buildingEvidence({...b,finishSource:'glass'},[],true));
  assert.equal(glass['גוון הזכוכית'],'תג צבע ב־OSM');
  assert.equal(glass['דודי שמש'],'2 לפי תצלום אוויר · 2 לפי אומדן');
});
