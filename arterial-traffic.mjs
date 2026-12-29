import * as T from 'three';
import {readArteries} from './arterial-plan.mjs?v=142';
import {eachCar,flowSections} from './arterial-motion.mjs?v=142';
import {clearanceGrid} from './vehicle-spacing.mjs?v=142';
import {parkingBody} from './distant-parking.mjs?v=142';
import {uploadInstances} from './dynamic-buffers.mjs?v=142';

function paintFinish(sh,lights){
  // Only the painted panels receive the individual body colour. Glass and
  // tyres retain their own values. Both banks of lights use the same clock
  // as the full street fleet (including rain during daylight).
  sh.uniforms.uTraffic=lights;
  sh.vertexShader='varying vec3 vRunning;\n'+sh.vertexShader.replace('#include <color_vertex>',`
    #include <color_vertex>
    vRunning=vec3(0.);
    if(color.r<0.) {
      vRunning=position.x>0. ? vec3(3.7,3.4,2.8) : vec3(2.9,.032,.012);
      vColor=position.x>0. ? vec3(.56,.59,.6) : vec3(.42,.019,.009);
    } else if(color.r<.2) vColor=color;
  `);
  sh.fragmentShader='uniform float uTraffic;\nvarying vec3 vRunning;\n'+sh.fragmentShader
    .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        totalEmissiveRadiance+=vRunning*uTraffic;`);
}

export function arterialTraffic(ctx,traffic,palette,tints,activity){
  const low=ctx.lowq,cap=low?460:1540,lights={value:0},camera=ctx.camera;
  const mat=new ctx.Lit({vertexColors:true,metalness:.29,roughness:.36});
  mat.onBeforeCompile=sh=>paintFinish(sh,lights);
  const mesh=new T.InstancedMesh(parkingBody(true),mat,cap);
  mesh.name='Through traffic from above';mesh.raycast=()=>{};
  mesh.count=0;mesh.frustumCulled=false;
  mesh.setColorAt(0,new T.Color());mesh.receiveShadow=true;
  mesh.userData.ride='x';mesh.userData.half=1.35;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.instanceColor.setUsage(T.DynamicDrawUsage);
  ctx.world.add(mesh);
  const stats={paths:0,main:0,other:0,near:0,clash:0,sections:0};
  let sections=[];
  const attach=words=>{
    const routes=readArteries(words,traffic.net.laneSource);
    if(!routes)return;
    sections=flowSections(routes);
    stats.paths=routes.length;
  };
  ctx.arteries?.then(attach);
  const check=clearanceGrid(ctx.city.lev,8192),frustum=new T.Frustum(),ball=new T.Sphere();
  const pm=new T.Matrix4(),m=new T.Matrix4(),tone=new T.Color(),eye=camera.position;
  let focusX=0,focusY=0,protect=0,range=0,seconds=0;
  function emit(x,y,dx,dy,kind,seed,edge) {
    if(mesh.count>=cap||check.full)return;
    // Deterministic staggered cutoffs prevent a row of cars popping at a
    // common radius. Never allow a simplified body near the driver's eye.
    const q=(seed>>>16)/65535,closeness=protect*(.77+.23*q);
    const d2=(eye.x-x)**2+(eye.z+y)**2;
    if(d2+Math.max(0,eye.y-48)**2<(low?117:169)**2||
       (focusX-x)**2+(focusY-y)**2<closeness*closeness){stats.near++;return;}
    if(d2>(range*(.81+.19*q))**2||edge<4+q*(kind?13:24))return;
    if(!frustum.intersectsSphere(ball.set(ball.center.set(x,15,-y),35)))return;
    const w=Math.atan2(dy,dx),l=3.67+.0051*(seed&255),b=1.69+.001*(seed>>>8&255);
    if(!check.free(x,y,w,l*.5+.36,b*.5+.07)){stats.clash++;return;}
    const h=1.41+((seed>>>4&7)===5 ? .39 : .001*(seed>>>12&255));
    const r=1/Math.sqrt(dx*dx+dy*dy),c=dx*r,s=dy*r;
    m.set(c*l,0,s*b,x, 0,h,0,0, -s*l,0,c*b,-y, 0,0,0,1);
    mesh.setMatrixAt(mesh.count,m);
    const e=mesh.instanceMatrix.array,k=16*mesh.count;
    if(e[k]===0&&e[k+2]===0)return; // inside a tunnel
    check.reserve(x,y,w,l*.5,b*.5);
    const colour=palette[tints[(seed>>>5)%tints.length]];
    mesh.setColorAt(mesh.count++,tone.fromArray(colour));
    if(!kind)stats.main++;else stats.other++;
  }
  function claim(x,y,w,l,b){
    if(Math.abs(x-eye.x)>range+32||Math.abs(y+eye.z)>range+32||check.full)return;
    check.reserve(x,y,w,l,b);
  }
  function tick(x,y,show,dt,hr,night,distance,visible){
    mesh.count=stats.main=stats.other=stats.near=stats.clash=stats.sections=0;
    if(!visible||!sections.length)return;
    lights.value=night;
    pm.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(pm);
    seconds+=Math.min(dt,.11);
    focusX=x;focusY=y;
    range=low?Math.min(980,540+distance*1.2):Math.min(1880,790+distance*2.65);
    protect=show?(low?205:351)*Math.min(1,(420-distance)/87):0;
    check.clear();
    if(show)for(const a of traffic.cars)claim(a.x,a.y,a.yaw,a.hl+.8,a.hw+.18);
    for(const {r,s} of ctx.busSlots){
      if(r.train||s.under)continue;
      claim(s.x,s.y,s.yaw,r.rail?16.5:6.75,1.55);
      if(r.joint)claim(r.joint.ax,r.joint.ay,r.joint.angle,4,1.55);
    }
    const main=activity(hr,true)*.65,street=activity(hr,false)*.52;
    for(let i=0;i<sections.length&&mesh.count<cap;i++){
      const a=sections[i],d=range+a.r;
      if(Math.abs(eye.x-a.x)>d||Math.abs(eye.z+a.y)>d||
        !frustum.intersectsSphere(ball.set(ball.center.set(a.x,15,-a.y),a.r+35)))continue;
      stats.sections++;
      eachCar(a,seconds,a.stream.kind?street:main,emit);
    }
    uploadInstances(mesh);
  }
  return {tick,mesh,stats};
}
