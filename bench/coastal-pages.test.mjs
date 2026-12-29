import {Group,Mesh} from 'three';
import {coastalPages} from '../coastal-pages.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';

test('coastal sectors keep every rock and shade transition at its previous viewing distance',()=>{
  const world=new Group(),pages=coastalPages(world),rows=[];
  for(let i=0;i<62;i++){
    const x=-3500+55*i,y=-3450+180*i;
    for(const lod of [{max:74},{min:74},{reach:140},{reach:1300,min:80}]){
      const e={m:new Mesh(),reach:420,x,y,cx:x+3,cy:y-1,...lod};
      rows.push(e);pages.push(e);
    }
  }
  pages.publish();
  assert.ok(world.children.length<rows.length/3);
  let checks=0;
  for(let k=0;k<300;k++){
    const e=rows[(k*37)%rows.length];
    const x=e.cx+[0,74,80,78.9,238.4,878.3,1850][k%7],y=e.cy;
    const on=k%14!==13;
    const h=[0,149.9,150,179.9,180,440,1200,2120][Math.floor(k/7)%8];
    pages.tick(x,y,h,on);
    const d=Math.max(0,h-40);
    for(const c of rows){
      const q=Math.hypot(c.cx-x,c.cy-y);
      const expected=on&&(c.max?q<c.max&&h<150:
        q<c.reach+90&&(d<c.reach||c.reach>=1000)&&d<c.reach*1.6&&!(c.min&&q<c.min&&h<150));
      assert.equal(c.m.visible,expected);
      if(expected){checks++;assert.ok(c.m.parent.visible);}
    }
  }
  assert.ok(checks>400);
});
