import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from 'three';
import {berthIndex,berthTexture,basinOrigins,levelMaterial} from '../berth-field.mjs';
import {boatFar,yacht,motorYacht,fishingBoat} from '../beachkit.js';
import {pierPlan,addMoorings} from '../moorings.mjs';
import {setLevel, level,DROP} from '../level.js';
import {hillAt} from '../hill.js';

const {pier,low,boat}=JSON.parse(readFileSync(new URL('../coast.json', import.meta.url)));
setLevel(low);

function read(index,x,y) {
  const k=y<-2000?1:0;
  const [a,b]=basinOrigins[k];
  const i=(Math.floor((x-a)/2)+112*k+224*Math.floor((y-b)/2))*4;
  const [cx,cy,yaw,pack]=index.subarray(i,i+4);
  return {cx,cy,yaw,type:Math.floor(pack/65536),length:(pack%512)/24,width:Math.floor(pack/512)%128/16};
}

test('both port surveys have reflection coverage right up to the outermost vessels',()=>{
  for(const [x,y,,length] of boat){
    const [a,b]=basinOrigins[y<-2000?1:0];
    const margin=Math.min(x-a,224+a-x,y-b,352+b-y);
    assert.ok(margin>length*.5+9);
  }
});

test('compact berth chart follows final poses and beam, without a second camera',()=>{
  const ships={
    sail:[[-2453.2,-124.4,.02,2.932,1.08]],
    power:[[-2410.1,-90.9,.02,1.111,1.34]],
    fish:[[-4175.2,-3960.8,.02,-1.44,.94]],
    scout:[[-4109.8,-3713.8,.02,.48,1.17]]
  };
  const t=berthTexture(ships,[]);
  assert.equal(t.minFilter,THREE.NearestFilter);
  assert.equal(t.magFilter,THREE.NearestFilter);
  assert.equal(t.image.data.byteLength,224*176*16);
  for (const [kind,L,B,k] of [['sail',10,3.15,1],['power',8,2.85,2],['fish',9,3.1,3],['scout',6.4,2,4]]) {
    const [x,y,,a,s]=ships[kind][0];
    for(const f of [-.48,0,.48]){
      const v=read(t.image.data,x+f*s*L*Math.cos(a),y+f*s*L*Math.sin(a));
      assert.equal(v.type,k);
      assert.ok(Math.abs(v.cx-x)<.0003&&Math.abs(v.cy-y)<.0003);
      assert.ok(Math.abs(v.yaw-a)<1e-6);
      assert.ok(Math.abs(v.width-B*s)<.032);
      assert.ok(Math.abs(v.length-L*s)<.021);
    }
  }
  assert.equal(read(t.image.data,-2520,-210).type,0);
  t.dispose();
});

test('the marina floor and water cannot climb a Jaffa building foundation',()=>{
  const m=levelMaterial(new THREE.MeshStandardMaterial());
  assert.equal(m.defines.LOCAL_SPACE,1);
  assert.equal(m.defines.SK_OFF,1);
  assert.equal(m.isMeshStandardMaterial,true);
  const rows=[];
  const spans=addMoorings({piers:pier,level,drop:DROP,chunks:rows,lowq:true,terrain:hillAt,
    boats:{sail:[],power:[],fish:[]},Lit:THREE.MeshLambertMaterial,finish:m=>m});
  assert.ok(rows.length>0);
  for(const {m} of rows){
    assert.equal(m.userData.hill,false);
    assert.equal(m.material.defines.LOCAL_SPACE,1);
  }
  const index=berthIndex({},spans);
  for(const span of spans) {
    const [x,y]=span.at(span.L/2);
    const hit=read(index,x,y);
    assert.ok(hit.type>=5);
    assert.ok(Math.abs((hit.type-5)/8+.55-(span.height(span.L/2)+DROP))<.41);
  }
});

test('deck heights stay on the water and the shore ramp reaches the actual land height',()=>{
  const reference=pierPlan(pier,level,DROP);
  const raised=pierPlan(pier,level,DROP,()=>.72);
  let dry=0,wet=0;
  for(const [i,p] of reference.entries())for(const s of p.breaks) {
    const z=p.height(s),diff=raised[i].height(s)-z;
    if(z<=.55-DROP+.001){assert.ok(Math.abs(diff)<.001);wet++;}
    if(z>=.04-.001){assert.ok(Math.abs(diff-.72)<.001);dry++;}
  }
  assert.ok(dry&&wet);
});

test('mobile near hulls keep waterline, beam and mast while reducing triangle count',()=>{
  for(const [kind,build] of [['sail',yacht],['power',motorYacht],['fish',fishingBoat]]){
    const full=build(),detail=boatFar(kind,true),far=boatFar(kind);
    for(const g of [full,detail,far])g.computeBoundingBox();
    assert.ok(detail.attributes.position.count>far.attributes.position.count);
    assert.ok(detail.attributes.position.count<full.attributes.position.count*.60);
    for (const g of [detail,far]){
      for (const axis of ['x','y','z']) for (const side of ['min','max'])
        assert.ok(Math.abs(full.boundingBox[side][axis]-g.boundingBox[side][axis])<(axis==='y'?.04:.21));
      assert.ok(g.attributes.position.array.every(Number.isFinite));
      assert.ok(g.attributes.normal.array.every(Number.isFinite));
      assert.ok(g.boundingBox.min.y<-.10);
    }
    full.dispose();detail.dispose();far.dispose();
  }
});
