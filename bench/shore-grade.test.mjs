import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {hillAt,splitFlat} from '../hill.js';
import {setLevel,twoLevels,DROP} from '../level.js';
import {queuePlot,paintPlots} from '../plot-grade.mjs';

function area(a,b,c){
  return Math.abs((b.x-a.x)*(c.z-a.z)-(c.x-a.x)*(b.z-a.z))/2;
}
function eachFace(m,fn){
  const g=m.geometry,p=g.attributes.position,I=g.index;
  if(!p)return;
  const vertex=i=>new T.Vector3().fromBufferAttribute(p,I?I.getX(i):i).applyMatrix4(m.matrixWorld);
  for(let i=0;i<Math.min(g.drawRange.count,I?.count??p.count);i+=3)
    fn(vertex(i),vertex(i+1),vertex(i+2),i);
}

test('a large paving triangle near Peres is drawn exactly once, close to the slopes below it',()=>{
  const m=new T.Mesh(new T.BufferGeometry(),new T.MeshStandardMaterial());
  const layer={m,n:0,parts:[],cap:100};
  // The old coarse face intersected a ray above the eye at y=4.60 m.
  const p=[-4444.4,0,5610.05,-4427.75,0,5552.4,-4532.15,0,5517.95];
  queuePlot(layer,p);
  paintPlots(layer);
  const child=m.userData.onHill;
  assert.ok(child?.visible && m.visible);
  let sum=0,max=0,meet=0;
  const x=-4490.149,z=5552.299;
  for(const src of [m,child])eachFace(src,(a,b,c)=>{
    sum+=area(a,b,c);
    const v=new T.Vector3().addVectors(a,b).add(c).multiplyScalar(1/3);
    const h=q=>hillAt(q.x,-q.z);
    max=Math.max(max,Math.abs(h(v)-(h(a)+h(b)+h(c))/3));
    if(T.Triangle.containsPoint(new T.Vector3(x,0,z),a,b,c))meet++;
  });
  assert.ok(Math.abs(sum-area(...[0,3,6].map(i=>new T.Vector3().fromArray(p,i))))<.15,sum);
  assert.ok(max<.36,max);
  assert.equal(meet,1);
  const g=child.geometry;
  layer.n=0;
  queuePlot(layer,p);
  paintPlots(layer);
  assert.equal(child.geometry,g);
  layer.n=0;
  queuePlot(layer,[-6600,0,177,-6597,0,176,-6596,0,180]);
  paintPlots(layer);
  assert.equal(m.geometry.drawRange.count,3);
  assert.equal(child.geometry.drawRange.count,0);
  assert.ok(!child.visible);
  layer.n=0;paintPlots(layer);
  assert.equal(m.visible,false);
});

test('shore-side copies use the same refined paving coordinates under a rotated tile',()=>{
  setLevel(JSON.parse(readFileSync('coast.json','utf8')).low);
  for(const [i,j] of [[-5,-6],[-5,-5],[-4,-4],[-3,0],[-3,-1]]){
    const m=new T.Mesh(new T.PlaneGeometry(1024,1024),new T.MeshStandardMaterial());
    m.rotation.x=-Math.PI/2;
    m.position.set((i+.5)*1024,0,-(j+.5)*1024);
    const I=splitFlat(m);
    twoLevels(m,I);
    m.updateMatrixWorld(true);
    const low=m.children.find(q=>q.userData.kind==='low');
    assert.ok(low && I);
    const g=m.geometry;
    assert.equal(low.geometry.attributes.uv,g.attributes.uv);
    const active=new Set();
    for(const buf of [g.index,I])for(let k=0;k<buf.count;k+=3)active.add(buf.array.slice(k,k+3).join(','));
    let spans=0;
    eachFace(low,(a,b,c,k)=>{
      assert.ok(active.has(low.geometry.index.array.slice(k,k+3).join(',')));
      assert.ok(Math.abs(a.y+DROP)<.00001);
      const h=p=>hillAt(p.x,-p.z);
      // elevationRange treats the bottom four millimetres as flat.
      if(Math.max(h(a),h(b),h(c))>.004){
        assert.ok(Math.max(a.distanceTo(b),a.distanceTo(c),b.distanceTo(c))<23.001);
        spans++;
      }
    });
    assert.ok(spans>0);
  }
});
