import {test} from 'node:test';
import assert from 'node:assert/strict';
import {vehicleField,CAPACITY} from '../reflected-traffic.mjs';
const frame={eye:{x:0,y:1.6,z:0},specs:[{w:1.8,len:4.5,h:1.54}],base:()=>-.12,
  paint:()=>[.2,.32,.7],lights:.85};
test('moving mirror follows the current draw pose and brakes, including a trailer',()=>{
  const {tick,uniforms:u}=vehicleField();
  const car={mi:0,x:1,y:3,yaw:Math.PI/2,col:[.23,.06,.04],brake:true};
  const bus={r:{joint:{frontX:-10,frontY:0,angle:.3,ax:-18,ay:2}},s:{alpha:.85,yaw:0}};
  tick({...frame,cars:[car],buses:[bus]});
  const a=u.mrVehicles.value;
  assert.equal(u.mrCount.value,3);
  assert.ok(Math.abs(a[1]+.12)<1e-5 && a[2]===-3 && a[5]===-1 && a[11]<0);
  assert.equal(a[12],-10);assert.equal(a[24],-18);assert.equal(a[26],-2);
  assert.ok(Math.abs(a[29]+Math.sin(.3))<1e-5);
  car.x+=1; car.brake=false;bus.s.under=true;
  tick({...frame,cars:[car],buses:[bus]});assert.equal(u.mrCount.value,1);
  assert.equal(a[0],2);assert.ok(a[11]>0);
  tick(frame);assert.equal(u.mrCount.value,0);
});
test('reflection budget takes the nearest valid bodies and skips high views',()=>{
  const {tick,uniforms:u}=vehicleField();
  const cars=Array.from({length:256},(_,i)=>({mi:0,x:256-i,y:0,yaw:.45}));
  tick({...frame,cars});
  assert.equal(u.mrCount.value,CAPACITY);assert.equal(u.mrVehicles.value[0],1);
  assert.equal(u.mrVehicles.value[12*(CAPACITY-1)],CAPACITY);
  tick({...frame,cars,limit:3});assert.equal(u.mrCount.value,3);
  tick({...frame,cars,eye:{x:0,y:54,z:0}});assert.equal(u.mrCount.value,0);
});
