// Rain leaves a film on hard ground. Low spots are a continuous function
// of world metres so a puddle crosses from asphalt to paint without a seam.
// Effective depressions are inferred material detail, never survey heights.
import {phoneField} from './glass-field.mjs?v=141';
import { surfaceWeather } from './daylight.mjs?v=141';

export function film(sh,phone){
  Object.assign(sh.uniforms,surfaceWeather);
  if(phone)phoneField().attach(sh,true);
  if(phone) sh.fragmentShader=sh.fragmentShader.replace('#include <opaque_fragment>', `
    if(waterFilm>0.0) {
      float angle=1.-clamp(abs(normalize(vViewPosition).y*viewMatrix[1].y
        +normalize(vViewPosition).x*viewMatrix[1].x+normalize(vViewPosition).z*viewMatrix[1].z),0.,1.);
      vec3 wetImage=uWetLight;
      if(waterFilm>.05 && angle>.20 && length(vViewPosition)<86.) {
        vec3 p=cameraPosition-vViewPosition*mat3(viewMatrix);
        vec3 ray=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
        ray.y=abs(ray.y);
        vec4 q=blockRay(p+vec3(0.,.12,0.),ray,uBlockSun.xyz,uBlockSun.w,p.y);
        movingMirror(p,ray,q);
        wetImage=mix(wetImage,q.rgb,q.a*(1.-smoothstep(45.,86.,length(vViewPosition))));
      }
      outgoingLight=mix(outgoingLight,wetImage,waterFilm*(.04+.49*pow(angle,4.)));
    }
    #include <opaque_fragment>`);
}
export function wetGLSL(phone){
  return `
  uniform float uWet, uRainTime, uDrops;
  uniform vec3 uWetLight;
  float waterFilm = 0.;
  void wetGround(vec2 p,float surface,inout vec3 col,inout vec3 nr){
    if(uWet<.002) return;
    // Soil absorbs water. On pavers, most rain drains through the joints.
    float wide=mV(p*.34+1.17);
    col*=1.-uWet*mix(.20,.46,surface)*(.76+.45*wide);
    if(surface<=0.) return;
    float d=length(cameraPosition.xz-p);
    float close=1.-smoothstep(40.,130.,d);
    float cover=.62*wide+.38*mV(p*.86+7.26);
    ${phone?'':`if(close>0.) cover+=close*(.16*(mV(p*3.1)-.5)+.064*(mV(p*8.2+1.3)-.5));`}
    float pool=smoothstep(.63,.77,cover+uWet*.21-(1.-surface)*.24);
    waterFilm=surface*uWet*(.57+.43*pool);
    float wet=smoothstep(.0,.84,uWet)*surface;
    // Coarse aggregate continues to show through the shallowest water.
    nr.z=mix(nr.z,mix(.41,.095,pool),wet*mix(.55,1.,close));
    nr.xy*=1.-wet*mix(.27,.92,pool);
    ${phone?'':`
    if(uDrops>.03 && pool>.05 && d<17.) {
      // Each 37 cm patch gets scattered, asynchronous ringlets.
      vec2 g=p*2.7;
      float seed=mH(floor(g));
      float age=fract(uRainTime*(.82+seed*.66)+seed*13.);
      vec2 delta=fract(g)-.31-.38*vec2(fract(seed*7.1),fract(seed*15.7));
      float rad=length(delta), wave=(rad-age*.28)*68.;
      float ring=sin(wave)*exp(-wave*wave*.06)*(1.-age);
      nr.xy+=delta/max(rad,.02)*ring*.056*uDrops*pool*(1.-smoothstep(4.,17.,d));
    }`}
  }`;
}
