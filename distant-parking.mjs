// Parked cars at street and roof height share one record. The far mesh
// keeps exactly the same contact plane, heading, dimensions and paint.
import * as T from 'three';
import {uploadInstances} from './dynamic-buffers.mjs?v=141';
const CELL=96;
const cell=(x,y)=>x*100003+y;
export function parkingBody(running=false){
  const p=[],n=[],rgb=[],idx=[];
  function panel(a,b,c,d,col){
    const k=p.length/3;
    const A=new T.Vector3(...a),B=new T.Vector3(...b),C=new T.Vector3(...c);
    const v=B.sub(A).cross(C.sub(A)).normalize();
    for(const pt of [a,b,c,d]){
      p.push(...pt);n.push(v.x,v.y,v.z);rgb.push(...col);
    }
    idx.push(k,k+1,k+2,k,k+2,k+3);
  }
  const paint=[1,1,1],light=[1.16,1.16,1.12],belt=[.79,.8,.82],base=[.047,.056,.064];
  const glass=[.16,.234,.31],side=[.085,.142,.207],silver=[.51,.52,.54];
  // Ring order puts the first face at the nose and the driver at -z.
  const ring=(x0,x1,h,r)=>[[x1,h,r],[x1,h,-r],[x0,h,-r],[x0,h,r]];
  const band=(a,b,c)=>{
    for(let i=0;i<4;i++){const j=(i+1)%4;panel(a[i],a[j],b[j],b[i],c[i]);}
  };
  const whole=c=>[c,c,c,c];
  const shoe=ring(-.475,.468,0,.445),sill=ring(-.49,.491,.20,.483),waist=ring(-.5,.5,.538,.50);
  const beltline=ring(-.467,.445,.621,.477),baseGlass=ring(-.43,.294,.645,.474),roof=ring(-.282,.105,1,.404);
  band(shoe,sill,whole(base));band(sill,waist,[silver,belt,belt,belt]);
  band(waist,beltline,whole(paint));
  band(beltline,baseGlass,whole(light));
  band(baseGlass,roof,[glass,side,glass,side]);panel(...roof,light);
  if(running)for(const s of [-1,1])for(const t of [-1,1]){
    const a=(t*.30+s*.146),b=(t*.30-s*.146);
    panel([s*.509,.439,a],[s*.509,.439,b],[s*.458,.637,b],[s*.458,.637,a],[-1,0,0]);
  }
  const g=new T.BufferGeometry();
  for(const [key,array] of [['position',p],['normal',n],['color',rgb]])g.setAttribute(key,new T.Float32BufferAttribute(array,3));
  g.setIndex(idx);g.computeBoundingSphere();return g;
}
const stamp=new T.Matrix4(),tone=new T.Color();
function place(mesh,c,shape) {
  const [x,y,a,,paint]=c,dx=Math.cos(a),dy=Math.sin(a);
  stamp.set(dx*shape.len,0,dy*shape.w,x, 0,shape.h,0,0, -dy*shape.len,0,dx*shape.w,-y, 0,0,0,1);
  mesh.setMatrixAt(mesh.count,stamp);mesh.setColorAt(mesh.count,tone.fromArray(paint));mesh.count++;
}

export function distantParking(ctx,models,fill,clock=()=>performance.now()){
  const low=ctx.lowq,limit=low?540:1860,range=low?590:1060;
  const mat=new ctx.Lit({vertexColors:true,metalness:.18,roughness:.4});
  const mesh=new T.InstancedMesh(parkingBody(),mat,limit);
  mesh.count=0;mesh.name='Parked cars at distance';mesh.raycast=()=>{};mesh.userData.ride='x';
  mesh.userData.half=1.35;mesh.receiveShadow=true;mesh.frustumCulled=false;
  mesh.setColorAt(0,new T.Color());ctx.world.add(mesh);
  const lots=[],buckets=new Map(),detailed=new Set();
  for(const a of ctx.areas){
    if(a.k!=='parking')continue;
    const r=a.r[0];let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
    for(let j=0;j<r.length;j+=2){
      x0=Math.min(x0,r[j]);x1=Math.max(x1,r[j]);y0=Math.min(y0,r[j+1]);y1=Math.max(y1,r[j+1]);
    }
    lots.push({a,x:(x0+x1)/2,y:(y0+y1)/2,w:(x1-x0)/2,h:(y1-y0)/2,d:0});
  }
  let x=-1e6,y=-1e6,todo=[],at=0,frame=0,count=0,updated=false,forced=false;
  function add(c){
    const a=Math.floor(c[0]/CELL),b=Math.floor(c[1]/CELL),k=cell(a,b);
    let list=buckets.get(k);
    if(!list)buckets.set(k,list={x:(a+.5)*CELL,y:(b+.5)*CELL,d:0,items:[]});
    list.items.push(c);count++;updated=true;
  }
  function reset(){
    at=count=0;x=y=-1e6;todo=[];buckets.clear();detailed.clear();
    mesh.count=0;forced=true;
  }
  function gather(){
    todo=[];at=0;
    for(const q of lots){
      if(q.a._cars)continue;
      const dx=Math.max(0,Math.abs(x-q.x)-q.w),dy=Math.max(0,Math.abs(y-q.y)-q.h);
      q.d=dx*dx+dy*dy;
      if(q.d<(range+92)**2)todo.push(q);
    }
    todo.sort((a,b)=>a.d-b.d);
  }
  function render(){
    const cells=[];
    for(let i=Math.floor((x-range)/CELL);i<=Math.floor((x+range)/CELL);i++){
      for(let j=Math.floor((y-range)/CELL);j<=Math.floor((y+range)/CELL);j++){
        const bucket=buckets.get(cell(i,j));
        if(!bucket)continue;
        bucket.d=(bucket.x-x)**2+(bucket.y-y)**2;
        if(bucket.d<range*range)cells.push(bucket);
      }
    }
    cells.sort((a,b)=>a.d-b.d);
    mesh.count=0;
    full:for(const bucket of cells)for(const car of bucket.items){
      if(detailed.has(car))continue;
      place(mesh,car,models[car[3]]);
      if(mesh.count===limit)break full;
    }
    uploadInstances(mesh);
    updated=forced=false;
  }
  function tick(cx,cy,enabled=true,budget=low?.28:.61){
    mesh.visible=enabled;
    if(!enabled)return;
    frame++;
    const moved=(x-cx)**2+(y-cy)**2>(low?28:44)**2;
    if(moved){x=cx;y=cy;gather();forced=true;}
    if(at<todo.length){
      const end=clock()+budget;
      do{if(fill.step(todo[at].a))at++;}
      while(at<todo.length&&clock()<end);
    }
    // A detailed car replacing a proxy has to take effect in this draw.
    // Newly found bays can wait until the following group is ready.
    if(forced||updated&&(at===todo.length||frame%7===0))render();
  }
  return {mesh,add,tick,reset,detail(c){detailed.add(c);},clearDetail(){
    if(detailed.size)detailed.clear();forced=true;
  },get stats(){return {cells:buckets.size,total:count,drawn:mesh.count,pending:todo.length-at};}};
}
