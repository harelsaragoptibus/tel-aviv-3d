import test from 'node:test';
import assert from 'node:assert/strict';
import {patches} from '../terrain-faces.mjs';
import {surfaceTriangles} from '../terrain-surface.mjs';
import {hillAt} from '../hill.js';

test('the support surface tracks both splines without cracks or overturned faces',()=>{
  const {positions:p,indices:idx,heights:h,normals}=surfaceTriangles(patches,hillAt);
  assert.ok(idx.length>0 && idx.length<3*200000);
  assert.ok(h.length<120000);
  const edges=new Set(),num=h.length;
  let peak=0,sum=0;
  const edge=(a,b)=>{
    const key=Math.min(a,b)*num+Math.max(a,b);
    if(!edges.delete(key))edges.add(key);
  };
  for(let i=0;i<idx.length;i+=3){
    const a=idx[i],b=idx[i+1],c=idx[i+2];
    const x=p[3*a],y=-p[3*a+2],u=p[3*b],v=-p[3*b+2],r=p[3*c],s=-p[3*c+2];
    const area=(u-x)*(s-y)-(v-y)*(r-x);
    assert.ok(area>0);sum+=area;
    const center=hillAt((x+u+r)/3,(y+v+s)/3);
    const mid=hillAt((x+u)/2,(y+v)/2);
    peak=Math.max(peak,Math.abs(center-(h[a]+h[b]+h[c])/3),Math.abs(mid-(h[a]+h[b])/2));
    edge(a,b);edge(b,c);edge(c,a);
  }
  let opening=0;
  for(const key of edges)opening=Math.max(opening,h[Math.floor(key/num)],h[key%num]);
  assert.ok(opening<.05,'no open edges above the continuous flat base: '+opening);
  assert.ok(peak<.075,'largest vertical deviation: '+peak);
  assert.ok(sum>6e7);
  for(let i=1;i<normals.length;i+=3)assert.ok(normals[i]>.9);
});
