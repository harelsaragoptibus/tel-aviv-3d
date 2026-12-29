import { surfaceWeather } from './daylight.mjs?v=143';

// Paint is a dielectric top coat even over a metal body. Cut aluminium,
// the elastic tread and the painted hub belong to different finishes.
// Wetness is the same time-varying film as the road surface.
function coating(sh) {
  if (!sh.fragmentShader.includes('#include <roughnessmap_fragment>')) return false;
  sh.uniforms.vhWet=surfaceWeather.uWet;
  sh.fragmentShader='uniform float vhWet;\n'+sh.fragmentShader;
  return true;
}

export function busCoat(sh) {
  if (!coating(sh)) return;
  sh.fragmentShader='float paneFraction=0.0;\n'+sh.fragmentShader.replace('#include <roughnessmap_fragment>',`
    #include <roughnessmap_fragment>
    vec3 lacquer=texture2D(map,vMapUv).rgb;
    paneFraction=smoothstep(.011,.023,lacquer.b)*(1.-smoothstep(.098,.15,lacquer.b))
      *step(lacquer.r*1.12,lacquer.b)*step(lacquer.b*.46,lacquer.g)*step(.62,vBP.y)*step(vBP.y,2.68);
    float kick=(1.-smoothstep(.35,1.08,vBP.y))*(1.-paneFraction);
    roughnessFactor=mix(.315+.085*kick,.127,paneFraction)*(1.-vhWet*.24);
    diffuseColor.rgb*=1.-kick*(.08-.048*vhWet);
  `).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    // Slight bow between window pillars. Avoid high frequency detail
    // beyond the point where two adjacent pixels straddle a whole panel.
    float wave=sin(vBP.x*4.35+vBP.z*2.4)*.012*(1.-smoothstep(10.,50.,length(vViewPosition)));
    normal=normalize(normal+viewMatrix[1].xyz*wave*(.28+.72*paneFraction));`);
}

export function coachTrim(sh) {
  if (!coating(sh)) return;
  sh.vertexShader='varying float wheelPart;\n'+sh.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\n wheelPart=aHub.y;');
  sh.fragmentShader='varying float wheelPart;\nfloat alloyPart=0.;\n'+sh.fragmentShader
    .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      float luma=dot(diffuseColor.rgb,vec3(.29,.60,.11));
      float rubber=step(.5,wheelPart)*(1.-smoothstep(.028,.084,luma));
      float neutral=1.-smoothstep(.02,.16,max(abs(diffuseColor.r-diffuseColor.b),abs(diffuseColor.g-diffuseColor.b)));
      alloyPart=smoothstep(.16,.40,luma)*neutral*(1.-rubber);
      roughnessFactor=mix(mix(.46,.275,alloyPart),.80,rubber)-vhWet*mix(.11,.26,rubber);
      diffuseColor.rgb*=1.-.17*vhWet*rubber;`)
    .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
      metalnessFactor=.82*alloyPart;`);
}

export function carCoat(sh) {
  if(!coating(sh)) return;
  sh.fragmentShader=sh.fragmentShader
    .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
      metalnessFactor=clamp(.9*cMt+.16*cFl,0.,1.);
      if(vKind>3.5) {
        metalnessFactor=0.;
        roughnessFactor=.80-.28*vhWet;
        diffuseColor.rgb*=1.-.22*vhWet;
      } else {
        roughnessFactor=clamp(roughnessFactor+.075*(1.-cClear)-vhWet*(.11*cPt+.022*cGl),.07,.92);
      }`)
    .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      if(vKind>3.5 && dot(vViewPosition,vViewPosition)<144.) {
        vec2 tread=vMapUv*2.-1.;
        float r=length(tread), width=max(.0001,fwidth(r));
        float relief=sin(r*154.)*.038*(1.-smoothstep(.004,.028,width));
        vec2 radial=tread/max(.001,r);
        normal=normalize(normal+relief*mat3(viewMatrix)*vec3(radial.x*vAx.x,radial.y,radial.x*vAx.y));
      }`);
}
