// The skin of flat and tiled roofs, and the air between the viewer and far districts. Shader text only.
// A flat roof is sheeting, whitewash or terrace tiles laid along the walls of its own house, mended in places and marked by
// standing water; the measured colour of the roof (roofs.bin) sets its tone. mV, mH: look.js. Screen tones, as in the wall shader.
export const ROOF_GLSL = `
vec3 roofTone(vec3 t, float seed, bool dark){ // the survey's picture has haze and shade of its own in it: less purple, and the lime and sealing coats of real roofs
  float l = dot(t, vec3(.3, .59, .11)), s = max(t.r, max(t.g, t.b)) - min(t.r, min(t.g, t.b)); vec3 n = mix(vec3(l), t, smoothstep(.10, .30, s) * .51 + .29) * vec3(1.015, 1.0, .965);
  return dark ? n : n * mix(1.0, (.36 + .63 * l) / max(l, .05), .45) * mix(.91, 1.04, seed); }
// One layer of scaled membrane joins, resurfacing patches and
// discolouration for small displays. The axes match the desktop roof.
vec3 roofCoat(vec3 c,vec2 w,vec2 ax,float seed,float old,float px){
  vec2 p=vec2(dot(w,ax),dot(w,vec2(-ax.y,ax.x)))+seed*37.;
  float clear=1.-smoothstep(.36,2.6,px);
  if(clear>.01){
    float s=p.y/1.02,x=p.x/8.5+mH(vec2(floor(s),3.));
    vec2 uv=vec2(x,s);
    float stripe=mH(floor(uv));
    float seam=1.-smoothstep(.014,.024+max(px,.01),min(fract(s),1.-fract(s)));
    c*=1.+((stripe-.5)*.145-.19*seam*(1.-smoothstep(.025,.24,px)))*clear;
    vec2 panel=p/vec2(5.2,3.4);
    float zoneTone=mH(floor(panel)+seed*91.);
    if(zoneTone<.16+.1*old){
      vec2 a=abs(fract(panel)-.5)-vec2(.28,.34);
      float cover=1.-smoothstep(-.05,.03+.19*px,max(a.x,a.y));
      c*=1.+mix(-.24,.11,step(.08,zoneTone))*cover*clear;
    }
    float stain=mV(p*.3+vec2(seed*7.1,3.5));
    c*=mix(vec3(1.),vec3(.78,.76,.72),smoothstep(.57,.82,stain)*(.64+.36*old)*clear);
  }
  return c;
}
vec3 roofSkin(vec3 c, vec2 w, vec2 ax, float seed, float old, float px){
  vec2 p = vec2(dot(w, ax), dot(w, vec2(-ax.y, ax.x))) + seed * 37.0; float kd = fract(seed * 7.31 + .17), near1 = 1.0 - smoothstep(.03, .14, px), mid = 1.0 - smoothstep(.4, 1.6, px), lum = dot(c, vec3(.333));
  if (kd < .46) { float s = p.y / 1.02, id = floor(s), x = p.x / 8.5 + mH(vec2(id, 3.0)), a = max(px, .012); c *= 1.0 + (mH(vec2(id, floor(x))) - .5) * .13 * mid; // sheets of bitumen, a metre wide
    float e = abs(fract(s) - .5), q = smoothstep(.5 - .025 - a, .5 - .012, e), q2 = 1.0 - smoothstep(.02, .035 + a, abs(fract(x) - .5) * 8.5); c *= 1.0 - max(q, q2 * .6) * .19 * mix(.15, 1.0, near1) * mid; }
  else if (kd < .80) { float f = mV(p * .55 + 11.0) * .6 + mV(p * 2.3) * .28 + mV(p * 6.0) * .12; c *= mix(1.0, .97 + .06 * mV(vec2(p.x * .35, p.y * 5.0)), near1); c = mix(c, mix(vec3(.60, .59, .57), c, .45), smoothstep(.60 - .10 * old, .70 - .10 * old, f) * (.25 + .5 * old) * mid); } // whitewash, worn off in places
  else { vec2 g = p / .33, i = floor(g), f = abs(fract(g) - .5); c *= mix(vec3(1.0), mix(vec3(1.02, .985, .93), vec3(.98, .94, .88), mH(i)), .8 * mid); float a = px / .33; c *= 1.0 - smoothstep(.47 - a, .485, max(f.x, f.y)) * .22 * near1; } // terrace tiles
  for (int k = 0; k < 2; k++) { vec2 z = k == 0 ? vec2(5.2, 3.4) : vec2(9.0, 6.5), g = p / z + float(k) * 4.7, i = floor(g); float h = mH(i + seed * 91.0); if (h > (k == 0 ? .16 : .10) + .10 * old) continue; vec2 hf = vec2(.16 + .26 * mH(i + 5.0), .16 + .28 * mH(i + 9.0)), d = (abs(fract(g) - .5) - hf) * z; float e = max(d.x, d.y), m = 1.0 - smoothstep(-px, px + .01, e); // mended with a new sheet
    float t = mH(i + 13.0); vec3 n = t < .42 ? mix(vec3(.36, .36, .37), c, .25) : t < .8 ? vec3(.86, .86, .84) : mix(vec3(.66, .67, .68), c, .3); c = mix(c, n * (.96 + .08 * mV(p * 1.4)), m * .85); c *= 1.0 - .18 * (1.0 - smoothstep(.0, .05 + px, abs(e))) * near1; }
  float v = mV(p * .21 + 5.0) * .62 + mV(p * .83 + 2.0) * .26 + mV(p * 3.1) * .12, lv = .63 - .07 * old, pond = smoothstep(lv, lv + .06, v); // where the water stands: silt inside, a rim round it
  c *= mix(vec3(1.0), vec3(.86, .83, .78), pond * (.55 + .45 * old)); c *= 1.0 - (.05 + .06 * old) * exp(-pow((v - lv) / (.007 + px * .02), 2.0)) * mid;
  c *= .94 + .10 * mV(p * .09 + 9.0); return c; }
`;
// clay tiles: rows that follow each slope down to its own eaves. diffuse in, n: the slope's normal, w: place in the world
export const tiled = (mat, uniforms, glsl) => { mat.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, uniforms);
  sh.vertexShader = 'attribute vec3 aCourse; varying vec3 vRW; varying vec3 vRN; varying vec3 vCourse;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vRW = (modelMatrix * vec4(transformed, 1.0)).xyz; vRN = normal; vCourse = aCourse;');
  sh.fragmentShader = `varying vec3 vRW; varying vec3 vRN; varying vec3 vCourse; ${glsl} vec3 rtN; float rtR;\n` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  { vec3 n = normalize(vRN); rtN = n; rtR = .9; float px = max(length(dFdx(vRW)), length(dFdy(vRW)));
    if(vCourse.z>.5) {
      // Aerial colour is sRGB converted to linear by the loader. Keep
      // the photographed variation between the houses, and remove the
      // cool veil of scattered sky light from the deep red clay.
      vec3 c=diffuseColor.rgb;
      float l=dot(c,vec3(.35,.5,.15));
      c=mix(vec3(l)*vec3(1.85,.696,.382),c,.46);
      c*=mix(vec3(.71,.57,.47),vec3(.56,.38,.31),smoothstep(.17,.64,l));
      if(vCourse.z>1.5){
        float row=vCourse.x/.387;
        float seam=smoothstep(.022,.042+px,abs(fract(row+.5)-.5)*.387);
        float grain=.94+.16*mH(vec2(floor(row),7.));
        diffuseColor.rgb=c*mix(1.,grain*(.55+.56*seam),1.-smoothstep(.04,.3,px));
        rtR=.78;
      }else{
      vec2 d = normalize(n.xz+vec2(1e-8)); float u=vCourse.x, v=vCourse.y, k = 1.0 - smoothstep(.05, .22, px), far1 = 1.0 - smoothstep(.5, 2.0, px);
      vec2 g = vec2(u / .235, v / .36), i = floor(g), f = fract(g); float h = mH(i), arc = cos((f.x - .5) * 3.1416), lip = smoothstep(.0, .10 + px, f.y); // a barrel tile, thick at its lower edge where it lies on the next
      float age = mV(vRW.xz * .35) * .6 + mV(vRW.xz * 1.7) * .4;
      c *= mix(1.0, .80 + .42 * h, .55 * far1); c = mix(c, c * mix(vec3(1.0), vec3(.62, .60, .58), smoothstep(.45, .8, age)), .55); c *= mix(1.0, (.50 + .62 * arc) * mix(.55, 1.0, lip), k); c *= mix(.93, 1.0, k); diffuseColor.rgb = c;
      vec3 T = normalize(vec3(-d.y, 0.0, d.x)); rtN = normalize(n + T * sin((f.x - .5) * 3.1416) * .71 * k); rtR = .73+.15*h; } }
    else if (n.y > -.5 && n.y < .3 && diffuseColor.r > diffuseColor.b * 1.9) { diffuseColor.rgb = vec3(.44, .43, .40); rtR = .55; } // the eaves end in a painted gutter board
    else if (n.y <= -.5) diffuseColor.rgb = vec3(.62, .58, .50); }`)
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize((viewMatrix * vec4(rtN, 0.0)).xyz) * (gl_FrontFacing ? 1.0 : 1.0);')
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = rtR;'); };
  mat.customProgramCacheKey = () => 'rooftile2'; return mat; };
// Only solid things: on a lamp's glow, which is added to the picture, haze would shine.
// The air: what is far fades to the colour of the sky at the horizon, slowly from some 700 m on.
// fogNear and fogFar keep their meaning (app.js moves them out with the camera), so the whole map stays readable.
export function haze(THREE) { THREE.ShaderChunk.fog_fragment = THREE.ShaderChunk.fog_fragment.replace('float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );', `float fogFactor = smoothstep( fogNear, fogFar, vFogDepth ); \n#ifdef OPAQUE\n{ float hz = 0.82 * ( 1.0 - exp( - max( vFogDepth - fogNear * 0.115, 0.0 ) / ( fogNear * 1.61 ) ) ) * smoothstep(.1,.28,vFogDepth/fogNear); gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor * vec3( 0.91, 0.97, 1.07 ), hz * ( 1.0 - fogFactor ) ); }\n#endif\n`); }
// Points and lines never get thinner than a pixel or two, however far they are: far away they must grow fainter instead, or a district turns into one white band.
export function thin(mat, k, p) { const was = mat.onBeforeCompile, key = mat.customProgramCacheKey(); mat.onBeforeCompile = (sh, r) => { was.call(mat, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', `#include <fog_fragment>\n#ifdef USE_FOG\n gl_FragColor.a *= pow(min(1.0, fogNear * ${k.toFixed(3)} / vFogDepth), ${p.toFixed(2)});\n#endif`); }; mat.customProgramCacheKey = () => key + '|thin' + k + '_' + p; return mat; }
