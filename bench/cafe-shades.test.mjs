import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parasol } from '../rides.js';
import { cafeShades,canopyScale } from '../cafe-shades.mjs';

function corners({t,scale},r){
  const c=Math.cos(t.yaw)*r*scale,s=Math.sin(t.yaw)*r*scale;
  return [-1,1].flatMap(u=>[-1,1].map(v=>[t.x+u*c-v*s,t.y+u*s+v*c]));
}
function space(a,b,r) {
  const ca=corners(a,r),cb=corners(b,r);
  let best=-Infinity;
  for(const t of [a.t,b.t])for(const q of [t.yaw,t.yaw+Math.PI/2]){
    const along=([x,y])=>x*Math.cos(q)+y*Math.sin(q);
    const A=ca.map(along),B=cb.map(along);
    best=Math.max(best,Math.min(...A)-Math.max(...B),Math.min(...B)-Math.max(...A));
  }
  return best;
}

test('the recorded terrace clears the complete canvas and rib geometry',()=>{
  const g=parasol();g.computeBoundingBox();
  const {min,max}=g.boundingBox,r=Math.max(-min.x,-min.z,max.x,max.z);
  assert.ok(r>1.21&&r<=1.23&&min.y<.01&&max.y>2.61);
  const {terraces}=JSON.parse(readFileSync(new URL('../furniture.json',import.meta.url)));
  const {at}=terraces.find(row=>row.x===-1268&&row.y===295);
  const tables=at.map(([x,y,yaw])=>Object.freeze({x,y,yaw}));
  const rows=cafeShades(tables);
  assert.deepEqual(rows.map(q=>q.t),tables);
  assert.ok(rows.every(q=>q.scale>.87&&q.scale<=1));
  assert.equal(rows.filter(q=>q.scale<1).length,8);
  for(const [i,a] of rows.entries())for(const b of rows.slice(i+1)){
    assert.ok(space(a,b,r)>=.04);
    assert.equal(canopyScale(a.t,b.t),canopyScale(b.t,a.t));
  }
});

test('batch limits leave visible neighbours untouched and retain table order',()=>{
  const a={x:0,y:0,yaw:0},b={x:2.5,y:0,yaw:0},c={x:0,y:2.5,yaw:.45};
  assert.deepEqual(cafeShades([a,b,c],2),[{t:a,scale:1},{t:b,scale:1}]);
  assert.equal(cafeShades([a,b,c],3)[0].scale,cafeShades([c,b,a],3)[2].scale);
  assert.deepEqual(cafeShades([a,{...a,x:.72},b]).map(r=>r.t),[a,b]);
  assert.deepEqual(cafeShades([a,b],0),[]);
});
