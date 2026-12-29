import test from 'node:test';
import assert from 'node:assert/strict';
import {Frustum,Sphere,Box3,Vector3} from 'three';
import {elevationRange,includesBox,includesBall} from '../elevation-range.mjs';
import {REACH,raised,hillAt} from '../hill.js';
import {aboveDatum} from '../city-field.mjs';

test('the prefix survey queries exactly the same ridge corners as the road triangulator',()=>{
  const {x0,y0,x1,y1}=REACH;
  const size=6,n=Math.ceil((x1-x0)/size),m=Math.ceil((y1-y0)/size);
  let seed=138,random=()=>((seed=1664525*seed+1013904223>>>0)/4294967296);
  function scan(a,b,c,d){
    if(a>=x1||b>=y1||c<=x0||d<=y0)return false;
    for(let j=Math.max(0,Math.floor((b-y0)/size));j<=Math.min(m,Math.floor((d-y0)/size)+1);j++){
      for(let i=Math.max(0,Math.floor((a-x0)/size));i<=Math.min(n,Math.floor((c-x0)/size)+1);i++){
        if(hillAt(x0+i*size,y0+j*size)>.004)return true;
      }
    }
    return false;
  }
  const local=elevationRange(REACH,size,hillAt);
  for(let i=0;i<4000;i++){
    const x=x0+(random()*1.15-.1)*(x1-x0),y=y0+(random()*1.15-.1)*(y1-y0);
    const box=[x,y,x+(i%5?random()*142:0),y+(i%7?random()*240:0)];
    const hit=scan(...box);
    assert.equal(local(...box),hit);
    assert.equal(raised(...box),hit||aboveDatum(...box));
  }
});

test('visibility reuses a terrain bound without applying the elevation offset twice',()=>{
  const view=new Frustum();
  for(const p of view.planes){p.normal.set(0,1,0);p.constant=-50;}
  const b=new Box3(new Vector3(-1,-1,-1),new Vector3(1,43,1));
  const s=new Sphere(new Vector3(0,19,0),24);
  view.intersectsBox=()=>true;
  view.intersectsSphere=()=>true;
  assert.ok(!includesBox(view,b)&&!includesBall(view,s));
  b.max.y=50;s.radius=32;
  assert.ok(includesBox(view,b)&&includesBall(view,s));
});
