import {test} from 'node:test';
import {readFileSync as read} from 'node:fs';
import assert from 'node:assert/strict';
import {seatWalkCycle} from '../contact.mjs';
import {bicycle,scooter,kick,chair,parasol,table} from '../rides.js';
const load=(file)=>read(new URL('../mdl/'+file,import.meta.url));
test('each footfall in every recorded walk cycle touches the pavement',()=>{
  const data=load('people.bin');
  for(const {v,n,o} of JSON.parse(load('people.json'))){
    const frames=new Int16Array(data.buffer,data.byteOffset+o,16*v*4);
    const raw=Float32Array.from(frames,x=>x/12000);
    seatWalkCycle(raw,v);
    for(let j=0;j<16;j++){
      let lo=Infinity,hi=0;
      for(let i=0;i<v;i++){
        const y=raw[(j*v+i)*4+1],z=raw[(((j+1)%16)*v+i)*4+1];
        lo=Math.min(lo,y);hi=Math.max(hi,y);
        assert.ok(Number.isFinite(z));
      }
      assert.equal(lo,0,n);assert.ok(hi>1.3,n);
    }
  }
});
test('all parked and moving car models, cycles and terrace kit rest on their origin',()=>{
  const data=load('cars.bin');
  for(const m of JSON.parse(load('cars.json')))for(const {o,v} of m.lod){
    const a=new Int16Array(data.buffer,data.byteOffset+o,3*v);
    let lo=Infinity;
    for(let q=1;q<a.length;q+=3)lo=Math.min(lo,a[q]/4000);
    assert.ok(Math.abs(lo)<.001,m.n);
  }
  for(const make of [bicycle,scooter,kick,chair,parasol,table]){
    const g=make(false);g.computeBoundingBox();
    assert.ok(Math.abs(g.boundingBox.min.y)<.006,make.name);
  }
});
