import test from 'node:test';
import assert from 'node:assert/strict';
import {renewPort,portKiosk,kiosks,inCourt,portPoint,portShade} from '../port-square.mjs';
import {portRoof,roofBand} from '../port-roofs.mjs';

for(const n of [1024,2048]) test('harbour court crosses both ground tiles, preserving all mapped labels '+n,()=>{
  for(const top of [-3072,-4096]) {
    const grid=new Uint8Array(n*n);
    const idx=(x,y)=>Math.floor((top-y)*n/1024)*n+Math.floor((x+5120)*n/1024);
    const y=top===-3072?-4094:-4098;
    grid[idx(-4180,y)]=10;
    grid[idx(-4181,y)]=0xb3;
    renewPort(grid,-5120,top,n,1024);
    assert.equal(grid[idx(-4180,y)],10);
    assert.equal(grid[idx(-4181,y)],0xb3);
    assert.equal(grid[idx(-4186,y)],2);
    assert.equal(grid[idx(-4210,y)],0);
    assert.equal(grid[idx(-4143,y)],0);
    assert.equal(grid[idx(-4186,top===-3072?-4095.75:-4096.25)],2);
  }
});

function kit() {
  const positions=[];
  return {positions,quad(a,b,c,d){positions.push(a,b,c,d)},tri(a,b,c){positions.push(a,b,c)},
    bar(a,b){positions.push(a,b)},box(x,y,z,w,d,h){positions.push([x,y,z],[x,y,z+h])}};
}
for(const mobile of [false,true]) test('seven kiosks, court canopy and roof panel extents '+mobile,()=>{
  const K=kit();
  assert.equal(kiosks.length,7);
  for(const entry of kiosks) {
    assert.ok(inCourt(...portPoint(entry)));
    portKiosk(K,entry,mobile);
  }
  portShade(K,mobile);
  assert.ok(K.positions.every(p=>p.every(Number.isFinite)&&p[2]>=-.21&&p[2]<3.4));
  const R=kit();
  const pair=[[[-4193.8,-4053.2],[-4234.5,-4050.8]],[[-4196.8,-4107.5],[-4237.5,-4105]]];
  portRoof(R,45130,pair,7.2,3.4,'#dddddd','#eeeeee',mobile);
  assert.ok(R.positions.every(p=>p.every(Number.isFinite)&&p[2]>7&&p[2]<10.7));
  assert.ok(R.positions.length<(mobile?750:2450));
  assert.equal(roofBand(7473,0,0),null);
  assert.equal(roofBand(39349,1,0),null);
  assert.equal(roofBand(39349,2,1).along.length,2);
});
