import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitsWheels, fitsBay } from '../wheel-space.mjs';

test('a scooter clears the measured kerb at both wheels and leaves a way past', () => {
  const road={dx:0,dy:-1,gap:1.5};
  const pavement=(x,y,r)=>y-r>0 && y+r<4;
  const island=(x,y,r)=>y-r>0 && y+r<1.55;
  assert.equal(fitsWheels('kick',0,.54,Math.PI/2,road,pavement),false);
  assert.equal(fitsWheels('kick',0,.84,0,road,island),false);
  assert.equal(fitsWheels('kick',0,.84,0,road,pavement),true);
  assert.equal(fitsWheels('bike',0,.75,Math.PI/2,road,pavement),false);
  assert.equal(fitsWheels('moped',0,1.4,Math.PI/2,road,pavement),true);
  assert.equal(fitsWheels('lamp',0,.12,0,road,pavement),true);
});


test('a municipal scooter bay follows the real kerb through a junction', () => {
  const park=(x,y,edge,end=20)=>fitsBay(x,y,-1.42,0,1,
    (a,b,r)=>Math.abs(a)+r<end && b>edge+r && b+r<4);
  assert.equal(park(0,1.35,0),true);
  assert.equal(park(0,1.35,.48),false);
  assert.equal(park(0,1.35,0,3.3),false);
  assert.equal(park(0,1.85,0),false);
});
