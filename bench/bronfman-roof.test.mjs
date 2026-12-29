import test from 'node:test';
import assert from 'node:assert/strict';
import {Shape} from '../habima-kit.js';
import {hallRoof,flyFrames,seasonBanners,hallPoint,hallHeight} from '../bronfman-roof.mjs';

test('the fan-shaped cover follows both curved edges and sits behind the straight portico',()=>{
  const a=hallPoint(-1,0),b=hallPoint(0,0),c=hallPoint(1,0);
  const d=hallPoint(-1,1),e=hallPoint(0,1),f=hallPoint(1,1);
  assert.ok(a[1]>b[1]+7 && c[1]>b[1]+7 && b[1]>92);
  assert.ok(d[1]<e[1]-2 && f[1]<e[1]-2);
  assert.ok(c[0]-a[0]>58 && f[0]-d[0]<27);
  const elevation=(p)=>(p[2]-1.6)/(p[1]-41.29);
  assert.ok(elevation(b)>elevation([0,71.25,11.3]));
  assert.ok(elevation(c)<elevation([0,71.25,11.3]));
  for(let i=-10;i<=10;i++)for(let j=0;j<=10;j++){
    const [u,v,h]=hallPoint(i/10,j/10);
    assert.ok(h>=17 && h<19.48);
    assert.ok(Math.abs(hallHeight(u,v)-h)<.005);
  }
});

test('both tiers retain the complete outline, with fine webs and seams only at close range',()=>{
  for(const low of [true,false]){
    const S=new Shape(),D=new Shape(),I=new Shape();
    hallRoof(S,D,low,11.3,I);
    flyFrames(S,low,71.6,11.3,I);
    seasonBanners(S,low,-14,9.45,71.6);
    const n=S.size/3;
    assert.ok(n<2100,String(n));
    assert.equal(!I.size,low);
    assert.equal(!D.size,low);
    for(const s of [D,S,I]){
      assert.ok(s.P.every(Number.isFinite) && s.N.every(Number.isFinite));
      assert.equal(s.P.length,s.N.length);
      for(let j=0;j<s.P.length;j+=3){
        assert.ok(Math.hypot(s.N[j],s.N[j+1],s.N[j+2])>.995);
      }
    }
  }
});
