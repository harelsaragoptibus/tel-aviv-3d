import test from 'node:test';
import assert from 'node:assert/strict';
import {pavingAt, wellGeometry, treeWells} from '../tree-wells.mjs';

for(const n of [16,32]) test('root classification and rotation on '+n+'px ground',()=>{
  const src=new Uint8Array(n*(n+2)).fill(0xf4);
  const u=11.25,v=4.25;
  src[n*n+1]=8;
  const mid=Math.floor(u*n/16)+n*Math.floor(v*n/16);
  const angle=()=>pavingAt(src,n,u,v,16);
  assert.equal(angle(),Math.PI/4);
  src[mid]=6;
  assert.equal(angle(),Math.PI/4);
  src[mid]=10;
  assert.equal(angle(),null);
  src.fill(7);
  src[mid]=4;
  assert.equal(angle(),null);
  assert.equal(pavingAt(src,n,16,8,16),null);
});

test('keep the full footprint away from roads, bicycles, adjacent wells and furniture',()=>{
  const tree=(x,kind,size=1)=>[x,0,kind,0,0,0,0,size];
  const ctx={
    trees:()=>[tree(1,14),tree(3,13),tree(6,25),tree(9,13),tree(14,13),tree(17,15),tree(20,15),tree(23,22),tree(26,8,1.4),tree(29,17)],
    gap:x=>x===9?.95:9,hasWell:t=>t[0]===23,pavingAt:x=>x===29?null:Math.PI/4,
    inside:x=>x===20,clear:(x,y,r)=>x!==14||r<1.01,occupied:x=>x===17,pathFree:()=>false
  };
  const rows=treeWells(ctx,15,0,40,()=>0);
  assert.deepEqual(rows.map(p=>[p.x,p.angle,p.grate]),[[1,Math.PI/4,true],[23,0,false],[26,Math.PI/4,false]]);
});

for(const mobile of [true,false]) for(const iron of [true,false])
  test((mobile?'phone ':'desktop ')+(iron?'grate':'soil')+' faces up and sits flush',()=>{
    const g=wellGeometry(iron,mobile);
    const {position:p,normal:s}=g.attributes;
    assert.ok(g.index.count<=3*90);
    for(let i=0;i<p.count;i++) {
      assert.ok(p.getY(i)>.001 && p.getY(i)<.01);
      assert.ok(s.getY(i)>.7,'inverted or degenerate triangle');
      assert.ok(Math.hypot(p.getX(i),p.getZ(i))<1.03);
    }
  });
