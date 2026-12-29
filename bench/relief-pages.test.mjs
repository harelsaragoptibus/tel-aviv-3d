import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {reliefPage,reliefPages} from '../relief-pages.mjs';
import {cap} from '../relief.js';

test('both sides of rounded balconies keep the same outer edge without zero-area triangles',()=>{
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
  for(const sign of [-1,1]){
    const base=cap(sign),far=cap(sign,true),edges=[];
    for(const g of [base,far]){
      const p=g.attributes.position,E=new Set();
      for(let j=0;j<p.count;j++){
        const x=p.getX(j),z=p.getZ(j);
        if(Math.hypot(x,z)>.99)E.add([x,z].join());
      }
      for(let i=0;i<g.index.count;i+=3){
        const id=g.index.array;
        a.fromBufferAttribute(p,id[i]);
        b.fromBufferAttribute(p,id[i+1]);
        c.fromBufferAttribute(p,id[i+2]);
        assert.ok(b.sub(a).cross(c.sub(a)).lengthSq()>1e-5);
      }
      edges.push(E);
    }
    assert.deepEqual(edges[0],edges[1]);
    assert.ok(far.index.count<=base.index.count*.4);
  }
});

function setup(){
  const world=new T.Group(),camera=new T.OrthographicCamera(-40,40,40,-40,.1,500);
  const box=new T.BoxGeometry(),mat=new T.MeshBasicMaterial();
  const pack=reliefPages(world,camera,{tray:[box,box]},mat);
  function row(x,y,z,n=1,up=.11){
    const mesh=new T.InstancedMesh(box,mat,n);
    for(let i=0;i<n;i++){
      const m=new T.Matrix4().makeTranslation(x+i*.001,y,z);
      m.elements[3]=up*1e-6;
      mesh.setMatrixAt(i,m);
      mesh.setColorAt(i,new T.Color(x/100,.50,.40));
    }
    return reliefPage(mesh);
  }
  function frame(...rows){
    pack.begin();for(const r of rows)pack.add('tray',r);pack.finish();
    return world.children[0];
  }
  return {camera,world,row,frame,box};
}

test('far rows follow the viewing direction, survive reordering and upload only altered ranges',()=>{
  const {row,frame,camera}=setup(),a=row(2,3,-12,3),b=row(7,0,-32),c=row(8,4,32);
  const m=frame(a,b,c),attr=m.instanceMatrix;
  assert.equal(m.count,4);
  assert.equal(attr.array[12],2);
  assert.equal(attr.array[3*16+12],7);
  assert.equal(m.instanceColor.array[9],Math.fround(.07));
  const n=attr.version;
  frame(a,b,c);assert.equal(attr.version,n);
  frame(b,a);assert.equal(attr.version,n+1);
  assert.equal(attr.array[12],7);
  assert.equal(attr.array[16+12],2);
  frame(b);assert.equal(attr.version,n+1);assert.equal(m.count,1);
  camera.rotation.y=Math.PI;
  frame(a,b,c);assert.equal(m.count,1);assert.equal(attr.array[12],8);
  frame(a,b);assert.ok(!m.visible);
  frame(c);assert.ok(m.visible);assert.equal(attr.array[12],8);
});

test('relief page tests include the building lift and retain materials across growth',()=>{
  const {row,frame,world,box}=setup();
  const first=frame(row(5,-51,-9,2,20));assert.equal(first.count,2);
  const next=frame(row(5,-52,-9,640,23));assert.notEqual(first,next);
  assert.equal(next.count,640);assert.equal(world.children.length,1);
  assert.equal(next.geometry.attributes.position,box.attributes.position);
  assert.ok(box.index&&box.attributes.position);
  assert.equal(next.instanceMatrix.array[3],Math.fround(23e-6));
});


test('unchanged publication keeps all lanes until geometry, view or visibility changes',()=>{
  const box=new T.BoxGeometry(),mat=new T.MeshBasicMaterial();
  const camera=new T.OrthographicCamera(-40,40,40,-40,.1,500),world=new T.Group();
  const pack=reliefPages(world,camera,{tray:[box,box]},mat);
  const source=new T.InstancedMesh(box,mat,3);
  for(let i=0;i<3;i++){
    source.setMatrixAt(i,new T.Matrix4().makeTranslation(i,0,-20));
    source.setColorAt(i,new T.Color(.1,.5,.7));
  }
  const page=reliefPage(source);
  const publish=(same)=>{
    if(!pack.begin(same))return false;
    pack.add('tray',page);pack.finish();
    return true;
  };
  assert.ok(publish(true));
  const m=world.children[0],version=m.instanceMatrix.version;
  assert.ok(!publish(true));
  assert.equal(m.visible,true);
  assert.equal(m.count,3);
  assert.equal(m.instanceMatrix.version,version);
  assert.ok(publish(false));
  camera.rotation.y=Math.PI;
  assert.ok(publish(true));assert.equal(m.visible,false);
  camera.rotation.y=0;
  assert.ok(publish(true));assert.equal(m.visible,true);
  pack.hide();assert.equal(m.visible,false);
  assert.ok(publish(true));assert.equal(m.visible,true);
  camera.zoom=5;camera.updateProjectionMatrix();
  assert.ok(publish(true));
  camera.position.x=90;
  assert.ok(publish(true));assert.equal(m.visible,false);
});

test('only groups of fully retracted balcony rows leave the packed draw, preserving order and counts',()=>{
  const box=new T.BoxGeometry(),mat=new T.MeshBasicMaterial(),camera=new T.OrthographicCamera(-500,500,500,-500,.1,650);
  const world=new T.Group(),pack=reliefPages(world,camera,{tray:[box,box]},mat);
  const source=new T.InstancedMesh(box,mat,256);
  for(let i=0;i<256;i++){
    const z=[-10,-128,-450,-200.5][i>>>6];
    source.setMatrixAt(i,new T.Matrix4().makeTranslation(i*.01,0,z));
    source.setColorAt(i,new T.Color(i*.01,0,0));
  }
  const page=reliefPage(source);
  function publish(r,near){
    pack.begin();
    pack.add('tray',page,new T.Vector4(0,0,r,1),new T.Vector3(0,0,near));
    pack.finish();
    return world.children[0];
  }
  const selected=publish(200,30);
  assert.equal(selected.count,128);
  assert.equal(selected.instanceMatrix.array[14],-128);
  assert.equal(selected.instanceMatrix.array[64*16+14],-200.5);
  assert.equal(selected.instanceColor.array[64*3],Math.fround(1.92));
  const returned=publish(500,0);
  assert.equal(returned.count,256);
  assert.ok(returned.instanceMatrix.array.subarray(0,256*16).every((v,j)=>v===page.p[j]));
  assert.ok(returned.instanceColor.array.subarray(0,256*3).every((v,j)=>v===page.c[j]));
  const hidden=publish(1,0);
  assert.ok(!hidden.visible);
  assert.equal(publish(200,30).count,128);
});

test('a held view republishes on a changed facade reach or reactivation, preserving the original caster',async()=>{
  const {createRelief}=await import('../relief.js');
  const camera=new T.PerspectiveCamera(60,2,.5,1500),world=new T.Group();
  camera.position.set(90,4,0);
  const e=new T.Matrix4().makeTranslation(90,3,-90).elements;
  const b={cx:90,cy:90,pts:[[89,89],[92,89],[90,91]],floors:3,style:1};
  const r=createRelief({camera,world,Lit:T.MeshBasicMaterial,grain:m=>m,glow:m=>m,list:[b],lowq:false,
    items:()=>[['slab',null,null,e,[1,.2,.4]]]});
  const draw=(on=true)=>r.tick(camera.position,90,-90,on,true);
  r.near([90,90,45]);
  for(let i=0;i<50;i++)draw();
  const m=world.children[0];
  assert.ok(m&&m.castShadow&&m.customDepthMaterial);
  assert.equal(m.visible,false);
  r.near([90,90,0]);
  draw();
  assert.equal(m.visible,true);
  draw();
  assert.equal(m.visible,true);
  draw(false);
  assert.equal(m.visible,false);
  draw();
  assert.equal(m.visible,true);
  r.near([300,90,45]);
  draw();
  assert.equal(m.visible,true);
  r.near([90,90,45]);
  draw();
  assert.equal(m.visible,false);
  assert.equal(world.children.length,1);
  r.near([0,0,0]);
});
