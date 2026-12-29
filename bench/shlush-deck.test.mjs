import test from 'node:test';
import assert from 'node:assert/strict';
import {bridgeHalf,roadHalf,roadway,pavement,shlushDeck} from '../shlush-deck.mjs';

function deck() {
  const planes=[],solids=[],bars=[];
  const kit = {quad:(a,b,c,d)=>planes.push([a,b,c,d]),bar:(a,b)=>bars.push([a,b]),col:c=>c};
  shlushDeck(kit,(x,y,z)=>[x,y,z],(...args)=>solids.push(args),16.4,5.2,bridgeHalf);
  return {planes,solids,bars};
}

test('Shlush bridge alternates stones level with both footways over a recessed lane',()=>{
  const {planes,solids}=deck();
  assert.ok(roadHalf*2>=3.5 && roadHalf*2<=4);
  assert.ok(bridgeHalf-roadHalf>.95);
  for(const side of [-1,1]) {
    const foot=solids.find(([, ,a,b,,,c])=>Math.sign(a+b)===side && c==='#b8afa0');
    const stones=solids.filter(([, ,a,b,,,c])=>Math.sign(a+b)===side && ['#9f4434','#dbd3c6'].includes(c));
    assert.equal(stones.length,40);
    for(const [start,end,a,b,,height] of stones) {
      assert.ok(start>=foot[0] && end<=foot[1]);
      assert.equal(height,foot[5]);
      assert.equal(Math.max(Math.abs(a),Math.abs(b)),Math.min(Math.abs(foot[2]),Math.abs(foot[3])));
      assert.equal(Math.min(Math.abs(a),Math.abs(b)),roadHalf);
      assert.ok(Math.abs(height-roadway-.12)<1e-6);
    }
  }
  const spans=planes.filter(p=>p.every(([,,z])=>z===roadway));
  assert.ok(Math.abs(spans.reduce((sum,[[x],[end]])=>sum+end-x,0)-30)<1e-6);
  for (const [[x,y],[b],[,v]] of spans) assert.ok((b-x)*(v-y)>0);
});
test('Shlush handrails clear both footways and end at the abutments',()=>{
  const rails=deck().bars.filter(([a,b])=>a[2]>pavement+1 && b[0]-a[0]>10);
  assert.equal(rails.length,2);
  for(const [a,b] of rails){
    assert.ok(Math.abs(a[1])>roadHalf+.6 && Math.abs(a[1])<bridgeHalf);
    assert.ok(Math.abs(a[0]-11.2)<1e-6 && Math.abs(b[0]-21.6)<1e-6);
  }
});
