// Stabilised cascades. Only static objects enter the wide map. The 64 m map
// covers nearby moving detail. In flight the outer cascade spans 5.2 km.
import * as THREE from 'three';
import { shadeU } from './gfx.js?v=143';
import { extras } from './place.js?v=143';
const HALF=32, FAR=650, AIR=2600, FAR_PIXELS=3072;
const right=new THREE.Vector3(), up=new THREE.Vector3();
export function stabilise(center,direction,half,pixels){
  right.set(0,1,0).cross(direction);
  if(right.lengthSq()<1e-7)right.set(1,0,0);
  right.normalize();up.copy(direction).cross(right);
  const unit=2*half/pixels,x=center.dot(right),y=center.dot(up);
  center.addScaledVector(right,Math.round(x/unit)*unit-x);
  return center.addScaledVector(up,Math.round(y/unit)*unit-y);
}
export function createShade({sun,camera,focus,ready,district,version=()=>0}){
  const mk=(size,h,clip)=>{
    const l=new THREE.DirectionalLight();l.castShadow=true;
    l.shadow.mapSize.set(size,size);const c=l.shadow.camera;
    c.left=c.bottom=-h;c.right=c.top=h;c.near=1;c.far=clip;c.updateProjectionMatrix();
    return l;
  };
  const near=mk(2048,HALF,420),far=mk(FAR_PIXELS,FAR,6500);
  const D=new THREE.Vector3(), F=new THREE.Vector3(), at=new THREE.Vector3(1e9,0,1e9);
  const d0=new THREE.Vector3(),kept=new THREE.Matrix4();
  let n=0,draw=true,mine=false,go=false,due=false,seen=-1,last=-1e9,wide=false,air=false;
  const aim=(l,p,dist)=>{
    stabilise(p,D,l.shadow.camera.right,l.shadow.mapSize.x);
    l.target.position.copy(p);l.position.copy(p).addScaledVector(D,dist);
    l.updateMatrixWorld();l.target.updateMatrixWorld();
  };
  const S={near,far,every:2,closeEvery:1,get due(){return due},get needsAll(){return due && !(air && district)},
    plan(on){
      const f=focus();n++;go=on&&ready()&&f.on;
      if(go)D.copy(sun.position).sub(sun.target.position).normalize();
      air=camera.position.y>(wide?44:60);
      const shift=air?390:90;
      due=go&&(air!==wide||Math.hypot(f.x-at.x,f.z-at.z)>shift||
        D.dot(d0)<.999995||(air && district ? seen!==district.revision : version()!==seen && n-last>(air?72:120)));
    },
    before(){
      const f=focus();mine=true;
      // Skip the expensive city pass on frames that refresh wide shadows.
      const age=air?Math.max(S.every,3):S.every;
      draw=!go||!sun.shadow.map||n%age===0&&!due;
      sun.shadow.autoUpdate=draw;
      const close=go&&camera.position.y<60;
      shadeU.gfSK.value.x=close?1:0;
      shadeU.gfSK.value.y=go&&(due||far.shadow.map)?1:0;
      shadeU.gfSK.value.z=air?1:0;
      if(!go)return;
      D.copy(sun.position).sub(sun.target.position).normalize();
      if(close&&((n+1)%S.closeEvery===0||!near.shadow.map)){
        camera.getWorldDirection(F);F.y=0;F.normalize().multiplyScalar(HALF*.72).add(camera.position);
        F.y=Math.max(0,camera.position.y-6);aim(near,F,200);extras.push({l:near});
      }
      if(due){
        due=false;wide=air;last=n;seen=air && district ? district.revision : version();at.set(f.x,0,f.z);d0.copy(D);
        const c=far.shadow.camera,h=air?AIR:FAR;
        if(c.right!==h){c.left=c.bottom=-h;c.right=c.top=h;c.updateProjectionMatrix()}
        aim(far,at,3250);extras.push({l:far,still:true,scene:air && district?.scene});
      }
    },
    after(){
      if(mine&&draw)kept.copy(sun.shadow.matrix);else sun.shadow.matrix.copy(kept);
      mine=false;
      if(near.shadow.map){shadeU.gfSN.value=near.shadow.map.texture;shadeU.gfNM.value.copy(near.shadow.matrix)}
      if(far.shadow.map){shadeU.gfSF.value=far.shadow.map.texture;shadeU.gfFM.value.copy(far.shadow.matrix)}
    }
  };
  return S;
}

// the matrices of a map belong to the frame that drew it: they are set just before the picture is painted, after the maps are done
export const SHADE_GLSL = `
uniform sampler2D gfSN, gfSF; uniform mat4 gfNM, gfFM; uniform vec4 gfSK;
float gfTap( sampler2D t, vec2 u, float z ){ return step( z, unpackRGBAToDepth( texture2D( t, u ) ) ); }
float gfSun( vec3 wn, sampler2D m, vec2 ms, float bias, float rad, vec4 c ){
  vec3 wp = cameraPosition - vViewPosition * mat3( viewMatrix ); vec4 q = gfNM * vec4( wp + wn * 0.035, 1.0 ); vec2 e = abs( q.xy - 0.5 ) * 2.0; float k = gfSK.x * ( 1.0 - smoothstep( 0.86, 0.97, max( e.x, e.y ) ) ), a = 1.0;
  if ( k > 0.001 ) { float z = q.z - 0.00012, ang = gfNoise() * 6.2832, bl = 0.0, bn = 0.0, s = 1.0;
#ifdef GF_LEAF
    s = 0.0; for ( int i = 0; i < 3; i ++ ) { float t = ang + float( i ) * 2.0944; s += gfTap( gfSN, q.xy + vec2( cos( t ), sin( t ) ) * 0.0011, z - 0.0002 ) / 3.0; }
#else
    for ( int i = 0; i < 6; i ++ ) { float r = sqrt( ( float( i ) + 0.5 ) / 6.0 ) * 0.0055, t = ang + float( i ) * 2.39996; float d = unpackRGBAToDepth( texture2D( gfSN, q.xy + vec2( cos( t ), sin( t ) ) * r ) ); if ( d < z ) { bl += d; bn += 1.0; } }
    if ( bn > 0.5 ) { float w = clamp( ( z - bl / bn ) * 419.0 * 0.0105, 0.012, 0.42 ) / ${(HALF * 2).toFixed(1)}; s = 0.0; for ( int i = 0; i < 10; i ++ ) { float r = sqrt( ( float( i ) + 0.5 ) / 10.0 ) * w, t = ang + float( i ) * 2.39996; s += gfTap( gfSN, q.xy + vec2( cos( t ), sin( t ) ) * r, z ); } s /= 10.0; }
#endif
    a = s; }
  if ( k > 0.999 ) return a; float b = 1.0; vec3 p = c.xyz / c.w; vec2 o = abs( p.xy - 0.5 ) * 2.0; float in1 = 1.0 - smoothstep( 0.93, 0.99, max( o.x, o.y ) ); if ( in1 > 0.0 )
#ifdef GF_LEAF
    b = gfTap( m, p.xy + ( vec2( gfNoise(), fract( gfNoise() * 7.31 ) ) - 0.5 ) / ms * 2.5, p.z + bias );
#else
    b = getShadow( m, ms, bias, rad, c );
#endif

  if ( in1 < 1.0 && gfSK.y > 0.5 ) {
    vec4 f = gfFM * vec4(wp + wn * mix(.51,1.32,gfSK.z),1.);
    vec2 edge = abs(f.xy - .5);
    float inside = 1.-smoothstep(.45,.495,max(edge.x,edge.y));
    if (inside > 0. && f.z>0. && f.z<1.) {
      const float px = 1./${FAR_PIXELS.toFixed(1)};
      float z = f.z - mix(.000092,.000235,gfSK.z);
      vec2 w = f.xy / px - .5, uv = (floor(w) + .5) * px, r = fract(w);
      float g = mix(mix(gfTap(gfSF,uv,z),gfTap(gfSF,uv+vec2(px,0.),z),r.x),
                    mix(gfTap(gfSF,uv+vec2(0.,px),z),gfTap(gfSF,uv+px,z),r.x),r.y);
      b = mix(b,g,(1.-in1)*inside);
    }
  }
  return mix( b, a, k ); }
`;
