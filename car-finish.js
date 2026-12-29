import {phoneField} from './glass-field.mjs?v=143';
import { carCoat } from './vehicle-finish.js?v=143';
// The finish of the cars: lacquer, glass, lamps, plates and tyres as they look from two to ten metres.
// One set of shader pieces for four materials: the body (all distances), and, close to the viewer only, the real cabin and
// the clear panes over it. The street round the car comes from the shared probe (bus-models.js); its light from the scene.
//   aKind of a vertex: 0 body, 1 window, 2 lamp, 3 wheel, 4 tyre, -2 number plate, -3 mirror glass, -4 lamp cover
import * as THREE from 'three';
import { carDetails } from './car-details.js?v=143';
import { uploadChangedInstances as uploadInstances } from './instance-updates.mjs?v=143';

export const REACH = 12; // metres from the eye within which a car has its real cabin and clear glass
export const finishU = { uCarEye: { value: new THREE.Vector3(1e6, 0, 0) }, uCarReach: { value: 0 }, uCarInk: { value: null }, uCarTime: { value: 0 } };

// Digits, the country mark and the lettering of a tyre, drawn once. Rows of 64 pixels: eleven signs, then a ring of text.
function ink() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 1024, 128); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
  [...'0123456789'].forEach((d, i) => { x.save(); x.translate(i * 64 + 32, 34); x.scale(.92, 1); x.font = '700 70px "Arial Narrow", Arial, Helvetica, sans-serif'; x.fillText(d, 0, 0, 50); x.restore(); });
  x.fillRect(10 * 64 + 14, 28, 36, 9); x.font = '700 44px Arial, Helvetica, sans-serif'; x.fillText('IL', 11 * 64 + 32, 36, 52);
  x.font = '700 40px Arial, Helvetica, sans-serif'; x.textAlign = 'left'; x.fillText('RADIAL  TUBELESS     205/55 R16  91V     TREADWEAR 280   ', 0, 98, 1020);
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.flipY = false; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}

const VERT = `
attribute float aKind; uniform vec3 uCarEye, danFrom; uniform float uCarReach;
varying float vKind, vSeed; varying vec3 vCp, vCd, vCn; varying vec2 vAx; varying vec4 carProbe;
`;
const VERT_BEGIN = `#include <begin_vertex>
 vKind = aKind; vCp = position; vCn = normal; vCd = vec3(0.0); vSeed = 0.5; vAx = vec2(1.0, 0.0); bool carClose = false, carHide = false;
#ifdef USE_INSTANCING
 { vec3 cw = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz; cw.y += hillAt(cw.xz); cw -= cameraPosition; mat3 cm = mat3(instanceMatrix); vCd = vec3(dot(cw, cm[0]), dot(cw, cm[1]), dot(cw, cm[2])); vAx = cm[0].xz;
   carClose = distance(instanceMatrix[3].xyz, uCarEye) < uCarReach;
   carHide = distance(cameraPosition - vec3(0.0, hillAt(uCarEye.xz), 0.0), uCarEye) > .6 && distance(cameraPosition.xz, instanceMatrix[3].xz) < 3.4; // the probe stands inside this car: it must not mirror its own shell
   #ifdef CAR_DRIVEN
   vSeed = aDo.w;
   #else
   vSeed = fract(sin(dot(floor(instanceMatrix[3].xz * 3.0), vec2(12.9898, 78.233))) * 43758.5453);
   #endif
 }
#endif`;

// ---- shared by every part of a car
const COMMON = `
varying float vKind, vSeed; varying vec3 vCp, vCd, vCn; varying vec2 vAx; varying vec4 carProbe;
uniform samplerCube danStreet, danBefore; uniform vec3 danFrom, danFromBefore; uniform float danFade, streetReady, uCarTime; uniform sampler2D uCarInk;
vec3 streetLook(vec3 ray, vec3 delta, float blur) {
  vec3 now = textureCube(danStreet, ray + delta, blur).rgb;
  if (danFade >= 1.) return now;
  return mix(textureCube(danBefore, ray + delta + (danFrom - danFromBefore) / 17., blur).rgb, now, danFade);
}
float carH(float n) { return fract(sin(n * 12.9898 + 4.137) * 43758.5453); }
float carH3(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float carN(vec3 p) { vec3 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return mix(mix(mix(carH3(i), carH3(i + vec3(1,0,0)), f.x), mix(carH3(i + vec3(0,1,0)), carH3(i + vec3(1,1,0)), f.x), f.y), mix(mix(carH3(i + vec3(0,0,1)), carH3(i + vec3(1,0,1)), f.x), mix(carH3(i + vec3(0,1,1)), carH3(i + vec3(1,1,1)), f.x), f.y), f.z); }
float cBx(vec2 p, vec2 c, vec2 h, float r){ vec2 q = abs(p - c) - h + r; return 1.0 - smoothstep(-0.012, 0.012, length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r); }
// what a clear surface mirrors: the probe of this street near the viewer, elsewhere the sky over a plain street
vec3 around(vec3 ray, float blur, float light) {
  float sky = smoothstep(-.05, .30, ray.y);
  vec3 far = mix(vec3(.115, .110, .100), vec3(.38, .37, .34), smoothstep(-.12, .02, ray.y));
  #if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_CUBE_UV)
    float day = dot(textureCubeUV(envMap, vec3(0., 1., 0.), 1.).rgb, vec3(.3, .5, .2));
    far = mix(far * day * 1.3, textureCubeUV(envMap, ray, .08 + blur * .08).rgb, sky);
  #else
    far = mix(far, vec3(.56, .68, .84), sky) * light;
  #endif
  #ifdef COMPACT_CAR
    float dist=length(vViewPosition);
    if(dist<54. && blur<1.) {
      vec3 p=cameraPosition-vViewPosition*mat3(viewMatrix);
      vec4 q=blockRay(p,ray,uBlockSun.xyz,uBlockSun.w,p.y-1.2);
      return mix(far,q.rgb,q.a*(1.-smoothstep(32.,54.,dist)));
    }
    return far;
  #elif defined(GF_MIRROR)
    float dist=length(vViewPosition);
    if(dist>85.||mrS.w<.5)return far;
    vec3 P=cameraPosition-vViewPosition*mat3(viewMatrix);
    vec4 city=gfMirror(P,ray,clamp(.115+blur*.061,.075,.30));
    return mix(far,city.rgb,city.a*(1.-smoothstep(52.,85.,dist)));
  #else
  float local = streetReady * carProbe.w;
  if (local < .002) return far;
  return mix(far, min(streetLook(ray, carProbe.xyz, blur), vec3(2.)), local);
  #endif
}
float schlick(float f0, float nv) { float g = 1. - clamp(nv, 0., 1.), h = g * g; return f0 + (1. - f0) * h * h * g; }
// The number: 0N-NNN-NN or 0NN-NN-NNN. A registration number is a whole number, so a real plate never starts with a nought:
// every one of these lies outside the issued range, and none can be anybody's.
float glyph(float k, vec2 q, vec2 gx, vec2 gy) { if (q.x < 0. || q.x > 1. || q.y < 0. || q.y > 1.) return 0.; vec2 s = vec2(.0625, .5); return texture2DGradEXT(uCarInk, vec2((k + q.x) * .0625, (.02 + q.y * .96) * .5), gx * s, gy * s).r; }
float plateInk(vec2 m, float seed, vec2 dx, vec2 dy) { // m: metres from the lower left corner of a plate .50 x .11
  bool eight = seed > .52; float w = eight ? .0465 : .0515, d = .023, x = m.x - (eight ? .049 : .058), y = (.0965 - m.y) / .083, n = 0., k = -1.;
  float a = eight ? 3. : 2., b = eight ? 2. : 3.;
  vec2 gx = vec2(dx.x / w, -dx.y / .083), gy = vec2(dy.x / w, -dy.y / .083);
  if (x < 0.) return 0.;
  if (x < a * w) { n = floor(x / w); x -= n * w; } else { x -= a * w; if (x < d) return glyph(10., vec2(x / d, y), gx, gy); x -= d;
    if (x < b * w) { n = floor(x / w); x -= n * w; n += a; } else { x -= b * w; if (x < d) return glyph(10., vec2(x / d, y), gx, gy); x -= d; n = floor(x / w); x -= n * w; n += a + b; if (n > (eight ? 7.5 : 6.5)) return 0.; } }
  k = n < .5 ? 0. : n < 1.5 ? 1. + floor(carH(seed * 311.7 + 7.31) * 8.99) : floor(carH(seed * 311.7 + n * 7.31) * 9.99);
  return glyph(k, vec2(x / w, y), gx, gy);
}
vec3 plateFace(vec2 uv, float seed, out float metal) {
  vec2 m = vec2(uv.x, 1. - uv.y) * vec2(.5, .11), dx = dFdx(m), dy = dFdy(m); float px = max(length(dx), length(dy)) + 1e-5;
  float t = plateInk(m, seed, dx, dy); vec2 lip = vec2(.0011, .0014); float raised = plateInk(m - lip, seed, dx, dy) - plateInk(m + lip, seed, dx, dy);
  vec3 c = vec3(.86, .47, .012); c *= 1. + raised * .5 * smoothstep(.006, .0015, px);
  c = mix(c, vec3(.012), t);
  vec2 e = min(m, vec2(.5, .11) - m); float edge = min(e.x, e.y), line = smoothstep(.0022 - px, .0022 + px, edge) * (1. - smoothstep(.0052 - px, .0052 + px, edge));
  if (m.x < .040) { c = vec3(.012, .045, .27); c = mix(c, vec3(.82), glyph(11., vec2(m.x / .040, (.040 - m.y) / .032), vec2(dx.x / .040, -dx.y / .032), vec2(dy.x / .040, -dy.y / .032)));
    vec2 f = vec2(m.x - .020, m.y - .079); if (abs(f.x) < .013 && abs(f.y) < .0095) c = mix(vec3(.8), vec3(.02, .08, .45), max(step(.0055, abs(f.y)) * step(abs(f.y), .0078), step(length(f), .0032))); }
  c = mix(c, vec3(.014), line * .9); metal = 1. - t; return c;
}
`;

// ---- what each part gives back at a window: rays that enter, rays that turn away
const PANE = `
// windscreen and front doors clear; behind the front seats most cars here have darker glass
float paneClear(vec3 p, vec3 n) { bool rear = p.x < -.12 || n.x < -.45; float own = fract(vSeed * 7.13); return rear ? (own < .62 ? .30 : own < .85 ? .46 : .66) : .74; }
bool sunShade(vec3 p, vec3 n) {
  #ifdef CAR_DRIVEN
  return false;
  #else
  return fract(vSeed * 91.7) < .075 && n.x > .3 && n.y > .3 && p.x > .1;
  #endif
}
float swept(vec3 p) { vec2 a = vec2(p.z + .52, p.y - .92), b = vec2(p.z - .12, p.y - .92); return max(1. - smoothstep(.50, .53, length(a * vec2(1., 1.5))), 1. - smoothstep(.50, .53, length(b * vec2(1., 1.5)))); } // where the wipers reach
`;

const BODY_MAP = `
  vec4 tx = texture2D(map, vMapUv); float pt = clamp((tx.a * 255.0 - 128.0) / 100.0, 0.0, 1.0);
  // a palette tile's alpha is its surface: under .25 metal, about .35 glossy, .5 plain, 1 paint
  cMt = 1.0 - smoothstep(.2, .3, tx.a); cGs = smoothstep(.24, .3, tx.a) * (1.0 - smoothstep(.4, .46, tx.a));
  bool window = vKind > .5 && vKind < 1.5, lamp = vKind > 1.5 && vKind < 2.5, tyre = vKind > 3.5, plate = vKind < -1.5 && vKind > -2.5, mirror = vKind < -2.5 && vKind > -3.5;
  if (window || tyre || plate || mirror) { pt = cMt = cGs = 0.; }
  vec3 lacquer = vColor; // the colour as painted
  cFl = pt * (1. - smoothstep(.50, .66, max(lacquer.r, max(lacquer.g, lacquer.b)))) * step(.32, fract(vSeed * 3.71) + step(.09, max(lacquer.g, lacquer.b))); // metallic tints; white and part of the dark ones are plain
  cPt = pt; cClear = 1.;
  #ifdef COMPACT_CAR
    diffuseColor.rgb = tx.rgb * mix(vec3(1.0), lacquer * 1.06, pt); // a phone has no second light on the metal: the colour carries it all
  #else
    diffuseColor.rgb = tx.rgb * mix(vec3(1.0), lacquer * mix(1., .46, cFl), pt);
  #endif
  // dust: from the road up to the sills and arches, and a film on what faces the sky. Some cars are washed
  float care = fract(vSeed * 17.31), dirt = .16 + .84 * care * care;
  float low = 1. - smoothstep(.16, .78, vCp.y);
  float dust = clamp(dirt * (low * low * .75 + .10 * smoothstep(.55, .95, vCn.y)), 0., 1.);
  #ifndef COMPACT_CAR
    dust *= .55 + .9 * carN(vCp * vec3(5., 9., 5.) + vSeed * 40.);
  #endif
  cAo = mix(.42, 1., smoothstep(.10, .46, vCp.y + max(vCn.y, 0.) * .3)) * mix(.30, 1., smoothstep(-.75, -.15, vCn.y)); // little light comes in under a car
  if (vKind > 2.5) dust *= .30;
  if (vKind > 2.5) cAo = mix(1., .50, smoothstep(.36, .62, vCp.y)) * .92; // the top of a wheel is up in its arch
  if (tyre) {
    vec2 q = vMapUv * 2. - 1.; float r = length(q), a = atan(q.y, q.x) / 6.2831853; diffuseColor.rgb = vec3(.019, .019, .020);
    float side = smoothstep(.68, .70, r) * (1. - smoothstep(.925, .94, r)), ring = smoothstep(.012, .002, min(abs(r - .915), min(abs(r - .72), abs(r - .885))));
    #ifndef COMPACT_CAR
      vec2 u = vec2(a * 2., .5 + (.862 - r) / .085 * .5), d = vec2(length(vec2(dFdx(r), dFdy(r))), 0.);
      float name = u.y > .5 && u.y < 1. ? texture2DGradEXT(uCarInk, u, vec2(d.x * .35, 0.), vec2(0., d.x * 5.)).r : 0.;
      diffuseColor.rgb += side * (name * .030 + ring * .012);
    #endif
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.15, .13, .105), clamp(dirt * (.16 * smoothstep(.90, .97, r) + .05 * side), 0., .6)); dust = 0.;
  }
  if (plate) { float sheet; diffuseColor.rgb = plateFace(vMapUv, vSeed, sheet); dust *= .5; }
  if (lamp) { // a bowl of facets behind a clear cover: what one sees shifts with the eye
    vec3 in1 = normalize(vCd); vec2 deep = vCp.zy + in1.zy / max(abs(in1.x), .35) * .035; bool red = tx.r > tx.g * 3.;
    #ifndef COMPACT_CAR
      float fine = 1. - smoothstep(.004, .014, length(fwidth(vCp)));
      if (vCp.x < 0. || red) { float rib = abs(fract(deep.y * 30. + deep.x * 2.) - .5) * 2., cell = abs(fract(deep.x * 9. + floor(deep.y * 15.) * .5) - .5) * 2.; cWeb = mix(1., (.50 + .62 * smoothstep(.10, .85, rib)) * (.70 + .36 * cell), fine); diffuseColor.rgb *= cWeb; if (red) diffuseColor.rgb += vec3(.10, .004, .003) * smoothstep(.80, 1., rib) * cell * fine; } // louvres in modules
      else { float flute = abs(fract(deep.x * 60.) * 2. - 1.); diffuseColor.rgb *= mix(1., .72 + .42 * flute, fine * .6) * mix(.62, 1.1, smoothstep(-.25, .5, vCn.y + .4 * in1.y + .3)); }
    #endif
    cGs = 1.;
  }
  if (window) { diffuseColor.rgb = vec3(.012, .014, .015); cGl = 1.; dust *= .4;
    // Glass UVs encode width and roof height in units of 1/32000 m.
    // Work in a standard cabin with the ray scaled along with the point.
    vec2 size = vMapUv * (65535./32000.); vec3 scale = vec3(1., 1.50 / size.y, 1.80 / size.x); float dist = length(vCd);
    if (dist < 26.) diffuseColor.rgb = mix(diffuseColor.rgb, cabinView(vCp * scale, vCd * scale, dist), 1. - smoothstep(13., 26., dist));
    diffuseColor.rgb *= paneClear(vCp, vCn) * vec3(.94, 1., .97);
    if (sunShade(vCp, vCn)) { diffuseColor.rgb = vec3(.44, .45, .46) * (.72 + .28 * abs(fract(vCp.z * 7.) * 2. - 1.)); }
  }
  dust *= 1. - cGl * .5; cClear = 1. - clamp(dust * 1.3, 0., .85);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.27, .225, .165), dust * .8);
  #ifdef COMPACT_CAR
    diffuseColor.rgb *= cAo;
  #endif
`;

// after the lights: how much of the sun reaches this point, taken from the light it already gave, so any kind of shadow counts
const GLINT = `#include <lights_fragment_end>
  #if NUM_DIR_LIGHTS > 0
  { vec3 l = directionalLights[0].direction, v = normalize(vViewPosition), hv = normalize(l + v); float nl = saturate(dot(normal, l)), nh = saturate(dot(normal, hv)), seen = nl > .002 ? clamp(reflectedLight.directDiffuse.g / (nl * directionalLights[0].color.g * RECIPROCAL_PI * max(material.diffuseColor.g, 1e-4)), 0., 1.) : 0.;
    float f = schlick(.045, dot(v, hv)), d = 1. - nh * nh, a1 = .00006, a2 = .0016; float k1 = nh * nh * (a1 - 1.) + 1., k2 = nh * nh * (a2 - 1.) + 1.; // the sun itself, and a soft ring of it
    cSun = directionalLights[0].color * seen * min(f * nl * RECIPROCAL_PI * (a1 / (k1 * k1) + .25 * a2 / (k2 * k2)) * .25, 5.);
    if (cFl > .01) { // flakes of metal in the paint, each tilted its own way
      float fw = length(fwidth(vCp)) * 330.; if (fw < 1.6) { vec3 id = floor(vCp * 330.); vec3 t = vec3(carH3(id), carH3(id + 17.), carH3(id + 31.)) - .5; float s = saturate(dot(normalize(normal + t * .75), hv)); s *= s; s *= s; s *= s; s *= s; s *= s; cSun += cFl * vColor * directionalLights[0].color * seen * s * s * .20 * smoothstep(1.6, .5, fw); } }
  }
  #endif
  reflectedLight.directDiffuse *= mix(.55, 1., cAo); reflectedLight.indirectDiffuse *= cAo; reflectedLight.indirectSpecular *= cAo; reflectedLight.directSpecular *= cClear;
`;

const BODY_OUT = `
  { vec3 eye = normalize(vViewPosition), ray = inverseTransformDirection(reflect(-eye, normal), viewMatrix); float nv = dot(eye, normal), light = clamp(length(outgoingLight) * 1.7, 0., 1.);
    if (vKind < -2.5) outgoingLight = around(ray, -.4, light) * .82;
    else {
      if (cMt > .01) outgoingLight = mix(outgoingLight, around(ray, 1.6, light) * tx.rgb * cAo * 1.05, cMt * .80);
      float coat = max(max(cPt, cGs), cGl);
      if (coat > .01) {
        float f = schlick(cGl > .5 ? .08 : .045, nv);
        #ifdef COMPACT_CAR
          outgoingLight = mix(outgoingLight, around(ray, .4, light), coat * f * cClear * .9);
        #else
          float up = cGl > .5 ? 1. : mix(.55, 1., cAo);
          outgoingLight = outgoingLight * (1. - f * coat) + (around(ray, cGl > .5 ? -.5 : -.35, light) * f * 1.15 * up + cSun) * coat * cClear;
        #endif
      }
    }
  }
  #include <opaque_fragment>`;

const ROUGH = `#include <roughnessmap_fragment>
  roughnessFactor = cGl > .5 ? .116 : cMt > .5 ? .28 : cGs > .5 ? .39 : cPt > .5 ? mix(.43, .34, cFl) : vKind < -1.5 ? .45 : .74;`;
// metal flakes answer in the colour of the paint; everything clear is counted once, at the end
const SPEC = `#include <lights_physical_fragment>
  material.specularColor = mix(material.specularColor * (1. - max(max(cPt, cGs), cGl)), vColor * .82, cFl);`;

const place = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\n if (carHide) gl_Position = vec4(2., 2., 2., 1.);'); sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
  { vec3 delta = cameraPosition + mvPosition.xyz * mat3(viewMatrix) - danFrom; carProbe = vec4(delta / 17., (1. - smoothstep(9., 22., length(delta))) * (1. - smoothstep(16., 34., length(mvPosition.xyz)))); }`); };

export function carBody(ctx, low) { // the material's patch: parked cars use it as it is, life.js adds wheels that turn and lamps that light
  finishU.uCarInk.value ??= ink();
  return (sh) => {
    Object.assign(sh.uniforms, ctx.probe, finishU);
    sh.vertexShader = VERT + sh.vertexShader.replace('#include <begin_vertex>', VERT_BEGIN).replace('#include <color_vertex>', 'vColor = vec3(1.0);\n#ifdef USE_INSTANCING_COLOR\n vColor = instanceColor;\n#endif'); place(sh);
    sh.vertexShader = sh.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\n if (carHide || (carClose && aKind > .5 && aKind < 1.5)) gl_Position = vec4(2., 2., 2., 1.); // close by the glass is clear, and drawn by itself');
    sh.fragmentShader = (low ? '#define COMPACT_CAR 1\n' : '') + 'float cGl = 0., cMt = 0., cGs = 0., cPt = 0., cFl = 0., cAo = 1., cClear = 1., cWeb = 1.; vec3 cSun = vec3(0.);\n' + sh.fragmentShader.replace('void main() {', COMMON + PANE + carDetails + '\nvoid main() {').replace('#include <map_fragment>', BODY_MAP).replace('#include <color_fragment>', '')
      .replace('#include <roughnessmap_fragment>', ROUGH).replace('#include <lights_physical_fragment>', SPEC).replace('#include <opaque_fragment>', BODY_OUT);
    if(!low) carCoat(sh);
    else phoneField().attach(sh);
    if (!low) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', GLINT);
    if (!low) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
      if (!gl_FrontFacing && cPt > .5) { cPt = cFl = 0.; diffuseColor.rgb = vCn.y > .35 ? vec3(.30, .29, .27) * .55 : vec3(.020); } // the inside of the shell: lining above, dark elsewhere`);
  };
}

// ---- close by: the cabin itself
function cabinPatch(ctx) {
  return (sh) => {
    Object.assign(sh.uniforms, ctx.probe, finishU);
    sh.vertexShader = VERT + sh.vertexShader.replace('#include <begin_vertex>', VERT_BEGIN); place(sh);
    // The car's own roof must not shut the sun out here: the light through the windows is reckoned below. Look for
    // shade only from three metres further towards the sun, so that houses and trees still count.
    sh.vertexShader = sh.vertexShader.replace('#include <shadowmap_vertex>', `#include <shadowmap_vertex>
      #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
        vDirectionalShadowCoord[0].z -= 3. * length(vec3(directionalShadowMatrix[0][0].z, directionalShadowMatrix[0][1].z, directionalShadowMatrix[0][2].z));
      #endif`);
    sh.fragmentShader = 'float cSunIn = 1., cIn = 1.;\n' + sh.fragmentShader.replace('void main() {', COMMON + '\nvoid main() {').replace('#include <map_fragment>', `
        vec4 tx = texture2D(map, vMapUv); vec3 c = tx.rgb; float own = fract(vSeed * 5.77); bool light = max(c.r, c.g) > .12;
        c *= own < .62 ? vec3(1.) : own < .84 ? (light ? vec3(1.) : vec3(2.6, 2.5, 2.4)) : light ? vec3(1.) : vec3(4.6, 3.9, 3.0); // black cloth, grey, beige
        float weave = .88 + .24 * carH3(floor(vCp * 240.)); diffuseColor.rgb = c * mix(1., weave, 1. - smoothstep(.002, .008, length(fwidth(vCp))));
        // daylight comes in from the belt up: the footwell is dark
        cIn = mix(.08, .46, smoothstep(vColor.g - .5, vColor.g + .15, vCp.y)) * (.75 + .25 * vCn.y);
        #if NUM_DIR_LIGHTS > 0
          vec3 lw = inverseTransformDirection(directionalLights[0].direction, viewMatrix), l = vec3(lw.x * vAx.x + lw.z * vAx.y, lw.y, -lw.x * vAx.y + lw.z * vAx.x);
          vec2 s = (vec2(l.x > 0. ? .95 : -1.35, (l.z > 0. ? 1. : -1.) * vColor.b * .82) - vCp.xz) / (abs(l.xz) + 1e-4) * sign(l.xz + 1e-6); float t = max(min(s.x, s.y), 0.), y = vCp.y + l.y * t, x = vCp.x + l.x * t;
          float beam = s.y < s.x ? smoothstep(vColor.g, vColor.g + .04, y) * (1. - smoothstep(vColor.r - .20, vColor.r - .16, y)) * smoothstep(.05, .08, abs(x + .16)) : (l.x > 0. ? smoothstep(vColor.g - .02, vColor.g + .02, y) * (1. - smoothstep(vColor.r + .02, vColor.r + .10, y)) : smoothstep(vColor.g + .05, vColor.g + .09, y) * (1. - smoothstep(vColor.r - .20, vColor.r - .16, y)));
          cSunIn = beam * .85;
        #endif`).replace('#include <color_fragment>', '').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = .62;')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.directDiffuse *= cSunIn; reflectedLight.directSpecular *= cSunIn * .5; reflectedLight.indirectDiffuse *= cIn; reflectedLight.indirectSpecular *= cIn * .35;');
  };
}
// ---- close by: windows and lamp covers, clear, over whatever lies behind them
function panePatch(ctx) {
  return (sh) => {
    Object.assign(sh.uniforms, ctx.probe, finishU);
    sh.vertexShader = VERT + sh.vertexShader.replace('#include <begin_vertex>', VERT_BEGIN); place(sh);
    sh.fragmentShader = 'float cPass = 1., cClear = 1., cFl = 0., cAo = 1.; vec3 cSun = vec3(0.);\n' + sh.fragmentShader.replace('void main() {', COMMON + PANE + '\nvoid main() {').replace('#include <map_fragment>', `
        bool cover = vKind < 0., shut = !cover && sunShade(vCp, vCn); float care = fract(vSeed * 17.31), dirt = .16 + .84 * care * care;
        float film = cover ? .02 : dirt * (.02 + .06 * smoothstep(.4, .9, vCn.y)); if (!cover && vCn.x > .3) film *= mix(1.5, .35, swept(vCp)); film *= .7 + .6 * carN(vCp * 7. + vSeed * 9.);
        cPass = cover ? .94 : paneClear(vCp, vCn); diffuseColor.rgb = shut ? vec3(.44, .45, .46) * (.72 + .28 * abs(fract(vCp.z * 7.) * 2. - 1.)) : vec3(.42, .37, .30) * film; if (!shut) cPass *= 1. - film; else cPass = 0.;`).replace('#include <color_fragment>', '')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = .11;').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularColor = vec3(0.);').replace('#include <lights_fragment_end>', GLINT)
      .replace('#include <opaque_fragment>', `
        { vec3 eye = normalize(vViewPosition), ray = inverseTransformDirection(reflect(-eye, normal), viewMatrix); float f = schlick(vKind < 0. ? .05 : .08, dot(eye, normal));
          outgoingLight = outgoingLight * (1. - f) + around(ray, -.5, .6) * f * 1.15 + cSun; cPass *= 1. - f; }
        #include <opaque_fragment>
        gl_FragColor.a = 1. - cPass;`);
  };
}

// Fills the close parts from the batches that are drawn anyway, parked and driving.
export function closeCars({ kit, driving, world, Lit, probe, camera }) {
  const ctx = { probe }, make = (key, patch, more) => { const m = new Lit({ roughness: .6, side: THREE.DoubleSide, ...more }); if(more)m.userData.mirror=true; m.onBeforeCompile = patch; m.customProgramCacheKey = () => 'car-' + key + '|lamp'; return m; };
  const clear = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
  const mats = [make('cabin', cabinPatch(ctx)), make('pane', panePatch(ctx), clear), make('pane-driven', (sh) => { panePatch(ctx)(sh); sh.vertexShader = '#define CAR_DRIVEN\nattribute vec4 aDo;\n' + sh.vertexShader; sh.fragmentShader = '#define CAR_DRIVEN\n' + sh.fragmentShader; }, clear), make('cabin-driven', (sh) => { cabinPatch(ctx)(sh); sh.vertexShader = '#define CAR_DRIVEN\nattribute vec4 aDo;\n' + sh.vertexShader; })];
  const CAP = 14, C = new THREE.Color(1, 1, 1), sets = kit.ch.map((spec, i) => {
    if (!spec.pane) return null; const mesh = (mat, order) => { const m = new THREE.InstancedMesh(new THREE.BufferGeometry(), mat, CAP); m.count = 0; m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true; m.renderOrder = order; m.raycast = () => {}; m.setColorAt(0, C); world.add(m); kit.models.car(m); return m; };
    const still = { cabin: mesh(mats[0], 0), pane: mesh(mats[1], 5) }, moving = { cabin: mesh(mats[3], 0), pane: mesh(mats[2], 5), aDo: new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4) };
    kit.models.vehicles.push([(bytes, atlas, bind) => { for (const part of ['cabin', 'pane']) { const g = kit.decodeCar(spec[part], bytes), d = new THREE.BufferGeometry(); for (const k in g.attributes) d.setAttribute(k, g.attributes[k]); d.setIndex(g.index); d.setAttribute('aDo', moving.aDo); bind(still[part], g, atlas); bind(moving[part], d, atlas); } }]);
    return { still, moving };
  });
  const from = (src, to, a, x, z, spec) => { // the cabin takes no paint: its colour carries roof, belt line and half width
    let n = 0; const M = src.instanceMatrix.array, K = src.instanceColor.array; if (src.geometry.attributes.aKind) for (let i = 0; i < src.count && n < CAP; i++) { const dx = M[i * 16 + 12] - x, dz = M[i * 16 + 14] - z; if (dx * dx + dz * dz > REACH * REACH) continue;
      for (const m of [to.cabin, to.pane]) { for (let k = 0; k < 16; k++) m.instanceMatrix.array[n * 16 + k] = M[i * 16 + k]; for (let k = 0; k < 3; k++) m.instanceColor.array[n * 3 + k] = m === to.pane ? K[i * 3 + k] : [spec.h, spec.belt, spec.w / 2][k]; }
      if (a) for (let k = 0; k < 4; k++) to.aDo.array[n * 4 + k] = a.array[i * 4 + k]; n++; }
    for (const m of [to.cabin, to.pane]) { m.count = n; m.visible = n > 0; if (n) uploadInstances(m, m === to.pane && a ? to.aDo : undefined); } };
  return { tick(show) { const e = camera.position, near = show && kit.models.carsLoaded && e.y < 9; finishU.uCarTime.value = performance.now() / 1000 % 3600; finishU.uCarEye.value.copy(e); finishU.uCarReach.value = near && sets[0] ? REACH : 0;
    sets.forEach((s, i) => { if (!s) return; if (!near) { for (const t of [s.still, s.moving]) for (const m of [t.cabin, t.pane]) { m.count = 0; m.visible = false; } return; } from(kit.cars[i][0], s.still, null, e.x, e.z, kit.ch[i]); from(driving[i][0].m, s.moving, driving[i][0].a, e.x, e.z, kit.ch[i]); }); } };
}

// A box on the roof, bars and all. One batch for the whole street: x, y and yaw come with the car.
export function roofBoxes(world, Lit, cap = 24) {
  const box = new THREE.BoxGeometry(1.95, .36, .78, 18, 6, 10), p = box.attributes.position, V = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { V.fromBufferAttribute(p, i); const u = V.x / .975, n = Math.abs(u) ** 3, k = 1 - .42 * n * (u > 0 ? 1 : .55), y = V.y / .18, z = V.z / .39, e = Math.max(1, (Math.abs(y) ** 5 + Math.abs(z) ** 5) ** .2); V.y = (y / e * k - (1 - k) * .55) * .18; V.z = z / e * (1 - .22 * n) * .39; p.setXYZ(i, V.x, V.y + .27, V.z); }
  box.computeVertexNormals(); const parts = [box.toNonIndexed()]; for (const x of [-.42, .46]) { const b = new THREE.BoxGeometry(.05, .035, 1.16).translate(x, .07, 0).toNonIndexed(); parts.push(b); for (const z of [-.54, .54]) parts.push(new THREE.BoxGeometry(.09, .10, .05).translate(x, .03, z).toNonIndexed()); }
  const g = new THREE.BufferGeometry(); for (const k of ['position', 'normal']) { const L = parts.map((q) => q.attributes[k].array), a = new Float32Array(L.reduce((n, q) => n + q.length, 0)); let o = 0; for (const q of L) { a.set(q, o); o += q.length; } g.setAttribute(k, new THREE.BufferAttribute(a, 3)); }
  const m = new THREE.InstancedMesh(g, new Lit({ roughness: .28 }), cap), C = new THREE.Color(); m.count = 0; m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.raycast = () => {}; m.setColorAt(0, C); world.add(m);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1), at = new THREE.Vector3();
  return { reset() { m.count = 0; }, add(x, y, yaw, h, dark) { if (m.count >= cap) return; M.compose(at.set(x - .12 * Math.cos(yaw), h - .03, -(y - .12 * Math.sin(yaw))), Q.setFromAxisAngle(UP, yaw), ONE); m.setMatrixAt(m.count, M); m.setColorAt(m.count++, dark ? C.setRGB(.022, .023, .025) : C.setRGB(.33, .34, .35)); }, flush() { m.visible = m.count > 0; uploadInstances(m); } };
}
