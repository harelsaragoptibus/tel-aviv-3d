import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Vector3} from 'three';
import {fleetView} from '../fleet-view.mjs';
test('fleet view keeps the nearby mirror field and all points on raised or buried road decks',()=>{
  const c=new PerspectiveCamera(48,1.8,.2,19300);
  c.position.set(-518,83,1082);c.lookAt(1728,0,677);
  const v=fleetView();
  v.begin(c);
  let kept=0,rejected=0;
  for(let x=-3500;x<4100;x+=137)for(let y=-5120;y<3600;y+=117){
    if(!v.visible(x,y))rejected++;else kept++;
    for(const h of [-55,0,55]){
      const p=new Vector3(x,h,-y).project(c);
      if(Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))<=1)assert.ok(v.visible(x,y));
    }
    if(v.visible(x,y))assert.ok(v.visible(x,y,true));
  }
  assert.ok(rejected>kept);assert.ok(kept>310);
  assert.ok(v.visible(-660,-1082));
  assert.ok(!v.visible(-1520,-1082));
  c.lookAt(-1520,0,1082);v.begin(c);
  assert.ok(v.visible(-1520,-1082));
});
