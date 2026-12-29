import * as T from 'three';

// A distant roof can be only ten pixels across. The depth bias of the
// cascaded sun map exceeds a collector's height in those views. Reuse
// actual plant-room and heater transforms to resolve their contact in
// roof space. The ground plane cannot receive any of these marks.
export const roofLightU={
  roofLight:{value:null},
  roofRect:{value:new T.Vector4(0,0,0,0)},
};

export const roofLighting=`
uniform sampler2D roofLight;
uniform vec4 roofRect;
float plantShading(vec3 p){
  vec2 st=(p.xz-roofRect.xy)*roofRect.z;
  float edge=max(abs(st.x),abs(st.y));
  if(roofRect.z<=0. || edge>=.5)return 1.;
  vec4 a=texture2D(roofLight,st+.5);
  // Heights are model heights before the terrain transform, matching
  // vPosW. The coverage channel keeps borders correct under filtering.
  float y=a.a*255./max(.002,a.b);
  float same=1.-smoothstep(.75,2.25,abs(p.y-y));
  float contact=a.r*.32;
  float sun=a.g*roofRect.w;
  float fade=(1.-smoothstep(.395,.5,edge))*same;
  return 1.-fade*(contact+sun-contact*sun);
}
`;

// The silhouette of a box projected onto its own roof is the union of
// two rectangles and the strips between. A third pair of supporting
// lines, perpendicular to the light, cuts the correct corners.
const vs=`
precision highp float;
attribute vec3 position;
attribute mat4 instanceMatrix;
uniform vec3 windowBox;
uniform vec2 pitch;
uniform float heater;
varying vec2 corner,walk,span;
varying float level;
void main(){
  vec2 dx=instanceMatrix[0].xz,dz=instanceMatrix[2].xz;
  vec2 scale=vec2(length(dx),length(dz));
  vec2 u=dx/scale.x,v=dz/scale.y;
  float rise=length(instanceMatrix[1].xyz)*mix(1.,1.48,heater);
  span=scale*mix(vec2(.5),vec2(.63,.94),heater);
  walk=vec2(dot(pitch,u),dot(pitch,v))*min(rise,5.);
  corner=position.xy*(span+abs(walk)*.5+1.)+walk*.5;
  vec2 p=instanceMatrix[3].xz+u*corner.x+v*corner.y;
  level=clamp(instanceMatrix[3].y,0.,255.)/255.;
  gl_Position=vec4((p-windowBox.xy)*windowBox.z,0.,1.);
}`;
const fs=`
precision highp float;
varying vec2 corner,walk,span;
varying float level;
uniform float heater;
void main(){
  vec2 edge=abs(corner)-span;
  float ao=1.-smoothstep(-.20,1.15,max(edge.x,edge.y));
  vec2 d=abs(corner-walk*.5)-span-.5*abs(walk);
  vec2 n=vec2(walk.y,-walk.x)/max(.01,length(walk));
  float cut=abs(dot(n,corner))-dot(abs(n),span);
  float shadow=1.-smoothstep(-.42,.48,max(cut,max(d.x,d.y)));
  float mask=min(1.,max(ao,shadow)*5.);
  gl_FragColor=vec4(ao,shadow*mix(.92,1.,heater),mask,mask*level);
}`;

export function shadeSite(eye,target,width){
  const dx=target.x-eye.x,dz=target.z-eye.z;
  const f=Math.min(.45,width*.21/Math.max(Math.hypot(dx,dz),1));
  // Align to whole texels so crossing a page never moves the marks.
  return [Math.round((eye.x+dx*f)/96)*96,Math.round((eye.z+dz*f)/96)*96];
}

export function sunRun(direction){
  const n=Math.hypot(direction.x,direction.z);
  const f=-Math.min(1.85/Math.max(.001,n),1/Math.max(.09,direction.y));
  return [direction.x*f,direction.z*f];
}

export function roofLightingPass(low,uniforms=roofLightU){
  const res=low?1024:1536, width=res*.75;
  const pitch={value:new T.Vector2()},windowBox={value:new T.Vector3(0,0,2/width)};
  const scene=new T.Scene(),cam=new T.Camera();
  const square=new T.PlaneGeometry(2,2);
  const coat=[0,1].map(heater=>new T.RawShaderMaterial({
    name:'Roof contacts',vertexShader:vs,fragmentShader:fs,
    uniforms:{pitch,windowBox,heater:{value:heater}},
    transparent:true,depthTest:false,depthWrite:false,
    blending:T.CustomBlending,blendEquation:T.MaxEquation,
    blendSrc:T.OneFactor,blendDst:T.OneFactor
  }));
  const state=uniforms.roofRect.value,clear=new T.Color();
  const stats={frames:0,count:0};
  let rt;
  function add(m,heater){
    const q=new T.InstancedMesh(square,coat[+heater],0);
    q.instanceMatrix=m.instanceMatrix;
    q.count=m.count;
    q.boundingSphere=m.boundingSphere;
    q.frustumCulled=false;
    q.matrixAutoUpdate=false;
    scene.add(q);
  }
  function update(renderer,eye,target,dir,direct){
    if(eye.y>980||!scene.children.length){state.z=0;return;}
    const [x,z]=shadeSite(eye,target,width);
    const [dx,dz]=sunRun(dir);
    state.w=(low?.52:.28)*T.MathUtils.smoothstep(dir.y,.01,.18)*Math.min(1,direct*.58);
    const p=pitch.value;
    if(state.z&&state.x===x&&state.y===z&&Math.abs(dx-p.x)+Math.abs(dz-p.y)<.018)return;
    p.set(dx,dz);windowBox.value.set(x,z,2/width);
    let count=0;
    for(const q of scene.children){
      const b=q.boundingSphere,reach=width*.5+b.radius+10;
      q.visible=Math.abs(b.center.x-x)<reach&&Math.abs(b.center.z-z)<reach;
      if(q.visible)count+=q.count;
    }
    if(!rt){
      rt=new T.WebGLRenderTarget(res,res,{depthBuffer:false,generateMipmaps:false});
      rt.texture.name='Roof plant and collector shading';
      uniforms.roofLight.value=rt.texture;
    }
    const target0=renderer.getRenderTarget(),auto=renderer.autoClear;
    const alpha=renderer.getClearAlpha();
    renderer.getClearColor(clear);
    const shadow=renderer.shadowMap,refresh=shadow.autoUpdate,need=shadow.needsUpdate;
    try{
      renderer.autoClear=true;
      shadow.autoUpdate=shadow.needsUpdate=false;
      renderer.setRenderTarget(rt);
      renderer.setClearColor(0,0);
      renderer.render(scene,cam);
      state.set(x,z,1/width,state.w);
      stats.frames++;stats.count=count;
    }finally{
      renderer.setRenderTarget(target0);
      renderer.setClearColor(clear,alpha);
      renderer.autoClear=auto;
      shadow.autoUpdate=refresh;
      shadow.needsUpdate=need;
    }
  }
  return {add,update,stats};
}
