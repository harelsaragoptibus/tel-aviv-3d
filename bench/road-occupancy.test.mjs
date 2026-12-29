import test from 'node:test';
import assert from 'node:assert/strict';
import {trafficCells} from '../traffic-cells.mjs';
import {leaveRegion,arrivalBudget} from '../road-occupancy.mjs';

test('a sudden view change releases lane locks, crossings and pending cells',()=>{
  const region=trafficCells(1600,3);
  const first={lock:{n:2}}, other={lock:{n:1}}, untouched={lock:{n:4}};
  const cars=[{locks:new Set([first,other])},{locks:new Set([first])}];
  for(let floor=0;floor<3;floor++){
    const i=floor*1600*1600;
    region.take(i+4,34,500);
    region.take(i+5,-72,9e8,true);
    region.reserve(i+1672,4);
  }
  assert.ok(region.bytes>0);
  leaveRegion(cars,region);
  assert.equal(region.bytes,0);
  for(const car of cars)assert.equal(car.locks.size,0);
  assert.deepEqual([first,other,untouched].map(c=>c.lock.n),[0,0,4]);
  for(let floor=0;floor<3;floor++){
    const i=floor*1600*1600;
    assert.equal(region.owner(i+4),0);
    assert.equal(region.owner(i+5),0);
    assert.equal(region.waiting(i+1672,0),false);
  }
  region.take(4,82,301);
  assert.equal(region.owner(4),82);
});
test('traffic starts immediately and recovers full budget by the sixth 60 Hz frame',()=>{
  assert.ok(arrivalBudget(true,0)>0&&arrivalBudget(true,0)<1);
  assert.ok(arrivalBudget(true,1/60)>arrivalBudget(true,0));
  assert.equal(arrivalBudget(true,6/60),3.5);
  assert.equal(arrivalBudget(false,1),1.5);
});
