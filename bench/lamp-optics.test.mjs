import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { KITS } from '../furniture-kits.js';
import { apertures, lampBase, lensPosition, lampSources, lampGlass } from '../lamp-optics.mjs';

const opal=new T.Color(0xf4f0df);
function opalFace(geo,i) {
  const c=new T.Color().fromBufferAttribute(geo.attributes.color,i);
  return Math.abs(c.r-opal.r)+Math.abs(c.g-opal.g)+Math.abs(c.b-opal.b)<1e-5;
}

test('the first visible surface at every lamp opening is the luminous lens',()=>{
  let count=0;
  for(const [kit,points] of Object.entries(apertures)) {
    const geo=KITS[kit][0]();
    const shape=new T.Mesh(geo,new T.MeshBasicMaterial({side:T.DoubleSide}));
    const centers=kit==='aGround'?[[0,.025,0]]:points;
    for(const point of centers) {
      const [x,,z]=point;
      const center=new T.Vector3(...point);
      const viewing=new T.Vector3(0,-1,0);
      if(kit==='aDisc')center.x=.132;
      if(kit==='aGround')viewing.y=1;
      if(kit==='aLantern'||kit==='aGlobes'||kit==='aDome')viewing.set(1,.06,0);
      if(kit==='aSpots')viewing.set(x,-.535,z);
      viewing.normalize();
      const ray=new T.Raycaster(center.clone().addScaledVector(viewing,1),viewing.negate());
      const first=ray.intersectObject(shape)[0];
      assert.ok(first,kit+' opening missed');
      assert.ok(opalFace(geo,first.face.a),kit+' lens hidden by metal at '+point);
      assert.ok(first.point.distanceTo(center)<=.208,kit+' glow offset');
      count++;
    }
    geo.dispose();
    shape.material.dispose();
  }
  assert.equal(count,30);
});

test('an arm follows its pole footing, rotation and actual scale',()=>{
  for(const [kit,points] of Object.entries(apertures))
    for(const p of points)for(const scale of [.7,.8,1,1.35])for(const a of [-2.32,.48,Math.PI]){
      const base=lampBase(kit,8,5.7);
      const m=new T.Matrix4().makeRotationY(a).scale(new T.Vector3(scale,1,1));
      m.setPosition(-241,base-2.4,385);
      const expected=new T.Vector3(...p).applyMatrix4(m);
      const q=lensPosition([-241,-385,0,0,1,8],[[0,a],5.7,kit,scale],p,-2.4,[]);
      assert.ok(expected.distanceTo(new T.Vector3(...q))<1e-8);
    }
  assert.equal(lampBase('aSwan',6,9),6);
  assert.equal(lampBase('aWall',7,3.9),3.9);
  assert.equal(lampBase('aGround',7,5),0);
});

test('the ground pools stay independent of multiple bulbs and optional viaduct points',async()=>{
  const l=[37,9,0,1,1,5,'dome'], gone=Object.assign(l.slice(),{gone:true});
  const L={list:[l,gone,[0,0,0,1,0,3]],pos:[0,0,0,4,11,-18],size:[1,2],begin:i=>i===3?1:0};
  const saved=JSON.stringify(L);
  const out=await lampSources(L,()=>[[[0,0],5.35,'aDome',1]],(x,y)=>x===37&&y===9?-2.4:9,async()=>{});
  assert.deepEqual([...out.power],[85,85,85,255]);
  assert.deepEqual([...out.pos.slice(-3)],[4,11,-18]);
  assert.ok(Math.abs(out.pos[1]-(5+.798-2.4))<1e-6);
  assert.equal(JSON.stringify(L),saved);
});

test('the global day and weather dimmer drives the same material on both tiers',()=>{
  for(const Klass of [T.MeshLambertMaterial,T.MeshStandardMaterial]){
    const power={value:0},sh={uniforms:{},fragmentShader:'#include <emissivemap_fragment>'};
    const mat=lampGlass(new Klass({vertexColors:true}),power,T);
    mat.onBeforeCompile(sh);
    assert.match(sh.fragmentShader,/totalEmissiveRadiance \+=/);
    power.value=.8;
    assert.equal(sh.uniforms.uLampPower.value,.8);
    mat.dispose();
  }
});
