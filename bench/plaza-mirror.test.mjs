import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {poolView, poolDatum, plazaMirror, crossesWater} from '../plaza-mirror.mjs';
import {raiseCamera} from '../hill.js';

const centre=[-1297.07,-1624.72],y=15.2+poolDatum;
const mirror=(low=false)=>plazaMirror({low,centre,terrain:()=>15.2,angle:-.232,extent:[8.05,8.95]});
function at(h=1.65,roll=.01,aspect=1.31) {
  const camera=new T.PerspectiveCamera(58,aspect,.12,9000);
  camera.position.set(centre[0],y+h,-centre[1]+19);
  camera.lookAt(centre[0],y,-centre[1]);
  camera.rotateZ(roll);camera.updateMatrixWorld();
  return camera;
}
const near=(a,b)=>assert.ok(Math.abs(a-b)<.000001,a+' vs '+b);
const wx={windX:2,windZ:0,rain:0};
test('the pool reflects in world space, including roll, portrait and a high view',()=>{
  for(const aspect of [.5,2.1])for(const h of [1.65,24])for(const roll of [-.18,.02]){
    const cam=at(h,roll,aspect),lens=new T.PerspectiveCamera();
    poolView(lens,cam,y,new T.Vector4(),new T.Plane(),new T.Vector4());
    near(lens.position.y,y-h);
    const p=new T.Vector3(centre[0]+1.8,y,-centre[1]+1);
    const a=p.clone().project(cam),b=p.clone().project(lens);
    near(a.x,b.x*1.12);near(a.y,-b.y*1.12);
    assert.ok(p.clone().setY(y-.15).project(lens).z < -1);
    const seen=p.clone().setY(y+3).project(lens);
    assert.ok(seen.z>=-1 && seen.z<1);
    near(seen.unproject(lens).y,y+3);
  }
});
test('a reflected pedestrian must cross the water, even with both endpoints outside',()=>{
  assert.equal(crossesWater(-14,7,26,0,8,9),true);
  assert.equal(crossesWater(-14,11,26,0,8,9),false);
  assert.equal(crossesWater(0,0,0,0,8,9),true);
  assert.equal(crossesWater(20,20,-13,-12,8,9),true);
  assert.equal(crossesWater(7,20,14,-12,8,9),false);
});
test('phone, distant and offscreen viewpoints never allocate a reflection target',()=>{
  const off=at();off.rotateY(Math.PI);
  for(const [cam,low] of [[at(),true],[at(96),false],[off,false],[at(-.6),false]]){
    const q=mirror(low);
    q.update(null,null,cam,null,null,null,null,null,wx);
    assert.equal(q.stats.enabled,false);
    assert.equal(q.uniforms.uPoolImage.value,null);
  }
});
test('a failed reflection restores renderer and shadow state and retains scene ownership',()=>{
  const q=mirror(),s=new T.Scene(),obj=new T.Mesh();
  obj.userData.habima='letters';s.add(obj);q.add(obj);
  const target={},r={autoClear:false,shadowMap:{autoUpdate:true,needsUpdate:true},
    current:target,getRenderTarget(){return this.current;},setRenderTarget(t){this.current=t;},
    extensions:{has:()=>true},render(group){
      assert.ok(group.children.includes(obj));assert.notEqual(this.current,target);
      assert.equal(this.shadowMap.needsUpdate,false);throw Error('probe');}};
  assert.throws(()=>q.update(r,s,at(),{},null,null,null,null,wx),/probe/);
  assert.equal(r.autoClear,false);assert.equal(r.current,target);
  assert.deepEqual(r.shadowMap,{autoUpdate:true,needsUpdate:true});
  assert.equal(obj.parent,s);assert.equal(q.uniforms.uPoolState.value.y,0);
  r.render=()=>{};r.info={render:{calls:1,triangles:123}};
  const cam=at();
  cam.position.y=1.65;
  const targetInTown=new T.Vector3(centre[0],poolDatum,-centre[1]);
  raiseCamera(cam,targetInTown);cam.lookAt(targetInTown);
  q.update(r,s,cam,{},null,null,null,null,wx);
  assert.equal(q.stats.enabled,true);
  assert.equal(q.stats.triangles,123);
  assert.equal(r.current,target);
  q.update(r,s,at(91),{},null,null,null,null,wx);
  assert.equal(q.stats.triangles,0);
  assert.equal(q.stats.enabled,false);
});
