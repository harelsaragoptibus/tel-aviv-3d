import test from 'node:test';
import assert from 'node:assert/strict';
import {tileRoof} from '../quarters.js';
import {clayCourse} from '../ridge-tiles.mjs';
import {roofPlanes} from '../roof-planes.mjs';

function pieces(form,detail=true){
  const roof=[[-10,-5],[10,-5],[10,5],[-10,5]];
  const b={x:0,y:0,ux:1,uy:0,hu:10,hv:5,form};
  const groups=[[],[],[]];
  tileRoof(roof,b,9,2,[.21,.08,.06],[.42,.41,.39],(p,c,uv)=>{
    groups[uv?.[2]||0].push([...p,...(uv||[])]);
  },detail);
  return groups;
}

test('one half-round strip on every shared slope, no ridges on a single plane',()=>{
  for(const [shape,count] of Object.entries({hipped:5,gabled:1,pyramidal:4,skillion:0})){
    const [edge,base,caps]=pieces(shape),mobile=pieces(shape,false);
    assert.equal(caps.length,24*count,shape);
    assert.ok(caps.flat().every(Number.isFinite));
    assert.ok(caps.every(([x,y,h])=>Math.abs(x)<=10.6&&Math.abs(y)<=5.6&&h<=11.12));
    for(let j=0;j<caps.length;j+=3){
      const [a,b,c]=caps.slice(j,j+3);
      const u=b.map((x,i)=>x-a[i]),v=c.map((x,i)=>x-a[i]);
      assert.ok(u[0]*v[1]-u[1]*v[0]>0);
    }
    assert.deepEqual(mobile,[edge,base,[]]);
  }
});

test('tilted tile coordinates agree across the roof and in distant districts',()=>{
  const projection=([x,y])=>{
    const b={x,y,ux:.8,uy:.6,hu:10,hv:5,form:'hipped'};
    const face=roofPlanes(b,0,2)[0],uv=clayCourse(b,face);
    const a=uv([x,y]),across=uv([x+8,y+6]),down=uv([x+3,y-4]);
    assert.ok(Math.abs(Math.abs(a[0]-across[0])-10)<1e-7);
    assert.ok(Math.abs(a[1]-across[1])<1e-7);
    assert.ok(Math.abs((down[1]-a[1])-Math.hypot(5,2))<1e-7);
    return [a,across,down].flat().map(x=>x.toFixed(5).replace('-0.00000','0.00000'));
  };
  assert.deepEqual(projection([0,0]),projection([3790.5,-6490.25]));
});
