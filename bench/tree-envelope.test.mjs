import test from 'node:test';
import assert from 'node:assert/strict';
import {crownQuantile,fitCrown} from '../crown-profile.mjs';
import {KIND,oldModel} from '../trees.js';
import {growTree,grows,herbForm} from '../grow.js';

test('canopy quantile matches a full sort on repeated and ordered radii',()=>{
  for(const n of [1,2,3,4,79,650,1977,21922]){
    for(const x of [i=>i,i=>n-i,i=>i%2,i=>((i*196613)%97)**2]){
      const a=Float64Array.from({length:n},(_,i)=>x(i));
      const s=a.slice().sort();
      assert.equal(crownQuantile(a),s[Math.floor(.985*n)]);
    }
  }
  const p=[0,0,0,0,.4,0, 1,2,0, 1,3,0, 0,10,0];
  fitCrown(p,[-1,-1, -1,-1, .8,.7, .2,.08, .4,.3],1,10,4);
  assert.ok(p[7]>=4&&p[7]<p[10]);
  assert.deepEqual(p.slice(0,6),[0,0,0,0,.4,0]);
});

test('crown envelopes hold on phone and every desktop LOD for all species',()=>{
  function bounds(mesh,species){
    const {U,R,H,n}=KIND[species],p=mesh.attributes.position,uv=mesh.attributes.uv;
    let first=Infinity,wide=0,top=-Infinity;
    for(let k=0;k<p.count;k++){
      const x=p.getX(k),y=p.getY(k),z=p.getZ(k);
      top=Math.max(top,y);
      if(uv.getX(k)<0)continue;
      first=Math.min(first,y);wide=Math.max(wide,x*x+z*z);
    }
    assert.ok(first>=U-.00001,n+' low '+first);
    assert.ok(wide<=R*R+.0001,n+' outside '+Math.sqrt(wide));
    assert.ok(Math.abs(top-H)<.0001,n+' top '+top);
    mesh.dispose();
  }
  for(let k=0;k<KIND.length;k++){
    bounds(oldModel(k,.22),k);
    if(!grows(k))continue;
    const gen=growTree(k,k%4);
    let result;
    do result=gen.next();while(!result.done);
    for(const mesh of result.value)bounds(mesh,k);
  }
});

test('both bed plants fit their planting circle with roots at soil level',()=>{
  for(const low of [false,true]){
    const g=herbForm(low),a=g.attributes.position;
    assert.ok(g.index.count/3<156);
    let l=Infinity,h=0;
    for(let i=0;i<a.count;i++){
      assert.ok(Math.hypot(a.getX(i),a.getZ(i))<.508);
      l=Math.min(l,a.getY(i));h=Math.max(h,a.getY(i));
    }
    assert.ok(l>=-.013&&l<=0);
    assert.ok(h>.4&&h<1.37);
    g.dispose();
  }
});
