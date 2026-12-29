import * as T from 'three';
import {poolView} from './plaza-mirror.mjs?v=141';
import {includesBall} from './elevation-range.mjs?v=141';

// The fixed street probe deliberately excludes moving meshes. Project just
// the current hulls, blades and crew, clipping them at the actual waterline.
// The small transparent buffer stays unallocated away from the rowing course.
export const boatImage={
  rvBoat:{value:null},rvView:{value:new T.Matrix4()},rvBoatOn:{value:0}
};

export function boatMirror(low,level,uniforms=boatImage){
  const far=low?40:72;
  const view=new T.PerspectiveCamera(),capture=new T.Scene();
  view.matrixWorldAutoUpdate=capture.matrixWorldAutoUpdate=false;
  const plane=new T.Plane(),clip=new T.Vector4(),q=new T.Vector4();
  const frustum=new T.Frustum(),ball=new T.Sphere(new T.Vector3(),5.5);
  const clear=new T.Color(),stats={frames:0,boats:0,draws:0};
  let rt;
  function update(renderer,scene,camera,sun,hemi,boats){
    const u=uniforms.rvBoatOn;
    stats.boats=stats.draws=u.value=0;
    if(!boats?.length)return;
    const pv=uniforms.rvView.value,draw=capture.children;
    let prepared=false,nearest=far*far;
    for(const b of boats){
      if(!b.m.visible)continue;
      if(!prepared){
        prepared=true;
        camera.updateMatrixWorld();
        if(camera.matrixWorld.elements[13]<=level+.04)return;
        poolView(view,camera,level,clip,plane,q);
        pv.multiplyMatrices(view.projectionMatrix,view.matrixWorldInverse);
        frustum.setFromProjectionMatrix(pv);
        draw.length=0;
        draw.push(sun,hemi);
      }
      ball.center.setFromMatrixPosition(b.matrix);
      const d=ball.center.distanceToSquared(view.position);
      if(d>=far*far||!includesBall(frustum,ball))continue;
      nearest=Math.min(nearest,d);
      draw.push(b.m);
      if(b.oars?.visible)draw.push(b.oars);
      for(const {m} of b.men)if(m.visible)draw.push(m);
      stats.boats++;
    }
    if(!stats.boats)return;
    if(!rt){
      rt=new T.WebGLRenderTarget(low?192:640,320,{
        type:!low&&renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType,
        generateMipmaps:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter
      });
      rt.texture.name='Yarkon rowers';
      uniforms.rvBoat.value=rt.texture;
    }
    capture.environment=scene.environment;
    capture.fog=scene.fog;
    const target=renderer.getRenderTarget(),auto=renderer.autoClear;
    const alpha=renderer.getClearAlpha();
    renderer.getClearColor(clear);
    const shadow=renderer.shadowMap,refresh=shadow.autoUpdate,need=shadow.needsUpdate;
    try{
      renderer.autoClear=true;
      shadow.autoUpdate=shadow.needsUpdate=false;
      renderer.setRenderTarget(rt);
      renderer.setClearColor(0x000000,0);
      renderer.render(capture,view);
      stats.frames++;
      stats.draws=renderer.info.render.calls;
      u.value=1-T.MathUtils.smoothstep(Math.sqrt(nearest),far*.67,far);
    }finally{
      renderer.setRenderTarget(target);
      renderer.setClearColor(clear,alpha);
      renderer.autoClear=auto;
      shadow.autoUpdate=refresh;
      shadow.needsUpdate=need;
    }
  }
  return {update,stats};
}

export const boatGLSL='uniform sampler2D rvBoat; uniform mat4 rvView; uniform float rvBoatOn;';
export const boatReflection=`
if(rvBoatOn>0. && distance(rP,cameraPosition)<80.){
  vec3 reflected=reflect(-rV,rN);
  vec3 ripple=(reflected-vec3(-rV.x,rV.y,-rV.z))*min(3.8,.68/max(.08,rV.y));
  vec4 proj=rvView*vec4(rP+ripple,1.);
  vec2 uv=proj.xy/max(.01,proj.w)*.5+.5;
  if(proj.w>0. && all(lessThan(abs(uv-.5),vec2(.499)))){
    vec4 hull=texture2D(rvBoat,uv);
    float coverage=rvBoatOn*(1.-smoothstep(48.,78.,distance(rP,cameraPosition)));
    m=m*(1.-coverage*hull.a)+coverage*hull.rgb;
  }
}
`;
