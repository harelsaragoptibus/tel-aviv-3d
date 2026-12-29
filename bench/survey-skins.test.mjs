import { test } from 'node:test';
import assert from 'node:assert/strict';
import { finishSurvey } from '../survey-skins.mjs';
import { skinTable } from '../towers.js';

test('OSM façade colour follows the geometry choice without changing neighbouring instances',()=>{
  const tab=skinTable({skins:{}}),orig=tab.get('',{g:'#455667',w:'#eedeee'});
  const volume=()=>({variant:11,sk:orig,tint:[orig,0,99],skE:[orig,orig]});
  const shared={observedPaint:[197,201,203],osm:{material:'plaster'}};
  const list=[
    {...shared,style:0},
    {...shared,auto:true,vols:[volume(),{...volume(),partColour:true}]},
    {...shared,vols:[volume()],kind:'office',osm:{material:'glass'}},
    {...shared,vols:[volume()],tw:{i:3}},
    {...shared,kind:'school',vols:[{variant:9,tint:[4,5,6]}]},
  ];
  const result=finishSurvey(list,tab,list.map((_,i)=>[i]));
  assert.deepEqual(result,{plain:1,cladding:2,glazing:1,protected:1});
  assert.deepEqual(list[0].paint,[197,201,203]);
  const [clad,part]=list[1].vols;
  assert.equal(tab.rows[orig].w,'#eedeee');
  assert.equal(tab.rows[clad.sk].w,'#c5c9cb');
  assert.deepEqual(clad.skE,[clad.sk,clad.sk]);
  assert.deepEqual(clad.tint,[clad.sk,0,99]);
  assert.equal(part.sk,orig);
  const glass=tab.rows[list[2].vols[0].sk];
  assert.equal(glass.g,'#c5c9cb');
  assert.equal(glass.w,'#eedeee');
  assert.equal(list[3].vols[0].sk,orig);
  assert.deepEqual(list[4].vols[0].tint,shared.observedPaint);
});
