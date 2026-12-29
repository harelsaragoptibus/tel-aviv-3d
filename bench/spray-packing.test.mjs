import test from 'node:test';
import assert from 'node:assert/strict';
import {growTree, plants} from '../grow.js';

// Check common shading on bent, six-vertex cards, including the boundary
// between packed leaf sprays and independently lit bark or fruit.
function check(g, minimum) {
  const {position,normal,color,uv}=g.attributes;
  for(const a of [normal,color,uv])assert.equal(a.count,position.count);
  assert.equal(normal.data.stride,4);
  assert.equal(color.data.stride,4);
  let cards=0;
  for(let i=0;i<position.count;i++){
    assert.ok(normal.getX(i)||normal.getY(i)||normal.getZ(i),'missing normal');
    assert.ok(color.getX(i)||color.getY(i)||color.getZ(i),'missing colour');
    if(uv.getX(i)<0||i+5>=position.count)continue;
    // Pairs at the foot, fold and tip of a leaf sheet cell.
    if(uv.getX(i)!==uv.getX(i+1) || uv.getX(i+2)<=uv.getX(i) ||
       uv.getX(i+4)<=uv.getX(i+2) || Math.abs(uv.getY(i+1)-uv.getY(i)-.247)>1e-5)continue;
    for(let j=i+1;j<i+6;j++)for(const a of [normal,color])for(let k=0;k<4;k++)
      assert.equal(a.array[j*4+k],a.array[i*4+k]);
    cards++;
    i+=5;
  }
  assert.ok(cards>=minimum,'too few intact cards: '+cards);
  g.dispose();
}
test('shared leaf shading ends before the next spray, berry or stem',()=>{
  for(const [id,steps] of [[15,4],[4,3],[23,4]]){
    const gen=growTree(id,2);
    for(let i=1;i<steps;i++)assert.equal(gen.next().done,false);
    const last=gen.next();
    assert.ok(last.done);
    assert.equal(last.value.length,3);
    for(const g of last.value)check(g,30);
  }
  const p=plants();
  for(const k of ['rosemary','mat','hedge','shrub'])check(p[k],10);
});
