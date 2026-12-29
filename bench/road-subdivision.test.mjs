import test from 'node:test';
import assert from 'node:assert/strict';
import {preparePart,preparePartSteps} from '../road-layer.mjs';

// Two independent road records meet at the same survey boundary.
// The kerb coordinates interpolate. A road owner must never interpolate.
function pavement(x,y,w=152) {
  const pos=[],ka=[],rid=[],idx=[],runs=[];
  for(let side=0;side<2;side++) {
    const start=idx.length, first=pos.length/3;
    for(const [dx,dy] of [[0,0],[w,0],[w,w],[0,w]]) {
      const u=x+side*w+dx,v=y+dy;
      pos.push(u,.125,-v);
      ka.push((u-x)/8,(v-y)/4);
      rid.push(side?37:17);
    }
    idx.push(first,first+1,first+2,first,first+2,first+3);
    runs.push({start,end:idx.length,order:side?37:17});
  }
  return {pos:new Float32Array(pos),n:8,idx:new Uint32Array(idx),rid:new Float32Array(rid),
    ka:new Float32Array(ka),runs};
}
function validate(p,original,x,y,span) {
  for(const key of ['pos','idx','rid','ka','hill','low'])assert.deepEqual(p[key],original[key]);
  assert.equal(p.n,p.pos.length/3);
  assert.ok(p.box.equals(original.box) && p.lowBox.equals(original.lowBox));
  assert.deepEqual(Array.from(p.low),[0,1,2,0,2,3]);
  for(let i=0;i<p.n;i++) {
    assert.equal(p.ka[2*i],(p.pos[i*3]-x)/8);
    assert.equal(p.ka[2*i+1],(-p.pos[i*3+2]-y)/4);
  }
  for(const run of p.runs) {
    assert.equal(run.part,p);
    let area=0;
    for(const [indices,start,end] of [[p.idx,run.start,run.end],[p.hill,run.hillStart,run.hillEnd]]) {
      for(let i=start;i<end;i+=3){
        const a=indices[i],b=indices[i+1],c=indices[i+2];
        for(const v of [a,b,c])assert.equal(p.rid[v],run.order);
        const x=p.pos[3*a],z=p.pos[3*a+2];
        area+=Math.abs((p.pos[3*b]-x)*(p.pos[3*c+2]-z)-(p.pos[3*c]-x)*(p.pos[3*b+2]-z))/2;
      }
    }
    assert.equal(area,span*span);
  }
}
test('an interrupted hill split resumes without changing paint, height masks or per-road picking',()=>{
  const specs=[[-4100,-4000,152],[-4060,-3990,176]];
  const jobs=specs.map(([x,y,w])=>{
    const levels={touches:x0=>x0<x+w}, expected=pavement(x,y,w), page=pavement(x,y,w);
    preparePart(expected,levels);
    return {x,y,w,expected,page,job:preparePartSteps(page,levels),pauses:0};
  });
  while(jobs.some(p=>p.job))for(const p of jobs) {
    if(!p.job)continue;
    if(p.job.next().done) {
      assert.ok(p.pauses>5,'one long face must yield before the split is complete');
      validate(p.page,p.expected,p.x,p.y,p.w);
      p.job=null;
    } else p.pauses++;
  }
});
test('cancelled work cannot alter a new builder for the same page',()=>{
  const args=[-4100,-4000,152], levels={touches:x=>x<-3948};
  const abandoned=preparePartSteps(pavement(...args),levels);
  for(let turn=0;turn<3;turn++)assert.equal(abandoned.next().done,false);
  abandoned.return();
  const expected=pavement(...args),page=pavement(...args);
  preparePart(expected,levels);
  const job=preparePartSteps(page,levels);
  while(!job.next().done){}
  validate(page,expected,...args);
});
