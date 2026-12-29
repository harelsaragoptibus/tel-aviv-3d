// The surfaces of the near view: the full map's wall shader under the light of the phone edition, streets and pavements drawn from a small
// index picture, and one shader for all solid things. Colours of solid things are stored as the root of the light, like the wall tones.
const LAYER = 'float lyr(float l) { return l < 2.5 ? l : l < 5.5 ? l - 1. : l < 9.5 ? l - 2. : l > 13.5 ? 8. : 5.; }\n'; // the packed pictures: asphalt, pavers, slabs, grass, sand, plaster, concrete, stained, clean asphalt
// Scans of the real thing, colour and relief (ambientCG, CC0, see README): 0 asphalt, 1 cracked asphalt, 2 herringbone pavers, 3 I-shaped pavers, 4 render, 5 peeling render, 6 stained concrete.
const SCAN = `
  uniform sampler2DArray uSC, uSN; uniform float uScan;
  vec3 sC(vec2 uv, float l) { return pow(texture(uSC, vec3(uv, l)).rgb * 2., vec3(2.2)); }
  vec3 sN(vec2 uv, float l) { vec3 q = texture(uSN, vec3(uv, l)).xyz; return vec3(q.xy * 2. - 1., q.z); }
  // light of the sun on a rough surface, and what it holds of the sky at a flat angle
  vec3 sheen(vec3 n, vec3 v, float rough, float sh) { float g = 1. - rough, nv = max(dot(n, v), 0.); vec3 h = normalize(uSun + v), l = reflect(-v, n); return uSunC * sh * max(dot(n, uSun), 0.) * pow(max(dot(n, h), 0.), 6. + 160. * g * g) * (.05 + .55 * g) + envAt(vec3(l.x, abs(l.y), l.z), rough) * (.02 + (.10 + .5 * g) * pow(1. - nv, 5.)) * (.35 + g); }`;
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

// The windows of a home: frame and sashes of white, grey or brown, a sill, a curtain or a half-drawn blind, and behind the glass a room with a depth of its own.
const ROOM = `
  float skFr = 0.;
  vec3 homeRoom(vec2 q, vec2 size, vec2 po, float id) { float a = mH(vec2(id, 3.)), b = mH(vec2(id, 7.)), D = 2.6 + 2. * a, xl = -.5 - 1.3 * b, xr = size.x + .5 + 1.3 * a, yb = -.95, yt = size.y + .45; float tx = po.x > 1e-4 ? (xr - q.x) / po.x : po.x < -1e-4 ? (xl - q.x) / po.x : 99., ty = po.y > 1e-4 ? (yt - q.y) / po.y : po.y < -1e-4 ? (yb - q.y) / po.y : 99., t = min(D, min(tx, ty)); vec2 h = q + po * t; vec3 w = b < .3 ? vec3(.62, .58, .50) : b < .55 ? vec3(.50, .54, .54) : b < .8 ? vec3(.66, .63, .58) : vec3(.52, .42, .33), c;
    if (t == D) { c = w; vec2 f = vec2((h.x - xl) / (xr - xl), (h.y - yb) / (yt - yb)); if (abs(f.x - .3 - .4 * a) < .13 && f.y < .72) c = mix(vec3(.20, .13, .08), vec3(.42, .40, .37), step(.5, b)); else if (abs(f.x - .75 + .5 * a) < .10 && abs(f.y - .62) < .12) c = vec3(.30, .22, .20) + .25 * vec3(b, a, 1. - b); else if (f.y < .30 && abs(f.x - .55) < .3) c = mix(vec3(.24, .20, .18), vec3(.22, .28, .34), a); }
    else if (t == ty) c = po.y < 0. ? mix(vec3(.46, .42, .36), vec3(.30, .20, .13), step(.5, a)) : vec3(.74, .73, .70); else c = w * .82; return c * (.10 + .55 * exp(-t * .62)); }`;
const windows = (s) => { const a = 'winCol = mix(pane, vec3(.27,.28,.30), max(frameW, sash) * (1.0 - lod));', b = 'glassAmt = win;'; if (!s.includes(a) || !s.includes(b)) { console.warn('near: window text changed'); return s; }
  return s.replace(a, `{ float id = wh * 911. + ci * 3.7 + fi * 17.1, near = (1. - lod) * (1. - smoothstep(70., 150., afar)); vec2 size = (r.yw - r.xz) * cellM, m = gp * size, mw = max(fwidth(m), vec2(1e-4)); float leaves = size.x > 2.1 ? 3. : size.x > .85 ? 2. : 1., fx = fract(gp.x * leaves), wd = size.x / leaves; float edge = min(min(m.x, size.x - m.x), min(m.y, size.y - m.y)), fr = 1. - smoothstep(.045 - mw.x, .045 + mw.x, edge), sx = min(fx, 1. - fx) * wd, sh1 = (1. - smoothstep(.028 - mw.x, .028 + mw.x, sx)) * step(1.5, leaves), rim = max(fr, sh1); float hk = h1(seed * 53.); vec3 alu = hk < .55 ? vec3(.84, .84, .82) : hk < .8 ? vec3(.42, .42, .42) : vec3(.30, .20, .14); alu *= .80 + .3 * smoothstep(.0, .045, min(edge, sx + .02));
        vec3 room = homeRoom(m, size, po, id); float ck = h1(id * .37), cover = 0.; vec3 cloth = mix(vec3(.80, .78, .72), vec3(.55, .60, .64), h1(id * .71)); float folds = .80 + .20 * sin(m.x * 46. + 2.5 * sin(m.x * 9. + id)); if (ck < .34) cover = step(gp.x, .18 + .5 * h1(id * .13)); else if (ck < .55) cover = max(step(gp.x, .16), step(.84, gp.x)); else if (ck < .66) { cover = 1.; } vec3 behind = mix(room, cloth * folds * .46, cover * .92); behind = mix(behind, pane, .10);
        vec3 fine = mix(behind, alu, rim); skFr = rim * near; winCol = mix(mix(pane, vec3(.27, .28, .30), max(frameW, sash) * (1. - lod)), fine, near * (1. - .75 * uNight)); }`).replace(b, 'glassAmt = win * (1. - skFr);'); };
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
      ${ROOM}
      ${SCAN}
      void mScan(float layer, vec2 uv, bool free, out vec3 detail, out vec3 nr) { float l = layer < 7.5 ? 4. : 6., far = 1. - smoothstep(60., 130., distance(vW, cameraPosition)); if (uScan < .5 || far <= 0.) { mSample(layer, uv, free, detail, nr); return; } vec3 d0, r0; if (far < 1.) mSample(layer, uv, free, d0, r0); else { d0 = vec3(1.); r0 = vec3(0., 0., .88); }
        vec2 q = layer > 8.5 ? uv * 1.3 : uv * .85; vec3 a = sC(q, l), b = sN(q, l); detail = mix(d0, a, far); nr = mix(r0, vec3(b.xy * (layer > 8.5 ? 1.2 : 2.6), b.z), far); }
      ${LIT}
      void main() { vec4 diffuseColor = vec4(1.);
        ${windows(clean(glsl.main).replace(/\bmSample\(/g, 'mScan('))}
        vec3 flat_ = vWall.y < 0. ? vec3(0., 1., 0.) : normalize(vNrm.xyz), n = dot(fcN, fcN) > .5 ? normalize(mix(fcN, flat_ * sign(dot(flat_, fcN) + 1e-4), smoothstep(.2, .7, fcGlass))) : normalize(cross(dFdx(vW), dFdy(vW))), v = normalize(cameraPosition - vW); if (vWall.y >= 0. && dot(n, v) < -.2) n = -n;
        if (fcGlass < .5) { float g = dot(diffuseColor.rgb, vec3(.3, .59, .11)), s = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)) - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)); diffuseColor.rgb *= mix(vec3(1.), vec3(1.22, 1.19, 1.12), smoothstep(.16, .4, g) * (1. - smoothstep(.10, .25, s))); }
        float dn = max(dot(n, uSun), 0.), sh = dn > 0. ? sunAt(vW + (vWall.y < 0. ? vec3(0., .35, 0.) : n * .35)) : 0., low = vWall.y < 0. ? 1. : mix(.80, 1., smoothstep(-1., 11., vPosW.y)) * mix(.72, 1., smoothstep(-.1, .9, vPosW.y)); /* the side that is seen: a parapet is one sheet with two faces; low: a street sees less sky down there */ vec3 c = diffuseColor.rgb * (mix(uGnd, uSky, .5 + .5 * n.y) * low + uSunC * dn * sh); if (fcGlass < .5) c += sheen(n, v, .9, sh) * .5;
        if (fcGlass > .02) { vec3 r = reflect(-v, n); float az = atan(r.z, r.x) * 9., line = .10 + .26 * mH(vec2(floor(az), floor(vPosW.x / 40.) + floor(vPosW.z / 40.))) - vPosW.y * .006, open = smoothstep(line - .02, line + .02, r.y), f = .07 + .7 * pow(1. - abs(dot(n, v)), 5.); vec2 hs = vec2(az * 1.7, (vPosW.y + r.y * 26.) / 3.1), hf = fract(hs); float hh = mH(floor(vec2(az, 3.))), pane = step(.28, hf.x) * step(hf.x, .72) * step(.3, hf.y) * step(hf.y, .78); vec3 house = mix(vec3(.62, .56, .47), vec3(.44, .43, .42), hh) * mix(1., .16, pane) * (uSky * .75 + uSunC * .30 * step(.4, hh)); f = .13 + .72 * pow(1. - abs(dot(n, v)), 4.); /* the house over the way, drawn plainly, and the sky above it */ vec3 wob = normalize(r + .012 * vec3(sin(vPosW.y * 1.7 + vPosW.x), sin(vPosW.x * 1.3 + vPosW.z * 1.1), 0.)); vec3 seen = uEnvOn > .5 ? envAt(wob, .06) : mix(house, skyAt(vec3(r.x, abs(r.y), r.z)), open); f = .085 + .80 * pow(1. - abs(dot(n, v)), 4.); c = c * (1. - f * .7 * fcGlass) + (seen * f + uGlow * pow(max(dot(r, uSun), 0.), 120.) * 1.5 * sh * open) * fcGlass; }
        gl_FragColor = vec4(haze(c + facadeEm, vW, cameraPosition), 1.);${END}
      }` };
}

export const SOLID = (light) => ({ vertexShader: PLACE(light), fragmentShader: `precision highp sampler2DArray;
  varying vec3 vW; varying vec4 vC; varying float vE; uniform sampler2DArray uMC; \n${light.PARS_F}\n ${LIT} ${SCAN}
  void main() { vec3 c = vC.rgb * vC.rgb, n = normalize(cross(dFdx(vW), dFdy(vW))), v = cameraPosition - vW; float r = length(v); v /= r; if (dot(n, v) < 0.) n = -n;
    bool green = c.g > .022 && c.g > c.r * 1.28 && c.b < c.g * .50, /* the leaves of hedges and shrubs come as plain cards: each gets its small leaves cut out here */ red = false; vec3 n0 = n;
    if ((green || red) && r < 160.) { vec2 q = abs(n.y) > .7 ? vW.xz : abs(n.x) > abs(n.z) ? vW.zy : vW.xy; float fade = 1. - smoothstep(35., 120., r), deep = 1.; vec3 tone = vec3(0.), nn = n; for (int k = 0; k < 3; k++) { float s = k == 0 ? 11. : k == 1 ? 15. : 21.; vec2 g = q * s + float(k) * 17.3 + .35 * vec2(vnoise(q * 6.), vnoise(q * 6. + 9.)), id = floor(g), f = fract(g) - .5; id += float(k) * 31.; float a = h21(id) * 6.283, b = h21(id + 7.7); f -= (vec2(h21(id + 3.1), h21(id + 5.3)) - .5) * .5; f = mat2(cos(a), sin(a), -sin(a), cos(a)) * f; float leaf = 1. - smoothstep(.30, .42, length(f * vec2(1., 1.9))); if (leaf * b > .12) { bool fl = red && h21(id + 1.9) > .45; tone = mix(tone, (fl ? vec3(.30, .035, .05) : vec3(.085, .135, .040)) * (.55 + .9 * b) * (1. - .35 * abs(f.y) * 4.), leaf); nn = mix(nn, normalize(n + 1.1 * vec3(b - .5, h21(id + 2.2) - .3, h21(id + 4.4) - .5)), leaf); deep = mix(deep, 0., leaf); } }
      if (deep > .5 && r < 45.) discard; vec3 leafy = mix(tone * (.45 + 7. * c), vec3(.012, .018, .008), deep); float far = 1. - fade; c = mix(leafy, c * vec3(.80, .70, .80), far) * (.75 + .5 * vnoise(q * 1.3)); n = normalize(mix(nn, n, far)); }
    float lum = max(c.r, max(c.g, c.b)), up = abs(n0.y); if (r < 90. && lum > .12 && !green && !red) { vec2 q = up > .7 ? vW.xz : abs(n.x) > abs(n.z) ? vW.zy : vW.xy; float fd = 1. - smoothstep(45., 90., r); vec3 d = pow(texture(uMC, vec3(q / 1.6, 5.)).rgb * 2., vec3(2.2)); if (uScan > .5) { float l = up > .7 ? 6. : 4.; d = mix(d, sC(q / 1.9, l), .85); vec3 b = sN(q / 1.9, l) * fd * 1.6; n = normalize(n + (up > .7 ? vec3(b.x, 0., b.y) : abs(n.x) > abs(n.z) ? vec3(0., b.y, b.x) : vec3(b.x, b.y, 0.))); } c *= mix(vec3(1.), d, .75 * fd); }
    if (c.r > c.b * 1.9 && c.r > c.g * 1.35 && up > .5 && up < .985 && r < 220.) { vec2 d = normalize(n.xz + 1e-5), q = vec2(dot(vW.xz, vec2(-d.y, d.x)) / .44, dot(vW.xz, d) / .5), f = fwidth(q); float ka = 1. - smoothstep(.3, .7, f.x), kb = 1. - smoothstep(.3, .7, f.y); c *= .86 * (1. + .34 * ka * sin(q.x * 6.2832) - .4 * kb * (smoothstep(.55, .95, fract(q.y)) - .25) + .10 * min(ka, kb) * (h21(floor(q)) - .5)); } // rows of clay tiles
    vec3 o = c * dayOn(n, vW.y); float gloss = green || red ? 0. : (1. - smoothstep(.02, .10, lum)) * step(c.r, c.b * 1.05); if (gloss > .01) { vec3 l = reflect(-v, normalize(n0 + .010 * vec3(sin(vW.y * 1.9 + vW.x), sin(vW.x * 1.1 + vW.z), sin(vW.z * 1.6)))); float pane = smoothstep(1.02, 1.14, max(c.b, c.g) / max(c.r, 1e-4)); /* glass is bluish or green; what is plainly black is rubber, cloth or paint */ o = mix(o, o * mix(1., .7, pane) + envAt(l, mix(.6, .05, pane)) * mix(.015, .20 + .75 * pow(1. - abs(dot(n0, v)), 4.), pane), gloss); } // dark panels and panes hold a little of the sky
    o += c * uLamps * vec3(1., .58, .26) * .22 * exp(-max(vW.y, 0.) / 7.);
    gl_FragColor = vec4(haze(o, vW, cameraPosition), 1.);${END}
  }` });

// railings of thin bars and balustrades of glass
export const SHEER = (light) => ({ vertexShader: PLACE(light), fragmentShader: `
  varying vec3 vW; varying vec4 vC; varying float vE; \n${light.PARS_F}\n ${LIT}
  void main() { vec3 c = vC.rgb * vC.rgb, n = normalize(cross(dFdx(vW), dFdy(vW))), v = cameraPosition - vW; float r = length(v); v /= r; if (dot(n, v) < 0.) n = -n; float a; vec3 o = c * dayOn(n, vW.y);
    if (vE > -.5) { float x = vE / 200. / .19, w = fwidth(x), f = abs(fract(x) - .5) * 2.; a = mix(smoothstep(.15 + w, .15 - w, f), .17, smoothstep(.35, .9, w)); }
    else { vec3 l = reflect(-v, n); float f = .06 + .8 * pow(1. - abs(dot(n, v)), 5.); a = .38 + .5 * f; o = o * .8 + envAt(l, .05) * (f + .06); }
    if (a < .01) discard; o += c * uLamps * vec3(1., .58, .26) * .2 * exp(-max(vW.y, 0.) / 7.); gl_FragColor = vec4(haze(o, vW, cameraPosition), a);${END}
  }` });

const DETAIL = `precision highp sampler2DArray; uniform sampler2DArray uMC, uMN;
  float aaOf(vec2 q) { return 1. - smoothstep(.22, .6, max(fwidth(q.x), fwidth(q.y))); }`;
// Streets, pavements, lawns and sand, and the paint on the asphalt: outlines with a colour and a kind for each patch. Each kind gets the grain of the real thing.
export const groundShader = (light) => ({ vertexShader: `\n${light.PARS_V}\n
  attribute vec4 aC; attribute float aE; varying vec3 vW, vC; varying float vK; flat varying int vS; void main() { vec3 w = (modelMatrix * vec4(position, 1.)).xyz; vW = w; vC = pow(aC.rgb, vec3(2.2)); vS = int(aC.a * 255. + .5); vK = aE * .01; if (vS > 13) vC = vec3(aC.r * 255., aC.g, 0.); \n${light.COORD}\n
    gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
  fragmentShader: `varying vec3 vW, vC; varying float vK; flat varying int vS; uniform sampler2D uAll; \n${light.PARS_F}\n ${DETAIL}
  ${SCAN}
  void main() { vec2 p = vec2(vW.x, -vW.z); float r = distance(vW, cameraPosition), sc = uScan * (1. - smoothstep(70., 130., r)); vec3 bump = vec3(0., 0., .9), grain = vec3(1.); int S = vS; vec3 c = vC; float big = (vnoise(p * .31) - .5) * .6 + (vnoise(p * .07 + 3.7) - .5) * .4, k = 0., scale = 2., L = 6., worn = 1.;
    vec2 uv = vec2((p.x + 6144.) / 12288., 1. - (p.y + 6144.) / 13824.); if (S > 1 && S < 8 && uv.x > 0. && uv.x < 1. && uv.y > 0. && uv.y < 1.) { vec4 m = texture2D(uAll, uv); float lg = dot(m.rgb, vec3(.3, .55, .15)), lc = dot(c, vec3(.3, .55, .15)); if (m.a > .5) c *= clamp(mix(1., lg / max(lc, .01), S > 4 ? .14 : .35), .72, 1.3); } // the brightness of the real place, from the aerial picture
    if (S > 13) { // kerb stones a metre long, each painted by itself: no parking, resident parking, bus stop, black and white
      float aa = fwidth(vK) + 1e-4, far = smoothstep(.35, 1.2, aa), id = floor(vK), e = fract(vK), t = floor(vC.r + .5), b = mix(step(.5, fract(id * .5 + .1)), .5, far), ed = min(e, 1. - e), ow = h21(vec2(id, t + floor(vW.x * .01))), ch = vnoise(vW.xz * 26. + vW.y * 31.) * .55 + vnoise(vW.xz * 63. + vW.y * 55.) * .45; vec3 w = vec3(.49, .485, .455), n = t < 1.5 ? vec3(.33, .045, .034) : t < 2.5 ? vec3(.045, .135, .33) : vec3(.33, .045, .034); if (t > 3.5) n = vec3(.06, .06, .062); else if (t > 2.5) w = vec3(.52, .335, .045);
      c = vec3(.456, .438, .397); if (t > .5) { float lim = .76 - .11 * ow - .10 * (1. - smoothstep(0., .07, ed)), chip = mix(.10 + .10 * ow, smoothstep(lim - .03, lim + .03, ch), 1. - smoothstep(.01, .05, aa)); c = mix(mix(w, n, b) * (.86 + .24 * ow), c * .82, chip); } c = mix(c, vec3(.255, .225, .18), .10 + .24 * smoothstep(.35, .75, vnoise(vW.xz * 2.3))); c *= 1. - .72 * (1. - smoothstep(.004, .009 + aa * .7, ed)) * (1. - smoothstep(.04, .3, aa));
      if (S == 15) c *= mix(.80, .42, vC.g); else c *= mix(1.06, .97, smoothstep(0., .2, vC.g)); k = 0.; L = 6.; }
    else if (S == 1 || S == 11) { float old = smoothstep(.52, .7, vnoise(p * .045 + 5.)); c = mix(c, mix(vec3(.112, .109, .105), vec3(.182, .174, .161), .25 + .55 * vnoise(p * .021 + 40.)), .88); if (sc > 0.) { float m = smoothstep(.35, .65, vnoise(p * .42)); vec2 q = mat2(.819, .574, -.574, .819) * p / 2.3 + .37; grain = mix(mix(sC(p / 1.9, 0.), sC(q, 0.), m), sC(p / 3.1, 1.), old * .75); bump = mix(sN(p / 1.9, 0.), sN(p / 3.1, 1.), old * .75); bump.xy *= 1.5; bump.z = .62 + .3 * bump.z; } L = 0.; scale = 4.4; worn = .6 * old; k = big * .3 - step(.63, vnoise(p * .16 + 11.)) * (vnoise(p * .9) - .35) * .16; }
    else if (S == 2 || S == 3) { vec2 cell = S == 2 ? vec2(.2, .1) : vec2(.6), z = p / cell; z.x += .5 * mod(floor(z.y), 2.); vec2 h = fract(z), id = floor(z); float aa = aaOf(z), joint = 1. - smoothstep(0., S == 2 ? .09 : .03, min(min(h.x, 1. - h.x) * (cell.x / cell.y), min(h.y, 1. - h.y))); k = ((h21(id) - .5) * (S == 2 ? .26 : .14) - joint * .32) * aa + big * .16 - step(.78, vnoise(p * vec2(.05, .6))) * .05 - .1 * smoothstep(.55, .8, vnoise(p * .7 + 4.)); L = S == 2 ? 1. : 2.; scale = S == 2 ? 1.5 : 2.1; if (sc > 0.) { if (S == 2) { k = mix(k, big * .16 - .1 * smoothstep(.55, .8, vnoise(p * .7 + 4.)), sc); grain = sC(p / 1.45, 3.); bump = sN(p / 1.45, 3.); bump.xy *= 1.6; float who = h21(floor(p / vec2(.21, .105) + vec2(.5 * mod(floor(p.y / .105), 2.), 0.))); grain *= 1. + (who - .5) * .16; } else { grain = mix(vec3(1.), sC(p / 2.2, 6.), .8); bump = sN(p / 2.2, 6.); } } }
    else if (S == 4) { L = 3.; scale = 2.4; k = big * .3; c = mix(c, c * vec3(1.12, 1.02, .72), smoothstep(.5, .8, vnoise(p * .23 + 2.)) * .6); }
    else if (S == 5) { L = 3.; scale = 3.; k = big * .3 + (vnoise(p * 6.) - .5) * .3; }
    else if (S == 6) { L = 4.; scale = 3.2; k = big * .12 + sin((p.x * .7 + p.y * 1.9) * 2.2 + vnoise(p * .6) * 5.) * .025 * aaOf(p * 6.); }
    else if (S == 7) { scale = 3.1; k = big * .2 + (vnoise(p * 1.7) - .5) * .1; }
    else if (S == 8) { float z = p.x / .14; k = (h21(vec2(floor(z), floor(p.y / 2.4))) - .5) * .25 * aaOf(vec2(z)) - .35 * (1. - smoothstep(0., .12, abs(fract(z) - .5) * -2. + 1.)) * aaOf(vec2(z)); }
    else if (S == 13) { c *= .92; float wear = smoothstep(.35, .8, vnoise(p * 2.3) * .6 + vnoise(p * 9.) * .4) * (1. - smoothstep(60., 160., r)); c = mix(c, vec3(.21, .215, .22), wear * .5); L = 8.; scale = 3.4; }
    else if (S == 11) { L = 0.; scale = 2.2; k = big * .2; } else if (S == 12) { k = (h21(floor(p * 16.)) - .5) * .3 * aaOf(p * 16.) + big * .15; }
    if (S == 13 && sc > 0.) { grain = mix(vec3(1.), sC(p / 1.9, 0.), .55); bump = sN(p / 1.9, 0.); } if (S > 13 && sc > 0.) { grain = mix(vec3(1.), sC(vec2(p.x + p.y, p.y - vW.y) / 1.1, 6.), .7); }
    c *= 1. + k; bool done = sc > .99 && (S == 1 || S == 11 || S == 2 || S == 3 || S > 12); c *= mix(vec3(1.), grain, sc); if (r < 170. && S != 10 && !done) { vec2 t = p / scale; vec3 det = pow(textureGrad(uMC, vec3(t, L), dFdx(p) / scale, dFdy(p) / scale).rgb * 2., vec3(2.2)); if (worn < .99) det = mix(pow(textureGrad(uMC, vec3(p / 2.3, 8.), dFdx(p) / 2.3, dFdy(p) / 2.3).rgb * 2., vec3(2.2)), det, worn); /* mostly even, cracked only where it is old */ c *= mix(vec3(1.), det, (S == 13 ? .35 : S > 13 ? .5 : 1.) * (1. - smoothstep(90., 170., r)) * (S == 1 || S == 11 || S == 2 || S == 3 || S > 12 ? 1. - sc : 1.)); }
    vec3 nn = normalize(vec3(bump.x * sc, 1., -bump.y * sc)), eye = normalize(cameraPosition - vW); float sh = sunlit(); vec3 o = c * (uSky * 1.16 + uSunC * max(dot(nn, uSun), 0.) * sh) + c * uLamps * vec3(1., .59, .25) * .10; if (S == 1 || S == 11 || S == 2 || S == 3 || S > 12) o += sheen(nn, eye, clamp(bump.z, .5, .97), sh) * sc * (1. - .7 * uNight); if (S == 10) { vec3 v = normalize(vW - cameraPosition); v.y = -v.y; v = normalize(v + .02 * vec3(vnoise(p * 2.2 + uTime * .5) - .5, 0., vnoise(p * 2. - uTime * .4 + 5.) - .5)); o = mix(o, envAt(v, .05), .22 + .7 * pow(1. - abs(v.y), 4.)); }
    gl_FragColor = vec4(haze(o, vW, cameraPosition), 1.);${END}
  }` });
