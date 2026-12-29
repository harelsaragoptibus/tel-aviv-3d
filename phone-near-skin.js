// The surfaces of the near view: the full map's wall shader under the light of the phone edition, streets and pavements drawn from a small
// index picture, and one shader for all solid things. Colours of solid things are stored as the root of the light, like the wall tones.
const LAYER = 'float lyr(float l) { return l < 2.5 ? l : l < 5.5 ? l - 1. : l < 9.5 ? l - 2. : l > 13.5 ? 8. : 5.; }\n'; // the packed pictures: asphalt, pavers, slabs, grass, sand, plaster, concrete, stained, clean asphalt
const END = `
        #include <tonemapping_fragment>
        #include <colorspace_fragment>`;
// the shadow is looked up a little in front of the face: the coarse shadow map would draw teeth under every ledge otherwise
const LIT = `
  #if NUM_DIR_LIGHT_SHADOWS > 0
  uniform mat4 directionalShadowMatrix[NUM_DIR_LIGHT_SHADOWS];
  float sunAt(vec3 p) { return getShadow(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, directionalLightShadows[0].shadowBias, 1., directionalShadowMatrix[0] * vec4(p, 1.)); }
  #else
  float sunAt(vec3 p) { return 1.; }
  #endif
  vec3 dayOn(vec3 n, float h) { float dn = max(dot(n, uSun), 0.), sh = dn > 0. ? sunAt(vW + n * .5) : 0.; return mix(uGnd, uSky, .5 + .5 * n.y) + uSunC * uSun.y * vec3(.10, .09, .075) * (1. - .8 * max(n.y, 0.)) + uSunC * dn * sh; }`;
const PLACE = (light) => `\n${light.PARS_V}\n
  attribute float aE; attribute vec4 aC; varying vec3 vW; varying vec4 vC; varying float vE; uniform vec3 uSun;
  void main() { vec3 w = (modelMatrix * vec4(position, 1.)).xyz; vW = w; vC = aC; vE = aE; vec3 seen = w; { vec3 w = seen + uSun * .3; \n${light.COORD}\n }
    gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`;
export const DEPTH = { vertexShader: 'varying vec2 vZ; void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); vZ = gl_Position.zw; }', fragmentShader: `#include <packing>
  varying vec2 vZ; void main() { gl_FragColor = packDepthToRGBA(.5 * vZ.x / vZ.y + .5); }` };

export function wallShader(glsl, light) {
  const clean = (s) => s.replace(/\buSky\b/g, 'uFSky').replace(/vec3\(uv, layer\)/g, 'vec3(uv, lyr(layer))').replace(/vec3\(u2, layer\)/g, 'vec3(u2, lyr(layer))');
  const pars = clean(glsl.pars).replace(/uniform float uNight, uLate, uTime;/, 'uniform float uLate;').replace('uniform vec4 uRl; uniform vec3 uRn;', '').replace(/float rlOut\(vec2 p\)\{[^\n]*\n/, '').replace(/float rlHas\(vec2 p\)\{[^\n]*/, 'float rlHas(vec2 p) { return 1.; }').replace(/float plantShading\(vec3 p\)\{[\s\S]*?\n\}/, 'float plantShading(vec3 p) { return 1.; }').replace(/uniform sampler2D roofLight;\s*uniform vec4 roofRect;/, '');
  return { vertexShader: `\n${light.PARS_V}\n
      attribute float aE; attribute vec4 aW, aInfo, aNr, aTint, aDoor; varying vec4 vNrm, vDoor, vInfo, vTint; varying vec3 vWall, vPosW, vW; varying float vYear, vLift;
      void main() { vec3 w = (modelMatrix * vec4(position, 1.)).xyz; vW = w; vLift = aE * .02; vPosW = vec3(w.x, w.y - vLift, w.z); vWall = aW.xyz * .02; vYear = aW.w / 16.; vInfo = aInfo; vNrm = (aNr - step(127.5, aNr) * 256.) / 127.; vDoor = aDoor; vTint = aTint; vec3 seen = w; { vec3 w = seen + (vWall.y < 0. ? vec3(0., .35, 0.) : normalize(vNrm.xyz) * .35); \n${light.COORD}\n }
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
    fragmentShader: `precision highp sampler2DArray;
      varying vec3 vW; varying float vLift; \n${light.PARS_F}\n
      #define hlEye (cameraPosition - vec3(0., vLift, 0.))
      ${LAYER} ${pars}
      ${LIT}
      void main() { vec4 diffuseColor = vec4(1.);
        ${clean(glsl.main)}
        vec3 n = dot(fcN, fcN) > .5 ? normalize(fcN) : normalize(cross(dFdx(vW), dFdy(vW))), v = normalize(cameraPosition - vW); if (vWall.y >= 0. && dot(n, v) < -.2) n = -n;
        float dn = max(dot(n, uSun), 0.), sh = dn > 0. ? sunAt(vW + (vWall.y < 0. ? vec3(0., .35, 0.) : n * .35)) : 0.; /* the side that is seen: a parapet is one sheet with two faces */ vec3 c = diffuseColor.rgb * (mix(uGnd, uSky, .5 + .5 * n.y) + uSunC * dn * sh);
        if (fcGlass > .02) { vec3 r = reflect(-v, n); float az = atan(r.z, r.x) * 9., line = .10 + .26 * mH(vec2(floor(az), floor(vPosW.x / 40.) + floor(vPosW.z / 40.))) - vPosW.y * .006, open = smoothstep(line - .02, line + .02, r.y), f = .07 + .7 * pow(1. - abs(dot(n, v)), 5.); c += (skyAt(vec3(r.x, abs(r.y), r.z)) * mix(.25, 1., open) * f + uGlow * pow(max(dot(r, uSun), 0.), 120.) * 1.5 * sh * open) * fcGlass; }
        gl_FragColor = vec4(haze(c + facadeEm, vW, cameraPosition), 1.);${END}
      }` };
}

export const SOLID = (light) => ({ vertexShader: PLACE(light), fragmentShader: `precision highp sampler2DArray;
  varying vec3 vW; varying vec4 vC; varying float vE; uniform sampler2DArray uMC; \n${light.PARS_F}\n ${LIT}
  void main() { vec3 c = vC.rgb * vC.rgb, n = normalize(cross(dFdx(vW), dFdy(vW))), v = cameraPosition - vW; float r = length(v); v /= r; if (dot(n, v) < 0.) n = -n;
    float lum = max(c.r, max(c.g, c.b)), up = abs(n.y); if (r < 90. && lum > .12) { vec2 q = up > .7 ? vW.xz : abs(n.x) > abs(n.z) ? vW.zy : vW.xy; vec3 d = pow(texture(uMC, vec3(q / 1.6, 5.)).rgb * 2., vec3(2.2)); c *= mix(vec3(1.), d, .55 * (1. - smoothstep(45., 90., r))); }
    if (c.r > c.b * 1.9 && c.r > c.g * 1.35 && up > .5 && up < .985 && r < 220.) { vec2 d = normalize(n.xz + 1e-5), q = vec2(dot(vW.xz, vec2(-d.y, d.x)) / .44, dot(vW.xz, d) / .5), f = fwidth(q); float ka = 1. - smoothstep(.3, .7, f.x), kb = 1. - smoothstep(.3, .7, f.y); c *= .86 * (1. + .34 * ka * sin(q.x * 6.2832) - .4 * kb * (smoothstep(.55, .95, fract(q.y)) - .25) + .10 * min(ka, kb) * (h21(floor(q)) - .5)); } // rows of clay tiles
    vec3 o = c * dayOn(n, vW.y); float gloss = (1. - smoothstep(.02, .10, lum)) * step(c.r, c.b * 1.05); if (gloss > .01) { vec3 l = reflect(-v, n); o += skyAt(vec3(l.x, abs(l.y), l.z)) * (.05 + .5 * pow(1. - abs(dot(n, v)), 5.)) * gloss; } // dark panels and panes hold a little of the sky
    o += c * uLamps * vec3(1., .58, .26) * .22 * exp(-max(vW.y, 0.) / 7.);
    gl_FragColor = vec4(haze(o, vW, cameraPosition), 1.);${END}
  }` });

// railings of thin bars and balustrades of glass
export const SHEER = (light) => ({ vertexShader: PLACE(light), fragmentShader: `
  varying vec3 vW; varying vec4 vC; varying float vE; \n${light.PARS_F}\n ${LIT}
  void main() { vec3 c = vC.rgb * vC.rgb, n = normalize(cross(dFdx(vW), dFdy(vW))), v = cameraPosition - vW; float r = length(v); v /= r; if (dot(n, v) < 0.) n = -n; float a; vec3 o = c * dayOn(n, vW.y);
    if (vE > -.5) { float x = vE / 200. / .19, w = fwidth(x), f = abs(fract(x) - .5) * 2.; a = mix(smoothstep(.15 + w, .15 - w, f), .17, smoothstep(.35, .9, w)); }
    else { vec3 l = reflect(-v, n); float f = .06 + .8 * pow(1. - abs(dot(n, v)), 5.); a = .38 + .5 * f; o = o * .8 + skyAt(vec3(l.x, abs(l.y), l.z)) * f; }
    if (a < .01) discard; o += c * uLamps * vec3(1., .58, .26) * .2 * exp(-max(vW.y, 0.) / 7.); gl_FragColor = vec4(haze(o, vW, cameraPosition), a);${END}
  }` });

const DETAIL = `precision highp sampler2DArray; uniform sampler2DArray uMC, uMN;
  float aaOf(vec2 q) { return 1. - smoothstep(.22, .6, max(fwidth(q.x), fwidth(q.y))); }`;
// Streets, pavements, lawns and sand, and the paint on the asphalt: outlines with a colour and a kind for each patch. Each kind gets the grain of the real thing.
export const groundShader = (light) => ({ vertexShader: `\n${light.PARS_V}\n
  attribute vec4 aC; attribute float aE; varying vec3 vW, vC; varying float vK; flat varying int vS; void main() { vec3 w = (modelMatrix * vec4(position, 1.)).xyz; vW = w; vC = pow(aC.rgb, vec3(2.2)); vS = int(aC.a * 255. + .5); vK = aE * .01; if (vS > 13) vC = vec3(aC.r * 255., aC.g, 0.); \n${light.COORD}\n
    gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
  fragmentShader: `varying vec3 vW, vC; varying float vK; flat varying int vS; uniform sampler2D uAll; \n${light.PARS_F}\n ${DETAIL}
  void main() { vec2 p = vec2(vW.x, -vW.z); float r = distance(vW, cameraPosition); int S = vS; vec3 c = vC; float big = (vnoise(p * .31) - .5) * .6 + (vnoise(p * .07 + 3.7) - .5) * .4, k = 0., scale = 2., L = 6., worn = 1.;
    vec2 uv = vec2((p.x + 6144.) / 12288., 1. - (p.y + 6144.) / 13824.); if (S > 1 && S < 8 && uv.x > 0. && uv.x < 1. && uv.y > 0. && uv.y < 1.) { vec4 m = texture2D(uAll, uv); float lg = dot(m.rgb, vec3(.3, .55, .15)), lc = dot(c, vec3(.3, .55, .15)); if (m.a > .5) c *= clamp(mix(1., lg / max(lc, .01), S > 4 ? .14 : .35), .72, 1.3); } // the brightness of the real place, from the aerial picture
    if (S > 13) { // kerb stones a metre long, each painted by itself: no parking, resident parking, bus stop, black and white
      float aa = fwidth(vK) + 1e-4, far = smoothstep(.35, 1.2, aa), id = floor(vK), e = fract(vK), t = floor(vC.r + .5), b = mix(step(.5, fract(id * .5 + .1)), .5, far), ed = min(e, 1. - e), ow = h21(vec2(id, t + floor(vW.x * .01))), ch = vnoise(vW.xz * 26. + vW.y * 31.) * .55 + vnoise(vW.xz * 63. + vW.y * 55.) * .45; vec3 w = vec3(.49, .485, .455), n = t < 1.5 ? vec3(.33, .045, .034) : t < 2.5 ? vec3(.045, .135, .33) : vec3(.33, .045, .034); if (t > 3.5) n = vec3(.06, .06, .062); else if (t > 2.5) w = vec3(.52, .335, .045);
      c = vec3(.456, .438, .397); if (t > .5) { float lim = .76 - .11 * ow - .10 * (1. - smoothstep(0., .07, ed)), chip = mix(.10 + .10 * ow, smoothstep(lim - .03, lim + .03, ch), 1. - smoothstep(.01, .05, aa)); c = mix(mix(w, n, b) * (.86 + .24 * ow), c * .82, chip); } c = mix(c, vec3(.255, .225, .18), .10 + .24 * smoothstep(.35, .75, vnoise(vW.xz * 2.3))); c *= 1. - .72 * (1. - smoothstep(.004, .009 + aa * .7, ed)) * (1. - smoothstep(.04, .3, aa));
      if (S == 15) c *= mix(.80, .42, vC.g); else c *= mix(1.06, .97, smoothstep(0., .2, vC.g)); k = 0.; L = 6.; }
    else if (S == 1) { float old = smoothstep(.52, .7, vnoise(p * .045 + 5.)); L = 0.; scale = 4.4; worn = .6 * old; k = big * .3 - step(.63, vnoise(p * .16 + 11.)) * (vnoise(p * .9) - .35) * .16; }
    else if (S == 2 || S == 3) { vec2 cell = S == 2 ? vec2(.2, .1) : vec2(.6), z = p / cell; z.x += .5 * mod(floor(z.y), 2.); vec2 h = fract(z), id = floor(z); float aa = aaOf(z), joint = 1. - smoothstep(0., S == 2 ? .09 : .03, min(min(h.x, 1. - h.x) * (cell.x / cell.y), min(h.y, 1. - h.y))); k = ((h21(id) - .5) * (S == 2 ? .26 : .14) - joint * .32) * aa + big * .16 - step(.78, vnoise(p * vec2(.05, .6))) * .05 - .1 * smoothstep(.55, .8, vnoise(p * .7 + 4.)); L = S == 2 ? 1. : 2.; scale = S == 2 ? 1.5 : 2.1; }
    else if (S == 4) { L = 3.; scale = 2.4; k = big * .3; c = mix(c, c * vec3(1.12, 1.02, .72), smoothstep(.5, .8, vnoise(p * .23 + 2.)) * .6); }
    else if (S == 5) { L = 3.; scale = 3.; k = big * .3 + (vnoise(p * 6.) - .5) * .3; }
    else if (S == 6) { L = 4.; scale = 3.2; k = big * .12 + sin((p.x * .7 + p.y * 1.9) * 2.2 + vnoise(p * .6) * 5.) * .025 * aaOf(p * 6.); }
    else if (S == 7) { scale = 3.1; k = big * .2 + (vnoise(p * 1.7) - .5) * .1; }
    else if (S == 8) { float z = p.x / .14; k = (h21(vec2(floor(z), floor(p.y / 2.4))) - .5) * .25 * aaOf(vec2(z)) - .35 * (1. - smoothstep(0., .12, abs(fract(z) - .5) * -2. + 1.)) * aaOf(vec2(z)); }
    else if (S == 13) { c *= .92; float wear = smoothstep(.35, .8, vnoise(p * 2.3) * .6 + vnoise(p * 9.) * .4) * (1. - smoothstep(60., 160., r)); c = mix(c, vec3(.21, .215, .22), wear * .5); L = 8.; scale = 3.4; }
    else if (S == 11) { L = 0.; scale = 2.2; k = big * .2; } else if (S == 12) { k = (h21(floor(p * 16.)) - .5) * .3 * aaOf(p * 16.) + big * .15; }
    c *= 1. + k; if (r < 170. && S != 10) { vec2 t = p / scale; vec3 det = pow(textureGrad(uMC, vec3(t, L), dFdx(p) / scale, dFdy(p) / scale).rgb * 2., vec3(2.2)); if (worn < .99) det = mix(pow(textureGrad(uMC, vec3(p / 2.3, 8.), dFdx(p) / 2.3, dFdy(p) / 2.3).rgb * 2., vec3(2.2)), det, worn); /* mostly even, cracked only where it is old */ c *= mix(vec3(1.), det, (S == 13 ? .35 : S > 13 ? .5 : 1.) * (1. - smoothstep(90., 170., r))); }
    vec3 o = c * (uSky + uSunC * max(uSun.y, 0.) * sunlit()) + c * uLamps * vec3(1., .59, .25) * .10; if (S == 10) { vec3 v = normalize(vW - cameraPosition); v.y = -v.y; o = mix(o, skyAt(v), .15 + .6 * pow(1. - abs(v.y), 4.)); }
    gl_FragColor = vec4(haze(o, vW, cameraPosition), 1.);${END}
  }` });
