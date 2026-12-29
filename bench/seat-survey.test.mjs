import test from 'node:test';
import assert from 'node:assert/strict';
import {seatSurvey} from '../seat-survey.mjs';
function seats(cell=48) {
  const visits=[];
  return {cell,visits,build(i,j){
    visits.push([i,j]);
    return {placements:[['bench',i*cell,j*cell,i+j],['bike',0,0],['bench',-95,0],['benchFlat',1,2]]};
  },yaw:it=>it[3]};
}
test('a jump and a walk collect exactly the same benches in the same order',()=>{
  const a=seats(),b=seats(),finish=seatSurvey(a,0,0,95),step=seatSurvey(b,0,0,95);
  let time=0;
  const expect=finish(Infinity),batches=[];
  for(let i=0;i<4;i++)batches.push(step(.7,()=>++time));
  assert.deepEqual(batches,[null,null,null,expect]);
  assert.equal(expect.length,9);
  assert.deepEqual(a.visits,b.visits);
  // floor(-95/48)=-2 through floor(95/48)=1, inclusive on each axis.
  assert.deepEqual(b.visits[0],[-2,-2]);
  assert.deepEqual(b.visits.at(-1),[1,1]);
  assert.equal(b.visits.length,16);
  assert.equal(new Set(b.visits.map(String)).size,b.visits.length);
});
test('a cancelled lookup has no listeners and cannot publish stale seats',()=>{
  const f=seats();
  let run=seatSurvey(f,-200,-180,60);
  assert.equal(run(0),null);
  run=seatSurvey(f,742,921,60);
  const result=run(.8,()=>0);
  assert.ok(result.length);
  for(const q of result)assert.ok(Math.hypot(q.x-742,q.y-921)<60);
});
