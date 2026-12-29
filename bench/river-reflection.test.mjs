import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {boatMirror} from '../river-reflection.mjs';

function make(low=false){
  const y=low?0:-.8;
  const image={rvBoat:{value:null},rvView:{value:new T.Matrix4()},rvBoatOn:{value:0}};
  const pass=boatMirror(low,y,image);
  const view=new T.PerspectiveCamera(54,1.9,.01,500);
  view.position.set(-430,2,-1021);view.lookAt(-430,0,-1033);
  const scene=new T.Scene(),sun=new T.DirectionalLight(),hemi=new T.HemisphereLight();
  const m=new T.Object3D(),oars=new T.Object3D(),men=[{m:new T.Object3D()}],wake=new T.Object3D();
  scene.add(m,oars,men[0].m,wake);
  const matrix=new T.Matrix4().makeTranslation(-430,y,-1030);
  const boat={m,oars,men,matrix},target={},initial=new T.Color(0x6fdda2);
  const r={autoClear:false,shadowMap:{autoUpdate:true,needsUpdate:true},alpha:.4,color:initial.clone(),
    dest:target,getRenderTarget(){return this.dest;},setRenderTarget(t){this.dest=t;},
    getClearAlpha(){return this.alpha;},getClearColor(c){return c.copy(this.color);},
    setClearColor(c,a){this.color.set(c);this.alpha=a;},
    extensions:{has:()=>true},info:{render:{calls:3}},frames:0,
    render(s,lens){
      this.frames++;
      assert.ok(this.autoClear && !this.shadowMap.needsUpdate && !this.shadowMap.autoUpdate);
      assert.equal(this.alpha,0);
      assert.equal(this.dest.texture,image.rvBoat.value);
      assert.equal(lens.position.y,2*y-view.position.y);
      assert.deepEqual(s.children,[sun,hemi,m,oars,men[0].m]);
      assert.equal(m.parent,scene);
      if(this.fail)throw Error('failed capture');
    }
  };
  const draw=()=>pass.update(r,scene,view,sun,hemi,[boat]);
  function restored(){
    assert.equal(r.dest,target);
    assert.equal(r.alpha,.4);
    assert.ok(r.color.equals(initial));
    assert.equal(r.autoClear,false);
    assert.deepEqual(r.shadowMap,{autoUpdate:true,needsUpdate:true});
  }
  return {pass,image,r,boat,view,draw,restored};
}

test('no texture or submissions while out of sight or below the water',()=>{
  const {image,r,boat,view,draw}=make();
  boat.m.visible=false;draw();
  boat.m.visible=true;boat.matrix.makeTranslation(-430,-.8,-980);draw();
  boat.matrix.makeTranslation(-430,-.8,-1130);draw();
  boat.matrix.makeTranslation(-430,-.8,-1030);view.position.y=-.85;draw();
  assert.equal(r.frames,0);
  assert.equal(image.rvBoat.value,null);
  assert.equal(image.rvBoatOn.value,0);
});

for(const low of [false,true])test('reflect current crew and oars every frame, then release immediately '+low,()=>{
  const {pass,image,boat,r,draw,restored}=make(low);
  draw();restored();
  assert.equal(image.rvBoatOn.value,1);
  const texture=image.rvBoat.value;
  assert.ok(texture.image.width*texture.image.height<=(low?65536:240000));
  boat.matrix.elements[12]+=2;draw();restored();
  assert.equal(image.rvBoat.value,texture);
  assert.equal(r.frames,2);
  assert.equal(pass.stats.draws,3);
  boat.m.visible=false;draw();
  assert.equal(image.rvBoatOn.value,0);
  assert.equal(pass.stats.draws,0);
  assert.equal(r.frames,2);
});

test('a cancelled capture cannot leak colour, shadow state or the previous pose',()=>{
  const {image,r,draw,restored}=make();
  draw();
  r.fail=true;
  assert.throws(draw,/failed capture/);
  restored();assert.equal(image.rvBoatOn.value,0);
});
