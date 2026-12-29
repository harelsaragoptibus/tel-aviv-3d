import { surfaceWeather } from './daylight.mjs?v=141';

// Reflection and lighting come from Lit. This shader only perturbs the
// water normal in metres, before the common mirror and lamp calculations.
const waterNormal = `
  vec2 pw = vWP.xz;
  float pwDist = distance(cameraPosition,vWP);
  float pwNear = 1.0 - smoothstep(60.,225.,pwDist);
  if (pwNear>.001) {
    float t=uWT;
    // Crossing wave trains bend in the return flow. Keep the two
    // normals coupled so the sun breaks up instead of forming a grid.
    vec2 bend=vec2(sin(dot(pw,vec2(.87,-.48))-.88*t),
                   cos(dot(pw,vec2(.63,1.47))+.57*t));
    vec2 r=pw+.176*bend+.065*bend.yx;
    vec2 wave = vec2(.86,.37)*sin(dot(r,vec2(3.43,1.13))+1.15*t)
              + vec2(.41,-.82)*cos(dot(r,vec2(1.96,-3.85))+1.7*t)
              + vec2(-.23,.38)*sin(dot(r,vec2(-4.85,8.64))-2.6*t)
              + vec2(.53,.24)*sin(dot(r,vec2(8.67,3.71))-2.36*t)
              + vec2(.16,-.29)*cos(dot(pw,vec2(13.16,-17.8))+2.91*t+bend.x);
    wave*=.95+.36*bend.x*bend.y;
    if (pwDrops>.01 && pwDist<58.) {
      vec2 g=pw*2.2;
      vec2 f=fract(g)-.5;
      vec2 k=fract(floor(g)*vec2(.1323,.4721));
      float age=fract(dot(k,k.yx+6.373)+t*2.3);
      float d=length(f);
      float peak=1.-smoothstep(.0,.095,abs(d-age*.45));
      wave+=pwDrops*f/max(.04,d)*sin(d*74.-age*36.)*peak*(1.-age)*3.;
    }
    float s=(.024+.014*pwDrops)*pwNear;
    normal=normalize(normal+mat3(viewMatrix)*vec3(s*wave.x,0.,s*wave.y));
  }`;

export function swimmingSurface(mat,body,time,low,finish) {
  const key=mat.customProgramCacheKey.bind(mat);
  mat.customProgramCacheKey=()=>key()+'|basin'+(low?'L':'H')+body;
  mat.onBeforeCompile=sh=>{
    sh.uniforms.uWT=time;
    sh.uniforms.pwDrops=surfaceWeather.uDrops;
    sh.vertexShader='varying vec3 vWP;\n'+sh.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n vWP=(modelMatrix*vec4(transformed,1.0)).xyz;');
    sh.fragmentShader=`
      uniform float uWT, pwDrops;
      varying vec3 vWP;
      float wC(vec2 p){
        float s=0.;
        vec2 q=p;
        for(int i=0;i<${low?2:3};i++) {
          float t=uWT*(.5+.2*float(i));
          q+=vec2(cos(t+q.y*1.7),sin(t*.9+q.x*1.5))*.35;
          s+=1./(.35+abs(sin(q.x*2.1+t)+cos(q.y*2.3-t)));
          q=mat2(.897,.954,-.954,.897)*q+vec2(1.71,2.32);
        }
        return clamp(s/${low?'2.':'3.'}-.45,0.,1.6);
      }\n`+sh.fragmentShader.replace('#include <color_fragment>',
      `#include <color_fragment>\n { vec2 p=vWP.xz; ${body} }`);
    if(!low)sh.fragmentShader=sh.fragmentShader
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        float footprint=length(fwidth(vWP.xz));
        roughnessFactor=max(roughnessFactor,mix(.076,.157,smoothstep(.045,.47,footprint)));`)
      // Air to water has about half the normal-incidence reflectance
      // of the dielectric default. Keep the grazing reflection intact.
      .replace('#include <lights_physical_fragment>',`#include <lights_physical_fragment>
        material.specularColor=vec3(.02037);`)
      .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
        vec3 sunSpot=reflectedLight.directSpecular;
        float peakSun=max(sunSpot.r,max(sunSpot.g,sunSpot.b));
        reflectedLight.directSpecular=sunSpot/(1.+peakSun*.26);`)
      .replace('#include <normal_fragment_maps>',
      '#include <normal_fragment_maps>\n'+waterNormal);
    if(low){
      // Approximate the broad reflected sky from the same overcast and
      // twilight horizon as wet streets. Fade capillary ripples before
      // their period falls below the screen's sampling grid.
      sh.uniforms.uPoolHorizon=surfaceWeather.uWetLight;
      sh.fragmentShader='uniform vec3 uPoolHorizon;\n'+sh.fragmentShader
        .replace('#include <opaque_fragment>',`
          vec2 basinPos=vWP.xz;
          vec3 basinEye=normalize(vViewPosition);
          float rippleWeight=1.-smoothstep(.15,.88,length(fwidth(basinPos)));
          float slope=.0;
          if(rippleWeight>.001){
            float phase=sin(dot(basinPos,vec2(.93,.61))+uWT*.71);
            float crossWave=cos(dot(basinPos,vec2(1.53,3.76))-uWT*1.32+phase*1.57);
            slope=.48*sin(dot(basinPos,vec2(3.8,-2.76))+uWT*1.69+crossWave*1.54+phase)
                  +.29*crossWave+.23*sin(dot(basinPos,vec2(6.74,1.72))-uWT*1.886);
          }
          float edgeRay=clamp(1.-abs(dot(basinEye,normal))
              +(.039+.042*pwDrops)*slope*rippleWeight,0.,1.);
          float g=edgeRay*edgeRay;
          float coat=.045+.73*g*g*edgeRay;
          outgoingLight=mix(outgoingLight,uPoolHorizon*(.74+.22*edgeRay),coat);
          #include <opaque_fragment>`);
    }
    finish?.(sh);
  };
  return mat;
}
