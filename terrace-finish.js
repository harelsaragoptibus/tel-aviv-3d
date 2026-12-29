import {surfaceWeather} from './daylight.mjs?v=141';

// The material tag is per triangle, before the terrain offset. A seat,
// plaster ceiling or coping at the same elevation never picks up the joints.
const surface=`
  float courtRough=0.;
  vec2 stepUV=vec2(vGW.x+2895.75,2458.75-vGW.z);
  vec2 uvC=mat2(.943513,.331338,-.331338,.943513)*stepUV;
  if(vCourt>2.5)uvC=mat2(.95767,.28786,-.28786,.95767)*vec2(vGW.x+2193.5,-190.75-vGW.z);
  vec2 stepPx=fwidth(uvC);
  if(vCourt>.5 && abs(vGN.y)>.96){
    bool wood=vCourt<1.5;
    vec2 unitC=wood?vec2(2.56,.152):vec2(.94,.47);
    vec2 gridC=uvC/unitC;
    gridC.x+=wood?.26+.57*mH(vec2(floor(gridC.y),18.)):mod(floor(gridC.y),2.)*.5;
    float rnd=mH(floor(gridC)+.255);
    vec2 cell=fract(gridC)-.5;
    vec2 dC=(.5-abs(cell))*unitC;
    vec2 pen=1.-smoothstep(vec2(.0009),.010+stepPx,dC);
    pen*=1.-smoothstep(vec2(.008),vec2(.089),stepPx);
    float groove=max(pen.x,pen.y);
    float nearC=1.-smoothstep(.18,.87,max(stepPx.x,stepPx.y)/unitC.y);
    vec3 lightTone=wood?vec3(1.17,1.17,1.26):vec3(1.059,1.062,1.08);
    vec3 shadowTone=wood?vec3(.76,.70,.66):vec3(.86,.85,.84);
    float grainC=0.;
    if(wood){
      float phi=uvC.y*359.+sin(uvC.x*2.1+cell.y*3.)*2.4;
      grainC=sin(phi)*.035*(1.-smoothstep(.001,.013,stepPx.y));
    }
    diffuseColor.rgb*=mix(vec3(1.),mix(shadowTone,lightTone,rnd),nearC);
    diffuseColor.rgb*=(1.+grainC-(wood?.33:.26)*groove)*(1.-.19*courtWet);
    vec2 bump= .159*sign(cell)*pen;
    bump.y+=grainC;
    gNr.xy=gNr.xy*(wood?.55:.94)+mat2(.943513,.331338,.331338,-.943513)*bump;
    courtRough=mix((wood?.54:.66)+.19*groove+.11*gNr.z,.26+.2*groove,courtWet);
  }`;

export function terraceFinish(mat,low){
  const first=mat._own,key=mat.customProgramCacheKey();
  mat.customProgramCacheKey=()=>key+'|court'+(low?'L':'H');
  mat.onBeforeCompile=(sh,r)=>{
    first.call(mat,sh,r);
    sh.uniforms.courtWet=surfaceWeather.uWet;
    sh.vertexShader='attribute float aCourt; varying float vCourt;\n'+
      sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vCourt=aCourt;');
    sh.fragmentShader='uniform float courtWet; varying float vCourt;\n'+
      sh.fragmentShader.replace('#include <alphamap_fragment>',surface+'\n#include <alphamap_fragment>');
    if(!low)sh.fragmentShader=sh.fragmentShader.replace('#include <metalnessmap_fragment>',
      'if(courtRough>0.) roughnessFactor=courtRough;\n#include <metalnessmap_fragment>');
  };
  return mat;
}
