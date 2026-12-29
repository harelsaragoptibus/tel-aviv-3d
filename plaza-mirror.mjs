import * as THREE from 'three';
import {includesBall} from './elevation-range.mjs?v=143';

const Y=.055;
export const poolDatum=Y;

// Mirror in world space with a second flip in eye space. This keeps
// the view right handed. The water samples it projectively so no input
// is tied to a particular camera roll, FOV, aspect or screen resolution.
export function poolView(lens,eye,y,clip,normal,q){
  lens.matrixWorld.copy(eye.matrixWorld);
  const a=lens.matrixWorld.elements;
  a[1]*=-1;a[9]*=-1;a[4]*=-1;a[6]*=-1;a[13]=2*y-a[13];
  lens.matrixWorldInverse.copy(lens.matrixWorld).invert();
  lens.position.setFromMatrixPosition(lens.matrixWorld);
  lens.projectionMatrix.copy(eye.projectionMatrix);
  const p=lens.projectionMatrix.elements;
  // 6 percent of overscan beyond each edge for wind-distorted rays.
  p[0]/=1.12;p[5]/=1.12;
  // The pool itself is the near plane. No paving underneath its surface
  // and no inverted fragments through the top of a passing person's shoes.
  normal.setComponents(0,1,0,-y+.003).applyMatrix4(lens.matrixWorldInverse);
  clip.set(normal.normal.x,normal.normal.y,normal.normal.z,normal.constant);
  q.set((Math.sign(clip.x)+p[8])/p[0],(Math.sign(clip.y)+p[9])/p[5],-1,(1+p[10])/p[14]);
  if(clip.dot(q)>.0001){
    clip.multiplyScalar(2/clip.dot(q));
    p[2]=clip.x;p[6]=clip.y;p[10]=clip.z+1;p[14]=clip.w;
  }
  lens.projectionMatrixInverse.copy(lens.projectionMatrix).invert();
  lens.near=eye.near;lens.far=eye.far;
}

export function crossesWater(u,v,du,dv,a,b) {
  return Math.abs(2*u+du)<=2*a+Math.abs(du) &&
    Math.abs(2*v+dv)<=2*b+Math.abs(dv) &&
    Math.abs(u*dv-v*du)<=a*Math.abs(dv)+b*Math.abs(du);
}

const reflect=new Set(['theatre','theatreGlass','auditorium','auditoriumGlass',
  'roofPlant','halls','letters','works','poolRim','furniture','smallGlass','chairs','pigeons']);

// A small draw list, sharing originals with the normal view. Never
// reparent meshes, redraw lights' shadow maps or traverse the whole city.
export function plazaMirror({low,centre,terrain,angle,extent}){
  const [x,y]=centre;
  const level=Y+terrain(x,y);
  const ca=Math.cos(angle),sa=Math.sin(angle);
  const a=extent[0]+.88,b=extent[1]+.88;
  const lens=new THREE.PerspectiveCamera();
  lens.matrixWorldAutoUpdate=false;
  const capture=new THREE.Scene();
  capture.matrixWorldAutoUpdate=false;
  const frustum=new THREE.Frustum(),pv=new THREE.Matrix4(),fixed=[];
  const p=new THREE.Vector4(),plane=new THREE.Plane(),q=new THREE.Vector4();
  const sphere=new THREE.Sphere(new THREE.Vector3(x,level,-y),Math.hypot(...extent)+.12);
  const uTile={value:null},uVP={value:new THREE.Matrix4()};
  const uState={value:new THREE.Vector2(level,0)};
  const uWX={value:new THREE.Vector3()};
  const stats={frames:0,enabled:false,draws:0,triangles:0,people:0};
  const bodies=new Map(),at=new THREE.Sphere(new THREE.Vector3(),1.09);
  let rt;
  // Use the same animation textures, phase, actual pose and wardrobe in
  // the pool. Pack only those people inside the reflected view, without
  // changing any of the primary draw's buffers or instance counts.
  function include(m){
    if(!m?.visible || !m.count || !m.material?.map)return;
    const src=m.geometry;
    const name=src.attributes.aCyc?'aCyc':'aRow';
    const time=src.attributes[name];
    if(!time)return;
    let other=bodies.get(m);
    if(!other || other.src!==src){
      if(other){other.mesh.geometry.dispose();other.mesh.dispose();}
      const g=new THREE.BufferGeometry();
      for(const k in src.attributes)if(k!==name)g.setAttribute(k,src.attributes[k]);
      g.setIndex(src.index);
      const cap=Math.min(14,time.count);
      const frames=new THREE.InstancedBufferAttribute(new Float32Array(cap*4),4);
      g.setAttribute(name,frames);
      const mesh=new THREE.InstancedMesh(g,m.material,cap);
      mesh.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(cap*3),3);
      mesh.frustumCulled=false;mesh.receiveShadow=true;mesh.matrixAutoUpdate=false;
      other={src,mesh,cap,frames};bodies.set(m,other);
    }
    const {mesh,cap,frames}=other,M=m.instanceMatrix.array,D=mesh.instanceMatrix.array;
    mesh.count=0;
    for(let i=0;i<m.count && mesh.count<cap;i++){
      const k=i*16,px=M[k+12],pz=M[k+14];
      if((x-px)**2+(y+pz)**2>52*52)continue;
      at.center.set(px,level+M[k+13]+.81,pz);
      if(!includesBall(frustum,at))continue;
      // The frustum includes people in the square far to either side.
      // Project a vertical span from shoe to head onto the water and
      // reject segments that miss the actual pool, allowing for stride.
      const u=ca*(px-x)-sa*(pz+y),v=-sa*(px-x)-ca*(pz+y);
      const h=Math.max(.4,2.3+M[k+13]),ratio=h/(h+level-lens.position.y);
      const dx=(lens.position.x-px)*ratio,dz=(lens.position.z-pz)*ratio;
      if(!crossesWater(u,v,ca*dx-sa*dz,-sa*dx-ca*dz,a,b))continue;
      const n=mesh.count++;
      for(let j=0;j<16;j++)D[n*16+j]=M[k+j];
      frames.copyAt(n,time,i);
      mesh.instanceColor.copyAt(n,m.instanceColor,i);
    }
    if(!mesh.count)return;
    frames.needsUpdate=mesh.instanceColor.needsUpdate=mesh.instanceMatrix.needsUpdate=true;
    stats.people+=mesh.count;
    capture.children.push(mesh);
  }
  return {
    uniforms:{uPoolImage:uTile,uPoolMatrix:uVP,uPoolState:uState,uPoolWX:uWX},
    add(m){if(reflect.has(m.userData.habima))fixed.push(m);},
    stats,
    update(renderer,scene,camera,sky,sun,hemi,walkers,posed,weather){
      uWX.value.set(weather.windX,weather.windZ,weather.rain);
      const weight=uState.value;
      weight.y=0;stats.enabled=false;stats.draws=stats.triangles=stats.people=0;
      if(low)return;
      const eye=camera.position;
      const d2=(eye.x-x)**2+(eye.z+y)**2+eye.y**2;
      if(d2>85*85)return;
      camera.updateMatrixWorld();
      if(camera.matrixWorld.elements[13]<=level+.035)return;
      pv.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
      // The sphere already includes the municipal plateau elevation.
      // Avoid expanding it a second time via the flat city's hill hook.
      frustum.setFromProjectionMatrix(pv);
      if(!includesBall(frustum,sphere))return;
      poolView(lens,camera,level,p,plane,q);
      uVP.value.multiplyMatrices(lens.projectionMatrix,lens.matrixWorldInverse);
      frustum.setFromProjectionMatrix(uVP.value);
      if(!rt){
        rt=new THREE.WebGLRenderTarget(896,464,{
          type:renderer.extensions.has('EXT_color_buffer_float')?THREE.HalfFloatType:THREE.UnsignedByteType,
          minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,generateMipmaps:false
        });
        rt.texture.name='Habima reflection';
        uTile.value=rt.texture;
      }
      capture.environment=scene.environment;
      capture.background=scene.background;
      capture.fog=scene.fog;
      const draw=capture.children;
      draw.length=0;draw.push(sky,sun,hemi);
      for(const m of fixed)if(m.visible&&m.parent?.visible)draw.push(m);
      stats.people=0;
      if(walkers)for(const m of walkers)include(m);
      if(posed)for(const item of posed)include(item.m);
      const dest=renderer.getRenderTarget(),auto=renderer.autoClear;
      const shadow=renderer.shadowMap,sh=shadow.autoUpdate,need=shadow.needsUpdate;
      try{
        renderer.autoClear=true;
        shadow.autoUpdate=shadow.needsUpdate=false;
        renderer.setRenderTarget(rt);
        renderer.render(capture,lens);
        weight.y=1-THREE.MathUtils.smoothstep(Math.sqrt(d2),48,85);
        stats.draws=renderer.info.render.calls;
        stats.triangles=renderer.info.render.triangles;
        stats.frames++;stats.enabled=true;
      }finally{
        renderer.setRenderTarget(dest);renderer.autoClear=auto;
        shadow.autoUpdate=sh;shadow.needsUpdate=need;
      }
    }
  };
}
