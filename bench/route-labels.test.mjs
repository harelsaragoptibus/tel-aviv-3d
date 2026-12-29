import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Vector3} from 'three';
import {vehicleAnchor,houseBefore,createLabelLayout} from '../route-labels.mjs';

function view(distance=300,polar=.3,w=1440,h=880,fov=38) {
  const camera=new PerspectiveCamera(fov,w/h,1.5,30000);
  camera.position.setFromSphericalCoords(distance,polar,0);
  camera.lookAt(0,0,0);
  camera.updateMatrixWorld();
  return {camera,width:w,height:h,small:w<=760,now:100,controls:[]};
}
const ride=(id,x=0,y=0,ref=7)=>({r:{id,line:'7',lineRef:ref},s:{x,y,h:4.4}});
function fixture() {
  const grid=new Map(), calls={tile:0,anchor:0};
  const layout=createLabelLayout({grid,cell:50,limit:700,tileHeight:48,
    anchor:(p,i,{s})=>{ calls.anchor++; p.set(s.x,s.h,-s.y); return s.alpha??1; },
    covered:()=>false, tile:()=>{ calls.tile++; return {w:72}; }});
  return {layout,grid,calls};
}
test('opening views, aerial horizons, the street and a city-wide zoom skip the fleet',()=>{
  const {layout,calls}=fixture(), rides=Array.from({length:2000},(_,i)=>ride(i));
  for (const v of [view(760,1.36),view(1080,1.35,375,812),view(16),view(5000,.1),
    view(230,Math.PI/2-.55,1568,706,50),view(800,Math.PI/2-.42,1568,706,48)]) {
    assert.equal(layout({...v,rides}).length,0);
  }
  assert.deepEqual(calls,{tile:0,anchor:0});
});
test('line filters lift the range limit only for chosen routes and following wins a collision',()=>{
  const {layout,calls}=fixture(), rides=[ride(1,0,0,8),ride(2),ride(3,300,0,9)];
  const context={...view(8000,.1),rides,filter:new Set(['7'])};
  assert.deepEqual(layout(context).map(q=>q.sl.r.id),[2]);
  assert.equal(calls.anchor,1);
  assert.deepEqual(layout({...context,follow:1}).map(q=>q.sl.r.id),[1]);
  rides[0].s.alpha=0;
  assert.deepEqual(layout({...context,follow:1}).map(q=>q.sl.r.id),[2]);
  assert.equal(layout({...context,rides:null}).length,0);
  assert.equal(layout({...view(15),rides,follow:2})[0].sl.r.id,2);
});
test('screen space, controls and touch spacing limit crowded overhead maps',()=>{
  const {layout}=fixture(), rides=[];
  for (let x=-180;x<=180;x+=10) for (let y=-90;y<=90;y+=10) rides.push(ride(rides.length,x,y));
  for (const v of [view(),view(300,.3,375,812)]) {
    const controls=[{left:0,right:v.width,top:0,bottom:90}];
    const labels=layout({...v,rides,controls});
    assert.ok(labels.length>0 && labels.length<=(v.small?3:10));
    for (const a of labels) {
      assert.ok(a.top>90 && a.bottom<=v.height-4 && a.left>=4 && a.right<=v.width-4);
      if (v.small) assert.ok(a.h>=30);
      for (const b of labels) if (b!==a) assert.ok(a.top>b.bottom+6 || a.bottom<b.top-6 ||
        a.left>b.right+6 || a.right<b.left-6);
    }
  }
});
test('the body draw row supplies deck, hinge, fade and terrain, without reusing hidden slots',()=>{
  const mesh={visible:true,count:3,userData:{slots:[1,6,9,11]},instanceMatrix:{array:new Float32Array(64)},
    geometry:{attributes:{aFade:{array:[1,.7,1]}}}};
  const m=mesh.instanceMatrix.array;
  m[21]=1; m[28]=10.8; m[29]=8.12; m[30]=-12;
  const sl=ride(88,10,12), p=new Vector3();
  sl.r.shell=mesh;
  const sample=i=>vehicleAnchor(p,i,sl,mesh,()=>22,()=>-6,.12);
  assert.equal(sample(6),.7);
  assert.ok(p.distanceTo(new Vector3(10.8,34.28,-12))<.00001);
  for (const i of [1,2,7,9,11]) assert.equal(sample(i),0);
  m[21]=0; assert.equal(sample(6),0);
  m[21]=1; sl.r.rail=true; m[29]=-3.9;
  assert.equal(sample(6),.7); assert.ok(Math.abs(p.y-23.4)<.00001);
  sl.s.under=true; assert.equal(sample(6),0);
  sl.s.under=false; sl.r.train=true;
  assert.equal(sample(6),1); assert.equal(p.y,21.4);
});
test('the raised lens, narrow walls, lifted roofs, voids and current vehicle identity all matter',()=>{
  const grid=new Map(), p=new Vector3(-60,20,50), eye=new Vector3(40,120,-50);
  const pts=[[-5,-2],[-4,-2],[-4,19],[-5,19]];
  const b={pts,bb:[-5,-2,-4,19],h:55};
  grid.set(-100003,[b]);
  assert.equal(houseBefore(grid,50,p,eye),false);
  b.hl=25; assert.equal(houseBefore(grid,50,p,eye),true);
  b.hidden=true; assert.equal(houseBefore(grid,50,p,eye),false);
  b.hidden=false; b.vols=[{pts,y0:54,y1:80}];
  assert.equal(houseBefore(grid,50,p,eye),false);
  b.vols[0].y0=49; assert.equal(houseBefore(grid,50,p,eye),true);
  assert.equal(houseBefore(grid,50,new Vector3(-4.5,30,-1),new Vector3(-4.5,90,-1)),true);

  const f=fixture(), sl=ride(1), v={...view(300,.6),rides:[sl]};
  const wall={pts:[[-2,-12],[2,-12],[2,-9],[-2,-9]],bb:[-2,-12,2,-9],h:18,hl:20};
  f.grid.set(-1,[wall]);
  assert.equal(f.layout(v).length,0);
  wall.hidden=true;
  const first=f.layout(v)[0];
  assert.ok(first.alpha<.5);
  assert.ok(f.layout({...v,now:300})[0].alpha>.9);
  sl.r.id=2; sl.s.h=23;
  const moved=f.layout({...v,now:310})[0];
  assert.ok(moved.alpha<.5);
  const projected=new Vector3(moved.x,moved.y,moved.z).project(v.camera);
  assert.ok(Math.abs((1-projected.y)*v.height/2-moved.bottom)<1e-6);
  assert.ok(moved.bottom<first.bottom);
  wall.hidden=false; wall.h=55;
  assert.equal(f.layout({...v,now:320}).length,0);
});

test('no ambient badges by default even in a top view, selected services remain readable',()=>{
  const {layout,calls}=fixture();
  const v={...view(190,.012),rides:[ride(1,0,0,7),ride(2,40,0,9)],selectedOnly:true};
  assert.equal(layout(v).length,0);
  assert.equal(calls.anchor,0);
  assert.deepEqual(layout({...v,filter:new Set(['7'])}).map(q=>q.sl.r.id),[1]);
  assert.deepEqual(layout({...v,follow:2}).map(q=>q.sl.r.id),[2]);
  assert.equal(layout({...v,selectedOnly:false}).length,2);
});
