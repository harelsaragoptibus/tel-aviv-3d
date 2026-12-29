import test from 'node:test';
import assert from 'node:assert/strict';
import { growTree } from '../grow.js';

function ring(pos, start, n) {
  const pts = Array.from({length:n}, (_,j) => {
    const k = start + j;
    return [pos.getX(k),pos.getY(k),pos.getZ(k)];
  });
  const center = [0,1,2].map(i => pts.reduce((sum,p)=>sum+p[i],0)/n);
  const r = pts.reduce((sum,p)=>sum+distance(p,center),0)/n;
  return {center,r};
}
function distance(a,b) { return Math.hypot(...a.map((x,i)=>x-b[i])); }
function grown(id, form) {
  const gen = growTree(id,form);
  let next;
  do next = gen.next(); while (!next.done);
  return next.value;
}
// The first indexed tube follows the dominant limb from ground to tip.
// An ordinary ring joins the next one by quads. The tip is a fan.
function leader(mesh) {
  const rings = [], index = mesh.index, p = mesh.attributes.position;
  const n = index.getX(2)-1;
  for (let k = 0; k < index.count; k+=n*6) {
    rings.push(ring(p,index.getX(k),n));
    if (index.getX(k+4) < index.getX(k+2)) break;
  }
  return rings;
}

test('the primary fig limbs taper into foliage gradually through the crown', () => {
  for (const id of [6,11]) for (let form=0;form<4;form++) {
    const meshes=grown(id,form), rings=leader(meshes[0]);
    assert.ok(rings.length>10);
    for(let i=1;i<rings.length;i++){
      const prev=rings[i-1], next=rings[i];
      if(prev.center[1]<2.6 || prev.r<.06)continue;
      assert.ok(prev.r-next.r<.085, 'abrupt shoulder on fig ' + id + '/' + form);
    }
    for(const mesh of meshes)mesh.dispose();
  }
});

test('ficus buttresses enter the bent trunk and the pendant roots taper', () => {
  for (let form=0;form<4;form++) {
    const meshes=grown(6,form), mesh=meshes[0], rings=leader(mesh);
    const {position:p,uv}=mesh.attributes;
    let end=0;
    while(end<p.count && uv.getX(end)<0)end++;
    // The five ground buttresses are the last wood before the sprays.
    for(let i=0;i<5;i++){
      end-=4*6;
      const top=ring(p,end+3*6,5),base=ring(p,end,5);
      const gap=a=>Math.abs(a.center[1]-top.center[1]);
      const trunk=rings.reduce((a,b)=>gap(a)<gap(b)?a:b);
      assert.ok(base.center[1]<0);
      assert.ok(distance(trunk.center,top.center)+top.r<trunk.r*.78);
    }
    let roots=0, min=Infinity,max=0;
    // Fine, three-sided pendant roots immediately precede the buttresses.
    while (end>12) {
      const tip=ring(p,end-4,3);
      if (tip.r>.008)break;
      const mid=ring(p,end-8,3),head=ring(p,end-12,3);
      assert.ok(head.r>mid.r && mid.r>tip.r*2);
      const len=head.center[1]-tip.center[1];
      assert.ok(len>.12 && len<2);
      min=Math.min(min,len);max=Math.max(max,len);
      roots++;end-=12;
    }
    assert.ok(roots>=6 && max-min>.1);
    for(const m of meshes)m.dispose();
  }
});
