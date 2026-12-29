import {surfaceWeather} from './daylight.mjs?v=143';

// Height variation in metres on a mesh that has no UV set. The derivatives
// are in view space, so this also follows curved and sloping furniture parts.
const finishNormal = `
  #include <normal_fragment_maps>
  vec3 fixDX = -dFdx(vViewPosition), fixDY = -dFdy(vViewPosition);
  vec3 fixT = cross(fixDY,normal), fixB = cross(normal,fixDX);
  float fixArea = dot(fixDX,fixT);
  vec3 fixSlope = (dFdx(fixHeight)*fixT + dFdy(fixHeight)*fixB);
  normal = normalize(normal - sign(fixArea)*fixSlope/max(1e-9,abs(fixArea)));
`;

export function weatherFinish(sh, still, rubber = false) {
  sh.uniforms.uWet = surfaceWeather.uWet;
  const individual = !still && !rubber;
  if (individual) {
    sh.vertexShader = 'attribute float aPaint; attribute vec2 aFinish; varying vec2 vFinish;\n' +
      sh.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
#ifdef USE_INSTANCING_COLOR
  vColor.xyz = mix(color.rgb,vColor.xyz,aPaint);
#endif`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish=aFinish;');
    sh.fragmentShader = 'varying vec2 vFinish;\n' + sh.fragmentShader;
  }
  sh.fragmentShader='uniform float uWet;\n'+sh.fragmentShader
    .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
      vec2 fixture = ${individual ? 'vFinish' : rubber ? 'vec2(.92,0.)' : 'vec2(.81,0.)'};
      float catchRain = uWet * clamp(.67 + .33 * dot(normalize(vNormal),viewMatrix[1].xyz), .18, 1.);
      float fixFoot = max(length(dFdx(vWe)),length(dFdy(vWe)));
      float fixGrain = ${rubber ? 'wH(floor(vWe.xz*160.))' : 'wH(floor(vWe*72.))'};
      float fixHeight = (fixGrain - .5)*(1.-smoothstep(.004,.021,fixFoot))
        * fixture.x * ${rubber ? '.0013' : '.00065'} * (1.-.55*catchRain);
      metalnessFactor = fixture.y;
      roughnessFactor = clamp(fixture.x*(1.-catchRain*.43)+fixHeight*97.,.15,.99);
      diffuseColor.rgb *= 1.-catchRain*fixture.x*.17;
    `).replace('#include <normal_fragment_maps>',finishNormal);
}
