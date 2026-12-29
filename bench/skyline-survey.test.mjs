import test from 'node:test';
import assert from 'node:assert/strict';
import { horizonPalette, horizonVolume, horizonTint } from '../horizon-skin.mjs';
import { reflectedCity } from '../reflected-city.mjs';
import { skinTable } from '../towers.js';
import { readFileSync } from 'node:fs';
const b={style:6,seed:106,pts:[[0,0],[0,2],[1,2],[1,0]],cx:0,cy:1,h:30};
test('a packed tower skin number is never used as a colour in the far view',()=>{
  const glass={w:'#cedde1',g:'#577585',a:'#737c87',s:.09,p:.07,t:.05,m:2};
  const palette=horizonPalette(Array(427).fill(glass));
  const descriptor={variant:11,tint:[170,1,221],pts:b.pts};
  const v=horizonVolume(descriptor,palette),q=horizonTint(b,v);
  assert.ok(q[1]>q[0] && q[2]>q[1] && q[1]>90);
  assert.ok(q[3]>=128);
  assert.deepEqual(q,horizonTint(b,horizonVolume({...descriptor,tint:[0,0,13]},palette)));
  assert.deepEqual(descriptor.tint,[170,1,221]);
  assert.equal(v.pts,b.pts);
  assert.deepEqual(horizonTint(b,descriptor),horizonTint(b,{variant:1}));
  assert.equal(horizonTint(b,horizonVolume({variant:1,tint:[5,67,90]},palette))[1],69);
});
test('named skins preserve concrete vs curtain walls through planning',()=>{
  const source=JSON.parse(readFileSync(new URL('../tw.json', import.meta.url),'utf8'));
  const table=skinTable(source);
  for(const name of Object.keys(source.skins))table.get(name);
  const entries=horizonPalette(table.rows);
  assert.ok(entries.some(s=>s.curtain) && entries.some(s=>!s.curtain));
  for(const {tint} of entries)assert.ok(tint.every(x=>x>=0&&x<=255&&Number.isFinite(x)));
});
test('the Andromeda survey rectangle and non-building volumes do not reflect across the harbour',()=>{
  const coast=JSON.parse(readFileSync(new URL('../coast.json',import.meta.url),'utf8'));
  assert.ok(coast.ids.drop.includes(34500));
  const rock={...b,i:34500,onRoad:true};
  const tile={cx:0,cy:0,buildings:[rock,{...b,hidden:true},{...b,vols:[]},{...b,hl:8,shoreLevel:-2.4}]};
  const q=[...reflectedCity([tile],900,0,0,85)];
  assert.equal(q.length,1);
  assert.equal(q[0][1],35.6);
});
test('reflections use tilted tower tops, correct ground heights and only nearby live tiles',()=>{
  const top=b.pts.map(([x,y])=>[x+2,y+4]);
  const tile={cx:450,cy:450,buildings:[{...b,hl:9,vols:[{pts:b.pts,p1:top,y0:5,y1:140},{pts:b.pts,y0:10,y1:10}]}]};
  const remote={cx:2000,cy:500,get buildings(){throw Error('out of range')}};
  assert.deepEqual([...reflectedCity([tile,remote],900,10,7,200)],[[top,149,.75]]);
});
