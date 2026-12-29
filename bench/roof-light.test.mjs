import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {roofLightingPass,shadeSite,sunRun} from '../roof-light.mjs';

test('roof shadows run down-sun, stay finite at the horizon and shorten at noon',()=>{
  const [x,z]=sunRun({x:.6,y:.6,z:.3});
  assert.equal(x,-1);assert.equal(z,-.5);
  assert.ok(Math.hypot(...sunRun({x:-1,y:0,z:1}))<=1.850001);
  assert.equal(Math.hypot(...sunRun({x:0,y:1,z:0})),0);
});
test('site is quantised to whole texels and bounded even with a far horizon target',()=>{
  for(const res of [1024,1536]){
    const w=res*.75;
    for(const [x,z] of [[-440,3],[-120,5],[715,-555],[0,0]]){
      const [a,b]=shadeSite({x,z},{x:1000*x,z:1000*z},w);
      assert.ok(Number.isInteger(a/.75)&&Number.isInteger(b/.75));
      assert.ok(Math.abs(a-x)<w*.3&&Math.abs(b-z)<w*.3);
    }
  }
});
for(const low of [false,true])test('the cached roof field shares the original transforms '+low,()=>{
  const u={roofRect:{value:new T.Vector4(0,0,0,0)},roofLight:{value:null}};
  const pass=roofLightingPass(low,u);
  const matrix=new T.InstancedBufferAttribute(new Float32Array(160),16);
  function register(x,h){
    pass.add({count:10,instanceMatrix:matrix,
      boundingSphere:new T.Sphere(new T.Vector3(x,13,-100),45)},h);
  }
  register(-150,false);register(-180,true);register(2200,false);
  const r={autoClear:false,original:{},shadowMap:{autoUpdate:true,needsUpdate:false},alpha:1,
    getRenderTarget(){return this.saved||this.original;},setRenderTarget(t){this.saved=t;},
    getClearColor(c){return c;},getClearAlpha(){return this.alpha;},setClearColor(c,a){this.alpha=a;},
    render(s){
      for(const mesh of s.children)assert.equal(mesh.instanceMatrix,matrix);
      assert.equal(this.alpha,0);assert.ok(!this.shadowMap.autoUpdate);
    }
  };
  const eye={x:-100,y:130,z:-100},sun={x:.7,y:.7,z:0};
  const draw=()=>pass.update(r,eye,eye,sun,2.4);
  draw();assert.equal(pass.stats.count,20);assert.equal(pass.stats.frames,1);
  assert.equal(u.roofLight.value.image.width,low?1024:1536);
  draw();eye.x+=2;draw();assert.equal(pass.stats.frames,1);
  sun.x-=.1;draw();assert.equal(pass.stats.frames,2);
  eye.x=2200;draw();assert.equal(pass.stats.count,10);
  assert.equal(pass.stats.frames,3);assert.equal(r.saved,r.original);
  assert.ok(r.shadowMap.autoUpdate&&!r.autoClear);assert.equal(r.alpha,1);
  eye.y=1700;draw();assert.equal(u.roofRect.value.z,0);
});
